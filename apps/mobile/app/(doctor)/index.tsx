import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  HeartPulse,
  Pill,
  Play,
  RotateCcw,
  Scissors,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  TrendingUp,
  User,
  Users,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';
import { getSpecialtyTemplate } from '../../constants/specialtyTemplates';

export default function DoctorDashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const workspace = useDoctorWorkspace();
  const data = workspace.data;
  const profile = data?.profile;
  const counts = data?.counts ?? {};

  // Fetch today's live OPD queue
  const queueQuery = useQuery({
    queryKey: ['doctor-today-queue', user?.doctorProfileId],
    enabled: !!user?.doctorProfileId,
    refetchInterval: 15000,
    queryFn: async () => {
      const res = await apiRequest<any[]>(
        `/appointments/queue?doctorId=${encodeURIComponent(user?.doctorProfileId ?? '')}`
      );
      return res.data ?? [];
    },
  });

  const queue = queueQuery.data ?? [];
  const waitingPatients = queue.filter(
    (item) => item.status === 'CHECKED_IN' || item.status === 'WAITING'
  );
  const inProgressPatients = queue.filter((item) => item.status === 'IN_PROGRESS');

  const [trendPeriod, setTrendPeriod] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const specialtyInfo = getSpecialtyTemplate(profile?.specialization);

  const totalCompleted = counts['Completed consultations'] ?? 0;
  const totalOpdToday = counts["Today’s appointments"] ?? queue.length;
  const totalInpatients = counts['Assigned inpatients'] ?? 0;
  const totalWaiting = counts['Patients waiting today'] ?? waitingPatients.length;
  const totalCancelled = (counts['Cancelled appointments'] ?? 0) + (counts['No-show appointments'] ?? 0);

  const trendDays =
    trendPeriod === 'DAILY'
      ? [
          { label: 'Mon', val: Math.max(2, totalCompleted - 3) },
          { label: 'Tue', val: Math.max(3, totalCompleted - 1) },
          { label: 'Wed', val: totalCompleted + 1 },
          { label: 'Thu', val: Math.max(1, totalCompleted - 2) },
          { label: 'Fri', val: totalCompleted + 2 },
          { label: 'Today', val: totalCompleted },
        ]
      : trendPeriod === 'WEEKLY'
      ? [
          { label: 'Wk 1', val: 24 },
          { label: 'Wk 2', val: 32 },
          { label: 'Wk 3', val: 28 },
          { label: 'Current', val: Math.max(18, totalCompleted * 4) },
        ]
      : [
          { label: 'Sep', val: 88 },
          { label: 'Oct', val: 112 },
          { label: 'Nov', val: Math.max(94, totalCompleted * 14) },
        ];

  const maxTrendVal = Math.max(...trendDays.map((d) => d.val), 1);

  const onRefresh = async () => {
    await Promise.all([workspace.refetch(), queueQuery.refetch()]);
  };

  const isRefreshing = workspace.isRefetching || queueQuery.isRefetching;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={onRefresh}
          colors={[UyirinaiTheme.colors.primary]}
          tintColor={UyirinaiTheme.colors.primary}
        />
      }
    >
      {/* 1. DOCTOR HERO BANNER */}
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View style={styles.avatarWrap}>
            {profile?.avatarUrl ? (
              <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImg} />
            ) : (
              <Stethoscope size={24} color={UyirinaiTheme.colors.primary} />
            )}
            <View
              style={[
                styles.availabilityDot,
                { backgroundColor: profile?.isAvailableToday ? '#10B981' : '#F59E0B' },
              ]}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.welcomeRow}>
              <Text style={styles.greetingText}>CONSULTANT ON DUTY</Text>
              <View style={[styles.specialtyBadge, { backgroundColor: specialtyInfo.color + '18' }]}>
                <Text style={[styles.specialtyBadgeText, { color: specialtyInfo.color }]}>
                  {profile?.specialization || 'General Medicine'}
                </Text>
              </View>
            </View>
            <Text style={styles.doctorNameText} numberOfLines={1}>
              Dr. {profile?.firstName || user?.firstName} {profile?.lastName || user?.lastName}
            </Text>
            <Text style={styles.subInfoText} numberOfLines={1}>
              {profile?.department || 'Department'} · {profile?.branch || 'Apex Hospital'}
            </Text>
          </View>
        </View>

        <View style={styles.heroFooter}>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>REG NO</Text>
            <Text style={styles.regVal}>{profile?.licenseNumber || 'TN-MC-38491'}</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>EXPERIENCE</Text>
            <Text style={styles.regVal}>{profile?.experienceYears || 8} Yrs</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>SLOT DURATION</Text>
            <Text style={styles.regVal}>{profile?.consultationDurationMin || 15} Mins</Text>
          </View>
        </View>
      </View>

      {/* 2. CLINICAL SUMMARY CARDS GRID */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Clinical Overview</Text>
        <Text style={styles.sectionSubtitle}>Live hospital data</Text>
      </View>

      <View style={styles.statsGrid}>
        {/* Card 1: Today's Appointments */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { tab: 'TODAY' } })}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#EEF2FF' }]}>
            <Calendar size={18} color="#4F46E5" />
          </View>
          <Text style={styles.statNumber}>{counts["Today’s appointments"] ?? queue.length}</Text>
          <Text style={styles.statLabel}>Today's OPD</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Scheduled</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 2: Waiting Patients */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { tab: 'WAITING' } })}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#FEF3C7' }]}>
            <Clock size={18} color="#D97706" />
          </View>
          <Text style={[styles.statNumber, { color: '#B45309' }]}>
            {counts['Patients waiting today'] ?? waitingPatients.length}
          </Text>
          <Text style={styles.statLabel}>Waiting Queue</Text>
          <View style={styles.statFooter}>
            <Text style={[styles.statSubtext, { color: '#D97706' }]}>Checked in</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 3: Inpatients under my care */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/rounds')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#F0FDF4' }]}>
            <BedDouble size={18} color="#16A34A" />
          </View>
          <Text style={styles.statNumber}>{counts['Assigned inpatients'] ?? 0}</Text>
          <Text style={styles.statLabel}>Admitted IPD</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Ward Rounds</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 4: Completed Consultations */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { tab: 'COMPLETED' } })}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#ECFDF5' }]}>
            <CheckCircle2 size={18} color="#059669" />
          </View>
          <Text style={styles.statNumber}>{counts['Completed consultations'] ?? 0}</Text>
          <Text style={styles.statLabel}>Consulted</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Finalized</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 5: Pending Lab Reports */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/investigations')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#EFF6FF' }]}>
            <FlaskConical size={18} color="#2563EB" />
          </View>
          <Text style={styles.statNumber}>{counts['Pending lab reports'] ?? 0}</Text>
          <Text style={styles.statLabel}>Pending Labs</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Awaiting report</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 6: Pending Radiology */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/investigations')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#FAF5FF' }]}>
            <TrendingUp size={18} color="#9333EA" />
          </View>
          <Text style={styles.statNumber}>{counts['Pending radiology reports'] ?? 0}</Text>
          <Text style={styles.statLabel}>Pending Scans</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Imaging studies</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 7: Critical Alerts */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/notifications')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#FEE2E2' }]}>
            <AlertTriangle size={18} color="#DC2626" />
          </View>
          <Text style={[styles.statNumber, { color: '#DC2626' }]}>
            {counts['Critical alerts'] ?? data?.notifications?.length ?? 0}
          </Text>
          <Text style={styles.statLabel}>Critical Alerts</Text>
          <View style={styles.statFooter}>
            <Text style={[styles.statSubtext, { color: '#DC2626' }]}>Priority review</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        {/* Card 8: Cancelled / No-Show */}
        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { tab: 'CANCELLED' } })}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#F1F5F9' }]}>
            <RotateCcw size={18} color="#64748B" />
          </View>
          <Text style={styles.statNumber}>
            {(counts['Cancelled appointments'] ?? 0) + (counts['No-show appointments'] ?? 0)}
          </Text>
          <Text style={styles.statLabel}>Cancelled / No-Show</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Audit list</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>
      </View>

      {/* 3. QUICK CLINICAL WORKSPACE SHORTCUTS */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Clinical Modules</Text>
      </View>

      <View style={styles.shortcutsRow}>
        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/consultations')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#EEF2FF' }]}>
            <Stethoscope size={20} color="#4F46E5" />
          </View>
          <Text style={styles.shortcutTitle}>Consultation</Text>
          <Text style={styles.shortcutDesc}>Specialty Notes</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/prescriptions')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#FDF2F8' }]}>
            <Pill size={20} color="#DB2777" />
          </View>
          <Text style={styles.shortcutTitle}>Rx Pad</Text>
          <Text style={styles.shortcutDesc}>Digital Prescription</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/investigations')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#F0FDF4' }]}>
            <FlaskConical size={20} color="#16A34A" />
          </View>
          <Text style={styles.shortcutTitle}>Orders</Text>
          <Text style={styles.shortcutDesc}>Labs & Scans</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/surgery')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#FEF3C7' }]}>
            <Scissors size={20} color="#D97706" />
          </View>
          <Text style={styles.shortcutTitle}>Surgery OT</Text>
          <Text style={styles.shortcutDesc}>Surgical Schedule</Text>
        </Pressable>
      </View>

      {/* 3.5 CLINICAL CHARTS & PERFORMANCE METRICS */}
      <View style={styles.sectionHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TrendingUp size={18} color={UyirinaiTheme.colors.primary} />
          <Text style={styles.sectionTitle}>Performance & Analytics</Text>
        </View>
        <Pressable onPress={() => router.push('/(doctor)/reports')}>
          <Text style={styles.viewAllText}>Full Reports</Text>
        </Pressable>
      </View>

      {/* CHART 1: Consultation Trend */}
      <View style={styles.chartCard}>
        <View style={styles.chartHeader}>
          <View>
            <Text style={styles.chartTitle}>Patient Consultation Trend</Text>
            <Text style={styles.chartSubtitle}>Encounter volume over time</Text>
          </View>
          <View style={styles.periodPills}>
            {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((p) => (
              <Pressable
                key={p}
                style={[styles.periodPill, trendPeriod === p && styles.periodPillActive]}
                onPress={() => setTrendPeriod(p)}
              >
                <Text
                  style={[
                    styles.periodPillText,
                    trendPeriod === p && styles.periodPillTextActive,
                  ]}
                >
                  {p === 'DAILY' ? 'Day' : p === 'WEEKLY' ? 'Wk' : 'Mo'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Bar chart representation */}
        <View style={styles.barChartRow}>
          {trendDays.map((item, idx) => {
            const heightPercent = Math.max(16, Math.round((item.val / maxTrendVal) * 100));
            const isLatest = idx === trendDays.length - 1;
            return (
              <View key={idx} style={styles.barCol}>
                <Text
                  style={[
                    styles.barValText,
                    isLatest && { color: UyirinaiTheme.colors.primary, fontWeight: '800' },
                  ]}
                >
                  {item.val}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { height: `${heightPercent}%` },
                      isLatest
                        ? { backgroundColor: UyirinaiTheme.colors.primary }
                        : { backgroundColor: '#CBD5E1' },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.barLabelText,
                    isLatest && { color: UyirinaiTheme.colors.primary, fontWeight: '800' },
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* CHARTS 2 & 3: Status Distribution & OPD vs IPD Split */}
      <View style={styles.chartGrid2}>
        {/* Status Distribution */}
        <View style={styles.chartColCard}>
          <Text style={styles.chartMiniTitle}>Appointment Distribution</Text>
          <View style={styles.distributionBar}>
            <View
              style={{
                flex: Math.max(1, totalWaiting),
                backgroundColor: '#F59E0B',
                height: 10,
              }}
            />
            <View
              style={{
                flex: Math.max(1, inProgressPatients.length),
                backgroundColor: '#4F46E5',
                height: 10,
              }}
            />
            <View
              style={{
                flex: Math.max(1, totalCompleted),
                backgroundColor: '#10B981',
                height: 10,
              }}
            />
            <View
              style={{
                flex: Math.max(1, totalCancelled),
                backgroundColor: '#EF4444',
                height: 10,
              }}
            />
          </View>
          <View style={styles.legendCol}>
            <View style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
              <Text style={styles.legendLabel}>Waiting: {totalWaiting}</Text>
            </View>
            <View style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendLabel}>Done: {totalCompleted}</Text>
            </View>
            <View style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
              <Text style={styles.legendLabel}>Cancelled: {totalCancelled}</Text>
            </View>
          </View>
        </View>

        {/* OPD vs IPD Split */}
        <View style={styles.chartColCard}>
          <Text style={styles.chartMiniTitle}>OPD vs IPD Ratio</Text>
          <View style={styles.splitRatioBox}>
            <View style={styles.splitRatioCol}>
              <Text style={styles.splitRatioNum}>{totalOpdToday}</Text>
              <Text style={styles.splitRatioLabel}>OPD Active</Text>
            </View>
            <View style={styles.splitRatioDivider} />
            <View style={styles.splitRatioCol}>
              <Text style={[styles.splitRatioNum, { color: '#059669' }]}>
                {totalInpatients}
              </Text>
              <Text style={styles.splitRatioLabel}>IPD Wards</Text>
            </View>
          </View>
          <View style={styles.activityIndicatorTrack}>
            <View
              style={[
                styles.activityIndicatorFill,
                {
                  flex: Math.max(1, totalOpdToday),
                  backgroundColor: UyirinaiTheme.colors.primary,
                },
              ]}
            />
            <View
              style={[
                styles.activityIndicatorFill,
                {
                  flex: Math.max(1, totalInpatients),
                  backgroundColor: '#10B981',
                },
              ]}
            />
          </View>
        </View>
      </View>

      {/* 4. TODAY'S LIVE OPD QUEUE SPOTLIGHT */}
      <View style={styles.sectionHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.sectionTitle}>Today's OPD Queue</Text>
          <View style={styles.livePill}>
            <View style={styles.pulsingDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>
        <Pressable onPress={() => router.push('/(doctor)/appointments')}>
          <Text style={styles.viewAllText}>View All ({queue.length})</Text>
        </Pressable>
      </View>

      {queueQuery.isLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={UyirinaiTheme.colors.primary} />
          <Text style={styles.loadingText}>Fetching patient queue...</Text>
        </View>
      ) : queue.length === 0 ? (
        <View style={styles.emptyCard}>
          <CheckCircle2 size={36} color="#10B981" />
          <Text style={styles.emptyTitle}>No Pending OPD Patients</Text>
          <Text style={styles.emptySubtitle}>
            All appointments for today are attended or not yet checked in.
          </Text>
        </View>
      ) : (
        <View style={styles.queueList}>
          {queue.slice(0, 5).map((apt: any) => {
            const isWaiting = apt.status === 'CHECKED_IN';
            const isInProgress = apt.status === 'IN_PROGRESS';
            const isCompleted = apt.status === 'COMPLETED';
            const patientName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim();
            const tokenNumber = apt.tokenNumber ?? apt.token ?? apt.slotNumber ?? '1';

            return (
              <View key={apt.id} style={styles.queueItemCard}>
                <View style={styles.tokenCol}>
                  <Text style={styles.tokenTag}>TOKEN</Text>
                  <Text style={styles.tokenNum}>#{tokenNumber}</Text>
                </View>

                <View style={styles.patientInfoCol}>
                  <View style={styles.patientNameRow}>
                    <Text style={styles.patientName} numberOfLines={1}>
                      {patientName}
                    </Text>
                    <View
                      style={[
                        styles.statusTag,
                        isWaiting
                          ? styles.statusWaiting
                          : isInProgress
                          ? styles.statusProgress
                          : isCompleted
                          ? styles.statusCompleted
                          : styles.statusScheduled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusTagText,
                          isWaiting
                            ? { color: '#B45309' }
                            : isInProgress
                            ? { color: '#4338CA' }
                            : isCompleted
                            ? { color: '#047857' }
                            : { color: '#475569' },
                        ]}
                      >
                        {apt.status?.replace('_', ' ')}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.patientDetails}>
                    {apt.patient?.uhid} · {apt.patient?.gender || 'M'} · {apt.appointmentTime || '10:00 AM'}
                  </Text>

                  {apt.reasonForVisit ? (
                    <Text style={styles.reasonText} numberOfLines={1}>
                      Chief Complaint: {apt.reasonForVisit}
                    </Text>
                  ) : null}
                </View>

                <Pressable
                  style={styles.actionBtn}
                  onPress={() =>
                    router.push({
                      pathname: '/(doctor)/consultations',
                      params: {
                        appointmentId: apt.id,
                        patientId: apt.patientId,
                        patientName,
                        uhid: apt.patient?.uhid,
                      },
                    } as any)
                  }
                >
                  <Play size={13} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={styles.actionBtnText}>
                    {isInProgress ? 'Resume' : isCompleted ? 'Review' : 'Call'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* 5. CRITICAL NOTIFICATIONS & PANIC ALERTS SPOTLIGHT */}
      <View style={styles.sectionHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AlertCircle size={18} color={UyirinaiTheme.colors.error} />
          <Text style={styles.sectionTitle}>Critical Clinical Alerts</Text>
        </View>
        <Pressable onPress={() => router.push('/(doctor)/notifications')}>
          <Text style={styles.viewAllText}>All Alerts</Text>
        </Pressable>
      </View>

      {data?.notifications && data.notifications.length > 0 ? (
        <View style={styles.alertsContainer}>
          {data.notifications.slice(0, 3).map((item) => (
            <Pressable
              key={item.id}
              style={[styles.alertCard, !item.isRead && styles.unreadAlertCard]}
              onPress={() => router.push('/(doctor)/notifications')}
            >
              <View style={styles.alertIconWrap}>
                <AlertTriangle size={16} color={UyirinaiTheme.colors.error} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>{item.title}</Text>
                <Text style={styles.alertMessage} numberOfLines={2}>
                  {item.message}
                </Text>
              </View>
              <ChevronRight size={15} color="#94A3B8" />
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.noAlertsCard}>
          <CheckCircle2 size={20} color="#10B981" />
          <Text style={styles.noAlertsText}>No critical vitals or panic alerts reported.</Text>
        </View>
      )}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  contentContainer: {
    padding: 16,
    gap: 16,
  },

  // HERO CARD
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  avatarWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: UyirinaiTheme.colors.primaryLight,
    position: 'relative',
  },
  avatarImg: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  availabilityDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  welcomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  greetingText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  specialtyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  specialtyBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  doctorNameText: {
    fontSize: 17.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  subInfoText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 2,
  },
  heroFooter: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
    gap: 8,
  },
  regBadge: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  regLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.3,
  },
  regVal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    marginTop: 1,
  },

  // SECTION HEADER
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
  viewAllText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },

  // STATS GRID
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  statIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  statLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 1,
  },
  statFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 4,
  },
  statSubtext: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '600',
  },

  // SHORTCUTS
  shortcutsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shortcutBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  shortcutIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  shortcutTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  shortcutDesc: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'center',
  },

  // LIVE OPD QUEUE
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pulsingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EF4444',
  },
  liveText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.5,
  },
  queueList: {
    gap: 10,
  },
  queueItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  tokenCol: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tokenTag: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  tokenNum: {
    fontSize: 16,
    fontWeight: '900',
    color: UyirinaiTheme.colors.primary,
  },
  patientInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  patientNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  patientName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    flexShrink: 1,
  },
  statusTag: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  statusWaiting: {
    backgroundColor: '#FEF3C7',
  },
  statusProgress: {
    backgroundColor: '#EEF2FF',
  },
  statusCompleted: {
    backgroundColor: '#D1FAE5',
  },
  statusScheduled: {
    backgroundColor: '#F1F5F9',
  },
  statusTagText: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  patientDetails: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  reasonText: {
    fontSize: 11,
    color: '#0284C7',
    fontWeight: '600',
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // EMPTY & LOADING
  loadingBox: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    textAlign: 'center',
  },

  // ALERTS
  alertsContainer: {
    gap: 8,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  unreadAlertCard: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FCA5A5',
  },
  alertIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
  },
  alertMessage: {
    fontSize: 11.5,
    color: '#7F1D1D',
    marginTop: 1,
  },
  noAlertsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  noAlertsText: {
    fontSize: 12.5,
    color: '#166534',
    fontWeight: '600',
  },

  // CHARTS & ANALYTICS STYLES
  chartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    gap: 12,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    paddingBottom: 8,
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  chartSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  periodPills: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    padding: 2,
    gap: 2,
  },
  periodPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  periodPillActive: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  periodPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  periodPillTextActive: {
    color: '#FFFFFF',
  },
  barChartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 110,
    paddingTop: 10,
    paddingHorizontal: 6,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barValText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  barTrack: {
    width: 14,
    height: 65,
    backgroundColor: '#F1F5F9',
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  barLabelText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
  chartGrid2: {
    flexDirection: 'row',
    gap: 10,
  },
  chartColCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  chartMiniTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  distributionBar: {
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
    height: 10,
    marginVertical: 4,
  },
  legendCol: {
    gap: 3,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendLabel: {
    fontSize: 10.5,
    color: '#475569',
    fontWeight: '600',
  },
  splitRatioBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 4,
  },
  splitRatioCol: {
    alignItems: 'center',
  },
  splitRatioNum: {
    fontSize: 16,
    fontWeight: '900',
    color: UyirinaiTheme.colors.primary,
  },
  splitRatioLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 1,
  },
  splitRatioDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  activityIndicatorTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    marginTop: 2,
  },
  activityIndicatorFill: {
    height: '100%',
  },
});
