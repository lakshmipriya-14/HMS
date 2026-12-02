import { useEffect, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../services/api';
import { useAuth } from './useAuth';

export type RealtimeEventName =
  | 'queue:updated'
  | 'vitals:alert'
  | 'lab:critical-alert'
  | 'ambulance:location';

export interface RealtimeEnvelope<T = any> {
  branchId?: string;
  payload: T;
  emittedAt: string;
}

export interface RealtimeBannerAlert {
  id: string;
  event: RealtimeEventName;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  emittedAt: string;
}

type EventListener = (envelope: RealtimeEnvelope) => void;

const listeners = new Map<RealtimeEventName, Set<EventListener>>();

export function subscribeRealtimeEvent<T = any>(
  event: RealtimeEventName,
  handler: (envelope: RealtimeEnvelope<T>) => void,
): () => void {
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  const wrapped = handler as EventListener;
  set.add(wrapped);
  return () => {
    set?.delete(wrapped);
  };
}

export function useRealtimeEvent<T = any>(
  event: RealtimeEventName,
  handler: (envelope: RealtimeEnvelope<T>) => void,
) {
  useEffect(() => {
    return subscribeRealtimeEvent(event, handler);
  }, [event, handler]);
}

function getSocketOrigin(): string {
  return API_BASE_URL.replace(/\/api\/v1\/?$/, '');
}

function dispatchListeners(event: RealtimeEventName, envelope: RealtimeEnvelope) {
  const set = listeners.get(event);
  if (!set) return;
  set.forEach((fn) => {
    try {
      fn(envelope);
    } catch {
      // Non-blocking listener isolation
    }
  });
}

function buildAlertFromEvent(
  event: RealtimeEventName,
  envelope: RealtimeEnvelope<any>,
): RealtimeBannerAlert | null {
  const p = envelope?.payload || {};
  const emittedAt = envelope?.emittedAt || new Date().toISOString();
  const id = `${event}-${emittedAt}-${Math.random().toString(36).slice(2, 7)}`;

  if (event === 'lab:critical-alert') {
    const orderNum = p.orderNumber || 'Lab Order';
    return {
      id,
      event,
      severity: 'critical',
      title: 'Critical Lab Panic Alert',
      message:
        p.stage === 'REPORT_RELEASED'
          ? `Critical report ${orderNum} (${p.patientName || p.uhid || 'Patient'}) released.`
          : `Critical panic value entered for ${orderNum}. Immediate review required.`,
      emittedAt,
    };
  }

  if (event === 'vitals:alert') {
    const bp =
      p.systolicBp && p.diastolicBp ? `BP ${p.systolicBp}/${p.diastolicBp}` : undefined;
    const spo2 = p.oxygenSaturation ? `SpO2 ${p.oxygenSaturation}%` : undefined;
    const details = [bp, spo2].filter(Boolean).join(' • ');
    return {
      id,
      event,
      severity: 'warning',
      title: 'Abnormal Vitals Alert',
      message: details
        ? `Abnormal bedside reading logged (${details}).`
        : 'Abnormal patient vitals recorded in ward.',
      emittedAt,
    };
  }

  if (event === 'ambulance:location' && p.erRedFlag) {
    return {
      id,
      event,
      severity: 'critical',
      title: 'ER Red-Flag Ambulance Alert',
      message: `${p.tripCode || 'Ambulance'} (${p.vehicleNumber || 'ALS'}) ETA ${p.etaMinutes ?? '?'} min — Trauma Bay prep active.`,
      emittedAt,
    };
  }

  if (event === 'queue:updated') {
    return {
      id,
      event,
      severity: 'info',
      title: 'OPD Queue Updated',
      message: `${p.appointmentNumber || 'Appointment'} (${p.status || p.action || 'UPDATED'})${p.tokenNumber ? ` • Token #${p.tokenNumber}` : ''}`,
      emittedAt,
    };
  }

  return null;
}

export function useRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [latestAlert, setLatestAlert] = useState<RealtimeBannerAlert | null>(null);

  const dismissAlert = useCallback(() => {
    setLatestAlert(null);
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setConnected(false);
      setLatestAlert(null);
      return;
    }

    const origin = getSocketOrigin();
    const socket: Socket = io(origin, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      auth: {
        userId: user.id,
        branchId: user.branchId,
        role: user.role,
      },
      query: {
        userId: user.id,
        ...(user.branchId ? { branchId: user.branchId } : {}),
        role: user.role,
      },
    });

    const handleEvent = (event: RealtimeEventName, invalidationKeys: string[][]) => {
      return (envelope: RealtimeEnvelope<any>) => {
        invalidationKeys.forEach((key) => {
          void queryClient.invalidateQueries({ queryKey: key });
        });
        dispatchListeners(event, envelope);
        const alert = buildAlertFromEvent(event, envelope);
        if (alert) {
          setLatestAlert(alert);
        }
      };
    };

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onQueue = handleEvent('queue:updated', [
      ['appointments'],
      ['queue'],
      ['doctor-workspace'],
      ['opd'],
    ]);
    const onVitals = handleEvent('vitals:alert', [
      ['nursing'],
      ['vitals'],
      ['patients'],
    ]);
    const onCriticalLab = handleEvent('lab:critical-alert', [
      ['laboratory'],
      ['lab-worklist'],
      ['lab-orders'],
    ]);
    const onAmbulance = handleEvent('ambulance:location', [
      ['ambulance'],
      ['ambulance-trips'],
    ]);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('queue:updated', onQueue);
    socket.on('vitals:alert', onVitals);
    socket.on('lab:critical-alert', onCriticalLab);
    socket.on('ambulance:location', onAmbulance);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('queue:updated', onQueue);
      socket.off('vitals:alert', onVitals);
      socket.off('lab:critical-alert', onCriticalLab);
      socket.off('ambulance:location', onAmbulance);
      socket.disconnect();
      setConnected(false);
    };
  }, [user?.id, user?.branchId, user?.role, queryClient]);

  return {
    connected,
    latestAlert,
    dismissAlert,
  };
}
