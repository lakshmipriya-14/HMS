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
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FlaskConical,
  History,
  Plus,
  Scan,
  Search,
  Send,
  User,
  X,
} from 'lucide-react-native';
import { apiRequest, mobileApiClient } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { exportDirectoryFile } from '../../services/downloadHelper';
import { UyirinaiTheme } from '../../constants/theme';

type ViewMode = 'ORDERS' | 'REPORTS' | 'NEW_ORDER';
type InvestigationTypeFilter = 'ALL' | 'LAB' | 'SCAN';
type InvestigationStageFilter = 'PENDING' | 'ALL';

function notify(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export function getLabStatusMeta(status?: string): { label: string; bg: string; text: string } {
  switch (String(status || 'ORDERED').toUpperCase()) {
    case 'PAYMENT_PENDING':
      return { label: 'Payment Pending', bg: '#FEF3C7', text: '#B45309' };
    case 'SCHEDULED':
      return { label: 'Scheduled', bg: '#E8F1FC', text: '#1565C0' };
    case 'SAMPLE_COLLECTION_PENDING':
      return { label: 'Sample Collection Pending', bg: '#FEF3C7', text: '#B45309' };
    case 'COLLECTED':
      return { label: 'Collected', bg: '#E0F2F1', text: '#00695C' };
    case 'PROCESSING':
    case 'RECEIVED_IN_LAB':
      return { label: 'Processing', bg: '#DBEAFE', text: '#1D4ED8' };
    case 'RESULTS_ENTERED':
      return { label: 'Results Entered', bg: '#E0F2FE', text: '#0369A1' };
    case 'AWAITING_VERIFICATION':
      return { label: 'Awaiting Verification', bg: '#FEF3C7', text: '#B45309' };
    case 'VERIFICATION_REJECTED':
    case 'REJECTED':
      return { label: 'Verification Rejected', bg: '#FEE2E2', text: '#DC2626' };
    case 'VERIFIED':
      return { label: 'Verified', bg: '#DCFCE7', text: '#15803D' };
    case 'PUBLISHED':
    case 'COMPLETED':
    case 'REPORT_RELEASED':
      return { label: 'Published', bg: '#DCFCE7', text: '#15803D' };
    case 'CANCELLED':
      return { label: 'Cancelled', bg: '#F1F5F9', text: '#64748B' };
    case 'PARTIALLY_COMPLETED':
      return { label: 'Partially Completed', bg: '#E0F2F1', text: '#00897B' };
    case 'REPORT_AMENDED':
      return { label: 'Report Amended', bg: '#E8F1FC', text: '#1565C0' };
    case 'ORDERED':
    default:
      return { label: 'Ordered', bg: '#E8F1FC', text: '#1565C0' };
  }
}

export default function DoctorInvestigationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const workspace = useDoctorWorkspace();
  const params = useLocalSearchParams<{
    patientId?: string;
    patientName?: string;
    uhid?: string;
    mode?: ViewMode;
  }>();

  const [viewMode, setViewMode] = useState<ViewMode>(
    params.mode === 'NEW_ORDER' || params.mode === 'REPORTS' ? params.mode : 'ORDERS',
  );
  const [patientId, setPatientId] = useState(params.patientId || '');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [patientUHID, setPatientUHID] = useState(params.uhid || '');
  const [filterBySelectedPatient, setFilterBySelectedPatient] = useState<boolean>(!!params.patientId);

  // Patient Picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [patientList, setPatientList] = useState<any[]>([]);
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [searchingPatients, setSearchingPatients] = useState(false);

  // Catalogues
  const [labTests, setLabTests] = useState<any[]>([]);
  const [radTests, setRadTests] = useState<any[]>([]);
  const [loadingCatalogue, setLoadingCatalogue] = useState(false);
  const [catalogueSearch, setCatalogueSearch] = useState('');

  // New Order State
  const [orderType, setOrderType] = useState<'LAB' | 'RADIOLOGY'>('LAB');
  const [selectedLabTestIds, setSelectedLabTestIds] = useState<string[]>([]);
  const [selectedRadTestId, setSelectedRadTestId] = useState('');
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [contrastRequired, setContrastRequired] = useState(false);
  const [bodyPart, setBodyPart] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Tracking filters
  const [typeFilter, setTypeFilter] = useState<InvestigationTypeFilter>('ALL');
  const [stageFilter, setStageFilter] = useState<InvestigationStageFilter>('PENDING');

  // Existing Orders & Reports
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [radOrders, setRadOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [exportError, setExportError] = useState('');

  // Report Detail Modal
  const [activeReport, setActiveReport] = useState<any | null>(null);

  useEffect(() => {
    if (params.patientId) {
      setPatientId(params.patientId);
      setPatientName(params.patientName || 'Selected Patient');
      setPatientUHID(params.uhid || '');
      setFilterBySelectedPatient(true);
    }
    if (params.mode === 'NEW_ORDER' || params.mode === 'REPORTS' || params.mode === 'ORDERS') {
      setViewMode(params.mode);
    }
  }, [params.patientId, params.patientName, params.uhid, params.mode]);

  const fetchCatalogues = useCallback(async () => {
    setLoadingCatalogue(true);
    try {
      const [labs, rads] = await Promise.all([
        mobileApiClient.doctor.getLabTests().catch(() => ({ data: [] })),
        mobileApiClient.doctor.getRadiologyTests().catch(() => ({ data: [] })),
      ]);
      const labList = Array.isArray(labs?.data) ? labs.data : [];
      const radList = Array.isArray(rads?.data) ? rads.data : [];
      setLabTests(labList);
      setRadTests(radList);
      if (radList[0] && !selectedRadTestId) setSelectedRadTestId(radList[0].id);
    } finally {
      setLoadingCatalogue(false);
    }
  }, [selectedRadTestId]);

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setLoadingOrders(true);
    setOrdersError('');
    try {
      const targetPatient = filterBySelectedPatient && patientId ? patientId : undefined;
      const [labWorklist, radWorklist] = await Promise.all([
        mobileApiClient.doctor.getLabOrders(targetPatient ? { patientId: targetPatient } : undefined),
        mobileApiClient.doctor.getRadiologyOrders(targetPatient),
      ]);
      setLabOrders(Array.isArray(labWorklist?.data) ? labWorklist.data : []);
      setRadOrders(Array.isArray(radWorklist?.data) ? radWorklist.data : []);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to fetch diagnostic orders.');
    } finally {
      setLoadingOrders(false);
      setRefreshing(false);
    }
  }, [filterBySelectedPatient, patientId]);

  useFocusEffect(
    useCallback(() => {
      void fetchCatalogues();
      void fetchOrders(false);
    }, [fetchCatalogues, fetchOrders]),
  );

  const handleOpenPicker = async () => {
    setPickerOpen(true);
    setSearchingPatients(true);
    try {
      const res = await apiRequest<any[]>('/patients');
      setPatientList(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setPatientList([]);
    } finally {
      setSearchingPatients(false);
    }
  };

  const handlePatientSelect = (p: any) => {
    setPatientId(p.id);
    setPatientName(`${p.firstName} ${p.lastName}`.trim());
    setPatientUHID(p.uhid || '');
    setFilterBySelectedPatient(true);
    setPickerOpen(false);
  };

  const toggleLabTestSelection = (testId: string) => {
    setSelectedLabTestIds((prev) =>
      prev.includes(testId) ? prev.filter((id) => id !== testId) : [...prev, testId],
    );
  };

  const filteredLabCatalogue = useMemo(() => {
    const q = catalogueSearch.trim().toLowerCase();
    if (!q) return labTests;
    return labTests.filter(
      (t) =>
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.testCode || '').toLowerCase().includes(q) ||
        String(t.category || '').toLowerCase().includes(q),
    );
  }, [labTests, catalogueSearch]);

  const filteredPickerPatients = useMemo(() => {
    const q = patientSearchQuery.trim().toLowerCase();
    if (!q) return patientList;
    return patientList.filter((p) => {
      const full = `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase();
      return (
        full.includes(q) ||
        String(p.uhid || '').toLowerCase().includes(q) ||
        String(p.phone || '').toLowerCase().includes(q)
      );
    });
  }, [patientList, patientSearchQuery]);

  const handleCreateOrder = async () => {
    if (!patientId) {
      notify('Patient Required', 'Please select a patient for the diagnostic order.');
      return;
    }

    setSubmitting(true);
    try {
      if (orderType === 'LAB') {
        if (selectedLabTestIds.length === 0) {
          notify('Lab Tests Required', 'Select one or more laboratory tests from the catalogue.');
          return;
        }
        const notesParts = [clinicalIndication.trim(), orderNotes.trim()].filter(Boolean);
        await mobileApiClient.doctor.createLabOrder({
          patientId,
          doctorId: user?.doctorProfileId,
          testIds: selectedLabTestIds,
          priority,
          clinicalNotes: notesParts.join(' · ') || undefined,
        });
        notify('Laboratory Order Submitted', `${selectedLabTestIds.length} test(s) queued in the Laboratory Module.`);
        setSelectedLabTestIds([]);
      } else {
        if (!selectedRadTestId) {
          notify('Radiology Study Required', 'Please choose an imaging study.');
          return;
        }
        await mobileApiClient.doctor.createRadiologyOrder({
          patientId,
          doctorId: user?.doctorProfileId,
          testId: selectedRadTestId,
          priority,
          clinicalIndication: clinicalIndication.trim() || 'Diagnostic imaging assessment',
          specialInstructions: [bodyPart.trim() ? `Region: ${bodyPart.trim()}` : '', contrastRequired ? 'IV Contrast Requested' : '', orderNotes.trim()]
            .filter(Boolean)
            .join(' · ') || undefined,
        });
        notify('Imaging Order Submitted', 'Radiology study queued for imaging department.');
      }

      setClinicalIndication('');
      setOrderNotes('');
      setBodyPart('');
      setViewMode('ORDERS');
      setStageFilter('PENDING');
      await Promise.all([
        fetchOrders(true),
        queryClient.invalidateQueries({ queryKey: ['doctor-pending-labs'] }),
        queryClient.invalidateQueries({ queryKey: ['doctor-pending-scans'] }),
        queryClient.invalidateQueries({ queryKey: ['doctor-workspace'] }),
        queryClient.invalidateQueries({ queryKey: ['doctor-patient-history'] }),
      ]);
    } catch (err) {
      notify('Order Submission Failed', err instanceof Error ? err.message : 'Could not submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelUncollectedLabOrder = async (orderId: string) => {
    try {
      await mobileApiClient.laboratory.updateOrderStatus(orderId, 'CANCELLED', 'Cancelled by ordering physician');
      await Promise.all([
        fetchOrders(true),
        queryClient.invalidateQueries({ queryKey: ['doctor-pending-labs'] }),
        queryClient.invalidateQueries({ queryKey: ['doctor-workspace'] }),
      ]);
      notify('Order Cancelled', 'Laboratory order marked as cancelled.');
    } catch (err) {
      notify('Cancel Unavailable', err instanceof Error ? err.message : 'Unable to cancel laboratory order.');
    }
  };

  const consolidatedInvestigations = useMemo(() => {
    const labRows = labOrders.map((o) => {
      const effectiveStatus = String(o.workflowStatus || o.status || 'ORDERED').toUpperCase();
      const isFinal = Boolean(o.reportReleasedAt) || ['COMPLETED', 'PUBLISHED', 'REPORT_AMENDED', 'CANCELLED', 'REJECTED'].includes(effectiveStatus);
      const testNames = (o.orderItems || []).map((i: any) => i.labTest?.name).filter(Boolean);
      return {
        uid: `lab-${o.id}`,
        id: o.id,
        kind: 'LAB' as const,
        typeLabel: 'Laboratory Test',
        orderNumber: o.orderNumber || o.id.slice(0, 8),
        patientId: o.patient?.id || o.patientId,
        patientName: `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.trim() || 'Patient',
        uhid: o.patient?.uhid || '—',
        investigationName: testNames.join(', ') || 'Laboratory Test Panel',
        orderDate: String(o.createdAt || '').slice(0, 10) || '—',
        createdAtMs: o.createdAt ? new Date(o.createdAt).getTime() : 0,
        priority: String(o.priority || 'ROUTINE'),
        rawStatus: effectiveStatus,
        isPending: !isFinal,
        clinicalNotes: o.clinicalNotes,
        verificationRemarks: o.verificationRemarks,
        raw: o,
      };
    });

    const scanRows = radOrders.map((o) => {
      const effectiveStatus = String(o.status || 'ORDERED').toUpperCase();
      const isFinal = Boolean(o.reportReleasedAt) || ['REPORT_RELEASED', 'COMPLETED', 'CANCELLED'].includes(effectiveStatus);
      return {
        uid: `scan-${o.id}`,
        id: o.id,
        kind: 'SCAN' as const,
        typeLabel: 'Imaging / Scan',
        orderNumber: o.orderNumber || o.id.slice(0, 8),
        patientId: o.patient?.id || o.patientId,
        patientName: `${o.patient?.firstName || ''} ${o.patient?.lastName || ''}`.trim() || 'Patient',
        uhid: o.patient?.uhid || '—',
        investigationName: o.test?.name || 'Imaging Study',
        orderDate: String(o.createdAt || '').slice(0, 10) || '—',
        createdAtMs: o.createdAt ? new Date(o.createdAt).getTime() : 0,
        priority: String(o.priority || 'ROUTINE'),
        rawStatus: effectiveStatus,
        isPending: !isFinal,
        clinicalNotes: o.clinicalIndication,
        verificationRemarks: null,
        raw: o,
      };
    });

    return [...labRows, ...scanRows]
      .filter((row) => typeFilter === 'ALL' || row.kind === typeFilter)
      .filter((row) => (stageFilter === 'PENDING' ? row.isPending : true))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [labOrders, radOrders, typeFilter, stageFilter]);

  const releasedLabReports = useMemo(() => {
    return labOrders
      .filter((o) => Boolean(o.reportReleasedAt) || ['COMPLETED', 'PUBLISHED', 'REPORT_AMENDED'].includes(String(o.workflowStatus || o.status).toUpperCase()))
      .filter((o) => typeFilter !== 'SCAN')
      .sort((a, b) => new Date(b.reportReleasedAt || b.createdAt).getTime() - new Date(a.reportReleasedAt || a.createdAt).getTime());
  }, [labOrders, typeFilter]);

  const releasedScanReports = useMemo(() => {
    return radOrders
      .filter((o) => Boolean(o.reportReleasedAt) || o.status === 'REPORT_RELEASED' || o.findings || o.impression)
      .filter((o) => typeFilter !== 'LAB')
      .sort((a, b) => new Date(b.reportReleasedAt || b.createdAt).getTime() - new Date(a.reportReleasedAt || a.createdAt).getTime());
  }, [radOrders, typeFilter]);

  // Helper: find patient's previous value for a parameter from older released lab reports
  const findPreviousResult = (currentOrder: any, parameterId: string, parameterName: string) => {
    const currentTs = new Date(currentOrder.reportReleasedAt || currentOrder.createdAt || 0).getTime();
    const patId = currentOrder.patient?.id || currentOrder.patientId;
    const older = labOrders
      .filter(
        (o) =>
          o.id !== currentOrder.id &&
          (o.patient?.id || o.patientId) === patId &&
          Boolean(o.reportReleasedAt) &&
          new Date(o.reportReleasedAt || o.createdAt || 0).getTime() < currentTs,
      )
      .sort((a, b) => new Date(b.reportReleasedAt || b.createdAt).getTime() - new Date(a.reportReleasedAt || a.createdAt).getTime());

    for (const prevOrd of older) {
      const match = (prevOrd.results || []).find(
        (r: any) =>
          (parameterId && (r.parameterId === parameterId || r.parameter?.id === parameterId)) ||
          (parameterName && r.parameter?.parameterName === parameterName),
      );
      if (match) {
        return {
          value: match.measuredValue,
          unit: match.unit || match.parameter?.unit || '',
          date: String(prevOrd.reportReleasedAt || prevOrd.createdAt || '').slice(0, 10),
        };
      }
    }
    return null;
  };

  const handleExportReportPdf = async (report: any, isScan: boolean) => {
    setExportError('');
    const preview = typeof document !== 'undefined' ? window.open('', '_blank') : undefined;
    const patName = `${report.patient?.firstName || ''} ${report.patient?.lastName || ''}`.trim();
    const docProfile = workspace.data?.profile;
    const verifier = report.releasedBy ? `${report.releasedBy.firstName} ${report.releasedBy.lastName}` : 'Authorized Laboratory Pathologist';
    const summary = [
      report.orderNumber || 'Report',
      patName ? `${patName} (${report.patient?.uhid || ''})` : report.patient?.uhid || '',
      `Published: ${String(report.reportReleasedAt || report.createdAt || '').slice(0, 10)}`,
      `Verified By: ${verifier}`,
      docProfile ? `Ordering Dr: Dr. ${docProfile.firstName} ${docProfile.lastName}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    try {
      if (isScan) {
        await exportDirectoryFile(
          'pdf',
          report.orderNumber || 'imaging-report',
          summary,
          ['Study', 'Findings', 'Impression', 'Status'],
          [[report.test?.name || 'Imaging Study', report.findings || '—', report.impression || '—', getLabStatusMeta(report.status).label]],
          preview ?? undefined,
        );
      } else {
        const panelNames = (report.orderItems || []).map((i: any) => i.labTest?.name).filter(Boolean).join(', ');
        const headers = ['Test Panel', 'Parameter', 'Measured Value', 'Unit', 'Reference Range', 'Flag'];
        const rows = (report.results || []).map((res: any) => [
          panelNames || 'Laboratory Test',
          res.parameter?.parameterName || 'Parameter',
          res.measuredValue,
          res.unit || res.parameter?.unit || '',
          res.referenceRange || res.parameter?.normalRangeStr || '—',
          res.isCritical ? 'CRITICAL PANIC' : res.isAbnormal ? 'ABNORMAL' : 'Normal',
        ]);
        await exportDirectoryFile(
          'pdf',
          report.orderNumber || 'lab-report',
          summary,
          headers,
          rows.length > 0 ? rows : [[panelNames || 'Laboratory Order', 'Results', 'Pending verification', '', '', '']],
          preview ?? undefined,
        );
      }
    } catch (err) {
      preview?.close();
      setExportError(err instanceof Error ? err.message : 'Unable to export PDF.');
    }
  };

  return (
    <View style={styles.container}>
      {/* Patient Banner */}
      <View style={styles.patientBanner}>
        <View style={styles.patientIconWrap}>
          <User size={20} color={UyirinaiTheme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.patientNameText}>{patientName || 'All My Assigned Orders'}</Text>
          <Text style={styles.patientMetaText}>
            {patientId
              ? `${patientUHID ? `UHID: ${patientUHID} · ` : ''}${filterBySelectedPatient ? 'Filtered to this patient' : 'Showing all patients'}`
              : 'Select a patient to order lab tests or view patient-specific reports'}
          </Text>
        </View>
        {patientId ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              style={styles.changeBtn}
              onPress={() =>
                router.push({ pathname: '/(doctor)/patient-history', params: { id: patientId } } as any)
              }
            >
              <Text style={styles.changeBtnText}>EHR</Text>
            </Pressable>
            <Pressable style={styles.changeBtn} onPress={handleOpenPicker}>
              <Text style={styles.changeBtnText}>Change</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={styles.changeBtn} onPress={handleOpenPicker}>
            <Text style={styles.changeBtnText}>Select Patient</Text>
          </Pressable>
        )}
      </View>

      {/* Mode Tabs */}
      <View style={styles.modeTabsRow}>
        <Pressable
          style={[styles.modeTab, viewMode === 'ORDERS' && styles.activeModeTab]}
          onPress={() => setViewMode('ORDERS')}
        >
          <Text style={[styles.modeTabText, viewMode === 'ORDERS' && styles.activeModeTabText]}>
            Pending Investigations ({consolidatedInvestigations.length})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeTab, viewMode === 'REPORTS' && styles.activeModeTab]}
          onPress={() => setViewMode('REPORTS')}
        >
          <Text style={[styles.modeTabText, viewMode === 'REPORTS' && styles.activeModeTabText]}>
            Lab Reports ({releasedLabReports.length + releasedScanReports.length})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeTab, viewMode === 'NEW_ORDER' && styles.activeModeTab]}
          onPress={() => setViewMode('NEW_ORDER')}
        >
          <Plus size={13} color={viewMode === 'NEW_ORDER' ? '#FFFFFF' : UyirinaiTheme.colors.primary} />
          <Text style={[styles.modeTabText, viewMode === 'NEW_ORDER' && styles.activeModeTabText]}>
            Order Test
          </Text>
        </Pressable>
      </View>

      {/* Type & Scope Filter Strip for Orders / Reports */}
      {viewMode !== 'NEW_ORDER' && (
        <View style={styles.subFilterBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subFilterRow}>
            {[
              { key: 'ALL', label: 'All Types' },
              { key: 'LAB', label: 'Laboratory Test' },
              { key: 'SCAN', label: 'Imaging / Scan' },
            ].map((chip) => {
              const active = typeFilter === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  style={[styles.subChip, active && styles.subChipActive]}
                  onPress={() => setTypeFilter(chip.key as InvestigationTypeFilter)}
                >
                  <Text style={[styles.subChipText, active && styles.subChipTextActive]}>{chip.label}</Text>
                </Pressable>
              );
            })}

            {viewMode === 'ORDERS' && (
              <Pressable
                style={[styles.subChip, stageFilter === 'ALL' && styles.subChipTeal]}
                onPress={() => setStageFilter((p) => (p === 'PENDING' ? 'ALL' : 'PENDING'))}
              >
                <Text style={[styles.subChipText, stageFilter === 'ALL' && styles.subChipTextActive]}>
                  {stageFilter === 'PENDING' ? 'Pending Only' : 'All Statuses'}
                </Text>
              </Pressable>
            )}

            {patientId ? (
              <Pressable
                style={[styles.subChip, filterBySelectedPatient && styles.subChipTeal]}
                onPress={() => setFilterBySelectedPatient((p) => !p)}
              >
                <Text style={[styles.subChipText, filterBySelectedPatient && styles.subChipTextActive]}>
                  {filterBySelectedPatient ? `Patient: ${patientUHID || 'Selected'}` : 'All My Patients'}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      )}

      {!!exportError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{exportError}</Text>
        </View>
      )}

      <ScrollView
        style={styles.contentArea}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchOrders(true);
            }}
            colors={[UyirinaiTheme.colors.primary]}
          />
        }
      >
        {viewMode === 'NEW_ORDER' ? (
          <View style={styles.formCard}>
            <View style={styles.orderTypeSwitch}>
              <Pressable
                style={[styles.orderTypeBtn, orderType === 'LAB' && styles.activeOrderTypeBtn]}
                onPress={() => setOrderType('LAB')}
              >
                <FlaskConical size={16} color={orderType === 'LAB' ? '#FFFFFF' : '#475569'} />
                <Text style={[styles.orderTypeText, orderType === 'LAB' && styles.activeOrderTypeText]}>
                  Laboratory Tests
                </Text>
              </Pressable>

              <Pressable
                style={[styles.orderTypeBtn, orderType === 'RADIOLOGY' && styles.activeOrderTypeBtn]}
                onPress={() => setOrderType('RADIOLOGY')}
              >
                <Scan size={16} color={orderType === 'RADIOLOGY' ? '#FFFFFF' : '#475569'} />
                <Text style={[styles.orderTypeText, orderType === 'RADIOLOGY' && styles.activeOrderTypeText]}>
                  Imaging / Scan
                </Text>
              </Pressable>
            </View>

            {orderType === 'LAB' ? (
              <View style={styles.inputGroup}>
                <View style={styles.rowBetween}>
                  <Text style={styles.inputLabel}>
                    Select One or Multiple Lab Tests ({selectedLabTestIds.length} selected)
                  </Text>
                  {selectedLabTestIds.length > 0 && (
                    <Pressable onPress={() => setSelectedLabTestIds([])}>
                      <Text style={styles.clearLink}>Clear</Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.catalogueSearchBox}>
                  <Search size={14} color="#94A3B8" />
                  <TextInput
                    style={styles.catalogueSearchInput}
                    placeholder="Filter catalogue (CBC, Blood Sugar, Lipid, Thyroid, Urine...)"
                    placeholderTextColor="#94A3B8"
                    value={catalogueSearch}
                    onChangeText={setCatalogueSearch}
                  />
                </View>

                {loadingCatalogue ? (
                  <ActivityIndicator style={{ padding: 16 }} color={UyirinaiTheme.colors.primary} />
                ) : filteredLabCatalogue.length === 0 ? (
                  <Text style={styles.emptySubtitle}>No matching active laboratory tests in hospital catalogue.</Text>
                ) : (
                  <View style={styles.catalogueGrid}>
                    {filteredLabCatalogue.map((t) => {
                      const checked = selectedLabTestIds.includes(t.id);
                      return (
                        <Pressable
                          key={t.id}
                          style={[styles.catalogueCheckItem, checked && styles.catalogueCheckItemActive]}
                          onPress={() => toggleLabTestSelection(t.id)}
                        >
                          <View style={[styles.checkboxBox, checked && styles.checkboxBoxChecked]}>
                            {checked && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.testChipText, checked && styles.activeTestChipText]}>
                              {t.name}
                            </Text>
                            <Text style={styles.testMetaText}>
                              {t.category} · {t.sampleType} · TAT {t.tatHours || 24}h
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Choose Imaging / Scan Study</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.testChipRow}>
                  {radTests.map((t) => (
                    <Pressable
                      key={t.id}
                      style={[styles.testChip, selectedRadTestId === t.id && styles.activeTestChip]}
                      onPress={() => setSelectedRadTestId(t.id)}
                    >
                      <Text
                        style={[
                          styles.testChipText,
                          selectedRadTestId === t.id && { color: '#FFFFFF' },
                        ]}
                      >
                        {t.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <View style={[styles.inputGroup, { marginTop: 10 }]}>
                  <Text style={styles.inputLabel}>Anatomical Body Region</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Chest / Lumbar Spine / Brain"
                    value={bodyPart}
                    onChangeText={setBodyPart}
                  />
                </View>

                <View style={styles.contrastRow}>
                  <Text style={styles.inputLabel}>IV Contrast Required</Text>
                  <Switch
                    value={contrastRequired}
                    onValueChange={setContrastRequired}
                    trackColor={{ false: '#E2E8F0', true: '#FDE047' }}
                    thumbColor={contrastRequired ? '#CA8A04' : '#94A3B8'}
                  />
                </View>
              </View>
            )}

            {/* Priority Selector */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Priority</Text>
              <View style={styles.priorityRow}>
                {(['ROUTINE', 'URGENT', 'STAT'] as const).map((lvl) => (
                  <Pressable
                    key={lvl}
                    style={[
                      styles.priorityBtn,
                      priority === lvl &&
                        (lvl === 'STAT'
                          ? styles.statActiveBtn
                          : lvl === 'URGENT'
                          ? styles.urgentActiveBtn
                          : styles.routineActiveBtn),
                    ]}
                    onPress={() => setPriority(lvl)}
                  >
                    <Text style={[styles.priorityText, priority === lvl && styles.activePriorityText]}>
                      {lvl}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Clinical Reason */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Clinical Reason / Indication</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Suspected condition, symptoms, baseline monitoring..."
                value={clinicalIndication}
                onChangeText={setClinicalIndication}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Additional Notes (Optional)</Text>
              <TextInput
                style={[styles.textInput, styles.multiline]}
                placeholder="Fasting requirement, special instructions..."
                multiline
                numberOfLines={2}
                value={orderNotes}
                onChangeText={setOrderNotes}
              />
            </View>

            <Pressable style={styles.submitOrderBtn} onPress={handleCreateOrder} disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Send size={15} color="#FFFFFF" />
                  <Text style={styles.submitOrderBtnText}>
                    {orderType === 'LAB'
                      ? `Submit Lab Order (${selectedLabTestIds.length} test${selectedLabTestIds.length === 1 ? '' : 's'})`
                      : 'Submit Imaging Order'}
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        ) : viewMode === 'ORDERS' ? (
          <View style={{ gap: 10 }}>
            {loadingOrders ? (
              <ActivityIndicator style={{ padding: 32 }} color={UyirinaiTheme.colors.primary} />
            ) : ordersError ? (
              <Pressable style={styles.emptyCard} onPress={() => void fetchOrders(false)}>
                <AlertTriangle size={28} color="#DC2626" />
                <Text style={styles.emptyTitle}>Failed to Load Investigations</Text>
                <Text style={styles.emptySubtitle}>{ordersError} Tap to retry.</Text>
              </Pressable>
            ) : consolidatedInvestigations.length === 0 ? (
              <View style={styles.emptyCard}>
                <CheckCircle2 size={36} color="#16A34A" />
                <Text style={styles.emptyTitle}>No Investigations Found</Text>
                <Text style={styles.emptySubtitle}>
                  No {stageFilter === 'PENDING' ? 'pending ' : ''}laboratory tests or imaging scans match your current filters.
                </Text>
              </View>
            ) : (
              consolidatedInvestigations.map((item) => {
                const statusMeta = getLabStatusMeta(item.rawStatus);
                const canCancelLab =
                  item.kind === 'LAB' &&
                  ['ORDERED', 'PAYMENT_PENDING', 'SCHEDULED', 'SAMPLE_COLLECTION_PENDING'].includes(item.rawStatus);

                return (
                  <View key={item.uid} style={styles.orderCard}>
                    <View style={styles.orderCardHeader}>
                      <View
                        style={[
                          styles.orderTypeBadge,
                          { backgroundColor: item.kind === 'LAB' ? '#E8F1FC' : '#E0F2F1' },
                        ]}
                      >
                        {item.kind === 'LAB' ? (
                          <FlaskConical size={12} color={UyirinaiTheme.colors.primary} />
                        ) : (
                          <Scan size={12} color={UyirinaiTheme.colors.secondary} />
                        )}
                        <Text
                          style={[
                            styles.orderTypeBadgeText,
                            { color: item.kind === 'LAB' ? UyirinaiTheme.colors.primary : UyirinaiTheme.colors.secondary },
                          ]}
                        >
                          {item.typeLabel}
                        </Text>
                      </View>

                      <Text style={styles.orderNum}>#{item.orderNumber}</Text>

                      <View
                        style={[
                          styles.priorityPill,
                          item.priority.includes('STAT')
                            ? styles.statPill
                            : item.priority === 'URGENT'
                            ? styles.urgentPill
                            : styles.routinePill,
                        ]}
                      >
                        <Text style={styles.priorityPillText}>{item.priority}</Text>
                      </View>
                    </View>

                    <Text style={styles.orderPatientName}>
                      {item.patientName} · Patient ID: {item.uhid}
                    </Text>

                    <Text style={styles.testSummary}>{item.investigationName}</Text>

                    {item.clinicalNotes ? (
                      <Text style={styles.orderNoteText}>Reason: {item.clinicalNotes}</Text>
                    ) : null}

                    {item.verificationRemarks ? (
                      <Text style={styles.rejectNoteText}>Lab Remarks: {item.verificationRemarks}</Text>
                    ) : null}

                    <View style={styles.orderFooter}>
                      <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
                        <Text style={[styles.statusPillText, { color: statusMeta.text }]}>
                          {statusMeta.label}
                        </Text>
                      </View>
                      <Text style={styles.orderTimeText}>Ordered: {item.orderDate}</Text>
                    </View>

                    <View style={styles.cardBottomActions}>
                      {!item.isPending && item.kind === 'LAB' && item.raw.results?.length > 0 && (
                        <Pressable
                          style={styles.viewReportBtn}
                          onPress={() => setActiveReport({ ...item.raw, _kind: 'LAB' })}
                        >
                          <Eye size={13} color={UyirinaiTheme.colors.primary} />
                          <Text style={styles.viewReportBtnText}>View Report</Text>
                        </Pressable>
                      )}
                      {canCancelLab && (
                        <Pressable
                          style={styles.cancelOrderBtn}
                          onPress={() => void handleCancelUncollectedLabOrder(item.id)}
                        >
                          <Text style={styles.cancelOrderBtnText}>Cancel Order</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {loadingOrders ? (
              <ActivityIndicator style={{ padding: 32 }} color={UyirinaiTheme.colors.primary} />
            ) : releasedLabReports.length === 0 && releasedScanReports.length === 0 ? (
              <View style={styles.emptyCard}>
                <FileText size={36} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No Finalized Reports Yet</Text>
                <Text style={styles.emptySubtitle}>
                  Verified and published laboratory & imaging reports will appear here automatically.
                </Text>
              </View>
            ) : (
              <>
                {releasedLabReports.map((rep) => {
                  const statusMeta = getLabStatusMeta(rep.workflowStatus || rep.status);
                  const testNames = (rep.orderItems || []).map((i: any) => i.labTest?.name).filter(Boolean).join(', ');
                  return (
                    <View key={`rep-${rep.id}`} style={styles.reportCard}>
                      <View style={styles.reportHeader}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                            <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
                              <Text style={[styles.statusPillText, { color: statusMeta.text }]}>
                                {statusMeta.label}
                              </Text>
                            </View>
                            <Text style={styles.orderTimeText}>#{rep.orderNumber}</Text>
                          </View>
                          <Text style={styles.reportPatientName}>
                            {rep.patient?.firstName} {rep.patient?.lastName} ({rep.patient?.uhid})
                          </Text>
                          <Text style={styles.reportTestName}>{testNames || 'Laboratory Analysis Report'}</Text>
                          <Text style={styles.orderTimeText}>
                            Published: {String(rep.reportReleasedAt || rep.createdAt || '').slice(0, 10)}
                            {rep.releasedBy ? ` · Verified by ${rep.releasedBy.firstName} ${rep.releasedBy.lastName}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.reportResultsPreview}>
                        {(rep.results || []).slice(0, 4).map((res: any, idx: number) => {
                          const prev = findPreviousResult(rep, res.parameterId || res.parameter?.id, res.parameter?.parameterName);
                          return (
                            <View key={idx} style={styles.previewResultRow}>
                              <Text
                                style={[
                                  styles.resultParamText,
                                  res.isAbnormal && styles.abnormalResultText,
                                ]}
                              >
                                • {res.parameter?.parameterName || 'Parameter'}: {res.measuredValue}{' '}
                                {res.unit || res.parameter?.unit || ''} (Ref:{' '}
                                {res.referenceRange || res.parameter?.normalRangeStr || '—'})
                                {res.isCritical ? ' [CRITICAL]' : res.isAbnormal ? ' [ABNORMAL]' : ''}
                              </Text>
                              {prev ? (
                                <Text style={styles.prevCompareText}>
                                  Prev ({prev.date}): {prev.value} {prev.unit}
                                </Text>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.reportCardActions}>
                        <Pressable
                          style={styles.viewReportBtn}
                          onPress={() => setActiveReport({ ...rep, _kind: 'LAB' })}
                        >
                          <Eye size={14} color={UyirinaiTheme.colors.primary} />
                          <Text style={styles.viewReportBtnText}>Full Report</Text>
                        </Pressable>

                        <Pressable
                          style={styles.downloadPdfBtn}
                          onPress={() => void handleExportReportPdf(rep, false)}
                        >
                          <Download size={14} color="#FFFFFF" />
                          <Text style={styles.downloadPdfText}>Download PDF</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}

                {releasedScanReports.map((rep) => (
                  <View key={`radrep-${rep.id}`} style={styles.reportCard}>
                    <View style={styles.reportHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.reportPatientName}>
                          {rep.patient?.firstName} {rep.patient?.lastName} ({rep.patient?.uhid})
                        </Text>
                        <Text style={styles.reportTestName}>{rep.test?.name || 'Radiology Scan'}</Text>
                        <Text style={styles.orderTimeText}>
                          Published: {String(rep.reportReleasedAt || rep.createdAt || '').slice(0, 10)}
                        </Text>
                      </View>
                    </View>

                    {rep.impression ? (
                      <Text style={styles.impressionText} numberOfLines={2}>
                        Impression: {rep.impression}
                      </Text>
                    ) : null}

                    <View style={styles.reportCardActions}>
                      <Pressable
                        style={styles.viewReportBtn}
                        onPress={() => setActiveReport({ ...rep, _kind: 'SCAN' })}
                      >
                        <Eye size={14} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.viewReportBtnText}>View</Text>
                      </Pressable>
                      <Pressable
                        style={styles.downloadPdfBtn}
                        onPress={() => void handleExportReportPdf(rep, true)}
                      >
                        <Download size={14} color="#FFFFFF" />
                        <Text style={styles.downloadPdfText}>Download PDF</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </>
            )}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Patient Picker Modal */}
      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Patient</Text>
              <Pressable onPress={() => setPickerOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.catalogueSearchBox}>
              <Search size={14} color="#94A3B8" />
              <TextInput
                style={styles.catalogueSearchInput}
                placeholder="Search by Name, UHID, or Phone..."
                value={patientSearchQuery}
                onChangeText={setPatientSearchQuery}
              />
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {searchingPatients ? (
                <ActivityIndicator style={{ padding: 24 }} color={UyirinaiTheme.colors.primary} />
              ) : filteredPickerPatients.length === 0 ? (
                <Text style={{ textAlign: 'center', padding: 24, color: '#64748B' }}>No patients found.</Text>
              ) : (
                filteredPickerPatients.map((p) => (
                  <Pressable key={p.id} style={styles.pickerRow} onPress={() => handlePatientSelect(p)}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerName}>
                        {p.firstName} {p.lastName}
                      </Text>
                      <Text style={styles.pickerMeta}>
                        UHID: {p.uhid} {p.phone ? `· ${p.phone}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.selectText}>Select →</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Report Details Viewer Modal */}
      {activeReport && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setActiveReport(null)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalSheet, { maxHeight: '85%' }]}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>
                    {activeReport._kind === 'SCAN' ? 'Imaging Report' : 'Laboratory Report Certificate'}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {activeReport.patient?.firstName} {activeReport.patient?.lastName} ({activeReport.patient?.uhid}) · #
                    {activeReport.orderNumber}
                  </Text>
                </View>
                <Pressable onPress={() => setActiveReport(null)}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ paddingVertical: 6 }}>
                <View style={styles.reportSectionBox}>
                  <Text style={styles.reportSectionTitle}>VERIFICATION & TIMESTAMPS</Text>
                  <Text style={styles.reportTextVal}>
                    Status: {getLabStatusMeta(activeReport.workflowStatus || activeReport.status).label}
                  </Text>
                  <Text style={styles.reportTextVal}>
                    Published: {String(activeReport.reportReleasedAt || activeReport.createdAt || '').slice(0, 16).replace('T', ' ')}
                  </Text>
                  {activeReport.releasedBy ? (
                    <Text style={styles.reportTextVal}>
                      Authorized By: {activeReport.releasedBy.firstName} {activeReport.releasedBy.lastName}
                    </Text>
                  ) : null}
                </View>

                {activeReport.findings ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>RADIOLOGICAL FINDINGS</Text>
                    <Text style={styles.reportTextVal}>{activeReport.findings}</Text>
                  </View>
                ) : null}

                {activeReport.impression ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>CLINICAL IMPRESSION</Text>
                    <Text style={styles.reportTextVal}>{activeReport.impression}</Text>
                  </View>
                ) : null}

                {activeReport.results && activeReport.results.length > 0 ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>MEASURED PARAMETERS</Text>
                    {activeReport.results.map((res: any, i: number) => {
                      const prev = findPreviousResult(
                        activeReport,
                        res.parameterId || res.parameter?.id,
                        res.parameter?.parameterName,
                      );
                      return (
                        <View key={i} style={styles.paramDetailBlock}>
                          <View style={styles.paramResultRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.paramName}>{res.parameter?.parameterName || 'Test Parameter'}</Text>
                              <Text style={styles.paramRangeSub}>
                                Ref Range: {res.referenceRange || res.parameter?.normalRangeStr || '—'}{' '}
                                {res.unit || res.parameter?.unit || ''}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end' }}>
                              <Text
                                style={[
                                  styles.paramVal,
                                  res.isCritical
                                    ? { color: '#DC2626', fontWeight: '900' }
                                    : res.isAbnormal && { color: '#D97706', fontWeight: '800' },
                                ]}
                              >
                                {res.measuredValue} {res.unit || res.parameter?.unit || ''}
                              </Text>
                              {(res.isCritical || res.isAbnormal) && (
                                <Text style={styles.abnormalFlagText}>
                                  {res.isCritical ? 'CRITICAL PANIC' : 'ABNORMAL'}
                                </Text>
                              )}
                            </View>
                          </View>
                          {prev ? (
                            <View style={styles.compareRow}>
                              <History size={11} color="#475569" />
                              <Text style={styles.prevCompareText}>
                                Previous Result ({prev.date}): {prev.value} {prev.unit}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </ScrollView>

              <Pressable
                style={[styles.downloadPdfBtn, { marginTop: 10, paddingVertical: 11, justifyContent: 'center' }]}
                onPress={() => void handleExportReportPdf(activeReport, activeReport._kind === 'SCAN')}
              >
                <Download size={15} color="#FFFFFF" />
                <Text style={styles.downloadPdfText}>Download Report PDF</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  patientBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  patientIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E8F1FC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  patientNameText: { fontSize: 14.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  patientMetaText: { fontSize: 11, color: '#64748B', marginTop: 1 },
  changeBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#E8F1FC' },
  changeBtnText: { fontSize: 11.5, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  modeTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  modeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  activeModeTab: { backgroundColor: UyirinaiTheme.colors.primary },
  modeTabText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  activeModeTabText: { color: '#FFFFFF' },
  subFilterBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingVertical: 7,
  },
  subFilterRow: { paddingHorizontal: 14, gap: 6, flexDirection: 'row', alignItems: 'center' },
  subChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  subChipActive: { backgroundColor: UyirinaiTheme.colors.primary, borderColor: UyirinaiTheme.colors.primary },
  subChipTeal: { backgroundColor: UyirinaiTheme.colors.secondary, borderColor: UyirinaiTheme.colors.secondary },
  subChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  subChipTextActive: { color: '#FFFFFF' },
  errorBanner: { backgroundColor: '#FEE2E2', paddingHorizontal: 16, paddingVertical: 8 },
  errorBannerText: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
  contentArea: { flex: 1 },
  contentContainer: { padding: 16, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  orderTypeSwitch: { flexDirection: 'row', gap: 8 },
  orderTypeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeOrderTypeBtn: { backgroundColor: UyirinaiTheme.colors.primary, borderColor: UyirinaiTheme.colors.primary },
  orderTypeText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  activeOrderTypeText: { color: '#FFFFFF' },
  inputGroup: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clearLink: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  catalogueSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 4,
  },
  catalogueSearchInput: { flex: 1, fontSize: 12.5, color: '#183153' },
  catalogueGrid: { gap: 6 },
  catalogueCheckItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  catalogueCheckItemActive: { backgroundColor: '#E8F1FC', borderColor: UyirinaiTheme.colors.primary },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxBoxChecked: { backgroundColor: UyirinaiTheme.colors.primary, borderColor: UyirinaiTheme.colors.primary },
  testChipRow: { flexDirection: 'row' },
  testChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 8,
  },
  activeTestChip: { backgroundColor: UyirinaiTheme.colors.primary, borderColor: UyirinaiTheme.colors.primary },
  testChipText: { fontSize: 12.5, fontWeight: '700', color: '#183153' },
  activeTestChipText: { color: UyirinaiTheme.colors.primaryDark },
  testMetaText: { fontSize: 10.5, color: '#64748B', marginTop: 1 },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#183153',
  },
  multiline: { minHeight: 62, textAlignVertical: 'top' },
  contrastRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  priorityRow: { flexDirection: 'row', gap: 8 },
  priorityBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  routineActiveBtn: { backgroundColor: UyirinaiTheme.colors.primary, borderColor: UyirinaiTheme.colors.primary },
  urgentActiveBtn: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  statActiveBtn: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  priorityText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  activePriorityText: { color: '#FFFFFF' },
  submitOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  submitOrderBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 5,
  },
  orderCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  orderTypeBadgeText: { fontSize: 10.5, fontWeight: '800' },
  orderNum: { fontSize: 12, fontWeight: '700', color: '#475569', flex: 1 },
  priorityPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  routinePill: { backgroundColor: '#F1F5F9' },
  urgentPill: { backgroundColor: '#FEF3C7' },
  statPill: { backgroundColor: '#FEE2E2' },
  priorityPillText: { fontSize: 10, fontWeight: '800', color: '#334155' },
  orderPatientName: { fontSize: 13.5, fontWeight: '800', color: '#183153', marginTop: 2 },
  testSummary: { fontSize: 12.5, fontWeight: '700', color: UyirinaiTheme.colors.primaryDark },
  orderNoteText: { fontSize: 11.5, color: '#475569' },
  rejectNoteText: { fontSize: 11.5, color: '#DC2626', fontWeight: '600' },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8 },
  statusPillText: { fontSize: 10.5, fontWeight: '800' },
  orderTimeText: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  cardBottomActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  cancelOrderBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
  cancelOrderBtnText: { fontSize: 11, fontWeight: '700', color: '#DC2626' },
  reportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  reportHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  reportPatientName: { fontSize: 14, fontWeight: '800', color: '#183153' },
  reportTestName: { fontSize: 12.5, fontWeight: '700', color: UyirinaiTheme.colors.primary, marginTop: 2 },
  reportResultsPreview: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10, gap: 5 },
  previewResultRow: { gap: 2 },
  resultParamText: { fontSize: 12, color: '#334155', fontWeight: '600' },
  abnormalResultText: { color: '#DC2626', fontWeight: '800' },
  prevCompareText: { fontSize: 11, color: '#64748B', marginLeft: 8 },
  impressionText: { fontSize: 12, color: '#334155', lineHeight: 17 },
  reportCardActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  viewReportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#E8F1FC',
  },
  viewReportBtnText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  downloadPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.secondary,
  },
  downloadPdfText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 28,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  emptySubtitle: { fontSize: 12, color: '#64748B', textAlign: 'center' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 15.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  modalSubtitle: { fontSize: 12, color: '#64748B' },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  pickerName: { fontSize: 13.5, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  pickerMeta: { fontSize: 11, color: '#64748B' },
  selectText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  reportSectionBox: {
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    gap: 4,
  },
  reportSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  reportTextVal: { fontSize: 12.5, color: '#0F172A', lineHeight: 18 },
  paramDetailBlock: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 3,
  },
  paramResultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  paramName: { fontSize: 12.5, fontWeight: '700', color: '#183153' },
  paramRangeSub: { fontSize: 11, color: '#64748B' },
  paramVal: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  abnormalFlagText: { fontSize: 10, fontWeight: '800', color: '#DC2626', marginTop: 1 },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});
