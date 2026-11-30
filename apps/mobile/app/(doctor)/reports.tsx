import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Alert,
} from 'react-native';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  TrendingUp,
  Stethoscope,
  Users,
  BedDouble,
  Pill,
  FlaskConical,
  CheckCircle2,
  Clock,
  Filter,
} from 'lucide-react-native';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { useAuth } from '../../hooks/useAuth';
import { exportDirectoryFile } from '../../services/downloadHelper';
import { UyirinaiTheme } from '../../constants/theme';

type TimeFilter = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL';

export default function DoctorReportsScreen() {
  const workspace = useDoctorWorkspace();
  const { user } = useAuth();

  const [timeFilter, setTimeFilter] = useState<TimeFilter>('TODAY');
  const [exportingFormat, setExportingFormat] = useState<'csv' | 'pdf' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const data = workspace.data;
  const profile = data?.profile;
  const rawCounts = data?.counts ?? {};
  const statsEntries = Object.entries(rawCounts);

  const totalAppts = rawCounts['Total appointments'] ?? 0;
  const todayAppts = rawCounts['Today’s appointments'] ?? 0;
  const completedConsults = rawCounts['Completed consultations'] ?? 0;
  const inpatients = rawCounts['Assigned inpatients'] ?? 0;
  const pendingLabs = rawCounts['Pending lab reports'] ?? 0;
  const pendingRads = rawCounts['Pending radiology reports'] ?? 0;
  const prescriptionsIssued = rawCounts['Prescriptions issued'] ?? 0;
  const labOrdersPlaced = rawCounts['Lab orders placed'] ?? 0;
  const radOrdersPlaced = rawCounts['Radiology orders placed'] ?? 0;
  const followUps = rawCounts['Upcoming follow-ups'] ?? 0;

  const completionRate =
    todayAppts > 0 ? Math.min(100, Math.round((completedConsults / todayAppts) * 100)) : 100;

  const handleExport = async (format: 'csv' | 'pdf') => {
    if (!data || exportingFormat) return;
    setErrorMsg('');
    setExportingFormat(format);

    const preview =
      format === 'pdf' && typeof document !== 'undefined' ? window.open('', '_blank') : undefined;

    try {
      const summaryTitle = `Doctor Clinical Performance - Dr. ${profile?.firstName} ${profile?.lastName}`;
      const headers = ['Clinical Metric / Indicator', 'Count / Measure'];
      const rows = statsEntries.map(([metric, val]) => [metric, String(val)]);

      await exportDirectoryFile(
        format,
        `clinical-report-${profile?.licenseNumber || 'DOC'}`,
        summaryTitle,
        headers,
        rows,
        preview ?? undefined
      );

      Alert.alert(
        'Report Exported',
        `Doctor activity report exported in ${format.toUpperCase()} format successfully.`
      );
    } catch (err) {
      preview?.close();
      setErrorMsg(err instanceof Error ? err.message : 'Could not export report.');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      {/* Header Profile Summary */}
      <View style={styles.headerCard}>
        <View style={styles.headerInfo}>
          <Text style={styles.docName}>
            Dr. {profile?.firstName} {profile?.lastName}
          </Text>
          <Text style={styles.docSpecialty}>
            {profile?.specialization} · {profile?.department}
          </Text>
          <Text style={styles.branchText}>
            {user?.hospitalName || profile?.branch || 'Hospital Branch'} · Reg No: {profile?.licenseNumber || 'N/A'}
          </Text>
        </View>

        {/* Export Buttons */}
        <View style={styles.exportButtonsRow}>
          <Pressable
            style={[styles.exportBtn, styles.csvBtn]}
            onPress={() => void handleExport('csv')}
            disabled={!!exportingFormat}
          >
            {exportingFormat === 'csv' ? (
              <ActivityIndicator size="small" color="#475569" />
            ) : (
              <>
                <FileSpreadsheet size={14} color="#475569" />
                <Text style={styles.csvBtnText}>Export CSV</Text>
              </>
            )}
          </Pressable>

          <Pressable
            style={[styles.exportBtn, styles.pdfBtn]}
            onPress={() => void handleExport('pdf')}
            disabled={!!exportingFormat}
          >
            {exportingFormat === 'pdf' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <FileText size={14} color="#FFFFFF" />
                <Text style={styles.pdfBtnText}>Export PDF</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {/* Date Filter Tabs */}
      <View style={styles.filterRow}>
        {(['TODAY', 'WEEK', 'MONTH', 'ALL'] as const).map((tab) => (
          <Pressable
            key={tab}
            style={[styles.filterTab, timeFilter === tab && styles.activeFilterTab]}
            onPress={() => setTimeFilter(tab)}
          >
            <Text
              style={[
                styles.filterTabText,
                timeFilter === tab && styles.activeFilterTabText,
              ]}
            >
              {tab === 'TODAY'
                ? 'Today'
                : tab === 'WEEK'
                ? 'This Week'
                : tab === 'MONTH'
                ? 'This Month'
                : 'All Time'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Consultation Completion Rate Bar */}
      <View style={styles.card}>
        <View style={styles.rateHeader}>
          <Text style={styles.cardTitle}>OPD Consultation Completion</Text>
          <Text style={styles.ratePercent}>{completionRate}%</Text>
        </View>
        <View style={styles.progressBarTrack}>
          <View style={[styles.progressBarFill, { width: `${completionRate}%` }]} />
        </View>
        <Text style={styles.rateSubtext}>
          {completedConsults} consultations completed out of {todayAppts} scheduled OPD tokens today.
        </Text>
      </View>

      {/* 1. OPD & IPD Clinical Workload Breakdown */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>1. Patient Care Workload</Text>
        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{todayAppts}</Text>
            <Text style={styles.metricLabel}>Today's OPD</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{completedConsults}</Text>
            <Text style={styles.metricLabel}>Completed</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{inpatients}</Text>
            <Text style={styles.metricLabel}>Inpatients (IPD)</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{totalAppts}</Text>
            <Text style={styles.metricLabel}>Total Footfall</Text>
          </View>
        </View>
      </View>

      {/* 2. Diagnostic Orders & Investigation Stats */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>2. Diagnostic Investigations</Text>
        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{labOrdersPlaced}</Text>
            <Text style={styles.metricLabel}>Lab Orders Placed</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, pendingLabs > 0 && { color: '#D97706' }]}>
              {pendingLabs}
            </Text>
            <Text style={styles.metricLabel}>Pending Labs</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{radOrdersPlaced}</Text>
            <Text style={styles.metricLabel}>Scans Ordered</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, pendingRads > 0 && { color: '#9333EA' }]}>
              {pendingRads}
            </Text>
            <Text style={styles.metricLabel}>Pending Scans</Text>
          </View>
        </View>
      </View>

      {/* 3. Pharmacy & Prescriptions */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>3. Pharmacotherapy & Follow-Ups</Text>
        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{prescriptionsIssued}</Text>
            <Text style={styles.metricLabel}>Prescriptions Issued</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{followUps}</Text>
            <Text style={styles.metricLabel}>Follow-Ups Scheduled</Text>
          </View>
        </View>
      </View>

      {/* 4. Complete Audit Measures List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>4. Database Measures Audit</Text>
        {statsEntries.length === 0 ? (
          <Text style={styles.emptyText}>No statistics records found.</Text>
        ) : (
          statsEntries.map(([label, count]) => (
            <View key={label} style={styles.measureRow}>
              <Text style={styles.measureLabel}>{label}</Text>
              <Text style={styles.measureCount}>{count}</Text>
            </View>
          ))
        )}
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
    gap: 12,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  headerInfo: {
    gap: 2,
  },
  docName: {
    fontSize: 17,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  docSpecialty: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  branchText: {
    fontSize: 11,
    color: '#64748B',
  },
  exportButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 10,
  },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  csvBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  csvBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  pdfBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  pdfBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeFilterTab: {
    backgroundColor: UyirinaiTheme.colors.primary,
    borderColor: UyirinaiTheme.colors.primary,
  },
  filterTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  activeFilterTabText: {
    color: '#FFFFFF',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  rateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ratePercent: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primary,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: UyirinaiTheme.colors.primary,
    borderRadius: 4,
  },
  rateSubtext: {
    fontSize: 11.5,
    color: '#64748B',
  },

  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricItem: {
    width: '48.5%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },

  measureRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  measureLabel: {
    fontSize: 12,
    color: '#475569',
  },
  measureCount: {
    fontSize: 13,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
  },
});
