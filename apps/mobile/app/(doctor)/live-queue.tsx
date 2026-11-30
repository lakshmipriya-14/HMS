import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DoorOpen,
  FileText,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { mobileApiClient } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

type QueueFilter = 'WAITING' | 'IN_PROGRESS' | 'SCHEDULED' | 'ALL';
type PriorityFilter = 'ALL' | 'STAT_EMERGENCY' | 'URGENT' | 'ROUTINE';

const QUEUE_FILTER_OPTIONS: { key: QueueFilter; label: string }[] = [
  { key: 'WAITING', label: 'Waiting Queue' },
  { key: 'IN_PROGRESS', label: 'In Consultation' },
  { key: 'SCHEDULED', label: 'Scheduled / Confirmed' },
  { key: 'ALL', label: 'All Today' },
];

const PRIORITY_OPTIONS: { key: PriorityFilter; label: string }[] = [
  { key: 'ALL', label: 'All Priorities' },
  { key: 'STAT_EMERGENCY', label: 'Emergency' },
  { key: 'URGENT', label: 'Urgent' },
  { key: 'ROUTINE', label: 'Routine' },
];

function getAgeLabel(dob?: string | null): string {
  if (!dob) return 'Adult';
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return 'Adult';
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) age--;
  return `${Math.max(0, age)} yrs`;
}

function getStatusPill(status: string) {
  switch (status) {
    case 'CHECKED_IN':
      return { bg: '#E8F1FC', text: '#1565C0', label: 'Checked-in' };
    case 'WAITING':
      return { bg: '#FEF3C7', text: '#B45309', label: 'Waiting' };
    case 'IN_PROGRESS':
      return { bg: '#DBEAFE', text: '#1D4ED8', label: 'In Consultation' };
    case 'CONFIRMED':
      return { bg: '#E0F2F1', text: '#00695C', label: 'Confirmed' };
    case 'COMPLETED':
      return { bg: '#DCFCE7', text: '#15803D', label: 'Completed' };
    case 'CANCELLED':
    case 'NO_SHOW':
      return { bg: '#FEE2E2', text: '#B91C1C', label: 'Cancelled' };
    default:
      return { bg: '#F1F5F9', text: '#475569', label: 'Scheduled' };
  }
}

export default function DoctorLiveQueueScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('WAITING');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!user?.doctorProfileId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setErrorMsg('');
      try {
        const res = await mobileApiClient.doctor.getQueue(user.doctorProfileId);
        setQueue(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load live queue.');
        }
      } finally {
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.doctorProfileId]
  );

  useFocusEffect(
    useCallback(() => {
      void loadQueue(false);
      const timer = setInterval(() => {
        void loadQueue(true);
      }, 15_000);
      return () => clearInterval(timer);
    }, [loadQueue])
  );

  const summaryCounts = useMemo(() => {
    return {
      waiting: queue.filter((a) => a.status === 'CHECKED_IN' || a.status === 'WAITING').length,
      inConsultation: queue.filter((a) => a.status === 'IN_PROGRESS').length,
      upcoming: queue.filter((a) => a.status === 'SCHEDULED' || a.status === 'CONFIRMED').length,
      completed: queue.filter((a) => a.status === 'COMPLETED').length,
    };
  }, [queue]);

  const filteredQueue = useMemo(() => {
    let list = [...queue];

    if (queueFilter === 'WAITING') {
      list = list.filter((a) => a.status === 'CHECKED_IN' || a.status === 'WAITING');
    } else if (queueFilter === 'IN_PROGRESS') {
      list = list.filter((a) => a.status === 'IN_PROGRESS');
    } else if (queueFilter === 'SCHEDULED') {
      list = list.filter((a) => a.status === 'SCHEDULED' || a.status === 'CONFIRMED');
    }

    if (priorityFilter !== 'ALL') {
      list = list.filter((a) => (a.priority || 'ROUTINE') === priorityFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((a) => {
        const name = `${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.toLowerCase();
        const uhid = String(a.patient?.uhid || '').toLowerCase();
        const phone = String(a.patient?.phone || '').toLowerCase();
        const token = String(a.tokenNumber || '');
        return name.includes(q) || uhid.includes(q) || phone.includes(q) || token.includes(q);
      });
    }

    const priorityRank = (p?: string) => (p === 'STAT_EMERGENCY' ? 0 : p === 'URGENT' ? 1 : 2);
    return list.sort((a, b) => {
      const pr = priorityRank(a.priority) - priorityRank(b.priority);
      if (pr !== 0) return pr;
      return (a.tokenNumber ?? 999) - (b.tokenNumber ?? 999);
    });
  }, [queue, queueFilter, priorityFilter, searchQuery]);

  const notifyError = (title: string, msg: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(`${title}: ${msg}`);
    else Alert.alert(title, msg);
  };

  const handleMarkWaiting = async (aptId: string) => {
    if (busyId) return;
    setBusyId(aptId);
    try {
      await mobileApiClient.doctor.updateAppointmentStatus(aptId, 'WAITING');
      await loadQueue(true);
    } catch (err) {
      notifyError('Queue Update Failed', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCallConsultation = async (apt: any) => {
    if (busyId) return;
    setBusyId(apt.id);
    const patientName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim();
    try {
      if (['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'WAITING'].includes(apt.status)) {
        await mobileApiClient.doctor.startConsultation(apt.id);
      }
      await loadQueue(true);
      router.push({
        pathname: '/(doctor)/consultations',
        params: {
          appointmentId: apt.id,
          patientId: apt.patientId,
          patientName,
          uhid: apt.patient?.uhid,
          tokenNumber: String(apt.tokenNumber ?? ''),
          reason: apt.cleanReasonForVisit || apt.reasonForVisit || '',
        },
      } as any);
    } catch (err) {
      notifyError('Unable to Start', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.contentWrapper}>
        {/* Top Live Status Banner */}
        <View style={styles.topPanel}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryTile}>
              <Text style={[styles.summaryNum, { color: '#B45309' }]}>{summaryCounts.waiting}</Text>
              <Text style={styles.summaryLbl}>Waiting</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={[styles.summaryNum, { color: UyirinaiTheme.colors.primary }]}>
                {summaryCounts.inConsultation}
              </Text>
              <Text style={styles.summaryLbl}>In Consult</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={[styles.summaryNum, { color: UyirinaiTheme.colors.secondary }]}>
                {summaryCounts.upcoming}
              </Text>
              <Text style={styles.summaryLbl}>Scheduled</Text>
            </View>
            <View style={styles.summaryTile}>
              <Text style={[styles.summaryNum, { color: '#16A34A' }]}>{summaryCounts.completed}</Text>
              <Text style={styles.summaryLbl}>Done</Text>
            </View>
          </View>

          <View style={styles.searchRow}>
            <View style={styles.searchBar}>
              <Search size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search waiting patient by Name, ID, Phone, or Token..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <X size={15} color="#94A3B8" />
                </Pressable>
              )}
            </View>

            <Pressable
              style={styles.appointmentsBtn}
              onPress={() => router.push('/(doctor)/appointments')}
            >
              <Calendar size={14} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.appointmentsBtnText}>All Appointments</Text>
            </Pressable>
          </View>

          <View style={styles.chipRow}>
            {QUEUE_FILTER_OPTIONS.map((opt) => {
              const active = queueFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setQueueFilter(opt.key)}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.chipRow}>
            {PRIORITY_OPTIONS.map((opt) => {
              const active = priorityFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.priorityChip, active && styles.priorityChipActive]}
                  onPress={() => setPriorityFilter(opt.key)}
                >
                  <Text style={[styles.priorityChipText, active && styles.priorityChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.liveSubbar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.liveDot} />
            <Text style={styles.liveSubtext}>
              Auto-syncing every 15s · {filteredQueue.length} patient{filteredQueue.length === 1 ? '' : 's'}
            </Text>
          </View>
          <Pressable
            style={styles.refreshBtn}
            onPress={() => {
              setRefreshing(true);
              void loadQueue(true);
            }}
          >
            <RefreshCw size={12} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadQueue(true);
              }}
              colors={[UyirinaiTheme.colors.primary]}
            />
          }
        >
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
              <Text style={styles.loadingText}>Loading live OPD queue...</Text>
            </View>
          ) : errorMsg ? (
            <View style={styles.centerBox}>
              <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
              <Text style={styles.errorText}>{errorMsg}</Text>
              <Pressable style={styles.retryBtn} onPress={() => void loadQueue(false)}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredQueue.length === 0 ? (
            <View style={styles.centerBox}>
              <CheckCircle2 size={38} color="#10B981" />
              <Text style={styles.emptyTitle}>Queue Is Clear</Text>
              <Text style={styles.emptySubtitle}>
                No patients match this queue filter right now.
              </Text>
            </View>
          ) : (
            filteredQueue.map((apt) => {
              const pill = getStatusPill(apt.status);
              const patientName =
                `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim() || 'Patient';
              const isWalkIn = apt.source === 'RECEPTION_WALK_IN';
              const isInProgress = apt.status === 'IN_PROGRESS';
              const isCancelled = apt.status === 'CANCELLED' || apt.status === 'NO_SHOW';
              const canMarkWaiting = apt.status === 'SCHEDULED' || apt.status === 'CONFIRMED' || apt.status === 'CHECKED_IN';
              const room = apt.consultationRoom || apt.doctor?.consultationRoom || 'Not assigned';

              return (
                <View key={apt.id} style={[styles.queueCard, isInProgress && styles.queueCardServing]}>
                  <View style={styles.cardTop}>
                    <View style={[styles.tokenBox, isInProgress && styles.tokenBoxServing]}>
                      <Text style={[styles.tokenTag, isInProgress && { color: '#FFFFFF' }]}>TOKEN</Text>
                      <Text style={[styles.tokenValue, isInProgress && { color: '#FFFFFF' }]}>
                        #{apt.tokenNumber ?? '1'}
                      </Text>
                    </View>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.patientName} numberOfLines={1}>
                          {patientName}
                        </Text>
                        <View style={[styles.sourcePill, isWalkIn ? styles.walkInPill : styles.onlinePill]}>
                          <Text style={[styles.sourceText, isWalkIn ? { color: '#B45309' } : { color: '#00695C' }]}>
                            {isWalkIn ? 'Walk-in' : 'Online'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.patientMeta} numberOfLines={1}>
                        UHID: {apt.patient?.uhid || 'N/A'} · {apt.patient?.gender || 'N/A'} ·{' '}
                        {getAgeLabel(apt.patient?.dateOfBirth)}
                        {apt.patient?.phone ? ` · ${apt.patient.phone}` : ''}
                      </Text>
                      <View style={styles.metaChips}>
                        <View style={styles.metaChip}>
                          <Clock size={11} color="#64748B" />
                          <Text style={styles.metaChipText}>{apt.appointmentTime || '10:00'} IST</Text>
                        </View>
                        <View style={styles.metaChip}>
                          <Building2 size={11} color="#64748B" />
                          <Text style={styles.metaChipText}>{apt.branch?.name || 'Branch'}</Text>
                        </View>
                        <View style={styles.metaChip}>
                          <DoorOpen size={11} color="#64748B" />
                          <Text style={styles.metaChipText}>Room: {room}</Text>
                        </View>
                      </View>
                    </View>

                    <View style={[styles.statusBadge, { backgroundColor: pill.bg }]}>
                      <Text style={[styles.statusText, { color: pill.text }]}>{pill.label}</Text>
                    </View>
                  </View>

                  {apt.patient?.allergies?.length > 0 && (
                    <Text style={styles.allergyAlert}>
                      Allergies: {apt.patient.allergies.join(', ')}
                    </Text>
                  )}

                  {(apt.cleanReasonForVisit || apt.reasonForVisit) && (
                    <Text style={styles.reasonBox}>
                      Chief Complaint: {apt.cleanReasonForVisit || apt.reasonForVisit}
                    </Text>
                  )}

                  <View style={styles.cardFooter}>
                    <Pressable
                      style={styles.historyBtn}
                      onPress={() =>
                        router.push({
                          pathname: '/(doctor)/patient-history',
                          params: { id: apt.patientId },
                        } as any)
                      }
                    >
                      <FileText size={13} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.historyBtnText}>EHR History</Text>
                    </Pressable>

                    <View style={styles.footerActions}>
                      {canMarkWaiting && (
                        <Pressable
                          style={styles.waitBtn}
                          disabled={busyId === apt.id}
                          onPress={() => void handleMarkWaiting(apt.id)}
                        >
                          <Text style={styles.waitBtnText}>Mark Waiting</Text>
                        </Pressable>
                      )}
                      {!isCancelled && apt.status !== 'COMPLETED' && (
                        <Pressable
                          style={styles.callBtn}
                          disabled={busyId === apt.id}
                          onPress={() => void handleCallConsultation(apt)}
                        >
                          <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
                          <Text style={styles.callBtnText}>
                            {isInProgress ? 'Resume Consult' : 'Start Consult'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  contentWrapper: { flex: 1, width: '100%', maxWidth: 920, alignSelf: 'center' },
  topPanel: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  summaryRow: { flexDirection: 'row', gap: 8 },
  summaryTile: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryNum: { fontSize: 18, fontWeight: '900' },
  summaryLbl: { fontSize: 10.5, fontWeight: '700', color: '#64748B', marginTop: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 12.5, color: UyirinaiTheme.colors.textPrimary },
  appointmentsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F1FC',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    height: 38,
    borderRadius: 10,
  },
  appointmentsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
  },
  filterChipActive: { backgroundColor: UyirinaiTheme.colors.primary },
  filterChipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF' },
  priorityChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  priorityChipActive: {
    backgroundColor: UyirinaiTheme.colors.secondary,
    borderColor: UyirinaiTheme.colors.secondary,
  },
  priorityChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  priorityChipTextActive: { color: '#FFFFFF' },
  liveSubbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#16A34A' },
  liveSubtext: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refreshBtnText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  listContent: { padding: 14, gap: 12, paddingBottom: 32 },
  queueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  queueCardServing: {
    borderColor: UyirinaiTheme.colors.primary,
    backgroundColor: '#FAFCFF',
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tokenBox: {
    backgroundColor: '#E8F1FC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  tokenBoxServing: {
    backgroundColor: UyirinaiTheme.colors.primary,
    borderColor: UyirinaiTheme.colors.primary,
  },
  tokenTag: { fontSize: 8, fontWeight: '800', color: UyirinaiTheme.colors.primary },
  tokenValue: { fontSize: 15, fontWeight: '900', color: UyirinaiTheme.colors.primary },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  patientName: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary, flexShrink: 1 },
  sourcePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  onlinePill: { backgroundColor: '#E0F2F1' },
  walkInPill: { backgroundColor: '#FEF3C7' },
  sourceText: { fontSize: 10, fontWeight: '700' },
  patientMeta: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  metaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  metaChipText: { fontSize: 10.5, fontWeight: '600', color: '#475569' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  allergyAlert: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#DC2626',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  reasonBox: {
    fontSize: 12,
    color: UyirinaiTheme.colors.textPrimary,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
  },
  footerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  historyBtnText: { fontSize: 11.5, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  waitBtn: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  waitBtnText: { fontSize: 11.5, fontWeight: '700', color: '#B45309' },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  callBtnText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  centerBox: { padding: 36, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  errorText: { fontSize: 13, color: UyirinaiTheme.colors.error, textAlign: 'center' },
  retryBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  emptySubtitle: { fontSize: 12, color: '#64748B', textAlign: 'center' },
});
