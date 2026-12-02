import React from 'react';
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
  BedDouble,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileBarChart2,
  FlaskConical,
  Pill,
  Stethoscope,
  Users,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { mobileApiClient } from '../../services/api';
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
    queryKey: ['doctor-live-queue', user?.doctorProfileId],
    enabled: !!user?.doctorProfileId,
    refetchInterval: 15000,
    queryFn: async () => (await mobileApiClient.doctor.getQueue(user?.doctorProfileId)).data ?? [],
  });

  const queue = queueQuery.data ?? [];
  const waitingPatients = queue.filter(
    (item) => item.status === 'CHECKED_IN' || item.status === 'WAITING'
  );
  const inProgressPatients = queue.filter((item) => item.status === 'IN_PROGRESS');

  const specialtyInfo = getSpecialtyTemplate(profile?.specialization);

  const totalCompleted = counts['Completed consultations'] ?? 0;
  const totalOpdToday = counts["Today’s appointments"] ?? queue.length;
  const totalUpcoming = counts['Upcoming appointments'] ?? 0;
  const totalInpatients = counts['Assigned inpatients'] ?? 0;
  const totalWaiting = waitingPatients.length;
  const pendingLabsCount = counts['Pending lab reports'] ?? 0;
  const pendingScansCount = counts['Pending radiology reports'] ?? 0;
  const pendingInvestigationsCount = pendingLabsCount + pendingScansCount;
  const avatarUrl = profile?.avatarUrl || user?.avatarUrl || null;
  const experienceYears = profile?.experienceYears ?? 0;

  const onRefresh = async () => {
    await Promise.all([
      workspace.refetch(),
      queueQuery.refetch(),
    ]);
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
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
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
              {profile?.department || 'Department'} · {profile?.branch || 'Hospital Branch'}
              {profile?.consultationRoom ? ` · ${profile.consultationRoom}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.heroFooter}>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>REG NO</Text>
            <Text style={styles.regVal} numberOfLines={1}>{profile?.licenseNumber || 'N/A'}</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>EXPERIENCE</Text>
            <Text style={styles.regVal}>{experienceYears} Yrs</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>SLOT DURATION</Text>
            <Text style={styles.regVal}>{profile?.consultationDurationMin || 15} Mins</Text>
          </View>
        </View>
      </View>

      {/* 2. PRIMARY NAVIGATION CARDS: APPOINTMENTS & LIVE QUEUE */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Quick Navigation</Text>
        <Text style={styles.sectionSubtitle}>OPD Schedule & Live Queue</Text>
      </View>

      <View style={styles.primaryNavGrid}>
        <Pressable
          style={({ pressed }) => [styles.primaryNavCard, pressed && styles.primaryNavPressed]}
          accessibilityRole="button"
          onPress={() => router.push('/(doctor)/appointments')}
        >
          <View style={styles.primaryNavTop}>
            <View style={[styles.primaryNavIcon, { backgroundColor: '#E8F1FC' }]}>
              <CalendarCheck2 size={20} color={UyirinaiTheme.colors.primary} />
            </View>
            <ChevronRight size={18} color={UyirinaiTheme.colors.primary} />
          </View>
          <Text style={styles.primaryNavTitle}>Appointments</Text>
          <Text style={styles.primaryNavDesc}>
            View today, upcoming & previous appointments with filters
          </Text>
          <View style={styles.primaryNavMetaRow}>
            <View style={styles.primaryNavBadge}>
              <Text style={styles.primaryNavBadgeText}>Today: {totalOpdToday}</Text>
            </View>
            <View style={[styles.primaryNavBadge, { backgroundColor: '#E0F2F1' }]}>
              <Text style={[styles.primaryNavBadgeText, { color: UyirinaiTheme.colors.secondary }]}>
                Upcoming: {totalUpcoming}
              </Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.primaryNavCard, styles.liveQueueNavCard, pressed && styles.primaryNavPressed]}
          accessibilityRole="button"
          onPress={() => router.push('/(doctor)/live-queue')}
        >
          <View style={styles.primaryNavTop}>
            <View style={[styles.primaryNavIcon, { backgroundColor: '#E0F2F1' }]}>
              <Users size={20} color={UyirinaiTheme.colors.secondary} />
            </View>
            <View style={styles.livePill}>
              <View style={styles.pulsingDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
          <Text style={styles.primaryNavTitle}>Live Queue</Text>
          <Text style={styles.primaryNavDesc}>
            View waiting patients & manage active consultations
          </Text>
          <View style={styles.primaryNavMetaRow}>
            <View style={[styles.primaryNavBadge, { backgroundColor: '#FEF3C7' }]}>
              <Text style={[styles.primaryNavBadgeText, { color: '#B45309' }]}>
                Waiting: {totalWaiting}
              </Text>
            </View>
            <View style={styles.primaryNavBadge}>
              <Text style={styles.primaryNavBadgeText}>
                In Consult: {inProgressPatients.length}
              </Text>
            </View>
          </View>
        </Pressable>
      </View>

      {/* 3. CLINICAL SUMMARY CARDS GRID */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Clinical Overview</Text>
        <Text style={styles.sectionSubtitle}>Live hospital data</Text>
      </View>

      <View style={styles.statsGrid}>
        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { period: 'TODAY' } } as any)}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#E8F1FC' }]}>
            <Calendar size={18} color={UyirinaiTheme.colors.primary} />
          </View>
          <Text style={styles.statNumber}>{totalOpdToday}</Text>
          <Text style={styles.statLabel}>Today's OPD</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Scheduled</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/rounds')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#ECFDF5' }]}>
            <BedDouble size={18} color="#16A34A" />
          </View>
          <Text style={styles.statNumber}>{totalInpatients}</Text>
          <Text style={styles.statLabel}>Admitted IPD</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Ward Rounds</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        <Pressable
          style={styles.statCard}
          onPress={() => router.push({ pathname: '/(doctor)/appointments', params: { status: 'COMPLETED' } } as any)}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#E0F2F1' }]}>
            <CheckCircle2 size={18} color={UyirinaiTheme.colors.secondary} />
          </View>
          <Text style={styles.statNumber}>{totalCompleted}</Text>
          <Text style={styles.statLabel}>Consulted</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>Completed</Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>

        <Pressable
          style={styles.statCard}
          onPress={() => router.push('/(doctor)/investigations')}
        >
          <View style={[styles.statIconBox, { backgroundColor: '#EFF6FF' }]}>
            <FlaskConical size={18} color={UyirinaiTheme.colors.primary} />
          </View>
          <Text style={styles.statNumber}>{pendingInvestigationsCount}</Text>
          <Text style={styles.statLabel}>Pending Investigations</Text>
          <View style={styles.statFooter}>
            <Text style={styles.statSubtext}>
              Labs: {pendingLabsCount} · Scans: {pendingScansCount}
            </Text>
            <ChevronRight size={13} color="#94A3B8" />
          </View>
        </Pressable>
      </View>

      {/* 4. QUICK CLINICAL WORKSPACE SHORTCUTS */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Clinical Modules</Text>
      </View>

      <View style={styles.shortcutsRow}>
        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/consultations')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#E8F1FC' }]}>
            <Stethoscope size={20} color={UyirinaiTheme.colors.primary} />
          </View>
          <Text style={styles.shortcutTitle}>Consultation</Text>
          <Text style={styles.shortcutDesc}>Encounter Notes</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/prescriptions')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#E0F2F1' }]}>
            <Pill size={20} color={UyirinaiTheme.colors.secondary} />
          </View>
          <Text style={styles.shortcutTitle}>Rx Pad</Text>
          <Text style={styles.shortcutDesc}>Prescriptions</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/investigations')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#ECFDF5' }]}>
            <FlaskConical size={20} color="#16A34A" />
          </View>
          <Text style={styles.shortcutTitle}>Orders</Text>
          <Text style={styles.shortcutDesc}>Labs & Scans</Text>
        </Pressable>

        <Pressable
          style={styles.shortcutBtn}
          onPress={() => router.push('/(doctor)/reports')}
        >
          <View style={[styles.shortcutIconWrap, { backgroundColor: '#EFF6FF' }]}>
            <FileBarChart2 size={20} color={UyirinaiTheme.colors.primary} />
          </View>
          <Text style={styles.shortcutTitle}>Reports</Text>
          <Text style={styles.shortcutDesc}>Clinical Stats</Text>
        </Pressable>
      </View>

      {/* 5. REAL-TIME STATUS & WORKLOAD BREAKDOWN */}
      <View style={styles.chartGrid2}>
        <View style={styles.chartColCard}>
          <Text style={styles.chartMiniTitle}>Active Workload</Text>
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
                backgroundColor: UyirinaiTheme.colors.primary,
                height: 10,
              }}
            />
            <View
              style={{
                flex: Math.max(1, totalCompleted),
                backgroundColor: '#16A34A',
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
              <View style={[styles.legendDot, { backgroundColor: UyirinaiTheme.colors.primary }]} />
              <Text style={styles.legendLabel}>In Consult: {inProgressPatients.length}</Text>
            </View>
            <View style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: '#16A34A' }]} />
              <Text style={styles.legendLabel}>Completed: {totalCompleted}</Text>
            </View>
          </View>
        </View>

        <View style={styles.chartColCard}>
          <Text style={styles.chartMiniTitle}>OPD vs IPD Ratio</Text>
          <View style={styles.splitRatioBox}>
            <View style={styles.splitRatioCol}>
              <Text style={styles.splitRatioNum}>{totalOpdToday}</Text>
              <Text style={styles.splitRatioLabel}>OPD Today</Text>
            </View>
            <View style={styles.splitRatioDivider} />
            <View style={styles.splitRatioCol}>
              <Text style={[styles.splitRatioNum, { color: UyirinaiTheme.colors.secondary }]}>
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
                  backgroundColor: UyirinaiTheme.colors.secondary,
                },
              ]}
            />
          </View>
        </View>
      </View>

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

  // PRIMARY NAVIGATION CARDS (APPOINTMENTS & LIVE QUEUE)
  primaryNavGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryNavCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    gap: 6,
  },
  liveQueueNavCard: {
    borderColor: '#B2DFDB',
  },
  primaryNavPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  primaryNavTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  primaryNavIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryNavTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  primaryNavDesc: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 15,
    fontWeight: '500',
  },
  primaryNavMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  primaryNavBadge: {
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  primaryNavBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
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
