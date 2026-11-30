import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  DoorOpen,
  FileText,
  Phone,
  Play,
  RefreshCw,
  Search,
  Users,
  X,
  XCircle,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { mobileApiClient } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

type PeriodFilter = 'TODAY' | 'UPCOMING' | 'PREVIOUS' | 'ALL';
type StatusFilter =
  | 'ALL'
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'WAITING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

const STATUS_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'CHECKED_IN', label: 'Checked-in' },
  { key: 'WAITING', label: 'Waiting' },
  { key: 'IN_PROGRESS', label: 'In Consultation' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

const PERIOD_OPTIONS: { key: PeriodFilter; label: string }[] = [
  { key: 'TODAY', label: 'Today' },
  { key: 'UPCOMING', label: 'Upcoming' },
  { key: 'PREVIOUS', label: 'Previous' },
  { key: 'ALL', label: 'All' },
];

function getIstToday(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
  }).format(new Date());
}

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

function statusBadgeStyle(status: string) {
  switch (status) {
    case 'CONFIRMED':
      return { bg: '#E0F2F1', text: '#00695C', label: 'Confirmed' };
    case 'CHECKED_IN':
      return { bg: '#E8F1FC', text: '#1565C0', label: 'Checked-in' };
    case 'WAITING':
      return { bg: '#FEF3C7', text: '#B45309', label: 'Waiting' };
    case 'IN_PROGRESS':
      return { bg: '#DBEAFE', text: '#1D4ED8', label: 'In Consultation' };
    case 'COMPLETED':
      return { bg: '#DCFCE7', text: '#15803D', label: 'Completed' };
    case 'CANCELLED':
    case 'NO_SHOW':
      return { bg: '#FEE2E2', text: '#B91C1C', label: status === 'NO_SHOW' ? 'No Show' : 'Cancelled' };
    case 'SCHEDULED':
    default:
      return { bg: '#F1F5F9', text: '#475569', label: 'Scheduled' };
  }
}

function priorityStyle(priority?: string) {
  switch (priority) {
    case 'STAT_EMERGENCY':
      return { bg: '#FEE2E2', text: '#DC2626', label: 'STAT Emergency' };
    case 'URGENT':
      return { bg: '#FEF3C7', text: '#D97706', label: 'Urgent' };
    default:
      return { bg: '#F1F5F9', text: '#475569', label: 'Routine' };
  }
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(baseIso) ? new Date(`${baseIso}T00:00:00Z`) : new Date();
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export default function DoctorAppointmentsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    period?: PeriodFilter;
    status?: StatusFilter;
  }>();
  const { user } = useAuth();

  const [period, setPeriod] = useState<PeriodFilter>(
    params.period ||
      (params.tab === 'UPCOMING' ? 'UPCOMING' : params.tab === 'TODAY' ? 'TODAY' : 'TODAY')
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    params.status ||
      (params.tab === 'WAITING'
        ? 'WAITING'
        : params.tab === 'COMPLETED'
        ? 'COMPLETED'
        : params.tab === 'CANCELLED'
        ? 'CANCELLED'
        : 'ALL')
  );
  const [selectedDate, setSelectedDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [selectedApt, setSelectedApt] = useState<any | null>(null);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [draftDate, setDraftDate] = useState('');

  useEffect(() => {
    if (params.period) {
      setPeriod(params.period);
    } else if (params.tab === 'TODAY') {
      setPeriod('TODAY');
      setStatusFilter('ALL');
    } else if (params.tab === 'UPCOMING') {
      setPeriod('UPCOMING');
      setStatusFilter('ALL');
    } else if (params.tab === 'WAITING') {
      setPeriod('TODAY');
      setStatusFilter('WAITING');
    } else if (params.tab === 'COMPLETED') {
      setPeriod('ALL');
      setStatusFilter('COMPLETED');
    } else if (params.tab === 'CANCELLED') {
      setPeriod('ALL');
      setStatusFilter('CANCELLED');
    }
    if (params.status) {
      setStatusFilter(params.status);
    }
  }, [params.tab, params.period, params.status]);

  const fetchAppointments = useCallback(
    async (silent = false) => {
      if (!user?.doctorProfileId) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setErrorMsg('');
      try {
        const res = await mobileApiClient.doctor.getAllAppointments({
          doctorId: user.doctorProfileId,
          ...(selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ? { date: selectedDate } : {}),
        });
        setAppointments(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load appointments.');
        }
      } finally {
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.doctorProfileId, selectedDate]
  );

  useFocusEffect(
    useCallback(() => {
      void fetchAppointments(false);
    }, [fetchAppointments])
  );

  const todayDay = getIstToday();

  const filteredList = useMemo(() => {
    let list = [...appointments];

    if (selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      list = list.filter((apt) => String(apt.appointmentDate || '').slice(0, 10) === selectedDate);
    } else {
      if (period === 'TODAY') {
        list = list.filter((apt) => String(apt.appointmentDate || '').slice(0, 10) === todayDay);
      } else if (period === 'UPCOMING') {
        list = list.filter((apt) => String(apt.appointmentDate || '').slice(0, 10) > todayDay);
      } else if (period === 'PREVIOUS') {
        list = list.filter((apt) => String(apt.appointmentDate || '').slice(0, 10) < todayDay);
      }
    }

    if (statusFilter !== 'ALL') {
      list = list.filter((apt) => apt.status === statusFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((apt) => {
        const fullName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.toLowerCase();
        const uhid = String(apt.patient?.uhid || '').toLowerCase();
        const patientId = String(apt.patient?.id || apt.patientId || '').toLowerCase();
        const aptNum = String(apt.appointmentNumber || '').toLowerCase();
        const phone = String(apt.patient?.phone || '').toLowerCase();
        const token = String(apt.tokenNumber || '');
        return (
          fullName.includes(q) ||
          uhid.includes(q) ||
          patientId.includes(q) ||
          aptNum.includes(q) ||
          phone.includes(q) ||
          token.includes(q)
        );
      });
    }

    return list.sort((a, b) => {
      const dateA = String(a.appointmentDate || '').slice(0, 10);
      const dateB = String(b.appointmentDate || '').slice(0, 10);
      if (dateA !== dateB) {
        return period === 'UPCOMING' ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
      }
      return (a.tokenNumber ?? 999) - (b.tokenNumber ?? 999);
    });
  }, [appointments, selectedDate, period, statusFilter, searchQuery, todayDay]);

  const handleStatusChange = async (aptId: string, nextStatus: string) => {
    if (updatingId) return;
    setUpdatingId(aptId);
    try {
      await mobileApiClient.doctor.updateAppointmentStatus(aptId, nextStatus);
      await fetchAppointments(true);
      if (selectedApt?.id === aptId) {
        setSelectedApt((prev: any) => (prev ? { ...prev, status: nextStatus } : null));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update status.';
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
      else Alert.alert('Status Update Failed', msg);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStartConsultation = async (apt: any) => {
    setSelectedApt(null);
    const patientName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim();
    if (['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'WAITING'].includes(apt.status)) {
      try {
        await mobileApiClient.doctor.startConsultation(apt.id);
      } catch {
        // Proceed to screen even if appointment is past/completed or already in progress
      }
    }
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
  };

  const handleViewPatientHistory = (patientId: string) => {
    setSelectedApt(null);
    router.push({
      pathname: '/(doctor)/patient-history',
      params: { id: patientId },
    } as any);
  };

  const openDateModal = () => {
    setDraftDate(selectedDate || todayDay);
    setDateModalOpen(true);
  };

  const applyDraftDate = () => {
    if (draftDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(draftDate.trim())) {
      Alert.alert('Invalid Date', 'Please enter a valid date in YYYY-MM-DD format.');
      return;
    }
    setSelectedDate(draftDate.trim());
    setDateModalOpen(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.contentWrapper}>
        {/* Top Search & Live Queue Shortcut Row */}
        <View style={styles.controlsPanel}>
          <View style={styles.searchRow}>
            <View style={styles.searchBar}>
              <Search size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by Name, Patient ID / UHID, or Phone..."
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
              style={styles.liveQueueShortcut}
              onPress={() => router.push('/(doctor)/live-queue')}
              accessibilityRole="button"
            >
              <Users size={14} color={UyirinaiTheme.colors.secondary} />
              <Text style={styles.liveQueueShortcutText}>Live Queue</Text>
            </Pressable>
          </View>

          {/* Compact Segmented Period Control + Selected Date Filter */}
          <View style={styles.periodAndDateRow}>
            <View style={styles.segmentedControl}>
              {PERIOD_OPTIONS.map((opt) => {
                const isActive = !selectedDate && period === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.segmentBtn, isActive && styles.segmentBtnActive]}
                    onPress={() => {
                      setSelectedDate('');
                      setPeriod(opt.key);
                    }}
                  >
                    <Text style={[styles.segmentText, isActive && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {Platform.OS === 'web' ? (
              <View style={styles.webDateBox}>
                <Calendar size={13} color={UyirinaiTheme.colors.primary} />
                <input
                  type="date"
                  value={selectedDate}
                  aria-label="Filter appointments by date"
                  onChange={(e) => setSelectedDate(e.target.value)}
                  style={{
                    border: 'none',
                    outline: 'none',
                    backgroundColor: 'transparent',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#183153',
                    cursor: 'pointer',
                  }}
                />
                {selectedDate ? (
                  <Pressable onPress={() => setSelectedDate('')} hitSlop={8}>
                    <X size={13} color="#64748B" />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.mobileDateActions}>
                <Pressable
                  style={[styles.dateChipBtn, !!selectedDate && styles.dateChipBtnActive]}
                  onPress={openDateModal}
                >
                  <Calendar size={13} color={selectedDate ? '#FFFFFF' : UyirinaiTheme.colors.primary} />
                  <Text style={[styles.dateChipText, selectedDate && { color: '#FFFFFF' }]}>
                    {selectedDate || 'Pick Date'}
                  </Text>
                </Pressable>
                {selectedDate ? (
                  <Pressable style={styles.clearDateBtn} onPress={() => setSelectedDate('')}>
                    <X size={13} color="#64748B" />
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>

          {/* Compact Wrapped Status Filter Chips (no vertical stretching) */}
          <View style={styles.statusFilterRow}>
            {STATUS_OPTIONS.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.statusChip, active && styles.statusChipActive]}
                  onPress={() => setStatusFilter(opt.key)}
                >
                  <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Result Summary Bar */}
        <View style={styles.summaryStrip}>
          <Text style={styles.summaryStripText}>
            Showing {filteredList.length} appointment{filteredList.length === 1 ? '' : 's'}
            {selectedDate ? ` on ${selectedDate}` : ''}
          </Text>
          <Pressable
            style={styles.refreshMiniBtn}
            onPress={() => {
              setRefreshing(true);
              void fetchAppointments(true);
            }}
          >
            <RefreshCw size={12} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.refreshMiniText}>Refresh</Text>
          </Pressable>
        </View>

        {/* Appointment List */}
        <ScrollView
          style={styles.listArea}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void fetchAppointments(true);
              }}
              colors={[UyirinaiTheme.colors.primary]}
            />
          }
        >
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
              <Text style={styles.loadingText}>Loading appointments...</Text>
            </View>
          ) : errorMsg ? (
            <View style={styles.centerBox}>
              <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
              <Text style={styles.errorText}>{errorMsg}</Text>
              <Pressable style={styles.retryBtn} onPress={() => void fetchAppointments(false)}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredList.length === 0 ? (
            <View style={styles.centerBox}>
              <CheckCircle2 size={38} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Appointments Match</Text>
              <Text style={styles.emptySubtitle}>
                Try adjusting the timeframe, selected date, status filter, or search query.
              </Text>
            </View>
          ) : (
            filteredList.map((apt) => {
              const badge = statusBadgeStyle(apt.status);
              const prio = priorityStyle(apt.priority);
              const isWalkIn = apt.source === 'RECEPTION_WALK_IN';
              const isCancelled = apt.status === 'CANCELLED' || apt.status === 'NO_SHOW';
              const isCompleted = apt.status === 'COMPLETED';
              const isInProgress = apt.status === 'IN_PROGRESS';
              const patientName =
                `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim() || 'Patient';
              const room = apt.consultationRoom || apt.doctor?.consultationRoom || 'Not assigned';
              const branchName = apt.branch?.name || 'Main Branch';
              const reasonText = apt.cleanReasonForVisit || apt.reasonForVisit || 'OPD Consultation';
              const canConfirm = apt.status === 'SCHEDULED';
              const canMarkWaiting = apt.status === 'CONFIRMED' || apt.status === 'CHECKED_IN';

              return (
                <Pressable
                  key={apt.id}
                  style={[styles.aptCard, isCancelled && styles.aptCardCancelled]}
                  onPress={() => setSelectedApt(apt)}
                >
                  {/* Top Header */}
                  <View style={styles.cardHeader}>
                    <View style={styles.tokenBadge}>
                      <Text style={styles.tokenPrefix}>TOKEN</Text>
                      <Text style={styles.tokenDigit}>#{apt.tokenNumber ?? '1'}</Text>
                    </View>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.cardPatientName} numberOfLines={1}>
                          {patientName}
                        </Text>
                        <View style={[styles.typeBadge, isWalkIn ? styles.walkInBadge : styles.onlineBadge]}>
                          <Text style={[styles.typeBadgeText, isWalkIn ? { color: '#B45309' } : { color: '#00695C' }]}>
                            {isWalkIn ? 'Walk-in' : 'Online'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.cardPatientMeta} numberOfLines={1}>
                        ID: {apt.patient?.uhid || apt.patientId?.slice(0, 8)} ·{' '}
                        {apt.patient?.gender || 'N/A'} · {getAgeLabel(apt.patient?.dateOfBirth)}
                        {apt.patient?.phone ? ` · ${apt.patient.phone}` : ''}
                      </Text>
                    </View>

                    <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusPillText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                  </View>

                  {/* Body Details */}
                  <View style={styles.cardBody}>
                    <View style={styles.metaGrid}>
                      <View style={styles.metaPill}>
                        <Clock size={12} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.metaText}>
                          {String(apt.appointmentDate || '').slice(0, 10)} · {apt.appointmentTime || '10:00'} IST
                        </Text>
                      </View>
                      <View style={[styles.metaPill, { backgroundColor: prio.bg }]}>
                        <Text style={[styles.metaText, { color: prio.text, fontWeight: '700' }]}>
                          {prio.label}
                        </Text>
                      </View>
                      <View style={styles.metaPill}>
                        <Building2 size={12} color="#64748B" />
                        <Text style={styles.metaText}>{branchName}</Text>
                      </View>
                      <View style={styles.metaPill}>
                        <DoorOpen size={12} color="#64748B" />
                        <Text style={styles.metaText}>Room: {room}</Text>
                      </View>
                    </View>

                    <Text style={styles.complaintText} numberOfLines={2}>
                      Reason: {reasonText} ({apt.type || 'OPD'})
                    </Text>

                    {/* Rescheduling Notice */}
                    {apt.reschedulingInfo && (
                      <View style={styles.rescheduleBanner}>
                        <CalendarClock size={13} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.rescheduleText}>
                          Rescheduled
                          {apt.reschedulingInfo.previousDate
                            ? ` from ${apt.reschedulingInfo.previousDate} ${apt.reschedulingInfo.previousTime || ''}`
                            : ''}
                          {apt.reschedulingInfo.rescheduledByRole
                            ? ` by ${apt.reschedulingInfo.rescheduledByRole}`
                            : ''}
                        </Text>
                      </View>
                    )}

                    {/* Cancellation Notice */}
                    {isCancelled && (
                      <View style={styles.cancelBanner}>
                        <XCircle size={13} color="#DC2626" />
                        <Text style={styles.cancelText}>
                          Cancelled
                          {apt.cancellationInfo?.reason ? `: ${apt.cancellationInfo.reason}` : ''}
                          {apt.cancellationInfo?.cancelledByRole
                            ? ` (${apt.cancellationInfo.cancelledByRole})`
                            : ''}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Footer Actions */}
                  <View style={styles.cardFooter}>
                    <Pressable
                      style={styles.historyBtn}
                      onPress={() => handleViewPatientHistory(apt.patientId)}
                    >
                      <FileText size={13} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.historyBtnText}>History</Text>
                    </Pressable>

                    <View style={styles.footerRightActions}>
                      {canConfirm && (
                        <Pressable
                          style={styles.secondaryActionBtn}
                          disabled={updatingId === apt.id}
                          onPress={() => void handleStatusChange(apt.id, 'CONFIRMED')}
                        >
                          <Text style={styles.secondaryActionText}>Confirm</Text>
                        </Pressable>
                      )}
                      {canMarkWaiting && (
                        <Pressable
                          style={styles.secondaryActionBtn}
                          disabled={updatingId === apt.id}
                          onPress={() => void handleStatusChange(apt.id, 'WAITING')}
                        >
                          <Text style={styles.secondaryActionText}>Mark Waiting</Text>
                        </Pressable>
                      )}
                      {!isCancelled && (
                        <Pressable
                          style={styles.startConsultBtn}
                          onPress={() => void handleStartConsultation(apt)}
                        >
                          <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
                          <Text style={styles.startConsultBtnText}>
                            {isInProgress ? 'Resume' : isCompleted ? 'Summary' : 'Start Consult'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </View>

      {/* Appointment Detail Modal */}
      {selectedApt && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setSelectedApt(null)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Appointment Details</Text>
                  <Text style={styles.modalSubtitle}>
                    {selectedApt.appointmentNumber || 'APT'} · Token #{selectedApt.tokenNumber ?? '1'}
                  </Text>
                </View>
                <Pressable onPress={() => setSelectedApt(null)} style={styles.modalClose}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 420 }}>
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>PATIENT DETAILS</Text>
                  <Text style={styles.modalFieldVal}>
                    {selectedApt.patient?.firstName} {selectedApt.patient?.lastName}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Patient ID (UHID): {selectedApt.patient?.uhid || selectedApt.patientId}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Gender: {selectedApt.patient?.gender || 'N/A'} · Age:{' '}
                    {getAgeLabel(selectedApt.patient?.dateOfBirth)} · Blood Group:{' '}
                    {selectedApt.patient?.bloodGroup?.replace('_', ' ') || 'N/A'}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Phone: {selectedApt.patient?.phone || 'Not recorded'}
                  </Text>
                  {selectedApt.patient?.allergies?.length > 0 && (
                    <Text style={[styles.modalFieldSub, { color: '#DC2626', fontWeight: '700' }]}>
                      Allergies: {selectedApt.patient.allergies.join(', ')}
                    </Text>
                  )}
                </View>

                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>APPOINTMENT & LOCATION</Text>
                  <Text style={styles.modalFieldVal}>
                    {String(selectedApt.appointmentDate || '').slice(0, 10)} at{' '}
                    {selectedApt.appointmentTime || '10:00'} IST
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Type: {selectedApt.source === 'RECEPTION_WALK_IN' ? 'Walk-in' : 'Online'} ({selectedApt.type || 'OPD'})
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Priority: {priorityStyle(selectedApt.priority).label}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Status: {statusBadgeStyle(selectedApt.status).label}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Branch: {selectedApt.branch?.name || 'Main Branch'}
                  </Text>
                  <Text style={styles.modalFieldSub}>
                    Consultation Room:{' '}
                    {selectedApt.consultationRoom || selectedApt.doctor?.consultationRoom || 'Not assigned'}
                  </Text>
                </View>

                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>APPOINTMENT REASON</Text>
                  <Text style={styles.modalFieldVal}>
                    {selectedApt.cleanReasonForVisit || selectedApt.reasonForVisit || 'OPD Consultation'}
                  </Text>
                </View>

                {selectedApt.reschedulingInfo && (
                  <View style={[styles.modalSection, { backgroundColor: '#E8F1FC' }]}>
                    <Text style={[styles.modalSectionLabel, { color: UyirinaiTheme.colors.primary }]}>
                      RESCHEDULING INFORMATION
                    </Text>
                    <Text style={styles.modalFieldSub}>
                      Previous Slot: {selectedApt.reschedulingInfo.previousDate || 'N/A'}{' '}
                      {selectedApt.reschedulingInfo.previousTime || ''}
                    </Text>
                    <Text style={styles.modalFieldSub}>
                      Updated Slot: {selectedApt.reschedulingInfo.newDate || String(selectedApt.appointmentDate).slice(0, 10)}{' '}
                      {selectedApt.reschedulingInfo.newTime || selectedApt.appointmentTime}
                    </Text>
                    {selectedApt.reschedulingInfo.rescheduledByRole && (
                      <Text style={styles.modalFieldSub}>
                        Rescheduled By: {selectedApt.reschedulingInfo.rescheduledByRole}
                      </Text>
                    )}
                    {selectedApt.reschedulingInfo.rescheduledAt && (
                      <Text style={styles.modalFieldSub}>
                        Updated At: {selectedApt.reschedulingInfo.rescheduledAt.slice(0, 16).replace('T', ' ')}
                      </Text>
                    )}
                  </View>
                )}

                {selectedApt.status === 'CANCELLED' && (
                  <View style={[styles.modalSection, { backgroundColor: '#FEE2E2' }]}>
                    <Text style={[styles.modalSectionLabel, { color: '#DC2626' }]}>
                      CANCELLATION INFORMATION
                    </Text>
                    <Text style={[styles.modalFieldSub, { color: '#991B1B' }]}>
                      Reason: {selectedApt.cancellationInfo?.reason || 'Cancelled'}
                    </Text>
                    {selectedApt.cancellationInfo?.cancelledByRole && (
                      <Text style={[styles.modalFieldSub, { color: '#991B1B' }]}>
                        Cancelled By: {selectedApt.cancellationInfo.cancelledByRole}
                      </Text>
                    )}
                    {selectedApt.cancellationInfo?.cancelledAt && (
                      <Text style={[styles.modalFieldSub, { color: '#991B1B' }]}>
                        Cancelled At: {selectedApt.cancellationInfo.cancelledAt.slice(0, 16).replace('T', ' ')}
                      </Text>
                    )}
                  </View>
                )}
              </ScrollView>

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.modalHistoryAction}
                  onPress={() => handleViewPatientHistory(selectedApt.patientId)}
                >
                  <Text style={styles.modalHistoryText}>Medical History</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalHistoryAction, { backgroundColor: '#E0F2F1', borderColor: '#99F6E4' }]}
                  onPress={() => {
                    const patientName = `${selectedApt.patient?.firstName || ''} ${selectedApt.patient?.lastName || ''}`.trim();
                    const pId = selectedApt.patientId;
                    const pUhid = selectedApt.patient?.uhid || '';
                    setSelectedApt(null);
                    router.push({
                      pathname: '/(doctor)/investigations',
                      params: { patientId: pId, patientName, uhid: pUhid, mode: 'NEW_ORDER' },
                    } as any);
                  }}
                >
                  <Text style={[styles.modalHistoryText, { color: UyirinaiTheme.colors.secondary }]}>Order Labs</Text>
                </Pressable>
                {selectedApt.status !== 'CANCELLED' && selectedApt.status !== 'NO_SHOW' && (
                  <Pressable
                    style={styles.modalConsultAction}
                    onPress={() => void handleStartConsultation(selectedApt)}
                  >
                    <Text style={styles.modalConsultText}>
                      {selectedApt.status === 'COMPLETED' ? 'View Notes' : 'Open Consultation'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Native Mobile Date Filter Modal */}
      <Modal visible={dateModalOpen} transparent animationType="fade" onRequestClose={() => setDateModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 360 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter by Date</Text>
              <Pressable onPress={() => setDateModalOpen(false)} style={styles.modalClose}>
                <X size={18} color="#64748B" />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <Pressable style={styles.quickDateChip} onPress={() => setDraftDate(shiftIsoDate(todayDay, -1))}>
                <Text style={styles.quickDateChipText}>Yesterday</Text>
              </Pressable>
              <Pressable style={styles.quickDateChip} onPress={() => setDraftDate(todayDay)}>
                <Text style={styles.quickDateChipText}>Today</Text>
              </Pressable>
              <Pressable style={styles.quickDateChip} onPress={() => setDraftDate(shiftIsoDate(todayDay, 1))}>
                <Text style={styles.quickDateChipText}>Tomorrow</Text>
              </Pressable>
            </View>

            <TextInput
              style={styles.dateTextInput}
              placeholder="YYYY-MM-DD"
              value={draftDate}
              onChangeText={setDraftDate}
              autoCapitalize="none"
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalHistoryAction}
                onPress={() => {
                  setSelectedDate('');
                  setDateModalOpen(false);
                }}
              >
                <Text style={styles.modalHistoryText}>Clear</Text>
              </Pressable>
              <Pressable style={styles.modalConsultAction} onPress={applyDraftDate}>
                <Text style={styles.modalConsultText}>Apply Date</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  contentWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
  },
  controlsPanel: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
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
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: UyirinaiTheme.colors.textPrimary,
  },
  liveQueueShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E0F2F1',
    borderWidth: 1,
    borderColor: '#B2DFDB',
    paddingHorizontal: 11,
    height: 38,
    borderRadius: 10,
  },
  liveQueueShortcutText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.secondary,
  },
  periodAndDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    gap: 2,
    alignSelf: 'flex-start',
  },
  segmentBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  segmentBtnActive: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  webDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 9,
    height: 33,
  },
  mobileDateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  dateChipBtnActive: {
    backgroundColor: UyirinaiTheme.colors.primary,
    borderColor: UyirinaiTheme.colors.primary,
  },
  dateChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  clearDateBtn: {
    padding: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
  },
  statusFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusChipActive: {
    backgroundColor: UyirinaiTheme.colors.secondary,
    borderColor: UyirinaiTheme.colors.secondary,
  },
  statusChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  statusChipTextActive: {
    color: '#FFFFFF',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  summaryStripText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  refreshMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  aptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  aptCardCancelled: {
    borderColor: '#FECACA',
    backgroundColor: '#FFFDFD',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenBadge: {
    backgroundColor: '#E8F1FC',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  tokenPrefix: {
    fontSize: 8,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primary,
    letterSpacing: 0.5,
  },
  tokenDigit: {
    fontSize: 14,
    fontWeight: '900',
    color: UyirinaiTheme.colors.primary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardPatientName: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    flexShrink: 1,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  onlineBadge: { backgroundColor: '#E0F2F1' },
  walkInBadge: { backgroundColor: '#FEF3C7' },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardPatientMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  cardBody: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    gap: 6,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  complaintText: {
    fontSize: 12,
    color: UyirinaiTheme.colors.textPrimary,
    fontWeight: '500',
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  rescheduleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  rescheduleText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: UyirinaiTheme.colors.primaryDark,
  },
  cancelBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  cancelText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#991B1B',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  footerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#E8F1FC',
  },
  historyBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  secondaryActionBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#E0F2F1',
    borderWidth: 1,
    borderColor: '#B2DFDB',
  },
  secondaryActionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.secondary,
  },
  startConsultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 8,
  },
  startConsultBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  centerBox: {
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    color: UyirinaiTheme.colors.error,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: UyirinaiTheme.colors.primary,
    fontWeight: '700',
  },
  modalClose: { padding: 4 },
  modalSection: {
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    gap: 2,
  },
  modalSectionLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  modalFieldVal: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalFieldSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  modalHistoryAction: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
  },
  modalHistoryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  modalConsultAction: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
  },
  modalConsultText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  quickDateChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  quickDateChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  dateTextInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: UyirinaiTheme.colors.textPrimary,
    marginBottom: 8,
  },
});
