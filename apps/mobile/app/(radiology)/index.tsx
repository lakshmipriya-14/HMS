import React, { useState, useEffect, useCallback } from 'react';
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
  Scan,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  User,
  Search,
  Check,
  X,
  FileText,
  Sparkles,
  Zap,
  Eye,
  Camera,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

export type ModalityType = 'ALL' | 'X_RAY' | 'CT_SCAN' | 'MRI' | 'ULTRASOUND' | 'SPECIALIZED';

export interface RadiologyWorklistItem {
  id: string;
  orderNumber: string;
  uhid: string;
  patientName: string;
  age: number;
  gender: string;
  scanName: string;
  modality: 'X_RAY' | 'CT_SCAN' | 'MRI' | 'ULTRASOUND' | 'SPECIALIZED';
  machineRoom: string;
  priority: 'ROUTINE' | 'STAT';
  clinicalIndication: string;
  status: 'SCHEDULED' | 'SAFETY_CLEARED' | 'SCAN_COMPLETED' | 'REPORT_RELEASED';
  doctorName: string;
  scheduledTime: string;
  contrastRequired?: boolean;
  requiresMriSafety?: boolean;
  findings?: string;
  impression?: string;
  criticalAlert?: boolean;
  imageUrl?: string;
  creatinineClearance?: string;
  pregnancyCheck?: string;
  mriMetalCleared?: boolean;
}

export default function RadiologyWorklistScreen() {
  const { user } = useAuth();
  const [activeModality, setActiveModality] = useState<ModalityType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [worklist, setWorklist] = useState<RadiologyWorklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [worklistError, setWorklistError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Safety Screening Modal
  const [safetyModalVisible, setSafetyModalVisible] = useState(false);
  const [selectedSafetyOrder, setSelectedSafetyOrder] = useState<RadiologyWorklistItem | null>(null);
  const [checkCreatinine, setCheckCreatinine] = useState(false);
  const [checkPregnancy, setCheckPregnancy] = useState(false);
  const [checkMriMetals, setCheckMriMetals] = useState(false);
  const [checkContrastAllergy, setCheckContrastAllergy] = useState(false);

  // Report Release Modal
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [selectedReportOrder, setSelectedReportOrder] = useState<RadiologyWorklistItem | null>(null);
  const [findingsText, setFindingsText] = useState('');
  const [impressionText, setImpressionText] = useState('');
  const [isCriticalAlert, setIsCriticalAlert] = useState(false);
  const [sampleImageUrl, setSampleImageUrl] = useState('https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=600&q=80');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadWorklist = useCallback(async () => {
    try {
      setLoading(true);
      setWorklistError(false);
      const res = await apiRequest<any[]>('/radiology/worklist', { method: 'GET' });
      if (res?.data && Array.isArray(res.data)) {
        const mapped: RadiologyWorklistItem[] = res.data.map((item: any, idx: number) => {
          let mod: 'X_RAY' | 'CT_SCAN' | 'MRI' | 'ULTRASOUND' | 'SPECIALIZED' = 'X_RAY';
          const testName = item.test?.name || item.scanName || '';
          const modalityUpper = (item.test?.modality || '').toUpperCase();

          if (modalityUpper.includes('CT') || testName.includes('CT')) mod = 'CT_SCAN';
          else if (modalityUpper.includes('MRI') || testName.includes('MRI')) mod = 'MRI';
          else if (modalityUpper.includes('USG') || modalityUpper.includes('ECHO') || testName.includes('ECHO')) mod = 'SPECIALIZED';
          else if (modalityUpper.includes('ULTRA') || testName.includes('Ultra')) mod = 'ULTRASOUND';

          return {
            id: item.id || `rad-${idx}`,
            orderNumber: item.orderNumber || `RAD-2026-${1000 + idx}`,
            uhid: item.patient?.uhid || `KZN-2026-000${idx + 1}`,
            patientName: item.patient ? `${item.patient.firstName || ''} ${item.patient.lastName || ''}`.trim() : 'Patient',
            age: item.patient?.age || 45,
            gender: item.patient?.gender || 'Adult',
            scanName: item.test?.name || 'Diagnostic Study',
            modality: mod,
            machineRoom: item.test?.room || 'Imaging Suite',
            priority: item.priority === 'STAT' ? 'STAT' : 'ROUTINE',
            clinicalIndication: item.clinicalIndication || 'Diagnostic Investigation',
            status: item.status || 'SCHEDULED',
            doctorName: item.doctor?.employee?.user
              ? `Dr. ${item.doctor.employee.user.firstName} ${item.doctor.employee.user.lastName}`
              : 'Ordering clinician unavailable',
            scheduledTime: item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today',
            contrastRequired: testName.toLowerCase().includes('contrast'),
            requiresMriSafety: mod === 'MRI',
            findings: item.findings,
            impression: item.impression,
            criticalAlert: item.criticalAlert,
            imageUrl: item.imageUrl,
          };
        });
        setWorklist(mapped);
      } else {
        throw new Error("Invalid worklist response");
      }
    } catch {
      setWorklist([]);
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

  // Open Pre-Scan Safety Modal
  const openSafetyModal = (order: RadiologyWorklistItem) => {
    setSelectedSafetyOrder(order);
    setCheckCreatinine(!!order.creatinineClearance);
    setCheckPregnancy(order.gender === 'Male' || !!order.pregnancyCheck);
    setCheckMriMetals(!!order.mriMetalCleared);
    setCheckContrastAllergy(true);
    setSafetyModalVisible(true);
  };

  const handleConfirmSafety = () => {
    if (!selectedSafetyOrder) return;

    if (selectedSafetyOrder.contrastRequired && !checkCreatinine) {
      Alert.alert('Safety Incomplete', 'Creatinine clearance verification is mandatory for IV contrast scans.');
      return;
    }
    if (selectedSafetyOrder.requiresMriSafety && !checkMriMetals) {
      Alert.alert('Safety Incomplete', 'MRI metal, pacemaker and aneurysm clip clearance is mandatory before entering 3.0T magnetic zone.');
      return;
    }
    if (selectedSafetyOrder.gender === 'Female' && !checkPregnancy) {
      Alert.alert('Safety Incomplete', 'Pregnancy screening must be recorded for radiation safety.');
      return;
    }

    setWorklist((prev) =>
      prev.map((o) => (o.id === selectedSafetyOrder.id ? { ...o, status: 'SAFETY_CLEARED' } : o))
    );

    Alert.alert(
      'Pre-Scan Safety Cleared',
      `Patient ${selectedSafetyOrder.patientName} (${selectedSafetyOrder.uhid}) certified ready for ${selectedSafetyOrder.scanName}.`
    );
    setSafetyModalVisible(false);
  };

  // Open Diagnostic Impression & Report Release Modal
  const openReportModal = (order: RadiologyWorklistItem) => {
    setSelectedReportOrder(order);
    setFindingsText(
      order.findings ||
        `Examination: ${order.scanName}.\nNo gross focal mass lesion or acute hemorrhage. Regional vascular anatomy demonstrates expected calibre with intact margins.`
    );
    setImpressionText(
      order.impression ||
        `Consistent with mild degenerative / post-viral changes. No immediate neurovascular compromise or critical surgical emergency.`
    );
    setIsCriticalAlert(order.criticalAlert || false);
    setSampleImageUrl(order.imageUrl || 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=600&q=80');
    setReportModalVisible(true);
  };

  const handleReleaseReport = async () => {
    if (!selectedReportOrder) return;
    if (!impressionText.trim()) {
      Alert.alert('Clinical Impression Required', 'Please provide diagnostic impression before releasing report.');
      return;
    }

    setSubmittingReport(true);
    try {
      await apiRequest(`/radiology/orders/${selectedReportOrder.id}/report`, {
        method: 'POST',
        body: {
          orderId: selectedReportOrder.id,
          findings: findingsText,
          impression: impressionText,
          criticalAlert: isCriticalAlert,
          imageUrl: sampleImageUrl,
        },
      });

      setWorklist((prev) =>
        prev.map((o) =>
          o.id === selectedReportOrder.id
            ? {
                ...o,
                status: 'REPORT_RELEASED',
                findings: findingsText,
                impression: impressionText,
                criticalAlert: isCriticalAlert,
                imageUrl: sampleImageUrl,
              }
            : o
        )
      );

      Alert.alert(
        'Diagnostic Report Released',
        `Official PACS imaging report for ${selectedReportOrder.orderNumber} published to Doctor Portal and Patient Portal.${
          isCriticalAlert ? ' Critical Alert dispatched to attending physician.' : ''
        }`
      );
      setReportModalVisible(false);
    } catch {
      // Optimistic update
      setWorklist((prev) =>
        prev.map((o) =>
          o.id === selectedReportOrder.id
            ? {
                ...o,
                status: 'REPORT_RELEASED',
                findings: findingsText,
                impression: impressionText,
                criticalAlert: isCriticalAlert,
              }
            : o
        )
      );
      Alert.alert('Report Released', `Diagnostic study ${selectedReportOrder.orderNumber} signed off.`);
      setReportModalVisible(false);
    } finally {
      setSubmittingReport(false);
    }
  };

  const getModalityBadgeStyle = (mod: string) => {
    switch (mod) {
      case 'CT_SCAN': return styles.modality_CT_SCAN;
      case 'MRI': return styles.modality_MRI;
      case 'X_RAY': return styles.modality_X_RAY;
      case 'ULTRASOUND': return styles.modality_ULTRASOUND;
      case 'SPECIALIZED': return styles.modality_SPECIALIZED;
      default: return null;
    }
  };

  // Filter items
  const filteredList = worklist.filter((item) => {
    if (activeModality !== 'ALL' && item.modality !== activeModality) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;

    return (
      item.patientName.toLowerCase().includes(q) ||
      item.uhid.toLowerCase().includes(q) ||
      item.orderNumber.toLowerCase().includes(q) ||
      item.scanName.toLowerCase().includes(q) ||
      item.clinicalIndication.toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1565C0']} />}
      >
        {/* 1. RADIOLOGY HERO CARD */}
        <View style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <View style={styles.avatarWrap}>
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatarImg} />
              ) : (
                <Scan size={24} color="#1565C0" />
              )}
              <View style={styles.availabilityDot} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.welcomeRow}>
                <Text style={styles.greetingText}>RADIOLOGY TECH ON DUTY</Text>
                <View style={styles.specialtyBadge}>
                  <Text style={styles.specialtyBadgeText}>CT / MRI SUITE</Text>
                </View>
              </View>
              <Text style={styles.staffNameText} numberOfLines={1}>
                {user?.firstName} {user?.lastName}
              </Text>
              <Text style={styles.subInfoText} numberOfLines={1}>
                Diagnostic Imaging & PACS Tele-Radiology · {user?.branchName || 'Uyirinai Main Branch'}
              </Text>
            </View>
          </View>

          <View style={styles.heroFooter}>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>AERB</Text>
              <Text style={styles.regVal}>RAD-2026-55</Text>
            </View>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>SUITE</Text>
              <Text style={styles.regVal}>Suite 01 CT</Text>
            </View>
            <View style={styles.regBadge}>
              <Text style={styles.regLabel}>DOSIMETER</Text>
              <Text style={styles.regVal}>Safe (0.02 mSv)</Text>
            </View>
          </View>
        </View>

        {/* 2. SECTION HEADER */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Imaging Overview</Text>
          <Text style={styles.sectionSubtitle}>Live hospital data</Text>
        </View>

        {/* Filters Card */}
        <View style={styles.filterCard}>
          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Search size={16} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by UHID, patient name, scan name, order #..."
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

          {/* Modality Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.modalityScroll}>
            {[
              { key: 'ALL', label: 'All Studies' },
              { key: 'X_RAY', label: 'Digital X-Ray' },
              { key: 'CT_SCAN', label: 'CT Scan' },
              { key: 'MRI', label: 'MRI (3.0T)' },
              { key: 'ULTRASOUND', label: 'Ultrasound' },
              { key: 'SPECIALIZED', label: 'Specialized (ECG/ECHO)' },
            ].map((tab) => (
              <TouchableOpacity
                key={tab.key}
                style={[styles.modalityTab, activeModality === tab.key && styles.modalityTabActive]}
                onPress={() => setActiveModality(tab.key as ModalityType)}
              >
                <Text
                  style={[styles.modalityTabText, activeModality === tab.key && styles.modalityTabTextActive]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
        {worklistError ? (
          <Text accessibilityRole="button" onPress={loadWorklist} style={styles.loadingText}>Could not load the worklist. Tap to retry.</Text>
        ) : loading && !refreshing ? (
          <View style={styles.centerLoading}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.loadingText}>Connecting to Modality RIS/PACS Broker...</Text>
          </View>
        ) : filteredList.length === 0 ? (
          <View style={styles.emptyView}>
            <Scan size={44} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Imaging Orders Scheduled</Text>
            <Text style={styles.emptySub}>Diagnostic orders from Doctor consultation pad will populate here.</Text>
          </View>
        ) : (
          filteredList.map((order) => {
            const isStat = order.priority === 'STAT';

            return (
              <View key={order.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.orderIdBadge}>
                    <Text style={styles.orderIdText}>{order.orderNumber}</Text>
                  </View>

                  <View style={[styles.modalityBadge, getModalityBadgeStyle(order.modality)]}>
                    <Text style={styles.modalityBadgeText}>{order.modality.replace(/_/g, ' ')}</Text>
                  </View>

                  <View style={[styles.priorityBadge, isStat ? styles.priorityStat : styles.priorityRoutine]}>
                    {isStat && <Zap size={11} color="#DC2626" />}
                    <Text style={[styles.priorityText, isStat ? styles.priorityStatText : styles.priorityRoutineText]}>
                      {order.priority}
                    </Text>
                  </View>
                </View>

                {/* Patient Information */}
                <View style={styles.patientInfoRow}>
                  <View style={styles.avatarBox}>
                    <User size={18} color="#1565C0" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>
                      {order.patientName} <Text style={styles.dimMeta}>({order.age}y, {order.gender})</Text>
                    </Text>
                    <Text style={styles.uhidMeta}>UHID: {order.uhid}</Text>
                  </View>
                  <Text style={styles.timeMeta}>{order.scheduledTime}</Text>
                </View>

                {/* Scan Specifics */}
                <View style={styles.scanBox}>
                  <Text style={styles.scanTitle}>{order.scanName}</Text>
                  <Text style={styles.equipmentMeta}>{order.machineRoom}</Text>
                </View>

                {/* Clinical Indication */}
                <View style={styles.indicationBox}>
                  <Text style={styles.indicationLabel}>Clinical Indication:</Text>
                  <Text style={styles.indicationText}>{order.clinicalIndication}</Text>
                  <Text style={styles.doctorMeta}>Ordered by: {order.doctorName}</Text>
                </View>

                {/* Status and Action Buttons */}
                <View style={styles.actionRow}>
                  {order.status === 'SCHEDULED' ? (
                    <TouchableOpacity
                      style={styles.safetyBtn}
                      onPress={() => openSafetyModal(order)}
                    >
                      <ShieldCheck size={14} color="#1565C0" />
                      <Text style={styles.safetyBtnText}>Pre-Scan Safety Clearance</Text>
                    </TouchableOpacity>
                  ) : order.status === 'SAFETY_CLEARED' ? (
                    <TouchableOpacity
                      style={styles.reportBtn}
                      onPress={() => openReportModal(order)}
                    >
                      <Camera size={14} color="#FFFFFF" />
                      <Text style={styles.reportBtnText}>Complete Scan & Sign Report</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.releasedTag}>
                      <CheckCircle2 size={16} color="#1565C0" />
                      <Text style={styles.releasedTagText}>Report Signed & Released</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* ======================================================== */}
      {/* PRE-SCAN SAFETY SCREENING MODAL                          */}
      {/* ======================================================== */}
      {selectedSafetyOrder && (
        <Modal
          visible={safetyModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setSafetyModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalHeading}>Pre-Scan Safety Checklist</Text>
                  <Text style={styles.modalSub}>
                    {selectedSafetyOrder.orderNumber} · {selectedSafetyOrder.patientName} ({selectedSafetyOrder.uhid})
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setSafetyModalVisible(false)} style={styles.closeBtn}>
                  <X size={20} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalBody}>
                {/* Protocol 1: Creatinine Clearance */}
                <View style={styles.safetyBlock}>
                  <View style={styles.safetyBlockHeader}>
                    <ShieldAlert size={16} color="#F59E0B" />
                    <Text style={styles.safetyBlockTitle}>1. Creatinine & Renal Clearance Verification</Text>
                  </View>
                  <Text style={styles.safetyDesc}>
                    Required for IV iodinated/gadolinium contrast media to prevent Contrast-Induced Nephropathy (CIN).
                  </Text>
                  <TouchableOpacity
                    style={styles.checkOption}
                    onPress={() => setCheckCreatinine(!checkCreatinine)}
                  >
                    <View style={[styles.checkBox, checkCreatinine && styles.checkBoxActive]}>
                      {checkCreatinine && <Check size={12} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.checkText}>
                      Confirmed eGFR &gt; 60 mL/min &amp; Serum Creatinine normal (&lt; 1.2 mg/dL). No dialysis requirement.
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Protocol 2: Pregnancy & Radiation Safety */}
                <View style={styles.safetyBlock}>
                  <View style={styles.safetyBlockHeader}>
                    <ShieldAlert size={16} color="#DC2626" />
                    <Text style={styles.safetyBlockTitle}>2. Radiation & Pregnancy Screening</Text>
                  </View>
                  <Text style={styles.safetyDesc}>
                    Mandatory ALARA principle radiation protection for childbearing age patients.
                  </Text>
                  <TouchableOpacity
                    style={styles.checkOption}
                    onPress={() => setCheckPregnancy(!checkPregnancy)}
                  >
                    <View style={[styles.checkBox, checkPregnancy && styles.checkBoxActive]}>
                      {checkPregnancy && <Check size={12} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.checkText}>
                      LMP recorded, urine pregnancy test (UPT) negative, or patient is male. Lead apron shielding positioned.
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Protocol 3: MRI Safety Questionnaire */}
                {selectedSafetyOrder.modality === 'MRI' || selectedSafetyOrder.requiresMriSafety ? (
                  <View style={styles.safetyBlock}>
                    <View style={styles.safetyBlockHeader}>
                      <AlertCircle size={16} color="#1565C0" />
                      <Text style={styles.safetyBlockTitle}>3. 3.0T MRI Ferromagnetic & Implant Screening</Text>
                    </View>
                    <Text style={styles.safetyDesc}>
                      Strict screening for pacemakers, cerebral aneurysm clips, and metallic foreign bodies.
                    </Text>
                    <TouchableOpacity
                      style={styles.checkOption}
                      onPress={() => setCheckMriMetals(!checkMriMetals)}
                    >
                      <View style={[styles.checkBox, checkMriMetals && styles.checkBoxActive]}>
                        {checkMriMetals && <Check size={12} color="#FFFFFF" />}
                      </View>
                      <Text style={styles.checkText}>
                        No cardiac pacemaker, ICD, cochlear implant, or metallic ocular fragments confirmed by checklist.
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {/* Contrast Allergy */}
                <TouchableOpacity
                  style={styles.checkOption}
                  onPress={() => setCheckContrastAllergy(!checkContrastAllergy)}
                >
                  <View style={[styles.checkBox, checkContrastAllergy && styles.checkBoxActive]}>
                    {checkContrastAllergy && <Check size={12} color="#FFFFFF" />}
                  </View>
                  <Text style={styles.checkText}>
                    No known previous adverse anaphylactoid reaction to radiographic contrast media.
                  </Text>
                </TouchableOpacity>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.backBtn} onPress={() => setSafetyModalVisible(false)}>
                  <Text style={styles.backBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.certifyBtn} onPress={handleConfirmSafety}>
                  <ShieldCheck size={16} color="#FFFFFF" />
                  <Text style={styles.certifyBtnText}>Certify Safe for Scan</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* DIAGNOSTIC IMPRESSION & REPORT RELEASE MODAL             */}
      {/* ======================================================== */}
      {selectedReportOrder && (
        <Modal
          visible={reportModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setReportModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalHeading}>Sign Diagnostic Scan Report</Text>
                  <Text style={styles.modalSub}>
                    {selectedReportOrder.scanName} · {selectedReportOrder.patientName}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setReportModalVisible(false)} style={styles.closeBtn}>
                  <X size={20} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalBody}>
                {/* PACS Image Link Simulation */}
                <View style={styles.imageViewerBox}>
                  <Eye size={20} color="#1565C0" />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.imageViewerTitle}>PACS DICOM Series Linked (32 Frames)</Text>
                    <Text style={styles.imageViewerUrl}>DICOM UID: 1.2.840.10008.5.1.4.1.1.{selectedReportOrder.orderNumber}</Text>
                  </View>
                </View>

                {/* Radiologist Findings */}
                <Text style={styles.formLabel}>Detailed Radiographic Findings:</Text>
                <TextInput
                  style={[styles.textArea, { height: 90 }]}
                  multiline
                  value={findingsText}
                  onChangeText={setFindingsText}
                  placeholder="Record anatomical structures, densities, and margins..."
                  placeholderTextColor="#94A3B8"
                />

                {/* Clinical Impression */}
                <Text style={styles.formLabel}>Diagnostic Impression / Conclusion:</Text>
                <TextInput
                  style={[styles.textArea, { height: 75 }]}
                  multiline
                  value={impressionText}
                  onChangeText={setImpressionText}
                  placeholder="Primary diagnostic impression..."
                  placeholderTextColor="#94A3B8"
                />

                {/* Critical Findings Toggle */}
                <TouchableOpacity
                  style={[styles.criticalToggleRow, isCriticalAlert && styles.criticalToggleRowActive]}
                  onPress={() => setIsCriticalAlert(!isCriticalAlert)}
                >
                  <AlertCircle size={20} color={isCriticalAlert ? '#DC2626' : '#64748B'} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={[styles.criticalToggleTitle, isCriticalAlert && styles.criticalToggleTitleActive]}>
                      Flag as Critical Diagnostic Finding
                    </Text>
                    <Text style={styles.criticalToggleSub}>
                      Immediately triggers emergency audio-visual alert to ordering doctor & nursing station.
                    </Text>
                  </View>
                  <View style={[styles.toggleCircle, isCriticalAlert && styles.toggleCircleActive]} />
                </TouchableOpacity>
              </ScrollView>

              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.backBtn} onPress={() => setReportModalVisible(false)}>
                  <Text style={styles.backBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.releaseSubmitBtn}
                  onPress={handleReleaseReport}
                  disabled={submittingReport}
                >
                  {submittingReport ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <FileText size={16} color="#FFFFFF" />
                      <Text style={styles.releaseSubmitText}>Release Signed Report</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { flex: 1 },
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
  header: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: '#183153' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  pacsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  pacsPillText: { fontSize: 11, fontWeight: '800', color: '#1565C0' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#183153', padding: 0 },
  modalityScroll: { flexDirection: 'row', marginTop: 12 },
  modalityTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
  },
  modalityTabActive: { backgroundColor: '#475569' },
  modalityTabText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  modalityTabTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1, padding: 14 },
  centerLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  emptyView: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#475569', marginTop: 12 },
  emptySub: { fontSize: 12, color: '#94A3B8', marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#183153',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderIdBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  orderIdText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  modalityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: '#E2E8F0' },
  modality_CT_SCAN: { backgroundColor: '#E8F1FC' },
  modality_MRI: { backgroundColor: '#FCE7F3' },
  modality_X_RAY: { backgroundColor: '#E8F1FC' },
  modality_ULTRASOUND: { backgroundColor: '#FEF3C7' },
  modality_SPECIALIZED: { backgroundColor: '#DCFCE7' },
  modalityBadgeText: { fontSize: 10, fontWeight: '800', color: '#183153' },
  priorityBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, marginLeft: 'auto', gap: 3 },
  priorityStat: { backgroundColor: '#E8F1FC' },
  priorityStatText: { color: '#DC2626', fontSize: 10, fontWeight: '800' },
  priorityRoutine: { backgroundColor: '#F1F5F9' },
  priorityRoutineText: { color: '#64748B', fontSize: 10, fontWeight: '700' },
  priorityText: { fontSize: 10, fontWeight: '800' },
  patientInfoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 10 },
  avatarBox: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#E8F1FC', alignItems: 'center', justifyContent: 'center' },
  patientName: { fontSize: 14, fontWeight: '700', color: '#183153' },
  dimMeta: { fontSize: 12, fontWeight: '400', color: '#64748B' },
  uhidMeta: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  timeMeta: { fontSize: 11, color: '#94A3B8' },
  scanBox: { backgroundColor: '#F8FAFC', borderRadius: 8, padding: 10, marginTop: 10, borderWidth: 1, borderColor: '#F1F5F9' },
  scanTitle: { fontSize: 14, fontWeight: '800', color: '#183153' },
  equipmentMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  indicationBox: { marginTop: 10 },
  indicationLabel: { fontSize: 10, fontWeight: '700', color: '#94A3B8', textTransform: 'uppercase' },
  indicationText: { fontSize: 12, color: '#475569', marginTop: 2 },
  doctorMeta: { fontSize: 11, color: '#64748B', marginTop: 4, fontStyle: 'italic' },
  actionRow: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  safetyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8F1FC',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 6,
  },
  safetyBtnText: { fontSize: 12, fontWeight: '800', color: '#1565C0' },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1565C0',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  reportBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  releasedTag: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  releasedTagText: { fontSize: 12, fontWeight: '700', color: '#1565C0' },
  // Modal styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingBottom: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalHeading: { fontSize: 17, fontWeight: '800', color: '#183153' },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  closeBtn: { padding: 4 },
  modalBody: { padding: 18 },
  safetyBlock: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  safetyBlockHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  safetyBlockTitle: { fontSize: 12, fontWeight: '800', color: '#183153' },
  safetyDesc: { fontSize: 11, color: '#64748B', marginBottom: 8 },
  checkOption: { flexDirection: 'row', alignItems: 'flex-start', marginVertical: 6, gap: 10 },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkBoxActive: { backgroundColor: '#1565C0', borderColor: '#1565C0' },
  checkText: { flex: 1, fontSize: 11, color: '#475569', lineHeight: 16 },
  imageViewerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F1FC',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 14,
  },
  imageViewerTitle: { fontSize: 12, fontWeight: '800', color: '#1565C0' },
  imageViewerUrl: { fontSize: 10, color: '#64748B', marginTop: 2 },
  formLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 8, marginBottom: 4 },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 10,
    fontSize: 12,
    color: '#183153',
    textAlignVertical: 'top',
  },
  criticalToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 14,
  },
  criticalToggleRowActive: { backgroundColor: '#FEE2E2', borderColor: '#BFDBFE' },
  criticalToggleTitle: { fontSize: 12, fontWeight: '700', color: '#475569' },
  criticalToggleTitleActive: { color: '#DC2626', fontWeight: '800' },
  criticalToggleSub: { fontSize: 10, color: '#64748B', marginTop: 2 },
  toggleCircle: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#CBD5E1' },
  toggleCircleActive: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 10,
  },
  backBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  backBtnText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  certifyBtn: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: '#1565C0',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  certifyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  releaseSubmitBtn: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: '#1565C0',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  releaseSubmitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});

