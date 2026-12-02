import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Navigation,
  MapPin,
  Ambulance,
  Gauge,
  Clock,
  ShieldCheck,
  Siren,
  Play,
  Pause,
  RotateCcw,
  HeartPulse,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Zap,
  RefreshCw,
} from 'lucide-react-native';
import { mobileApiClient } from '../../services/api';
import { useRealtimeEvent, RealtimeEnvelope } from '../../hooks/useRealtime';

interface RouteWaypoint {
  name: string;
  lat: number;
  lng: number;
  isDestination?: boolean;
}

interface ActiveTripRecord {
  id: string;
  tripCode: string;
  status: string;
  severity: string;
  pickupLocation: string;
  destinationHospital: string;
  currentLat?: number | null;
  currentLng?: number | null;
  speedKmh?: number | null;
  etaMinutes?: number | null;
  lastLocationAt?: string | null;
  erRedFlagSentAt?: string | null;
  ambulance?: {
    vehicleNumber?: string;
    model?: string;
    type?: string;
  };
  driver?: {
    employee?: {
      user?: {
        firstName?: string;
        lastName?: string;
      };
    };
  };
}

interface AmbulanceLocationEventPayload {
  tripId: string;
  tripCode?: string;
  vehicleNumber?: string;
  currentLat?: number | null;
  currentLng?: number | null;
  speedKmh?: number | null;
  etaMinutes?: number | null;
  lastLocationAt?: string | null;
  erRedFlag?: boolean;
  erRedFlagSentAt?: string | null;
  status?: string;
}

const INITIAL_WAYPOINTS: RouteWaypoint[] = [
  { name: 'Pickup: Meenakshi West Gate', lat: 9.9195, lng: 78.1194 },
  { name: 'Simmakkal Junction Corridor', lat: 9.9248, lng: 78.1215 },
  { name: 'Goripalayam Vaigai Bridge', lat: 9.9325, lng: 78.1310 },
  { name: 'Anna Bus Stand Overpass', lat: 9.9388, lng: 78.1385 },
  { name: 'ER Trauma Center, Bay 1', lat: 9.9460, lng: 78.1450, isDestination: true },
];

function findClosestWaypointIndex(lat?: number | null, lng?: number | null): number {
  if (typeof lat !== 'number' || typeof lng !== 'number') return 1;
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  INITIAL_WAYPOINTS.forEach((wp, idx) => {
    const d = Math.hypot(wp.lat - lat, wp.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

export default function AmbulanceTrackerScreen() {
  const router = useRouter();

  const [activeTrip, setActiveTrip] = useState<ActiveTripRecord | null>(null);
  const [loadingTrip, setLoadingTrip] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingGps, setSyncingGps] = useState(false);
  const [sendingRedFlag, setSendingRedFlag] = useState(false);
  const [isLiveSynced, setIsLiveSynced] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [erRedFlagSentAt, setErRedFlagSentAt] = useState<string | null>(null);

  // Simulation / Live Telemetry State
  const [simulationStep, setSimulationStep] = useState(1);
  const [isPlaying, setIsPlaying] = useState(true);
  const [sirenActive, setSirenActive] = useState(true);
  const [secondsRemaining, setSecondsRemaining] = useState(380);
  const [currentSpeed, setCurrentSpeed] = useState(58);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number }>({
    lat: INITIAL_WAYPOINTS[1].lat,
    lng: INITIAL_WAYPOINTS[1].lng,
  });

  const totalSteps = INITIAL_WAYPOINTS.length - 1;

  const loadActiveTrip = useCallback(async () => {
    try {
      setLoadingTrip(true);
      const res = await mobileApiClient.ambulance.getActiveTrips();
      const list = Array.isArray(res?.data) ? (res.data as ActiveTripRecord[]) : [];
      if (list.length > 0) {
        const trip = list[0];
        setActiveTrip(trip);
        setIsLiveSynced(true);

        if (typeof trip.currentLat === 'number' && typeof trip.currentLng === 'number') {
          setLiveCoords({ lat: trip.currentLat, lng: trip.currentLng });
          setSimulationStep(findClosestWaypointIndex(trip.currentLat, trip.currentLng));
        }
        if (typeof trip.speedKmh === 'number') {
          setCurrentSpeed(trip.speedKmh);
        }
        if (typeof trip.etaMinutes === 'number') {
          setSecondsRemaining(Math.max(0, trip.etaMinutes * 60));
        }
        if (trip.lastLocationAt) {
          setLastSyncedAt(trip.lastLocationAt);
        }
        if (trip.erRedFlagSentAt) {
          setErRedFlagSentAt(trip.erRedFlagSentAt);
        }
      } else {
        setActiveTrip(null);
        setIsLiveSynced(false);
      }
    } catch {
      // Smooth fallback to local simulation if backend is idle or unauthorized
      setIsLiveSynced(false);
    } finally {
      setLoadingTrip(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadActiveTrip();
  }, [loadActiveTrip]);

  // Subscribe to real-time Socket.IO GPS broadcasts
  const handleRealtimeLocation = useCallback(
    (envelope: RealtimeEnvelope<AmbulanceLocationEventPayload>) => {
      const p = envelope?.payload;
      if (!p) return;
      if (activeTrip && p.tripId && p.tripId !== activeTrip.id) return;

      if (typeof p.currentLat === 'number' && typeof p.currentLng === 'number') {
        setLiveCoords({ lat: p.currentLat, lng: p.currentLng });
        setSimulationStep(findClosestWaypointIndex(p.currentLat, p.currentLng));
      }
      if (typeof p.speedKmh === 'number') {
        setCurrentSpeed(p.speedKmh);
      }
      if (typeof p.etaMinutes === 'number') {
        setSecondsRemaining(Math.max(0, p.etaMinutes * 60));
      }
      if (p.lastLocationAt) {
        setLastSyncedAt(p.lastLocationAt);
      }
      if (p.erRedFlagSentAt) {
        setErRedFlagSentAt(p.erRedFlagSentAt);
      }
      setIsLiveSynced(true);
    },
    [activeTrip],
  );

  useRealtimeEvent<AmbulanceLocationEventPayload>('ambulance:location', handleRealtimeLocation);

  // Real-time Countdown timer simulation
  useEffect(() => {
    if (!isPlaying || secondsRemaining <= 0) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => Math.max(0, prev - 1));
      setCurrentSpeed(Math.floor(52 + Math.random() * 14));
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, secondsRemaining]);

  const persistGpsUpdate = async (
    lat: number,
    lng: number,
    speed: number,
    etaSec: number,
    erRedFlag = false,
  ) => {
    const etaMinutes = Math.max(1, Math.ceil(etaSec / 60));
    setLiveCoords({ lat, lng });

    if (!activeTrip?.id) {
      setLastSyncedAt(new Date().toISOString());
      if (erRedFlag) {
        setErRedFlagSentAt(new Date().toISOString());
        Alert.alert(
          'ER Red-Flag Simulated',
          `Demo Alert: Trauma Bay notified (ETA ${etaMinutes} min). Dispatch an active DB trip to persist in PostgreSQL.`,
        );
      }
      return;
    }

    try {
      if (erRedFlag) {
        setSendingRedFlag(true);
      } else {
        setSyncingGps(true);
      }
      const res = await mobileApiClient.ambulance.updateLocation(activeTrip.id, {
        currentLat: lat,
        currentLng: lng,
        speedKmh: speed,
        etaMinutes,
        erRedFlag,
      });
      const updated = res?.data as ActiveTripRecord | undefined;
      if (updated) {
        setActiveTrip((prev) => (prev ? { ...prev, ...updated } : updated));
        setLastSyncedAt(updated.lastLocationAt || new Date().toISOString());
        if (updated.erRedFlagSentAt || erRedFlag) {
          setErRedFlagSentAt(updated.erRedFlagSentAt || new Date().toISOString());
        }
      } else {
        setLastSyncedAt(new Date().toISOString());
      }
      setIsLiveSynced(true);
      if (erRedFlag) {
        Alert.alert(
          'ER Red-Flag Transmitted',
          `Live trauma alert and GPS telemetry (${lat.toFixed(4)}, ${lng.toFixed(4)} • ETA ${etaMinutes} min) persisted and broadcast to ER Triage.`,
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Telemetry Sync Warning',
        err?.message || 'Unable to sync GPS to backend right now; local tracker updated.',
      );
    } finally {
      setSyncingGps(false);
      setSendingRedFlag(false);
    }
  };

  const advanceStep = async () => {
    if (simulationStep < totalSteps) {
      const nextStep = simulationStep + 1;
      const nextWaypoint = INITIAL_WAYPOINTS[nextStep];
      const nextEtaSeconds = Math.max(30, secondsRemaining - 90);
      setSimulationStep(nextStep);
      setSecondsRemaining(nextEtaSeconds);
      await persistGpsUpdate(nextWaypoint.lat, nextWaypoint.lng, currentSpeed, nextEtaSeconds, false);
    } else {
      const dest = INITIAL_WAYPOINTS[totalSteps];
      await persistGpsUpdate(dest.lat, dest.lng, 0, 60, false);
      Alert.alert('Arrived at Destination', 'Ambulance has reached Uyirinai Hospital Emergency Trauma Bay.');
    }
  };

  const resetSimulation = async () => {
    const startWp = INITIAL_WAYPOINTS[0];
    setSimulationStep(0);
    setSecondsRemaining(450);
    setCurrentSpeed(55);
    await persistGpsUpdate(startWp.lat, startWp.lng, 55, 450, false);
  };

  const handleSendErRedFlag = async () => {
    const wp = INITIAL_WAYPOINTS[simulationStep];
    await persistGpsUpdate(
      liveCoords.lat || wp.lat,
      liveCoords.lng || wp.lng,
      currentSpeed,
      secondsRemaining,
      true,
    );
  };

  const onRefresh = () => {
    setRefreshing(true);
    void loadActiveTrip();
  };

  const progressRatio = simulationStep / totalSteps;
  const distanceRemainingKm = ((1 - progressRatio) * 4.2).toFixed(1);

  const formatMinSec = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatTimeLabel = (iso?: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return null;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const vehicleCode = activeTrip?.ambulance?.vehicleNumber || 'TN-58-AL-1081';
  const vehicleModel = activeTrip?.ambulance?.model || 'Cardiac ALS ICU';
  const driverName = activeTrip?.driver?.employee?.user
    ? `${activeTrip.driver.employee.user.firstName || ''} ${activeTrip.driver.employee.user.lastName || ''}`.trim()
    : 'Velu Pandian';

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1565C0']} />}
    >
      {/* Sync Mode Banner */}
      <View style={[styles.syncBanner, isLiveSynced ? styles.syncBannerLive : styles.syncBannerFallback]}>
        <Radio size={14} color={isLiveSynced ? '#065F46' : '#92400E'} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.syncBannerTitle, isLiveSynced ? { color: '#065F46' } : { color: '#92400E' }]}>
            {isLiveSynced && activeTrip
              ? `LIVE DB + SOCKET SYNC • ${activeTrip.tripCode}`
              : 'SIMULATION FALLBACK (NO ACTIVE DB TRIP)'}
          </Text>
          {lastSyncedAt ? (
            <Text style={styles.syncBannerSub}>Last GPS broadcast: {formatTimeLabel(lastSyncedAt)}</Text>
          ) : null}
        </View>
        <TouchableOpacity onPress={() => void loadActiveTrip()} style={styles.refreshBtn}>
          {loadingTrip ? (
            <ActivityIndicator size="small" color="#1565C0" />
          ) : (
            <RefreshCw size={14} color="#1565C0" />
          )}
        </TouchableOpacity>
      </View>

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View style={styles.iconBox}>
            <Navigation size={22} color="#1565C0" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Live Vehicle Route Tracker</Text>
            <Text style={styles.subtitle}>GPS Telemetry & Hospital Emergency Navigation</Text>
          </View>
          <TouchableOpacity
            style={[styles.sirenToggleBtn, sirenActive ? styles.sirenActive : styles.sirenInactive]}
            onPress={() => setSirenActive(!sirenActive)}
          >
            <Siren size={14} color={sirenActive ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.sirenToggleText, sirenActive ? { color: '#FFFFFF' } : { color: '#64748B' }]}>
              {sirenActive ? 'SIREN ON' : 'SIREN OFF'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Live Telemetry KPI Cards */}
        <View style={styles.telemetryGrid}>
          <View style={styles.telemetryKpi}>
            <Clock size={16} color="#1565C0" />
            <Text style={styles.kpiValue}>{formatMinSec(secondsRemaining)}</Text>
            <Text style={styles.kpiLabel}>ETA COUNTDOWN</Text>
          </View>

          <View style={styles.telemetryKpi}>
            <MapPin size={16} color="#DC2626" />
            <Text style={styles.kpiValue}>{distanceRemainingKm} km</Text>
            <Text style={styles.kpiLabel}>DIST TO HOSPITAL</Text>
          </View>

          <View style={styles.telemetryKpi}>
            <Gauge size={16} color="#1565C0" />
            <Text style={styles.kpiValue}>{currentSpeed} km/h</Text>
            <Text style={styles.kpiLabel}>CURRENT SPEED</Text>
          </View>
        </View>
      </View>

      {/* Live Visual Route Canvas Simulation */}
      <View style={styles.mapCanvasCard}>
        <View style={styles.mapCanvasHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Radio size={16} color="#1565C0" />
            <Text style={styles.gpsCoordText}>
              GPS: {liveCoords.lat.toFixed(4)}° N, {liveCoords.lng.toFixed(4)}° E • Alt 138m
            </Text>
          </View>
          <View style={styles.greenCorridorPill}>
            <ShieldCheck size={12} color="#1565C0" />
            <Text style={styles.greenCorridorText}>Smart Corridor Active</Text>
          </View>
        </View>

        {/* Schematic Route Track Visualizer */}
        <View style={styles.routeDiagram}>
          {INITIAL_WAYPOINTS.map((wp, idx) => {
            const isCompleted = idx <= simulationStep;
            const isVehicleHere = idx === simulationStep;

            return (
              <View key={wp.name} style={styles.waypointRow}>
                <View style={styles.nodeColumn}>
                  <View style={[styles.nodeDot, isCompleted && styles.nodeDotCompleted, isVehicleHere && styles.nodeDotActive]}>
                    {isVehicleHere ? (
                      <Ambulance size={14} color="#FFFFFF" />
                    ) : isCompleted ? (
                      <CheckCircle2 size={12} color="#FFFFFF" />
                    ) : (
                      <View style={styles.innerDot} />
                    )}
                  </View>
                  {idx < INITIAL_WAYPOINTS.length - 1 && (
                    <View style={[styles.connectingLine, idx < simulationStep && styles.connectingLineCompleted]} />
                  )}
                </View>

                <View style={[styles.waypointContent, isVehicleHere && styles.waypointContentActive]}>
                  <View style={styles.waypointHeader}>
                    <Text style={[styles.waypointName, isVehicleHere && styles.waypointNameActive]}>{wp.name}</Text>
                    {isVehicleHere && (
                      <View style={styles.currentVehicleTag}>
                        <Text style={styles.currentVehicleTagText}>CURRENT AMBULANCE LOCATION</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.waypointCoords}>
                    Lat: {wp.lat.toFixed(4)} • Lng: {wp.lng.toFixed(4)}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Vehicle Telemetry Details */}
        <View style={styles.vehicleDetailsStrip}>
          <View style={styles.vehicleCol}>
            <Text style={styles.vehicleDetailLabel}>Vehicle Code</Text>
            <Text style={styles.vehicleDetailVal}>{vehicleCode}</Text>
          </View>
          <View style={styles.vehicleCol}>
            <Text style={styles.vehicleDetailLabel}>Vehicle Type</Text>
            <Text style={styles.vehicleDetailVal}>{vehicleModel}</Text>
          </View>
          <View style={styles.vehicleCol}>
            <Text style={styles.vehicleDetailLabel}>Assigned Driver</Text>
            <Text style={styles.vehicleDetailVal}>{driverName}</Text>
          </View>
        </View>

        {/* Simulation Controls */}
        <View style={styles.simulationControlRow}>
          <TouchableOpacity
            style={styles.simControlBtn}
            onPress={() => setIsPlaying(!isPlaying)}
          >
            {isPlaying ? <Pause size={14} color="#183153" /> : <Play size={14} color="#183153" />}
            <Text style={styles.simControlBtnText}>{isPlaying ? 'Pause' : 'Play'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.simControlBtn, styles.advanceBtn]}
            onPress={() => void advanceStep()}
            disabled={syncingGps}
          >
            {syncingGps ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Navigation size={14} color="#FFFFFF" />
            )}
            <Text style={[styles.simControlBtnText, { color: '#FFFFFF' }]}>
              {syncingGps ? 'Syncing GPS...' : 'Advance GPS Step'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.simControlBtn}
            onPress={() => void resetSimulation()}
            disabled={syncingGps}
          >
            <RotateCcw size={14} color="#64748B" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ER Red-Flag & Pre-Hospital Vitals Card */}
      <View style={styles.bottomCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <AlertTriangle size={18} color="#DC2626" />
          <Text style={styles.bottomCardTitle}>Incoming Trauma Protocol</Text>
        </View>
        <Text style={styles.bottomCardSub}>
          Broadcast an immediate ER Red-Flag handshake with your live GPS coordinates & ETA, or open the Paramedic Vitals Logger.
        </Text>

        {erRedFlagSentAt ? (
          <View style={styles.redFlagConfirmedBox}>
            <CheckCircle2 size={16} color="#059669" />
            <Text style={styles.redFlagConfirmedText}>
              ER Red-Flag Active • Sent at {formatTimeLabel(erRedFlagSentAt)}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.erRedFlagBtn}
          onPress={() => void handleSendErRedFlag()}
          disabled={sendingRedFlag}
        >
          {sendingRedFlag ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Zap size={16} color="#FFFFFF" />
          )}
          <Text style={styles.erRedFlagBtnText}>
            {sendingRedFlag ? 'Broadcasting Red-Flag...' : '1-Tap Broadcast ER Red-Flag + GPS'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.goToTransitBtn}
          onPress={() => router.push('/(ambulance)/transit')}
        >
          <HeartPulse size={16} color="#1565C0" />
          <Text style={styles.goToTransitBtnText}>Open Pre-Hospital Vitals & Handshake</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', padding: 16 },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  syncBannerLive: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  syncBannerFallback: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  syncBannerTitle: { fontSize: 11, fontWeight: '800' },
  syncBannerSub: { fontSize: 10, color: '#475569', marginTop: 1 },
  refreshBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  header: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, marginBottom: 14 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  iconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#E8F1FC', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: '#183153' },
  subtitle: { fontSize: 11, color: '#64748B' },
  sirenToggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  sirenActive: { backgroundColor: '#DC2626' },
  sirenInactive: { backgroundColor: '#F1F5F9' },
  sirenToggleText: { fontSize: 10, fontWeight: '800' },
  telemetryGrid: { flexDirection: 'row', gap: 10 },
  telemetryKpi: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 10, alignItems: 'center' },
  kpiValue: { fontSize: 17, fontWeight: '900', color: '#183153', marginTop: 4 },
  kpiLabel: { fontSize: 8, fontWeight: '800', color: '#64748B', marginTop: 2 },
  mapCanvasCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, marginBottom: 14 },
  mapCanvasHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 10, marginBottom: 14, flexWrap: 'wrap', gap: 6 },
  gpsCoordText: { fontSize: 11, fontWeight: '700', color: '#183153', fontFamily: 'monospace' },
  greenCorridorPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E0F2F1', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  greenCorridorText: { fontSize: 10, color: '#183153', fontWeight: '700' },
  routeDiagram: { marginVertical: 8 },
  waypointRow: { flexDirection: 'row', gap: 12 },
  nodeColumn: { alignItems: 'center', width: 26 },
  nodeDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  nodeDotCompleted: { backgroundColor: '#1565C0' },
  nodeDotActive: { backgroundColor: '#DC2626', borderWidth: 3, borderColor: '#BFDBFE' },
  innerDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#94A3B8' },
  connectingLine: { width: 3, height: 38, backgroundColor: '#E2E8F0', marginVertical: 2 },
  connectingLineCompleted: { backgroundColor: '#1565C0' },
  waypointContent: { flex: 1, paddingBottom: 20 },
  waypointContentActive: { backgroundColor: '#FEE2E2', padding: 8, borderRadius: 8, marginBottom: 12 },
  waypointHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  waypointName: { fontSize: 13, fontWeight: '700', color: '#475569' },
  waypointNameActive: { color: '#DC2626', fontWeight: '800' },
  waypointCoords: { fontSize: 10, color: '#94A3B8', marginTop: 2, fontFamily: 'monospace' },
  currentVehicleTag: { backgroundColor: '#DC2626', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  currentVehicleTagText: { fontSize: 8, fontWeight: '900', color: '#FFFFFF' },
  vehicleDetailsStrip: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, marginTop: 4 },
  vehicleCol: { flex: 1 },
  vehicleDetailLabel: { fontSize: 9, color: '#64748B', fontWeight: '700', textTransform: 'uppercase' },
  vehicleDetailVal: { fontSize: 12, fontWeight: '800', color: '#183153', marginTop: 2 },
  simulationControlRow: { flexDirection: 'row', gap: 10, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  simControlBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#F1F5F9', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  advanceBtn: { flex: 1, backgroundColor: '#1565C0', borderColor: '#1565C0' },
  simControlBtnText: { fontSize: 12, fontWeight: '700', color: '#183153' },
  bottomCard: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, marginBottom: 24 },
  bottomCardTitle: { fontSize: 14, fontWeight: '800', color: '#DC2626' },
  bottomCardSub: { fontSize: 11, color: '#64748B', lineHeight: 16, marginBottom: 12 },
  redFlagConfirmedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  redFlagConfirmedText: { fontSize: 11, fontWeight: '700', color: '#065F46' },
  erRedFlagBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 10,
  },
  erRedFlagBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  goToTransitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8F1FC',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 12,
    borderRadius: 10,
  },
  goToTransitBtnText: { color: '#1565C0', fontSize: 13, fontWeight: '800' },
});
