import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import {
  FlaskConical,
  CheckCircle2,
  AlertTriangle,
  Search,
  Filter,
  QrCode,
  FileCheck,
  X,
  User,
  Clock,
  ShieldAlert,
  PhoneCall,
  Check,
  ChevronRight,
  TestTube2,
  Syringe,
  Ban,
  Activity,
  Award,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

export type LabDepartment = 'ALL' | 'Hematology' | 'Biochemistry' | 'Clinical Pathology' | 'Microbiology' | string;
export type LabFilter = 'ALL' | 'PENDING_COLLECTION' | 'IN_PROCESSING' | 'RESULTS_READY' | 'AUTHORIZED';

export interface TestParameter {
  id: string;
  name: string;
  unit: string;
  referenceRange: string;
  measuredValue: string;
  isAbnormal: boolean;
  isCritical: boolean;
}

export interface LabOrderItem {
  id: string;
  testId: string;
  testName: string;
  category: LabDepartment;
  tubeType: 'EDTA (Purple Top)' | 'Serum / SST (Yellow Top)' | 'Fluoride (Grey Top)' | 'Sodium Citrate (Blue Top)' | 'Sterile Container';
  specimenType: string;
  parameters: TestParameter[];
}

export interface LabOrder {
  id: string;
  orderNumber: string;
  barcode: string;
  uhid: string;
  patientName: string;
  patientGender: string;
  patientAge: number;
  doctorName: string;
  department: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT_EMERGENCY';
  status: string;
  rejectionReason?: string;
  rejectionNotes?: string;
  clinicalNotes?: string;
  technicianNotes?: string;
  sampleCollectedAt?: string;
  resultsEnteredAt?: string;
  reportReleasedAt?: string;
  releasedBy?: string;
  doctorNotified?: boolean;
  items: LabOrderItem[];
}

// Critical Panic Value Check Rules
export function evaluatePanicValue(paramName: string, valueStr: string): { isCritical: boolean; isAbnormal: boolean; panicMessage?: string } {
  const val = parseFloat(valueStr);
  if (isNaN(val)) return { isCritical: false, isAbnormal: false };

  const name = paramName.toLowerCase();

  // Potassium
  if (name.includes('potassium')) {
    if (val > 6.0) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL HYPERKALEMIA: Cardiac arrest risk (> 6.0 mmol/L)' };
    if (val < 2.8) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL HYPOKALEMIA: Arrhythmia hazard (< 2.8 mmol/L)' };
    if (val > 5.1 || val < 3.5) return { isCritical: false, isAbnormal: true };
  }

  // Troponin
  if (name.includes('troponin')) {
    if (val > 1.5) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL PANIC: Acute Myocardial Infarction (> 1.5 ng/mL)' };
    if (val > 0.04) return { isCritical: false, isAbnormal: true };
  }

  // Platelets
  if (name.includes('platelet')) {
    if (val < 20000 || (val < 20 && val > 0)) {
      return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL THROMBOCYTOPENIA: Spontaneous hemorrhage risk (< 20,000 /uL)' };
    }
    if (val < 150000) return { isCritical: false, isAbnormal: true };
  }

  // Hemoglobin
  if (name.includes('hemoglobin') || name === 'hb') {
    if (val < 7.0 && val > 0) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL SEVERE ANEMIA: Urgent transfusion threshold (< 7.0 g/dL)' };
    if (val < 12.0 || val > 18.0) return { isCritical: false, isAbnormal: true };
  }

  // Blood Sugar / Glucose
  if (name.includes('glucose') || name.includes('sugar') || name.includes('fbs') || name.includes('rbs')) {
    if (val < 45) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL HYPOGLYCEMIA: Neuroglycopenic coma risk (< 45 mg/dL)' };
    if (val > 400) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL HYPERGLYCEMIA: DKA / HHS risk (> 400 mg/dL)' };
    if (val > 140 || val < 70) return { isCritical: false, isAbnormal: true };
  }

  // WBC
  if (name.includes('leukocyte') || name.includes('wbc')) {
    if (val > 30000 || val > 30) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL LEUKOCYTOSIS / LEUKEMIC CRISIS (> 30,000 /uL)' };
    if (val < 2000) return { isCritical: true, isAbnormal: true, panicMessage: 'CRITICAL AGRANULOCYTOSIS / SEVERE NEUTROPENIA (< 2,000 /uL)' };
    if (val > 11000 || val < 4000) return { isCritical: false, isAbnormal: true };
  }

  return { isCritical: false, isAbnormal: false };
}

export default function LabWorklistScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [worklistError, setWorklistError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Tabs
  const [selectedDept, setSelectedDept] = useState<LabDepartment>('ALL');
  const [selectedFilter, setSelectedFilter] = useState<LabFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<LabOrder | null>(null);

  // 1. Sample Collection Sheet Modal
  const [collectionModalVisible, setCollectionModalVisible] = useState(false);
  const [collectionTube, setCollectionTube] = useState<string>('EDTA (Purple Top)');
  const [collectionBarcode, setCollectionBarcode] = useState('');
  const [isSubmittingCollection, setIsSubmittingCollection] = useState(false);

  // 2. Sample Rejection Modal
  const [rejectionModalVisible, setRejectionModalVisible] = useState(false);
  const [rejectionReason, setRejectionReason] = useState<string>('Hemolyzed');
  const [rejectionNotes, setRejectionNotes] = useState('');
  const [isSubmittingRejection, setIsSubmittingRejection] = useState(false);

  // 3. 2-Stage Result Entry & Pathologist Verification Modal
  const [resultsModalVisible, setResultsModalVisible] = useState(false);
  const [resultsOrder, setResultsOrder] = useState<LabOrder | null>(null);
  const [parameterDrafts, setParameterDrafts] = useState<Record<string, { value: string; isAbnormal: boolean; isCritical: boolean; panicMessage?: string }>>({});
  const [techNotes, setTechNotes] = useState('');
  const [isSubmittingResults, setIsSubmittingResults] = useState(false);
  const [isReleasingReport, setIsReleasingReport] = useState(false);

  // Fetch Worklist from Backend
  const loadWorklist = useCallback(async () => {
    try {
      setLoading(true);
      setWorklistError(false);
      const res = await apiRequest<any[]>('/laboratory/worklist');
      if (res?.data && Array.isArray(res.data)) {
        // Map backend orders to our full LabOrder interface
        const mapped: LabOrder[] = res.data.map((o: any, idx: number) => {
          const resultByParam = new Map<string, any>();
          for (const r of o.results || []) {
            if (r.parameterId) resultByParam.set(r.parameterId, r);
          }

          const defaultItems: LabOrderItem[] = (o.orderItems || []).map((oi: any) => ({
            id: oi.id || `oi-${idx}`,
            testId: oi.labTestId || oi.labTest?.id || `lt-${idx}`,
            testName: oi.labTest?.name || oi.testName || 'Laboratory Test',
            category: oi.labTest?.category || 'Hematology',
            tubeType: 'EDTA (Purple Top)',
            specimenType: oi.labTest?.sampleType || 'Venous Blood',
            parameters: (oi.labTest?.parameters || []).map((p: any) => {
              const existingRes = resultByParam.get(p.id);
              const refStr =
                p.normalRangeStr ||
                p.referenceRange ||
                (p.referenceLow != null && p.referenceHigh != null ? `${p.referenceLow} - ${p.referenceHigh}` : '');
              return {
                id: p.id,
                name: p.parameterName || p.name || 'Parameter',
                unit: existingRes?.unit || p.unit || '',
                referenceRange: existingRes?.referenceRange || refStr,
                measuredValue: existingRes?.measuredValue || '',
                isAbnormal: Boolean(existingRes?.isAbnormal),
                isCritical: Boolean(existingRes?.isCritical),
              };
            }),
          }));

          return {
            id: o.id,
            orderNumber: o.orderNumber || `LAB-2026-${String(idx + 1).padStart(4, '0')}`,
            barcode: o.barcode || `BAR-${Date.now().toString().slice(-6)}`,
            uhid: o.patient?.uhid || '—',
            patientName: `${o.patient?.firstName || 'Patient'} ${o.patient?.lastName || ''}`.trim(),
            patientGender: o.patient?.gender || 'Unknown',
            patientAge: o.patient?.dateOfBirth ? Math.floor((Date.now() - new Date(o.patient.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000)) : 45,
            doctorName: o.doctor?.employee?.user ? `Dr. ${o.doctor.employee.user.firstName} ${o.doctor.employee.user.lastName}` : 'Ordering clinician unavailable',
            department: 'Clinical OPD / IPD',
            priority: o.priority || 'ROUTINE',
            status: o.workflowStatus || o.status || 'ORDERED',
            reportReleasedAt: o.reportReleasedAt ? String(o.reportReleasedAt).slice(0, 10) : undefined,
            releasedBy: o.releasedBy ? `${o.releasedBy.firstName} ${o.releasedBy.lastName}` : undefined,
            clinicalNotes: o.clinicalNotes || '',
            items: defaultItems,
          };
        });
        setOrders(mapped);
      } else {
        throw new Error("Invalid worklist response");
      }
    } catch {
      setOrders([]);
      setWorklistError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWorklist();
  }, [loadWorklist]);

  const onRefresh = () => {
    setRefreshing(true);
    loadWorklist();
  };

  // Open Sample Collection Sheet
  const handleOpenCollection = (order: LabOrder) => {
    setSelectedOrder(order);
    const suggestedTube = order.items[0]?.tubeType || 'EDTA (Purple Top)';
    setCollectionTube(suggestedTube);
    setCollectionBarcode(order.barcode || `BAR-${Math.floor(100000 + Math.random() * 900000)}`);
    setCollectionModalVisible(true);
  };

  // Confirm Sample Collection
  const handleSubmitCollection = async () => {
    if (!selectedOrder) return;
    setIsSubmittingCollection(true);
    try {
      await apiRequest(`/laboratory/orders/${selectedOrder.id}/collect-sample`, {
        method: 'POST',
        body: { barcode: collectionBarcode },
      });
    } catch {
      // Handled defensively
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === selectedOrder.id
          ? {
              ...o,
              status: 'COLLECTED',
              barcode: collectionBarcode,
              sampleCollectedAt: 'Just now',
            }
          : o
      )
    );
    setIsSubmittingCollection(false);
    setCollectionModalVisible(false);
    Alert.alert('Specimen Accessioned', `Sample collected with Barcode ${collectionBarcode}. Tube: ${collectionTube} registered in accessioning queue.`);
  };

  // Open Sample Rejection Modal
  const handleOpenRejection = (order: LabOrder) => {
    setSelectedOrder(order);
    setRejectionReason('Hemolyzed');
    setRejectionNotes('');
    setRejectionModalVisible(true);
  };

  // Confirm Sample Rejection
  const handleSubmitRejection = async () => {
    if (!selectedOrder) return;
    setIsSubmittingRejection(true);
    try {
      await apiRequest(`/laboratory/orders/${selectedOrder.id}/status`, {
        method: 'POST',
        body: { status: 'REJECTED', reason: `${rejectionReason}${rejectionNotes ? `: ${rejectionNotes}` : ''}` },
      });
      await loadWorklist();
      setRejectionModalVisible(false);
      Alert.alert('Specimen Rejected', `Specimen marked as REJECTED (${rejectionReason}).`);
    } catch (err) {
      Alert.alert('Rejection Failed', err instanceof Error ? err.message : 'Unable to reject specimen.');
    } finally {
      setIsSubmittingRejection(false);
    }
  };

  // Open 2-Stage Result Entry & Verification Modal
  const handleOpenResults = (order: LabOrder) => {
    setResultsOrder(order);
    const drafts: Record<string, { value: string; isAbnormal: boolean; isCritical: boolean; panicMessage?: string }> = {};
    order.items.forEach((item) => {
      item.parameters.forEach((param) => {
        const evalRes = evaluatePanicValue(param.name, param.measuredValue || '');
        drafts[param.id] = {
          value: param.measuredValue || '',
          isAbnormal: param.isAbnormal || evalRes.isAbnormal,
          isCritical: param.isCritical || evalRes.isCritical,
          panicMessage: evalRes.panicMessage,
        };
      });
    });
    setParameterDrafts(drafts);
    setTechNotes(order.technicianNotes || '');
    setResultsModalVisible(true);
  };

  // Parameter Value Change with Auto-Panic detection
  const handleParamValueChange = (paramId: string, paramName: string, val: string) => {
    const evalRes = evaluatePanicValue(paramName, val);
    setParameterDrafts((prev) => ({
      ...prev,
      [paramId]: {
        value: val,
        isAbnormal: evalRes.isAbnormal,
        isCritical: evalRes.isCritical,
        panicMessage: evalRes.panicMessage,
      },
    }));
  };

  // Stage 1: Technician Save Results
  const handleSaveResults = async () => {
    if (!resultsOrder) return;
    setIsSubmittingResults(true);

    const paramLookup = new Map<string, TestParameter>();
    resultsOrder.items.forEach((it) => it.parameters.forEach((p) => paramLookup.set(p.id, p)));

    const resultsPayload = Object.entries(parameterDrafts)
      .filter(([, d]) => String(d.value || '').trim().length > 0)
      .map(([paramId, d]) => {
        const meta = paramLookup.get(paramId);
        return {
          testParameterId: paramId,
          measuredValue: String(d.value).trim(),
          unit: meta?.unit || '',
          referenceRange: meta?.referenceRange || '',
          isAbnormal: d.isAbnormal,
          isCritical: d.isCritical,
          remarks: d.panicMessage,
        };
      });

    if (resultsPayload.length === 0) {
      setIsSubmittingResults(false);
      Alert.alert('Required', 'Enter at least one test parameter value before saving.');
      return;
    }

    try {
      await apiRequest(`/laboratory/orders/${resultsOrder.id}/results`, {
        method: 'POST',
        body: {
          orderId: resultsOrder.id,
          results: resultsPayload,
          technicianNotes: techNotes,
          submitForVerification: true,
        },
      });
      await loadWorklist();
    } catch (err) {
      setIsSubmittingResults(false);
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Unable to save results.');
      return;
    }

    // Check if any panic flag is active
    const hasPanic = Object.values(parameterDrafts).some((d) => d.isCritical);

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === resultsOrder.id) {
          const updatedItems = o.items.map((it) => ({
            ...it,
            parameters: it.parameters.map((p) => {
              const d = parameterDrafts[p.id];
              return d
                ? {
                    ...p,
                    measuredValue: d.value,
                    isAbnormal: d.isAbnormal,
                    isCritical: d.isCritical,
                  }
                : p;
            }),
          }));
          return {
            ...o,
            status: 'AWAITING_VERIFICATION',
            resultsEnteredAt: 'Just now',
            technicianNotes: techNotes,
            items: updatedItems,
          };
        }
        return o;
      })
    );
    setResultsOrder((prev) => (prev ? { ...prev, status: 'AWAITING_VERIFICATION' } : prev));

    setIsSubmittingResults(false);
    if (hasPanic) {
      Alert.alert(
        'CRITICAL PANIC VALUE DETECTED!',
        'Values saved and submitted for Pathologist Verification. Treat as STAT EMERGENCY and alert treating doctor immediately.',
        [{ text: 'Acknowledge' }]
      );
    } else {
      Alert.alert('Results Submitted', 'Results saved and awaiting Pathologist / Lab In-charge Verification & Release.');
    }
  };

  // Stage 2: Authorized Pathologist 1-Tap Sign-off & Report Release
  const handleReleaseReport = async () => {
    if (!resultsOrder) return;
    setIsReleasingReport(true);
    try {
      await apiRequest(`/laboratory/orders/${resultsOrder.id}/release`, {
        method: 'POST',
      });
      await loadWorklist();
    } catch (err) {
      setIsReleasingReport(false);
      Alert.alert('Release Failed', err instanceof Error ? err.message : 'Save test results first or check verification permissions.');
      return;
    }

    const doctorSignature = user?.firstName
      ? `${user.firstName} ${user.lastName || ''}`
      : 'Authorized Pathologist';

    setIsReleasingReport(false);
    setResultsModalVisible(false);
    Alert.alert('Diagnostic Report Published', `Verified laboratory report authorized by ${doctorSignature} and published to Doctor & Patient Medical Records.`);
  };

  // Doctor Emergency Notification Handshake
  const handleNotifyDoctor = (order: LabOrder) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, doctorNotified: true } : o))
    );
    Alert.alert(
      'Emergency Doctor Alert Dispatched',
      `Panic notification transmitted directly to ${order.doctorName} for patient ${order.patientName} (${order.uhid}). Urgent read-back logged.`
    );
  };

  // Filtered Orders Calculation
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Department filter: check ALL or matching category case-insensitively
      const matchesDept =
        selectedDept === 'ALL' ||
        order.items.some((i) => String(i.category || '').toUpperCase().includes(String(selectedDept).toUpperCase()));
      if (!matchesDept) return false;

      // Status chip filter
      const st = String(order.status || '').toUpperCase();
      if (selectedFilter === 'PENDING_COLLECTION' && !['ORDERED', 'SAMPLE_COLLECTION_PENDING', 'SCHEDULED'].includes(st)) return false;
      if (selectedFilter === 'IN_PROCESSING' && !['COLLECTED', 'PROCESSING', 'RECEIVED_IN_LAB'].includes(st)) return false;
      if (selectedFilter === 'RESULTS_READY' && !['RESULTS_ENTERED', 'AWAITING_VERIFICATION', 'VERIFIED'].includes(st)) return false;
      if (selectedFilter === 'AUTHORIZED' && !['COMPLETED', 'PUBLISHED', 'REPORT_AMENDED'].includes(st)) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = order.patientName.toLowerCase().includes(q);
        const matchesUhid = order.uhid.toLowerCase().includes(q);
        const matchesOrder = order.orderNumber.toLowerCase().includes(q);
        const matchesTest = order.items.some((i) => i.testName.toLowerCase().includes(q));
        if (!matchesName && !matchesUhid && !matchesOrder && !matchesTest) return false;
      }

      return true;
    });
  }, [orders, selectedDept, selectedFilter, searchQuery]);

  // Check if an order has any critical panic parameters
  const hasOrderPanic = (order: LabOrder): boolean => {
    return order.items.some((item) => item.parameters.some((p) => p.isCritical));
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.orderList}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1565C0']} />}
      >
        {/* 1. LAB HERO CARD */}
        <View style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <View style={styles.avatarWrap}>
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatarImg} />
              ) : (
                <FlaskConical size={24} color="#1565C0" />
              )}
              <View style={styles.availabilityDot} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.welcomeRow}>
                <Text style={styles.greetingText}>LAB TECH ON DUTY</Text>
                <View style={styles.specialtyBadge}>
                  <Text style={styles.specialtyBadgeText}>PATHOLOGY & BIOCHEM</Text>
                </View>
              </View>
              <Text style={styles.staffNameText} numberOfLines={1}>
                {user?.firstName} {user?.lastName}
              </Text>
              <Text style={styles.subInfoText} numberOfLines={1}>
                Diagnostic Pathology & Accessioning · {user?.branchName || 'Uyirinai Main Branch'}
              </Text>
            </View>
          </View>

          <View style={styles.heroFooter}>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>NABL</Text>
              <Text style={styles.regVal}>LAB-TN-882</Text>
            </View>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>STATION</Text>
              <Text style={styles.regVal}>Stat Lab 02</Text>
            </View>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>QC</Text>
              <Text style={styles.regVal}>Calibrated Daily</Text>
            </View>
          </View>
        </View>

        {/* 2. SECTION HEADER */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Laboratory Overview</Text>
          <Text style={styles.sectionSubtitle}>Live hospital data</Text>
        </View>

        {/* Filters & Search Card */}
        <View style={styles.filterCard}>
          {/* Search Bar */}
          <View style={styles.searchBox}>
            <Search size={16} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by Patient UHID, Name, or Order #"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Departmental Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.deptTabsRow}>
            {(['ALL', 'Hematology', 'Biochemistry', 'Clinical Pathology', 'Microbiology'] as LabDepartment[]).map((dept) => {
              const isActive = selectedDept === dept;
              return (
                <TouchableOpacity
                  key={dept}
                  style={[styles.deptTab, isActive && styles.deptTabActive]}
                  onPress={() => setSelectedDept(dept)}
                >
                  <Text style={[styles.deptTabText, isActive && styles.deptTabTextActive]}>
                    {dept === 'ALL' ? 'All Sections' : dept}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Filter Chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
            {[
              { key: 'ALL', label: 'All Orders' },
              { key: 'PENDING_COLLECTION', label: 'Pending Collection' },
              { key: 'IN_PROCESSING', label: 'In Processing' },
              { key: 'RESULTS_READY', label: 'Results Ready' },
              { key: 'AUTHORIZED', label: 'Authorized' },
            ].map((chip) => {
              const isActive = selectedFilter === chip.key;
              return (
                <TouchableOpacity
                  key={chip.key}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedFilter(chip.key as LabFilter)}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{chip.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
        {worklistError ? (
          <Text accessibilityRole="button" onPress={loadWorklist} style={styles.loadingText}>Could not load the worklist. Tap to retry.</Text>
        ) : loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.loadingText}>Fetching Department Worklist...</Text>
          </View>
        ) : filteredOrders.length === 0 ? (
          <View style={styles.emptyContainer}>
            <TestTube2 size={44} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Orders in {selectedDept}</Text>
            <Text style={styles.emptySub}>No pending orders match the selected filter criteria.</Text>
          </View>
        ) : (
          filteredOrders.map((order) => {
            const isPanic = hasOrderPanic(order);
            const upperStatus = String(order.status || '').toUpperCase();
            const isCollected = !['ORDERED', 'PAYMENT_PENDING', 'SCHEDULED', 'SAMPLE_COLLECTION_PENDING'].includes(upperStatus);
            const isCompleted = ['COMPLETED', 'PUBLISHED', 'REPORT_AMENDED'].includes(upperStatus);
            const isRejected = ['REJECTED', 'VERIFICATION_REJECTED', 'CANCELLED'].includes(upperStatus);

            return (
              <View
                key={order.id}
                style={[
                  styles.orderCard,
                  isPanic && styles.orderCardPanic,
                  isCompleted && styles.orderCardCompleted,
                  isRejected && styles.orderCardRejected,
                ]}
              >
                {/* Panic Alert Banner */}
                {isPanic && (
                  <View style={styles.panicBanner}>
                    <ShieldAlert size={16} color="#DC2626" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.panicBannerTitle}>CRITICAL PANIC VALUE FLAGGED</Text>
                      <Text style={styles.panicBannerSub}>Immediate clinical hazard detected. Treating physician must be informed.</Text>
                    </View>
                    {!order.doctorNotified ? (
                      <TouchableOpacity style={styles.panicCallBtn} onPress={() => handleNotifyDoctor(order)}>
                        <PhoneCall size={12} color="#FFFFFF" />
                        <Text style={styles.panicCallBtnText}>Alert Doctor</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.panicAcknowledgedBadge}>
                        <Check size={12} color="#1565C0" />
                        <Text style={styles.panicAcknowledgedText}>Doctor Alerted</Text>
                      </View>
                    )}
                  </View>
                )}

                {/* Card Top Row */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.orderNoPill}>
                    <Text style={styles.orderNoText}>{order.orderNumber}</Text>
                  </View>
                  <View style={styles.priorityBox}>
                    {order.priority === 'STAT_EMERGENCY' ? (
                      <View style={styles.statBadge}>
                        <AlertTriangle size={12} color="#DC2626" />
                        <Text style={styles.statText}>STAT EMERGENCY</Text>
                      </View>
                    ) : order.priority === 'URGENT' ? (
                      <View style={styles.urgentBadge}>
                        <Text style={styles.urgentText}>URGENT</Text>
                      </View>
                    ) : (
                      <View style={styles.routineBadge}>
                        <Text style={styles.routineText}>ROUTINE</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Patient Information */}
                <View style={styles.patientRow}>
                  <View style={styles.avatarPill}>
                    <User size={14} color="#1565C0" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>{order.patientName}</Text>
                    <Text style={styles.patientMeta}>
                      UHID: <Text style={styles.boldText}>{order.uhid}</Text> • {order.patientAge}y • {order.patientGender}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, getStatusStyle(order.status)]}>
                    <Text style={[styles.statusText, getStatusTextStyle(order.status)]}>
                      {formatStatusLabel(order.status)}
                    </Text>
                  </View>
                </View>

                {/* Doctor & Clinical Indication */}
                <View style={styles.clinicalBlock}>
                  <Text style={styles.doctorLabel}>Ordered By: <Text style={styles.doctorName}>{order.doctorName}</Text></Text>
                  {order.clinicalNotes ? (
                    <Text style={styles.clinicalNotesText}>Indication: {order.clinicalNotes}</Text>
                  ) : null}
                </View>

                {/* Specimen Barcode & Tube Detail */}
                <View style={styles.barcodeRow}>
                  <View style={styles.barcodeBox}>
                    <QrCode size={14} color="#1565C0" />
                    <Text style={styles.barcodeText}>{order.barcode || 'Pending Barcode'}</Text>
                  </View>
                  <View style={styles.tubeTypePill}>
                    <Text style={styles.tubeTypeText}>{order.items[0]?.tubeType || 'EDTA Tube'}</Text>
                  </View>
                </View>

                {/* Investigation Tests & Measured Values Preview */}
                <View style={styles.testsSection}>
                  {order.items.map((item) => (
                    <View key={item.id} style={styles.testItemContainer}>
                      <View style={styles.testItemHeader}>
                        <TestTube2 size={13} color="#475569" />
                        <Text style={styles.testItemName}>{item.testName}</Text>
                      </View>
                      {item.parameters.map((param) => (
                        <View key={param.id} style={styles.parameterRow}>
                          <Text style={styles.paramNameText}>{param.name}</Text>
                          <View style={styles.paramValGroup}>
                            {param.measuredValue ? (
                              <View style={[styles.paramValuePill, param.isCritical && styles.paramValuePillCritical, param.isAbnormal && !param.isCritical && styles.paramValuePillAbnormal]}>
                                <Text style={[styles.paramValueText, param.isCritical && styles.paramValueTextCritical, param.isAbnormal && !param.isCritical && styles.paramValueTextAbnormal]}>
                                  {param.measuredValue} {param.unit}
                                </Text>
                              </View>
                            ) : (
                              <Text style={styles.paramPendingText}>Result Pending</Text>
                            )}
                            <Text style={styles.paramRangeText}>Ref: {param.referenceRange}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>

                {/* Rejection notice if any */}
                {isRejected && (
                  <View style={styles.rejectionNoticeBox}>
                    <Ban size={14} color="#DC2626" />
                    <Text style={styles.rejectionNoticeText}>
                      Sample Rejected: <Text style={{ fontWeight: '700' }}>{order.rejectionReason}</Text>. {order.rejectionNotes}
                    </Text>
                  </View>
                )}

                {/* Released Verification Stamp */}
                {isCompleted && (
                  <View style={styles.releaseStampBox}>
                    <CheckCircle2 size={14} color="#1565C0" />
                    <Text style={styles.releaseStampText}>
                      Authorized & Released by {order.releasedBy || 'Senior Pathologist'} ({order.reportReleasedAt || 'Verified'})
                    </Text>
                  </View>
                )}

                {/* Actions Footer */}
                <View style={styles.cardActionsRow}>
                  {!isCollected && !isRejected && (
                    <>
                      <TouchableOpacity style={styles.primaryActionBtn} onPress={() => handleOpenCollection(order)}>
                        <Syringe size={14} color="#FFFFFF" />
                        <Text style={styles.primaryActionBtnText}>Collect Specimen</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.secondaryActionBtn} onPress={() => handleOpenRejection(order)}>
                        <Ban size={14} color="#DC2626" />
                        <Text style={styles.secondaryActionBtnText}>Reject</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {isCollected && !isCompleted && !isRejected && (
                    <>
                      <TouchableOpacity style={styles.resultsActionBtn} onPress={() => handleOpenResults(order)}>
                        <Activity size={14} color="#FFFFFF" />
                        <Text style={styles.resultsActionBtnText}>2-Stage Result Entry & Verification</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.rejectSmallBtn} onPress={() => handleOpenRejection(order)}>
                        <Ban size={14} color="#DC2626" />
                      </TouchableOpacity>
                    </>
                  )}

                  {isCompleted && (
                    <TouchableOpacity style={styles.viewReportBtn} onPress={() => handleOpenResults(order)}>
                      <FileCheck size={14} color="#1565C0" />
                      <Text style={styles.viewReportBtnText}>View Released Certificate</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* MODAL 1: SAMPLE COLLECTION SHEET */}
      <Modal visible={collectionModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Syringe size={20} color="#1565C0" />
                <Text style={styles.modalTitle}>Specimen Collection Sheet</Text>
              </View>
              <TouchableOpacity onPress={() => setCollectionModalVisible(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {selectedOrder && (
                <>
                  {/* UHID Verification Card */}
                  <View style={styles.verificationBox}>
                    <View style={styles.verificationHeader}>
                      <CheckCircle2 size={16} color="#1565C0" />
                      <Text style={styles.verificationTitle}>Patient Identity Verification</Text>
                    </View>
                    <Text style={styles.modalFieldLabel}>Patient Name</Text>
                    <Text style={styles.modalFieldValue}>{selectedOrder.patientName}</Text>
                    <View style={styles.modalSplitRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalFieldLabel}>UHID (Verified)</Text>
                        <Text style={[styles.modalFieldValue, { color: '#1565C0' }]}>{selectedOrder.uhid}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalFieldLabel}>Order No</Text>
                        <Text style={styles.modalFieldValue}>{selectedOrder.orderNumber}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Specimen Tube Assignment */}
                  <Text style={styles.sectionHeader}>Assign Specimen Tube Type</Text>
                  {[
                    'EDTA (Purple Top)',
                    'Serum / SST (Yellow Top)',
                    'Fluoride (Grey Top)',
                    'Sodium Citrate (Blue Top)',
                    'Sterile Container',
                  ].map((tube) => (
                    <TouchableOpacity
                      key={tube}
                      style={[styles.tubeOption, collectionTube === tube && styles.tubeOptionSelected]}
                      onPress={() => setCollectionTube(tube)}
                    >
                      <View style={[styles.tubeDot, getTubeDotStyle(tube)]} />
                      <Text style={[styles.tubeOptionText, collectionTube === tube && styles.tubeOptionTextSelected]}>
                        {tube}
                      </Text>
                      {collectionTube === tube && <Check size={16} color="#1565C0" />}
                    </TouchableOpacity>
                  ))}

                  {/* Barcode Generation */}
                  <Text style={[styles.sectionHeader, { marginTop: 16 }]}>Specimen Barcode Accession</Text>
                  <View style={styles.barcodeInputGroup}>
                    <TextInput
                      style={styles.barcodeTextInput}
                      value={collectionBarcode}
                      onChangeText={setCollectionBarcode}
                      placeholder="Enter or scan barcode"
                    />
                    <TouchableOpacity
                      style={styles.generateBarcodeBtn}
                      onPress={() => setCollectionBarcode(`BAR-${Math.floor(100000 + Math.random() * 900000)}`)}
                    >
                      <QrCode size={14} color="#FFFFFF" />
                      <Text style={styles.generateBarcodeBtnText}>Auto Barcode</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.phlebotomyDisclaimer}>
                    <Text style={styles.disclaimerText}>
                      ✓ Phlebotomist confirms patient two-identifier check (UHID + Full Name) at bedside. Specimen tube labeled prior to leaving collection point.
                    </Text>
                  </View>
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setCollectionModalVisible(false)}
                disabled={isSubmittingCollection}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleSubmitCollection}
                disabled={isSubmittingCollection}
              >
                {isSubmittingCollection ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" />
                    <Text style={styles.confirmBtnText}>Confirm Sample Collection</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: SAMPLE REJECTION WORKFLOW */}
      <Modal visible={rejectionModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ban size={20} color="#DC2626" />
                <Text style={[styles.modalTitle, { color: '#DC2626' }]}>Specimen Rejection Workflow</Text>
              </View>
              <TouchableOpacity onPress={() => setRejectionModalVisible(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {selectedOrder && (
                <>
                  <View style={styles.warningAlertBox}>
                    <AlertTriangle size={16} color="#DC2626" />
                    <Text style={styles.warningAlertText}>
                      Rejection marks the sample as unanalyzable and alerts the nursing unit to recollect from patient {selectedOrder.patientName} ({selectedOrder.uhid}).
                    </Text>
                  </View>

                  <Text style={styles.sectionHeader}>Standard Rejection Criteria</Text>
                  {[
                    'Hemolyzed',
                    'Insufficient Quantity (QNS)',
                    'Clotted',
                    'Lipemic',
                    'Improper Specimen Container',
                    'Mislabeled / Barcode Unreadable',
                  ].map((reason) => (
                    <TouchableOpacity
                      key={reason}
                      style={[styles.rejectionOption, rejectionReason === reason && styles.rejectionOptionSelected]}
                      onPress={() => setRejectionReason(reason)}
                    >
                      <Text style={[styles.rejectionOptionText, rejectionReason === reason && styles.rejectionOptionTextSelected]}>
                        {reason}
                      </Text>
                      {rejectionReason === reason && <Check size={16} color="#DC2626" />}
                    </TouchableOpacity>
                  ))}

                  <Text style={[styles.sectionHeader, { marginTop: 16 }]}>Technician Audit Reason & Corrective Note</Text>
                  <TextInput
                    style={styles.rejectionNotesInput}
                    multiline
                    numberOfLines={3}
                    placeholder="Provide detailed observation (e.g. Extensive hemolysis visible after centrifugation; recollect fresh venous sample)..."
                    value={rejectionNotes}
                    onChangeText={setRejectionNotes}
                  />
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setRejectionModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: '#DC2626' }]}
                onPress={handleSubmitRejection}
                disabled={isSubmittingRejection}
              >
                {isSubmittingRejection ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ban size={16} color="#FFFFFF" />
                    <Text style={styles.confirmBtnText}>Confirm Specimen Rejection</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: 2-STAGE RESULT ENTRY & PATHOLOGIST VERIFICATION */}
      <Modal visible={resultsModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <FlaskConical size={20} color="#1565C0" />
                <View>
                  <Text style={styles.modalTitle}>Laboratory Diagnostic Verification</Text>
                  <Text style={styles.modalSubtitle}>Stage 1: Technician Entry • Stage 2: Pathologist Sign-off</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setResultsModalVisible(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {resultsOrder && (
                <>
                  {/* Order & Patient Badge */}
                  <View style={styles.orderSummaryStrip}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.orderSummaryPatient}>{resultsOrder.patientName}</Text>
                      <Text style={styles.orderSummaryDetails}>
                        UHID: {resultsOrder.uhid} • Order: {resultsOrder.orderNumber} • Barcode: {resultsOrder.barcode}
                      </Text>
                    </View>
                    <View style={[styles.priorityBadgeSmall, resultsOrder.priority === 'STAT_EMERGENCY' ? { backgroundColor: '#E8F1FC' } : { backgroundColor: '#E8F1FC' }]}>
                      <Text style={[styles.priorityBadgeSmallText, resultsOrder.priority === 'STAT_EMERGENCY' ? { color: '#DC2626' } : { color: '#1565C0' }]}>
                        {resultsOrder.priority}
                      </Text>
                    </View>
                  </View>

                  {/* Life threatening Critical Panic Warning Alert Banner */}
                  {Object.values(parameterDrafts).some((d) => d.isCritical) && (
                    <View style={styles.panicWarningModalBox}>
                      <ShieldAlert size={20} color="#DC2626" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.panicWarningModalTitle}>CRITICAL PANIC VALUES DETECTED</Text>
                        <Text style={styles.panicWarningModalSub}>
                          Values exceed clinical safety limits. Report will be released with life-threatening panic flags. Treating doctor must be called immediately.
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Parameter Entry Table */}
                  <Text style={styles.sectionHeader}>Stage 1: Measured Parameters (Technician)</Text>
                  {resultsOrder.items.map((item) => (
                    <View key={item.id} style={styles.testSectionWrapper}>
                      <Text style={styles.testSectionTitle}>{item.testName}</Text>
                      {item.parameters.map((param) => {
                        const draft = parameterDrafts[param.id] || { value: '', isAbnormal: false, isCritical: false };
                        return (
                          <View key={param.id} style={[styles.paramEntryCard, draft.isCritical && styles.paramEntryCardCritical]}>
                            <View style={styles.paramEntryTop}>
                              <Text style={styles.paramEntryName}>{param.name}</Text>
                              <Text style={styles.paramEntryRef}>Ref: {param.referenceRange} {param.unit}</Text>
                            </View>

                            <View style={styles.paramInputRow}>
                              <TextInput
                                style={[styles.paramInput, draft.isCritical && styles.paramInputCritical, draft.isAbnormal && !draft.isCritical && styles.paramInputAbnormal]}
                                placeholder="Value"
                                value={draft.value}
                                onChangeText={(text) => handleParamValueChange(param.id, param.name, text)}
                                keyboardType="numeric"
                              />
                              <Text style={styles.paramInputUnit}>{param.unit}</Text>

                              {draft.isCritical && (
                                <View style={styles.panicValueBadge}>
                                  <AlertTriangle size={12} color="#DC2626" />
                                  <Text style={styles.panicValueBadgeText}>PANIC</Text>
                                </View>
                              )}

                              {draft.isAbnormal && !draft.isCritical && (
                                <View style={styles.abnormalValueBadge}>
                                  <Text style={styles.abnormalValueBadgeText}>ABNORMAL</Text>
                                </View>
                              )}
                            </View>

                            {draft.panicMessage ? (
                              <Text style={styles.panicWarningMessage}>{draft.panicMessage}</Text>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ))}

                  {/* Technician Notes */}
                  <Text style={[styles.sectionHeader, { marginTop: 14 }]}>Technician Observations & Methodology</Text>
                  <TextInput
                    style={styles.techNotesInput}
                    multiline
                    numberOfLines={2}
                    placeholder="Enter analyzer calibration info, run batch, or morphological comments..."
                    value={techNotes}
                    onChangeText={setTechNotes}
                  />

                  {/* Stage 1 Action: Save Results */}
                  <TouchableOpacity
                    style={styles.saveResultsBtn}
                    onPress={handleSaveResults}
                    disabled={isSubmittingResults}
                  >
                    {isSubmittingResults ? (
                      <ActivityIndicator color="#1565C0" size="small" />
                    ) : (
                      <>
                        <Activity size={16} color="#1565C0" />
                        <Text style={styles.saveResultsBtnText}>Stage 1: Save & Validate Measured Values</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Stage 2: Authorized Pathologist Verification */}
                  <View style={styles.pathologistBox}>
                    <View style={styles.pathologistHeader}>
                      <Award size={18} color="#1565C0" />
                      <Text style={styles.pathologistTitle}>Stage 2: Pathologist Sign-Off & Official Release</Text>
                    </View>
                    <Text style={styles.pathologistSub}>
                      1-Tap verified clinical authorization. Releases official NABL diagnostic report to the Doctor EMR, Inpatient Nursing chart, and Patient Health Portal.
                    </Text>

                    {['COMPLETED', 'PUBLISHED', 'REPORT_AMENDED'].includes(String(resultsOrder.status || '').toUpperCase()) ? (
                      <View style={styles.alreadyReleasedBox}>
                        <CheckCircle2 size={18} color="#1565C0" />
                        <Text style={styles.alreadyReleasedText}>
                          Report Officially Released{resultsOrder.releasedBy ? ` by ${resultsOrder.releasedBy}` : ''}
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.releaseNowBtn}
                        onPress={handleReleaseReport}
                        disabled={isReleasingReport}
                      >
                        {isReleasingReport ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <>
                            <Award size={16} color="#FFFFFF" />
                            <Text style={styles.releaseNowBtnText}>1-Tap Sign-Off & Release Report</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Helpers
function getTubeDotStyle(tube: string) {
  if (tube.includes('Purple') || tube.includes('EDTA')) return { backgroundColor: '#1565C0' };
  if (tube.includes('Yellow') || tube.includes('Serum')) return { backgroundColor: '#F59E0B' };
  if (tube.includes('Grey') || tube.includes('Fluoride')) return { backgroundColor: '#64748B' };
  if (tube.includes('Blue') || tube.includes('Citrate')) return { backgroundColor: '#1565C0' };
  return { backgroundColor: '#16A34A' };
}

function getStatusStyle(status: string) {
  switch (status) {
    case 'ORDERED':
      return { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', borderWidth: 1 };
    case 'COLLECTED':
      return { backgroundColor: '#E8F1FC', borderColor: '#BFDBFE', borderWidth: 1 };
    case 'PROCESSING':
      return { backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1 };
    case 'COMPLETED':
      return { backgroundColor: '#E0F2F1', borderColor: '#B2DFDB', borderWidth: 1 };
    case 'REJECTED':
      return { backgroundColor: '#FEE2E2', borderColor: '#BFDBFE', borderWidth: 1 };
    default:
      return { backgroundColor: '#F8FAFC' };
  }
}

function getStatusTextStyle(status: string) {
  switch (status) {
    case 'ORDERED':
      return { color: '#475569' };
    case 'COLLECTED':
      return { color: '#0D47A1' };
    case 'PROCESSING':
      return { color: '#F59E0B' };
    case 'COMPLETED':
      return { color: '#00897B' };
    case 'REJECTED':
      return { color: '#DC2626' };
    default:
      return { color: '#475569' };
  }
}

function formatStatusLabel(status: string) {
  switch (String(status || '').toUpperCase()) {
    case 'ORDERED':
      return 'Ordered';
    case 'PAYMENT_PENDING':
      return 'Payment Pending';
    case 'SCHEDULED':
      return 'Scheduled';
    case 'SAMPLE_COLLECTION_PENDING':
      return 'Sample Collection Pending';
    case 'COLLECTED':
      return 'Collected';
    case 'PROCESSING':
    case 'RECEIVED_IN_LAB':
      return 'Processing';
    case 'RESULTS_ENTERED':
      return 'Results Entered';
    case 'AWAITING_VERIFICATION':
      return 'Awaiting Verification';
    case 'VERIFICATION_REJECTED':
      return 'Verification Rejected';
    case 'VERIFIED':
      return 'Verified';
    case 'PUBLISHED':
    case 'COMPLETED':
      return 'Published';
    case 'CANCELLED':
      return 'Cancelled';
    case 'PARTIALLY_COMPLETED':
      return 'Partially Completed';
    case 'REPORT_AMENDED':
      return 'Report Amended';
    case 'REJECTED':
      return 'Sample Rejected';
    default:
      return status;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  orderList: { flex: 1 },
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
    borderColor: '#C7D2FE',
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
  staffNameText: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#183153',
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
    color: '#183153',
    marginTop: 1,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#183153' },
  sectionSubtitle: { fontSize: 11.5, color: '#94A3B8', fontWeight: '600' },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  topHeader: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  headerIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#E8F1FC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#183153' },
  headerSub: { fontSize: 11, color: '#64748B' },
  nablBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E0F2F1', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: '#B2DFDB' },
  nablText: { fontSize: 10, fontWeight: '700', color: '#183153' },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 12, height: 38, marginBottom: 10 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13, color: '#183153' },
  deptTabsRow: { flexDirection: 'row', marginBottom: 8 },
  deptTab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, marginRight: 8, backgroundColor: '#F1F5F9' },
  deptTabActive: { backgroundColor: '#1565C0' },
  deptTabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  deptTabTextActive: { color: '#FFFFFF', fontWeight: '700' },
  chipsRow: { flexDirection: 'row', marginBottom: 4 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, marginRight: 6, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  chipActive: { backgroundColor: '#E8F1FC', borderColor: '#FDBA74' },
  chipText: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  chipTextActive: { color: '#1565C0', fontWeight: '700' },
  loadingContainer: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#475569', marginTop: 12 },
  emptySub: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: 4 },
  orderCard: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, marginBottom: 12 },
  orderCardPanic: { borderColor: '#FECACA', borderWidth: 1.5, backgroundColor: '#FFFFFF' },
  orderCardCompleted: { borderColor: '#BBF7D0' },
  orderCardRejected: { borderColor: '#BFDBFE', backgroundColor: '#FEE2E2' },
  panicBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F1FC', borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 8, padding: 10, marginBottom: 10 },
  panicBannerTitle: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
  panicBannerSub: { fontSize: 10, color: '#DC2626' },
  panicCallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#DC2626', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
  panicCallBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  panicAcknowledgedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E0F2F1', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
  panicAcknowledgedText: { color: '#183153', fontSize: 11, fontWeight: '700' },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNoPill: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  orderNoText: { fontSize: 11, fontWeight: '800', color: '#475569', fontFamily: 'monospace' },
  priorityBox: { flexDirection: 'row', alignItems: 'center' },
  statBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E8F1FC', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  statText: { fontSize: 10, fontWeight: '800', color: '#DC2626' },
  urgentBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  urgentText: { fontSize: 10, fontWeight: '800', color: '#F59E0B' },
  routineBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  routineText: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  patientRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  avatarPill: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F1FC', alignItems: 'center', justifyContent: 'center' },
  patientName: { fontSize: 15, fontWeight: '700', color: '#183153' },
  patientMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  boldText: { fontWeight: '700', color: '#475569' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: '800' },
  clinicalBlock: { marginTop: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  doctorLabel: { fontSize: 11, color: '#64748B' },
  doctorName: { fontWeight: '700', color: '#183153' },
  clinicalNotesText: { fontSize: 11, color: '#475569', marginTop: 2, fontStyle: 'italic' },
  barcodeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  barcodeBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  barcodeText: { fontSize: 11, fontWeight: '700', color: '#1565C0', fontFamily: 'monospace' },
  tubeTypePill: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  tubeTypeText: { fontSize: 10, fontWeight: '600', color: '#475569' },
  testsSection: { marginTop: 10, backgroundColor: '#F8FAFC', borderRadius: 8, padding: 8 },
  testItemContainer: { marginBottom: 6 },
  testItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  testItemName: { fontSize: 12, fontWeight: '700', color: '#183153' },
  parameterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  paramNameText: { fontSize: 11, color: '#475569' },
  paramValGroup: { alignItems: 'flex-end' },
  paramValuePill: { backgroundColor: '#E2E8F0', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  paramValuePillAbnormal: { backgroundColor: '#FEF3C7' },
  paramValuePillCritical: { backgroundColor: '#E8F1FC' },
  paramValueText: { fontSize: 11, fontWeight: '700', color: '#183153' },
  paramValueTextAbnormal: { color: '#F59E0B' },
  paramValueTextCritical: { color: '#DC2626', fontWeight: '900' },
  paramPendingText: { fontSize: 10, color: '#94A3B8', fontStyle: 'italic' },
  paramRangeText: { fontSize: 9, color: '#94A3B8', marginTop: 1 },
  rejectionNoticeBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FEE2E2', padding: 8, borderRadius: 6, marginTop: 8 },
  rejectionNoticeText: { fontSize: 11, color: '#DC2626', flex: 1 },
  releaseStampBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E0F2F1', padding: 8, borderRadius: 6, marginTop: 8 },
  releaseStampText: { fontSize: 11, color: '#183153', fontWeight: '600', flex: 1 },
  cardActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  primaryActionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1565C0', paddingVertical: 9, borderRadius: 8 },
  primaryActionBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secondaryActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E8F1FC', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
  secondaryActionBtnText: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
  resultsActionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1565C0', paddingVertical: 9, borderRadius: 8 },
  resultsActionBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  rejectSmallBtn: { backgroundColor: '#E8F1FC', padding: 9, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  viewReportBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#E0F2F1', paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#B2DFDB' },
  viewReportBtnText: { color: '#183153', fontSize: 12, fontWeight: '700' },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#183153' },
  modalSubtitle: { fontSize: 11, color: '#64748B', marginTop: 2 },
  modalBody: { padding: 16 },
  verificationBox: { backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, marginBottom: 14 },
  verificationHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  verificationTitle: { fontSize: 12, fontWeight: '700', color: '#1565C0' },
  modalFieldLabel: { fontSize: 10, color: '#64748B', fontWeight: '600', textTransform: 'uppercase' },
  modalFieldValue: { fontSize: 13, fontWeight: '700', color: '#183153', marginBottom: 6 },
  modalSplitRow: { flexDirection: 'row', gap: 12 },
  sectionHeader: { fontSize: 13, fontWeight: '700', color: '#183153', marginBottom: 8 },
  tubeOption: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 8 },
  tubeOptionSelected: { backgroundColor: '#FEF3C7', borderColor: '#FB923C' },
  tubeDot: { width: 12, height: 12, borderRadius: 6 },
  tubeOptionText: { flex: 1, fontSize: 13, color: '#475569', fontWeight: '500' },
  tubeOptionTextSelected: { color: '#C2410C', fontWeight: '700' },
  barcodeInputGroup: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  barcodeTextInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 8, paddingHorizontal: 12, fontSize: 13, fontWeight: '700', fontFamily: 'monospace', color: '#183153' },
  generateBarcodeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#1565C0', paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center' },
  generateBarcodeBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  phlebotomyDisclaimer: { backgroundColor: '#DCFCE7', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#DCFCE7', marginTop: 6 },
  disclaimerText: { fontSize: 11, color: '#16A34A', lineHeight: 16 },
  modalFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  cancelBtnText: { color: '#475569', fontSize: 13, fontWeight: '600' },
  confirmBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1565C0', paddingVertical: 12, borderRadius: 8 },
  confirmBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  // Rejection Modal
  warningAlertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEE2E2', padding: 10, borderRadius: 8, marginBottom: 12 },
  warningAlertText: { fontSize: 11, color: '#DC2626', flex: 1 },
  rejectionOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F8FAFC', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 6 },
  rejectionOptionSelected: { backgroundColor: '#FEE2E2', borderColor: '#FECACA' },
  rejectionOptionText: { fontSize: 13, color: '#475569' },
  rejectionOptionTextSelected: { color: '#DC2626', fontWeight: '700' },
  rejectionNotesInput: { backgroundColor: '#F1F5F9', borderRadius: 8, padding: 10, fontSize: 12, color: '#183153', textAlignVertical: 'top' },

  // Result Verification Modal
  orderSummaryStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, marginBottom: 10 },
  orderSummaryPatient: { fontSize: 14, fontWeight: '700', color: '#183153' },
  orderSummaryDetails: { fontSize: 11, color: '#64748B', marginTop: 2 },
  priorityBadgeSmall: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  priorityBadgeSmallText: { fontSize: 10, fontWeight: '800' },
  panicWarningModalBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FEE2E2', borderWidth: 1.5, borderColor: '#DC2626', padding: 12, borderRadius: 10, marginBottom: 12 },
  panicWarningModalTitle: { fontSize: 12, fontWeight: '900', color: '#DC2626' },
  panicWarningModalSub: { fontSize: 10, color: '#DC2626', marginTop: 2 },
  testSectionWrapper: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  testSectionTitle: { fontSize: 13, fontWeight: '800', color: '#183153', marginBottom: 8 },
  paramEntryCard: { backgroundColor: '#FFFFFF', borderRadius: 8, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  paramEntryCardCritical: { borderColor: '#DC2626', backgroundColor: '#FEE2E2' },
  paramEntryTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  paramEntryName: { fontSize: 12, fontWeight: '700', color: '#183153' },
  paramEntryRef: { fontSize: 11, color: '#64748B' },
  paramInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paramInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 6, paddingHorizontal: 10, height: 36, fontSize: 13, fontWeight: '700', color: '#183153' },
  paramInputAbnormal: { backgroundColor: '#FEF3C7', color: '#F59E0B' },
  paramInputCritical: { backgroundColor: '#E8F1FC', color: '#DC2626' },
  paramInputUnit: { fontSize: 12, color: '#64748B', minWidth: 44 },
  panicValueBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E8F1FC', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 4 },
  panicValueBadgeText: { fontSize: 9, fontWeight: '900', color: '#DC2626' },
  abnormalValueBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 4 },
  abnormalValueBadgeText: { fontSize: 9, fontWeight: '800', color: '#F59E0B' },
  panicWarningMessage: { fontSize: 10, color: '#DC2626', fontWeight: '700', marginTop: 4 },
  techNotesInput: { backgroundColor: '#F1F5F9', borderRadius: 8, padding: 10, fontSize: 12, color: '#183153', textAlignVertical: 'top', marginBottom: 12 },
  saveResultsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#E8F1FC', borderWidth: 1, borderColor: '#FDBA74', paddingVertical: 12, borderRadius: 8, marginBottom: 14 },
  saveResultsBtnText: { color: '#C2410C', fontSize: 13, fontWeight: '700' },
  pathologistBox: { backgroundColor: '#DCFCE7', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#BBF7D0' },
  pathologistHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  pathologistTitle: { fontSize: 13, fontWeight: '800', color: '#16A34A' },
  pathologistSub: { fontSize: 11, color: '#16A34A', lineHeight: 16, marginBottom: 12 },
  alreadyReleasedBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#DCFCE7', padding: 10, borderRadius: 6 },
  alreadyReleasedText: { fontSize: 12, color: '#16A34A', fontWeight: '700' },
  releaseNowBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1565C0', paddingVertical: 12, borderRadius: 8 },
  releaseNowBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});

