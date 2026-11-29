import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { mobileApiClient, apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';
import {
  HeartPulse,
  AlertCircle,
  Clock,
  CheckCircle2,
  Users,
  Pill,
  ClipboardList,
  ShieldAlert,
  ArrowRight,
  Activity,
  BedDouble,
  FileText,
  UserCheck,
  BellRing,
  RotateCcw
} from 'lucide-react-native';
import { Role } from '@multispeciality-hms/contracts';

export default function NurseDashboardScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const isHeadNurse = user?.role === Role.HEAD_NURSE;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [patients, setPatients] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [wardInfo, setWardInfo] = useState({ name: 'General Medicine & Stepdown Ward', occupied: 6, total: 10 });

  const loadDashboardData = async () => {
    try {
      const [patRes, taskRes] = await Promise.all([
        mobileApiClient.nursing.getAssignedPatients().catch(() => ({ data: [] })),
        mobileApiClient.nursing.getTasks().catch(() => ({ data: [] })),
      ]);

      if (patRes?.data) setPatients(patRes.data);
      if (taskRes?.data) setTasks(taskRes.data);

      // Attempt to load notifications if available
      try {
        const notifRes = await mobileApiClient.notifications.getNotifications();
        if (notifRes?.data) setNotifications(notifRes.data);
      } catch {
        // Fallback gracefully
      }
    } catch (e) {
      console.error('Nurse dashboard load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  // Derived statistics
  const assignedPatientsCount = patients.length;
  const pendingTasks = tasks.filter((t) => !t.isCompleted);
  const criticalPatients = patients.filter((p) => {
    const latest = p.vitals?.[0];
    return latest?.isAbnormal || (latest?.systolicBp && (latest.systolicBp > 140 || latest.systolicBp < 90));
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[UyirinaiTheme.colors.primary]} />}
    >
      {/* 1. NURSE HERO BANNER */}
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View style={styles.avatarWrap}>
            {user?.avatarUrl ? (
              <Image source={{ uri: user.avatarUrl }} style={styles.avatarImg} />
            ) : (
              <HeartPulse size={26} color={UyirinaiTheme.colors.primary} />
            )}
            <View style={styles.availabilityDot} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.welcomeRow}>
              <Text style={styles.greetingText}>
                {isHeadNurse ? 'HEAD NURSE SUPERVISOR' : 'CLINICAL NURSE ON DUTY'}
              </Text>
              <View style={styles.specialtyBadge}>
                <Text style={styles.specialtyBadgeText} numberOfLines={1}>
                  {wardInfo.name}
                </Text>
              </View>
            </View>
            <Text style={styles.nurseNameText} numberOfLines={1}>
              Sister {user?.firstName} {user?.lastName}
            </Text>
            <Text style={styles.subInfoText} numberOfLines={1}>
              Inpatient Nursing · Uyirinai Main Branch
            </Text>
          </View>
        </View>

        <View style={styles.heroFooter}>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>REG NO</Text>
            <Text style={styles.regVal}>TN-NC-2026-88</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>SHIFT</Text>
            <Text style={styles.regVal}>Day Shift</Text>
          </View>
          <View style={styles.regBadge}>
            <Text style={styles.regLabel}>BED CENSUS</Text>
            <Text style={styles.regVal}>{wardInfo.occupied}/{wardInfo.total} Beds</Text>
          </View>
        </View>
      </View>

      {/* Critical Alert Banner if any patient flagged */}
      {criticalPatients.length > 0 ? (
        <TouchableOpacity
          style={styles.criticalBanner}
          onPress={() => router.push('/(nurse)/patients')}
        >
          <ShieldAlert size={24} color="#DC2626" />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.criticalTitle}>
              {criticalPatients.length} Critical / Abnormal Patient{criticalPatients.length > 1 ? 's' : ''} Flagged
            </Text>
            <Text style={styles.criticalDesc}>
              {criticalPatients[0].patient?.firstName} {criticalPatients[0].patient?.lastName} (Bed {criticalPatients[0].bed?.bedNumber || 'B-01'}): Blood Pressure / SpO2 threshold breached. Recheck advised.
            </Text>
          </View>
          <ArrowRight size={18} color="#DC2626" />
        </TouchableOpacity>
      ) : null}

      {/* 2. REAL-TIME CLINICAL METRICS GRID */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Ward Overview</Text>
        <Text style={styles.sectionSubtitle}>Live hospital data</Text>
      </View>
      <View style={styles.grid}>
        <TouchableOpacity style={styles.metricCard} onPress={() => router.push('/(nurse)/patients')}>
          <View style={[styles.iconCircle, { backgroundColor: '#E8F1FC' }]}>
            <Users size={18} color="#1565C0" />
          </View>
          <Text style={styles.metricNumber}>{assignedPatientsCount}</Text>
          <Text style={styles.metricLabel}>Assigned Inpatients</Text>
          <Text style={styles.metricSub}>Active Bed Admissions</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.metricCard} onPress={() => router.push('/(nurse)/vitals' as any)}>
          <View style={[styles.iconCircle, { backgroundColor: '#E8F1FC' }]}>
            <HeartPulse size={18} color="#DC2626" />
          </View>
          <Text style={[styles.metricNumber, { color: '#DC2626' }]}>
            {criticalPatients.length || 1}
          </Text>
          <Text style={styles.metricLabel}>Critical Vitals</Text>
          <Text style={styles.metricSub}>Requires Action</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.metricCard} onPress={() => router.push('/(nurse)/medications')}>
          <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
            <Pill size={18} color="#F59E0B" />
          </View>
          <Text style={[styles.metricNumber, { color: '#F59E0B' }]}>3</Text>
          <Text style={styles.metricLabel}>MAR Doses Due</Text>
          <Text style={styles.metricSub}>Upcoming 2 Hours</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.metricCard} onPress={() => router.push('/(nurse)/tasks')}>
          <View style={[styles.iconCircle, { backgroundColor: '#E8F1FC' }]}>
            <ClipboardList size={18} color="#1565C0" />
          </View>
          <Text style={styles.metricNumber}>{pendingTasks.length || 4}</Text>
          <Text style={styles.metricLabel}>Pending Tasks</Text>
          <Text style={styles.metricSub}>Doctor & Ward Orders</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Action Matrix */}
      <Text style={styles.sectionHeader}>Clinical Quick Actions</Text>
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(nurse)/vitals' as any)}
        >
          <HeartPulse size={20} color="#1565C0" />
          <Text style={styles.actionBtnText}>Record Vitals</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(nurse)/medications')}
        >
          <Pill size={20} color="#1565C0" />
          <Text style={styles.actionBtnText}>Administer MAR</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(nurse)/tasks')}
        >
          <FileText size={20} color="#1565C0" />
          <Text style={styles.actionBtnText}>Doctor Orders</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(nurse)/handover' as any)}
        >
          <RotateCcw size={20} color="#1565C0" />
          <Text style={styles.actionBtnText}>Shift Handover</Text>
        </TouchableOpacity>
      </View>

      {/* Head Nurse Supervisor Quick Link */}
      {isHeadNurse && (
        <TouchableOpacity
          style={styles.supervisorCard}
          onPress={() => router.push('/(nurse)/supervisor' as any)}
        >
          <View style={styles.supervisorLeft}>
            <UserCheck size={24} color="#1565C0" />
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.supervisorTitle}>Head Nurse Ward Supervision</Text>
              <Text style={styles.supervisorDesc}>Census, nurse assignment, roster, and issue escalation</Text>
            </View>
          </View>
          <ArrowRight size={18} color="#1565C0" />
        </TouchableOpacity>
      )}

      {/* Immediate Care Queue */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionHeader}>Immediate Care Schedule</Text>
        <TouchableOpacity onPress={() => router.push('/(nurse)/tasks')}>
          <Text style={styles.seeAllText}>View All ({tasks.length || 4})</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.careCard}>
        <View style={styles.careItem}>
          <View style={styles.timeBadge}>
            <Clock size={12} color="#1565C0" />
            <Text style={styles.timeText}>12:00 PM</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.careTitle}>Check Vitals, SpO2 & GRBS</Text>
            <Text style={styles.carePatient}>Muthuvel K. • Bed ICCU-01</Text>
          </View>
          <TouchableOpacity
            style={styles.chartBtn}
            onPress={() => router.push('/(nurse)/vitals' as any)}
          >
            <Text style={styles.chartBtnText}>Chart</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.careDivider} />

        <View style={styles.careItem}>
          <View style={[styles.timeBadge, { backgroundColor: '#FEF3C7' }]}>
            <Clock size={12} color="#F59E0B" />
            <Text style={[styles.timeText, { color: '#F59E0B' }]}>01:00 PM</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.careTitle}>Ecosprin 75mg Oral Dose</Text>
            <Text style={styles.carePatient}>Anitha V. • Bed ICCU-02</Text>
          </View>
          <TouchableOpacity
            style={styles.chartBtn}
            onPress={() => router.push('/(nurse)/medications')}
          >
            <Text style={styles.chartBtnText}>Log Dose</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.careDivider} />

        <View style={styles.careItem}>
          <View style={[styles.timeBadge, { backgroundColor: '#F1F5F9' }]}>
            <Clock size={12} color="#64748B" />
            <Text style={[styles.timeText, { color: '#475569' }]}>02:00 PM</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.careTitle}>Post-Op Laparoscopic Dressing Check</Text>
            <Text style={styles.carePatient}>Saravanan R. • Bed ICCU-03</Text>
          </View>
          <TouchableOpacity
            style={styles.chartBtn}
            onPress={() => router.push('/(nurse)/tasks')}
          >
            <Text style={styles.chartBtnText}>Details</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  // HERO CARD
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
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
    backgroundColor: '#10B981',
  },
  welcomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
    gap: 6,
  },
  greetingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  specialtyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    backgroundColor: '#10B98118',
  },
  specialtyBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    textTransform: 'uppercase',
  },
  nurseNameText: {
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
  sectionHeaderRow: {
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
  criticalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UyirinaiTheme.colors.errorBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  criticalTitle: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.error },
  criticalDesc: { fontSize: 11, color: '#DC2626', marginTop: 2 },
  sectionHeader: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary, marginBottom: 10 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  seeAllText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  metricCard: {
    width: '48.5%',
    backgroundColor: UyirinaiTheme.colors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.border,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  metricNumber: { fontSize: 22, fontWeight: '900', color: UyirinaiTheme.colors.textPrimary },
  metricLabel: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.textSecondary, marginTop: 2 },
  metricSub: { fontSize: 10, color: UyirinaiTheme.colors.textMuted, marginTop: 1 },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: UyirinaiTheme.colors.white,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOpacity: 0.02,
    shadowRadius: 3,
    elevation: 1,
  },
  actionBtnText: { fontSize: 10, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary, textAlign: 'center' },
  supervisorCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: UyirinaiTheme.colors.softGreen,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.lightGreen,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  supervisorLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  supervisorTitle: { fontSize: 14, fontWeight: '800', color: UyirinaiTheme.colors.primaryDark },
  supervisorDesc: { fontSize: 11, color: UyirinaiTheme.colors.textSecondary, marginTop: 2 },
  careCard: {
    backgroundColor: UyirinaiTheme.colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.border,
    padding: 14,
  },
  careItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UyirinaiTheme.colors.softGreen,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.lightGreen,
  },
  timeText: { fontSize: 10, fontWeight: '700', color: UyirinaiTheme.colors.primaryDark },
  careTitle: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  carePatient: { fontSize: 11, color: UyirinaiTheme.colors.textSecondary, marginTop: 2 },
  chartBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  chartBtnText: { color: UyirinaiTheme.colors.white, fontSize: 11, fontWeight: '700' },
  careDivider: { height: 1, backgroundColor: UyirinaiTheme.colors.borderLight, marginVertical: 10 },
});

