import { createHmac } from 'node:crypto';
import { RealtimeGateway } from './realtime.gateway';

function signTestJwt(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

describe('RealtimeGateway', () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  function createGateway() {
    const gateway = new RealtimeGateway();
    const roomEmit = jest.fn();
    const globalEmit = jest.fn();
    gateway.server = {
      to: jest.fn().mockReturnValue({ emit: roomEmit }),
      emit: globalEmit,
    } as any;
    return { gateway, roomEmit, globalEmit };
  }

  it('joins branch, user, and role rooms from handshake query', () => {
    const { gateway } = createGateway();
    const client: any = {
      id: 'sock-1',
      handshake: {
        headers: {},
        auth: {},
        query: { branchId: 'branch-1', userId: 'user-1', role: 'DOCTOR' },
      },
      data: {},
      join: jest.fn(),
      disconnect: jest.fn(),
    };

    gateway.handleConnection(client);

    expect(client.join).toHaveBeenCalledWith('branch:branch-1');
    expect(client.join).toHaveBeenCalledWith('user:user-1');
    expect(client.join).toHaveBeenCalledWith('role:DOCTOR');
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('verifies HS256 JWT token on connection and rejects tampered tokens', () => {
    const secret = 'test-jwt-secret-with-more-than-32-chars!!';
    process.env.JWT_SECRET = secret;
    const { gateway } = createGateway();

    const validToken = signTestJwt(
      {
        sub: 'user-jwt-1',
        sid: 'sid-1',
        kind: 'access',
        iss: 'uyirinai-hms',
        aud: 'uyirinai-staff',
        exp: Math.floor(Date.now() / 1000) + 300,
      },
      secret,
    );

    const validClient: any = {
      id: 'sock-valid',
      handshake: {
        headers: {},
        auth: { token: validToken, branchId: 'branch-2' },
        query: {},
      },
      data: {},
      join: jest.fn(),
      disconnect: jest.fn(),
    };

    gateway.handleConnection(validClient);
    expect(validClient.disconnect).not.toHaveBeenCalled();
    expect(validClient.join).toHaveBeenCalledWith('user:user-jwt-1');
    expect(validClient.join).toHaveBeenCalledWith('branch:branch-2');

    const invalidClient: any = {
      id: 'sock-invalid',
      handshake: {
        headers: {},
        auth: { token: `${validToken}tampered` },
        query: {},
      },
      data: {},
      join: jest.fn(),
      disconnect: jest.fn(),
    };

    gateway.handleConnection(invalidClient);
    expect(invalidClient.disconnect).toHaveBeenCalledWith(true);
    expect(invalidClient.join).not.toHaveBeenCalled();
  });

  it('emits queue, lab, vitals, and ambulance events scoped to branch room', () => {
    const { gateway, roomEmit } = createGateway();

    gateway.emitQueueUpdated('branch-a', { appointmentId: 'apt-1' });
    gateway.emitCriticalLabAlert('branch-a', { orderId: 'lab-1' });
    gateway.emitVitalsAlert('branch-a', { vitalsId: 'vit-1' });
    gateway.emitAmbulanceLocation('branch-a', { tripId: 'trip-1', currentLat: 9.93, currentLng: 78.13 });

    expect((gateway.server.to as jest.Mock)).toHaveBeenCalledWith('branch:branch-a');
    expect(roomEmit).toHaveBeenCalledWith(
      'queue:updated',
      expect.objectContaining({ branchId: 'branch-a', payload: { appointmentId: 'apt-1' } }),
    );
    expect(roomEmit).toHaveBeenCalledWith(
      'lab:critical-alert',
      expect.objectContaining({ branchId: 'branch-a', payload: { orderId: 'lab-1' } }),
    );
    expect(roomEmit).toHaveBeenCalledWith(
      'vitals:alert',
      expect.objectContaining({ branchId: 'branch-a', payload: { vitalsId: 'vit-1' } }),
    );
    expect(roomEmit).toHaveBeenCalledWith(
      'ambulance:location',
      expect.objectContaining({
        branchId: 'branch-a',
        payload: { tripId: 'trip-1', currentLat: 9.93, currentLng: 78.13 },
      }),
    );
  });
});
