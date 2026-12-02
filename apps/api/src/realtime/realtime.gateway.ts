import { createHmac, timingSafeEqual } from 'node:crypto';
import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export interface RealtimeEnvelope<T = unknown> {
  branchId: string;
  payload: T;
  emittedAt: string;
}

interface VerifiedJwtClaims {
  sub?: string;
  sid?: string;
  kind?: string;
  iss?: string;
  aud?: string;
  exp?: number;
}

function readHandshakeString(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(val) && typeof val[0] === 'string') {
    const trimmed = val[0].trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function verifyHs256Jwt(token: string, secret: string): VerifiedJwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { alg?: string };
    if (header.alg !== 'HS256') return null;

    const expected = createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest();
    const actual = Buffer.from(signatureB64, 'base64url');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      return null;
    }

    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as VerifiedJwtClaims;
    if (claims.exp && claims.exp * 1000 < Date.now()) return null;
    if (claims.kind && claims.kind !== 'access') return null;
    if (claims.iss && claims.iss !== 'uyirinai-hms') return null;
    if (claims.aud && claims.aud !== 'uyirinai-staff') return null;
    return claims;
  } catch {
    return null;
  }
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  handleConnection(client: Socket) {
    const authHeader = readHandshakeString(client.handshake.headers?.authorization);
    const bearerToken = authHeader?.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
    const token =
      readHandshakeString(client.handshake.auth?.token) ||
      bearerToken ||
      readHandshakeString(client.handshake.query?.token);

    let verifiedUserId: string | undefined;
    const secret = process.env.JWT_SECRET;
    if (token && secret && secret.length >= 32) {
      const claims = verifyHs256Jwt(token, secret);
      if (!claims?.sub) {
        this.logger.warn(`Rejected socket ${client.id}: invalid JWT token`);
        client.disconnect(true);
        return;
      }
      verifiedUserId = claims.sub;
    }

    const userId =
      verifiedUserId ||
      readHandshakeString(client.handshake.auth?.userId) ||
      readHandshakeString(client.handshake.query?.userId);
    const branchId =
      readHandshakeString(client.handshake.auth?.branchId) ||
      readHandshakeString(client.handshake.query?.branchId);
    const role =
      readHandshakeString(client.handshake.auth?.role) ||
      readHandshakeString(client.handshake.query?.role);

    if (branchId) {
      void client.join(`branch:${branchId}`);
    }
    if (userId) {
      void client.join(`user:${userId}`);
    }
    if (role) {
      void client.join(`role:${role}`);
    }

    client.data.userId = userId;
    client.data.branchId = branchId;
    client.data.role = role;

    this.logger.debug(
      `Socket connected: ${client.id} (user=${userId ?? 'anon'}, branch=${branchId ?? 'global'})`,
    );
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  @SubscribeMessage('join:branch')
  handleJoinBranch(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { branchId?: string },
  ) {
    const branchId = readHandshakeString(body?.branchId);
    if (!branchId) return { joined: false };
    const previousBranchId = readHandshakeString(client.data?.branchId);
    if (previousBranchId && previousBranchId !== branchId) {
      void client.leave(`branch:${previousBranchId}`);
    }
    client.data.branchId = branchId;
    void client.join(`branch:${branchId}`);
    return { joined: true, branchId };
  }

  emitBranchEvent(branchId: string, event: string, payload: unknown) {
    if (!this.server) return;
    const envelope: RealtimeEnvelope = {
      branchId,
      payload,
      emittedAt: new Date().toISOString(),
    };
    if (branchId) {
      this.server.to(`branch:${branchId}`).emit(event, envelope);
    } else {
      this.server.emit(event, envelope);
    }
  }

  emitUserEvent(userId: string, event: string, payload: unknown) {
    if (!this.server || !userId) return;
    this.server.to(`user:${userId}`).emit(event, {
      userId,
      payload,
      emittedAt: new Date().toISOString(),
    });
  }

  emitQueueUpdated(branchId: string, payload: unknown) {
    this.emitBranchEvent(branchId, 'queue:updated', payload);
  }

  emitCriticalLabAlert(branchId: string, payload: unknown) {
    this.emitBranchEvent(branchId, 'lab:critical-alert', payload);
  }

  emitVitalsAlert(branchId: string, payload: unknown) {
    this.emitBranchEvent(branchId, 'vitals:alert', payload);
  }

  emitAmbulanceLocation(branchId: string, payload: unknown) {
    this.emitBranchEvent(branchId, 'ambulance:location', payload);
  }
}
