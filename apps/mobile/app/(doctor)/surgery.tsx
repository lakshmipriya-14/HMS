import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  FileCheck,
  Plus,
  RefreshCw,
  Scissors,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest, mobileApiClient } from '../../services/api';

type SurgeryStatus =
  | 'SCHEDULED'
  | 'SIGN_IN_DONE'
  | 'TIME_OUT_DONE'
  | 'POST_OP_DONE'
  | 'COMPLETED'
  | 'CANCELLED';

interface SurgeryCaseView {
  id: string;
  caseNumber: string;
  patientId: string;
  uhid: string;
  patientName: string;
  age: number | null;
  gender: string;
  procedureName: string;
  otRoom: string;
  scheduledDate: string;
  scheduledTime: string;
  anaesthesiaType: string;
  priority: 'ELECTIVE' | 'URGENT' | 'EMERGENCY';
  status: SurgeryStatus;
  surgeon: string;
  anaesthetist: string;
  signInChecklist?: Record<string, boolean> | null;
  timeOutChecklist?: Record<string, boolean> | null;
  signOutChecklist?: Record<string, boolean> | null;
  operativeFindings?: string | null;
  implantsUsed?: string | null;
  estimatedBloodLossMl?: number | null;
  pacuInstructions?: string | null;
}

interface PatientOption {
  id: string;
  uhid: string;
  firstName: string;
  lastName: string;
  gender?: string;
}

const OT_ROOMS = [
  'OT-1 (Cath Lab)',
  'OT-2 (General Surgery)',
  'OT-3 (Emergency Theatre)',
  'OT-4 (Orthopaedics)',
];

function computeAge(dob?: string | null): number | null {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const diff = Date.now() - parsed.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

function mapSurgeryCase(row: any, fallbackDoctorName: string): SurgeryCaseView {
  const patient = row?.patient || {};
  const surgeonUser = row?.surgeon?.employee?.user;
  const surgeonName = surgeonUser
    ? `Dr. ${surgeonUser.firstName} ${surgeonUser.lastName}`
    : fallbackDoctorName;

  const dateRaw = typeof row?.scheduledDate === 'string'
    ? row.scheduledDate.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  return {
    id: row.id,
    caseNumber: row.caseNumber || 'OT-CASE',
    patientId: row.patientId,
    uhid: patient.uhid || row.patientId || 'UHID-PENDING',
    patientName:
      patient.firstName || patient.lastName
        ? `${patient.firstName || ''} ${patient.lastName || ''}`.trim()
        : 'Admitted Patient',
    age: computeAge(patient.dateOfBirth),
    gender: patient.gender || 'M/F',
    procedureName: row.procedureName || 'Surgical Procedure',
    otRoom: row.otRoom || 'OT-1',
    scheduledDate: dateRaw,
    scheduledTime: row.scheduledTime || '09:00 AM',
    anaesthesiaType: row.anaesthesiaType || 'General Anaesthesia',
    priority: row.priority === 'EMERGENCY' || row.priority === 'URGENT' ? row.priority : 'ELECTIVE',
    status: (row.status as SurgeryStatus) || 'SCHEDULED',
    surgeon: surgeonName,
    anaesthetist: row.anaesthetistName || 'Anaesthesiology On-Call',
    signInChecklist: row.signInChecklist || null,
    timeOutChecklist: row.timeOutChecklist || null,
    signOutChecklist: row.signOutChecklist || null,
    operativeFindings: row.operativeFindings || null,
    implantsUsed: row.implantsUsed || null,
    estimatedBloodLossMl: row.estimatedBloodLossMl ?? null,
    pacuInstructions: row.pacuInstructions || null,
  };
}

export default function DoctorSurgeryScreen() {
  const { user } = useAuth();
  const doctorDisplayName = user ? `Dr. ${user.firstName} ${user.lastName}` : 'Attending Surgeon';

  const [cases, setCases] = useState<SurgeryCaseView[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>('ALL');
  const [selectedCase, setSelectedCase] = useState<SurgeryCaseView | null>(null);

  // Booking Modal State
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookPatientIdentifier, setBookPatientIdentifier] = useState('');
  const [bookProc, setBookProc] = useState('');
  const [bookRoom, setBookRoom] = useState(OT_ROOMS[0]);
  const [bookDate, setBookDate] = useState(new Date().toISOString().slice(0, 10));
  const [bookTime, setBookTime] = useState('11:00 AM');
  const [bookAnaesth, setBookAnaesth] = useState('General Anaesthesia');
  const [bookAnaesthetist, setBookAnaesthetist] = useState('Dr. R. Anand (Anaesthesiology)');
  const [bookPriority, setBookPriority] = useState<'ELECTIVE' | 'URGENT' | 'EMERGENCY'>('ELECTIVE');

  // WHO Checklist Modal State
  const [whoModalOpen, setWhoModalOpen] = useState(false);
  const [savingWho, setSavingWho] = useState(false);
  const [whoStage, setWhoStage] = useState<'SIGN_IN' | 'TIME_OUT' | 'SIGN_OUT'>('SIGN_IN');

  // Sign-In Checks
  const [siIdentity, setSiIdentity] = useState(true);
  const [siSiteMarked, setSiSiteMarked] = useState(true);
  const [siAnaesthCheck, setSiAnaesthCheck] = useState(true);
  const [siPulseOx, setSiPulseOx] = useState(true);
  const [siAllergy, setSiAllergy] = useState(true);
  const [siAirwayRisk, setSiAirwayRisk] = useState(false);
  const [siBloodLossRisk, setSiBloodLossRisk] = useState(false);

  // Time-Out Checks
  const [toTeamIntro, setToTeamIntro] = useState(true);
  const [toPatientConfirm, setToPatientConfirm] = useState(true);
  const [toAntibiotic, setToAntibiotic] = useState(true);
  const [toCriticalEvents, setToCriticalEvents] = useState(true);
  const [toImagingDisplayed, setToImagingDisplayed] = useState(true);

  // Sign-Out Checks
  const [soProcedureRecorded, setSoProcedureRecorded] = useState(true);
  const [soCountCorrect, setSoCountCorrect] = useState(true);
  const [soSpecimenLabeled, setSoSpecimenLabeled] = useState(true);
  const [soEquipmentOk, setSoEquipmentOk] = useState(true);
  const [soPacuPlan, setSoPacuPlan] = useState(true);

  // Post-Op Modal State
  const [postOpModalOpen, setPostOpModalOpen] = useState(false);
  const [savingPostOp, setSavingPostOp] = useState(false);
  const [findings, setFindings] = useState('');
  const [implants, setImplants] = useState('');
  const [bloodLoss, setBloodLoss] = useState('50');
  const [pacuInstructions, setPacuInstructions] = useState('');

  const loadSurgeries = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const res = await mobileApiClient.surgery.list();
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCases(rows.map((row) => mapSurgeryCase(row, doctorDisplayName)));
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Unable to load OT surgery schedule.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [doctorDisplayName]);

  const loadPatientOptions = useCallback(async () => {
    try {
      const res = await apiRequest<PatientOption[]>('/patients');
      if (Array.isArray(res?.data)) {
        setPatients(res.data);
      }
    } catch {
      // Optional autocomplete list; doctor can still type UHID directly
    }
  }, []);

  useEffect(() => {
    void loadSurgeries();
    void loadPatientOptions();
  }, [loadSurgeries, loadPatientOptions]);

  const openBookModal = () => {
    if (!bookPatientIdentifier && patients.length > 0) {
      setBookPatientIdentifier(patients[0].uhid || patients[0].id);
    }
    setBookModalOpen(true);
  };

  const openWhoModal = (c: SurgeryCaseView) => {
    setSelectedCase(c);
    if (c.status === 'SCHEDULED') setWhoStage('SIGN_IN');
    else if (c.status === 'SIGN_IN_DONE') setWhoStage('TIME_OUT');
    else setWhoStage('SIGN_OUT');

    if (c.signInChecklist) {
      setSiIdentity(Boolean(c.signInChecklist.identityConfirmed ?? true));
      setSiSiteMarked(Boolean(c.signInChecklist.siteMarked ?? true));
      setSiAnaesthCheck(Boolean(c.signInChecklist.anaesthCheck ?? true));
      setSiPulseOx(Boolean(c.signInChecklist.pulseOx ?? true));
      setSiAllergy(Boolean(c.signInChecklist.allergyVerified ?? true));
      setSiAirwayRisk(Boolean(c.signInChecklist.airwayRisk ?? false));
      setSiBloodLossRisk(Boolean(c.signInChecklist.bloodLossRisk ?? false));
    }
    if (c.timeOutChecklist) {
      setToTeamIntro(Boolean(c.timeOutChecklist.teamIntro ?? true));
      setToPatientConfirm(Boolean(c.timeOutChecklist.patientConfirm ?? true));
      setToAntibiotic(Boolean(c.timeOutChecklist.antibioticGiven ?? true));
      setToCriticalEvents(Boolean(c.timeOutChecklist.criticalEvents ?? true));
      setToImagingDisplayed(Boolean(c.timeOutChecklist.imagingDisplayed ?? true));
    }
    if (c.signOutChecklist) {
      setSoProcedureRecorded(Boolean(c.signOutChecklist.procedureRecorded ?? true));
      setSoCountCorrect(Boolean(c.signOutChecklist.countCorrect ?? true));
      setSoSpecimenLabeled(Boolean(c.signOutChecklist.specimenLabeled ?? true));
      setSoEquipmentOk(Boolean(c.signOutChecklist.equipmentOk ?? true));
      setSoPacuPlan(Boolean(c.signOutChecklist.pacuPlan ?? true));
    }
    setWhoModalOpen(true);
  };

  const completeWhoStage = async () => {
    if (!selectedCase || savingWho) return;
    setSavingWho(true);

    const checklist =
      whoStage === 'SIGN_IN'
        ? {
            identityConfirmed: siIdentity,
            siteMarked: siSiteMarked,
            anaesthCheck: siAnaesthCheck,
            pulseOx: siPulseOx,
            allergyVerified: siAllergy,
            airwayRisk: siAirwayRisk,
            bloodLossRisk: siBloodLossRisk,
          }
        : whoStage === 'TIME_OUT'
        ? {
            teamIntro: toTeamIntro,
            patientConfirm: toPatientConfirm,
            antibioticGiven: toAntibiotic,
            criticalEvents: toCriticalEvents,
            imagingDisplayed: toImagingDisplayed,
          }
        : {
            procedureRecorded: soProcedureRecorded,
            countCorrect: soCountCorrect,
            specimenLabeled: soSpecimenLabeled,
            equipmentOk: soEquipmentOk,
            pacuPlan: soPacuPlan,
          };

    try {
      const res = await mobileApiClient.surgery.updateWhoChecklist(selectedCase.id, {
        stage: whoStage,
        checklist,
      });
      const updated = mapSurgeryCase(res.data, doctorDisplayName);
      setCases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedCase(updated);

      if (whoStage === 'SIGN_IN') {
        setWhoStage('TIME_OUT');
        Alert.alert('Sign-In Verified', 'WHO Stage 1 (Before Induction) saved to medical record.');
      } else if (whoStage === 'TIME_OUT') {
        setWhoStage('SIGN_OUT');
        Alert.alert('Time-Out Verified', 'WHO Stage 2 (Before Skin Incision) saved to medical record.');
      } else {
        setWhoModalOpen(false);
        Alert.alert('Sign-Out Verified', 'WHO Stage 3 complete. Patient ready for PACU transfer.');
      }
    } catch (err: any) {
      Alert.alert(
        'Checklist Error',
        err?.response?.data?.message || err?.message || 'Could not update WHO checklist.',
      );
    } finally {
      setSavingWho(false);
    }
  };

  const openPostOpModal = (c: SurgeryCaseView) => {
    setSelectedCase(c);
    setFindings(c.operativeFindings || '');
    setImplants(c.implantsUsed || '');
    setBloodLoss(
      typeof c.estimatedBloodLossMl === 'number' ? String(c.estimatedBloodLossMl) : '50',
    );
    setPacuInstructions(c.pacuInstructions || '');
    setPostOpModalOpen(true);
  };

  const savePostOpNote = async () => {
    if (!selectedCase || savingPostOp) return;
    if (!findings.trim() || !pacuInstructions.trim()) {
      Alert.alert('Required', 'Please enter both operative findings and PACU directives.');
      return;
    }
    setSavingPostOp(true);
    const parsedBloodLoss = parseInt(bloodLoss.replace(/[^0-9]/g, ''), 10);

    try {
      const res = await mobileApiClient.surgery.recordPostOp(selectedCase.id, {
        operativeFindings: findings.trim(),
        implantsUsed: implants.trim() || undefined,
        estimatedBloodLossMl: Number.isFinite(parsedBloodLoss) ? parsedBloodLoss : undefined,
        pacuInstructions: pacuInstructions.trim(),
      });
      const updated = mapSurgeryCase(res.data, doctorDisplayName);
      setCases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setPostOpModalOpen(false);
      Alert.alert(
        'Post-Op Note Signed',
        `Surgical report and PACU orders saved for ${updated.patientName}.`,
      );
    } catch (err: any) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Could not record post-operative note.',
      );
    } finally {
      setSavingPostOp(false);
    }
  };

  const handleBookSurgery = async () => {
    if (!bookPatientIdentifier.trim() || !bookProc.trim()) {
      Alert.alert('Required', 'Please select/enter Patient UHID and Procedure Name.');
      return;
    }
    if (submittingBooking) return;
    setSubmittingBooking(true);

    try {
      const res = await mobileApiClient.surgery.create({
        patientId: bookPatientIdentifier.trim(),
        surgeonId: user?.doctorProfileId,
        procedureName: bookProc.trim(),
        otRoom: bookRoom.trim(),
        scheduledDate: bookDate.trim(),
        scheduledTime: bookTime.trim(),
        anaesthesiaType: bookAnaesth.trim(),
        anaesthetistName: bookAnaesthetist.trim() || undefined,
        priority: bookPriority,
      });

      const created = mapSurgeryCase(res.data, doctorDisplayName);
      setCases((prev) => [created, ...prev]);
      setBookModalOpen(false);
      setBookProc('');
      Alert.alert(
        'OT Slot Reserved',
        `Case ${created.caseNumber} booked in ${created.otRoom} for ${created.scheduledDate} at ${created.scheduledTime}.`,
      );
    } catch (err: any) {
      Alert.alert(
        'Booking Failed',
        err?.response?.data?.message || err?.message || 'Could not schedule OT surgery.',
      );
    } finally {
      setSubmittingBooking(false);
    }
  };

  const filteredCases = useMemo(() => {
    if (filter === 'ACTIVE') return cases.filter((c) => c.status !== 'COMPLETED' && c.status !== 'CANCELLED');
    if (filter === 'COMPLETED') return cases.filter((c) => c.status === 'COMPLETED');
    return cases;
  }, [cases, filter]);

  const inProgressCount = cases.filter(
    (c) => c.status === 'SIGN_IN_DONE' || c.status === 'TIME_OUT_DONE' || c.status === 'POST_OP_DONE',
  ).length;
  const completedCount = cases.filter((c) => c.status === 'COMPLETED').length;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadSurgeries(true)} colors={['#1565C0']} />
      }
    >
      {/* OT Header Banner */}
      <View style={styles.banner}>
        <View style={styles.bannerHeader}>
          <Text style={styles.bannerTitle}>Operation Theatre (OT) Desk</Text>
          <View style={styles.bannerActions}>
            <TouchableOpacity onPress={() => void loadSurgeries(true)} style={styles.refreshBtn}>
              <RefreshCw size={14} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={openBookModal} style={styles.bookBtn}>
              <Plus size={14} color="#1565C0" />
              <Text style={styles.bookBtnText}>Book OT</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.bannerSub}>
          WHO Surgical Safety Protocol & Operative Workflow • {doctorDisplayName}
        </Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{cases.length}</Text>
            <Text style={styles.statLabel}>Total Cases</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{inProgressCount}</Text>
            <Text style={styles.statLabel}>In OT Progress</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{completedCount}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
        </View>
      </View>

      {/* Filter Chips */}
      <View style={styles.filterRow}>
        {(['ALL', 'ACTIVE', 'COMPLETED'] as const).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.filterChip, filter === tab && styles.filterChipActive]}
            onPress={() => setFilter(tab)}
          >
            <Text style={[styles.filterChipText, filter === tab && styles.filterChipTextActive]}>
              {tab === 'ALL' ? 'All Cases' : tab === 'ACTIVE' ? 'Scheduled / Active' : 'Completed'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {errorMsg ? (
        <View style={styles.errorBanner}>
          <AlertCircle size={16} color="#DC2626" />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}

      {/* Case List */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Surgical Worklist & OT Schedule</Text>

        {loading ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.emptySub}>Loading OT surgery schedule...</Text>
          </View>
        ) : filteredCases.length === 0 ? (
          <View style={styles.emptyBox}>
            <Scissors size={32} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No surgical cases in this view</Text>
            <Text style={styles.emptySub}>
              Tap "Book OT" above to schedule a procedure and initiate the WHO safety checklist.
            </Text>
          </View>
        ) : (
          filteredCases.map((c) => {
            const isDone = c.status === 'COMPLETED';
            return (
              <View key={c.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.otBadge}>
                    <Scissors size={14} color="#1565C0" />
                    <Text style={styles.otBadgeText}>{c.otRoom}</Text>
                  </View>
                  <View
                    style={[
                      styles.priorityTag,
                      c.priority === 'EMERGENCY'
                        ? styles.tagEmergency
                        : c.priority === 'URGENT'
                        ? styles.tagUrgent
                        : styles.tagElective,
                    ]}
                  >
                    <Text
                      style={[
                        styles.priorityText,
                        c.priority === 'EMERGENCY'
                          ? styles.textEmergency
                          : c.priority === 'URGENT'
                          ? styles.textUrgent
                          : styles.textElective,
                      ]}
                    >
                      {c.priority}
                    </Text>
                  </View>
                </View>

                <Text style={styles.caseCode}>{c.caseNumber}</Text>
                <Text style={styles.procedureName}>{c.procedureName}</Text>
                <Text style={styles.patientLine}>
                  {c.patientName} ({c.gender}{c.age !== null ? `, ${c.age} yrs` : ''}) • UHID: {c.uhid}
                </Text>

                <View style={styles.metaRow}>
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Schedule:</Text>
                    <Text style={styles.metaVal}>{c.scheduledDate} at {c.scheduledTime}</Text>
                  </View>
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Anaesthesia:</Text>
                    <Text style={styles.metaVal}>{c.anaesthesiaType}</Text>
                  </View>
                </View>

                <View style={styles.teamBox}>
                  <Text style={styles.teamText}>Surgeon: {c.surgeon}</Text>
                  <Text style={styles.teamText}>Anaesthetist: {c.anaesthetist}</Text>
                </View>

                {isDone && c.operativeFindings ? (
                  <View style={styles.postOpSummary}>
                    <Text style={styles.postOpSummaryTitle}>Operative Findings:</Text>
                    <Text style={styles.postOpSummaryText}>{c.operativeFindings}</Text>
                    {c.pacuInstructions ? (
                      <Text style={styles.postOpSummaryPacu}>PACU: {c.pacuInstructions}</Text>
                    ) : null}
                  </View>
                ) : null}

                {/* Status Badge */}
                <View style={styles.statusRow}>
                  <View style={styles.statusIndicator}>
                    <Clock size={14} color="#64748B" />
                    <Text style={styles.statusIndicatorText}>
                      {c.status.replace(/_/g, ' ')}
                    </Text>
                  </View>

                  {isDone ? (
                    <View style={styles.doneTag}>
                      <CheckCircle2 size={16} color="#00897B" />
                      <Text style={styles.doneTagText}>Completed</Text>
                    </View>
                  ) : (
                    <View style={styles.actionBtns}>
                      <TouchableOpacity
                        style={styles.whoBtn}
                        onPress={() => openWhoModal(c)}
                      >
                        <ShieldCheck size={14} color="#1565C0" />
                        <Text style={styles.whoBtnText}>WHO Checklist</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.postOpBtn}
                        onPress={() => openPostOpModal(c)}
                      >
                        <FileCheck size={14} color="#FFFFFF" />
                        <Text style={styles.postOpBtnText}>Post-Op Note</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* BOOK OT MODAL */}
      <Modal visible={bookModalOpen} animationType="fade" transparent={true}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Request OT Slot & Surgical Booking</Text>
              <TouchableOpacity onPress={() => setBookModalOpen(false)}>
                <X size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              <View style={styles.formPadding}>
                {patients.length > 0 ? (
                  <>
                    <Text style={styles.label}>Quick Select Patient</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                      {patients.slice(0, 12).map((p) => {
                        const key = p.uhid || p.id;
                        const selected = bookPatientIdentifier === key || bookPatientIdentifier === p.id;
                        return (
                          <TouchableOpacity
                            key={p.id}
                            style={[styles.patientChip, selected && styles.patientChipActive]}
                            onPress={() => setBookPatientIdentifier(key)}
                          >
                            <Text style={[styles.patientChipText, selected && styles.patientChipTextActive]}>
                              {p.firstName} {p.lastName} ({p.uhid})
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </>
                ) : null}

                <Text style={styles.label}>Patient UHID or Patient ID *</Text>
                <TextInput
                  style={styles.input}
                  value={bookPatientIdentifier}
                  onChangeText={setBookPatientIdentifier}
                  placeholder="e.g. UYR-2026-0001"
                />

                <Text style={styles.label}>Surgical Procedure Name *</Text>
                <TextInput
                  style={styles.input}
                  value={bookProc}
                  onChangeText={setBookProc}
                  placeholder="e.g. Laparoscopic Appendectomy / PTCA"
                />

                <Text style={styles.label}>Operation Theatre Room *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  {OT_ROOMS.map((room) => (
                    <TouchableOpacity
                      key={room}
                      style={[styles.patientChip, bookRoom === room && styles.patientChipActive]}
                      onPress={() => setBookRoom(room)}
                    >
                      <Text style={[styles.patientChipText, bookRoom === room && styles.patientChipTextActive]}>
                        {room}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TextInput
                  style={styles.input}
                  value={bookRoom}
                  onChangeText={setBookRoom}
                  placeholder="OT Room"
                />

                <View style={styles.grid2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
                    <TextInput
                      style={styles.input}
                      value={bookDate}
                      onChangeText={setBookDate}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Time Slot</Text>
                    <TextInput
                      style={styles.input}
                      value={bookTime}
                      onChangeText={setBookTime}
                    />
                  </View>
                </View>

                <Text style={styles.label}>Anaesthesia Type</Text>
                <TextInput
                  style={styles.input}
                  value={bookAnaesth}
                  onChangeText={setBookAnaesth}
                  placeholder="General / Spinal / Local"
                />

                <Text style={styles.label}>Anaesthetist</Text>
                <TextInput
                  style={styles.input}
                  value={bookAnaesthetist}
                  onChangeText={setBookAnaesthetist}
                  placeholder="Assigned Anaesthesiologist"
                />

                <Text style={styles.label}>Priority Level</Text>
                <View style={styles.prioritySelector}>
                  {(['ELECTIVE', 'URGENT', 'EMERGENCY'] as const).map((p) => (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.priorityOption,
                        bookPriority === p && styles.priorityOptionActive,
                      ]}
                      onPress={() => setBookPriority(p)}
                    >
                      <Text
                        style={[
                          styles.priorityOptionText,
                          bookPriority === p && styles.priorityOptionTextActive,
                        ]}
                      >
                        {p}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleBookSurgery}
                disabled={submittingBooking}
              >
                {submittingBooking ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <CheckCircle2 size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>Confirm OT Reservation</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* WHO SURGICAL SAFETY CHECKLIST MODAL */}
      <Modal visible={whoModalOpen} animationType="fade" transparent={true}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.modalTitle}>WHO Surgical Safety Checklist</Text>
                <Text style={styles.modalSub}>{selectedCase?.procedureName}</Text>
              </View>
              <TouchableOpacity onPress={() => setWhoModalOpen(false)}>
                <X size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* 3 Stages Tab Selector */}
            <View style={styles.stageTabs}>
              {(['SIGN_IN', 'TIME_OUT', 'SIGN_OUT'] as const).map((stage, idx) => (
                <TouchableOpacity
                  key={stage}
                  style={[styles.stageTab, whoStage === stage && styles.stageTabActive]}
                  onPress={() => setWhoStage(stage)}
                >
                  <Text style={[styles.stageTabText, whoStage === stage && styles.stageTabTextActive]}>
                    {idx + 1}. {stage === 'SIGN_IN' ? 'Sign-In' : stage === 'TIME_OUT' ? 'Time-Out' : 'Sign-Out'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <ScrollView style={styles.modalScroll}>
              <View style={styles.formPadding}>
                {whoStage === 'SIGN_IN' && (
                  <View>
                    <Text style={styles.stageHeading}>Before Induction of Anaesthesia</Text>
                    <Text style={styles.stageSub}>Must be verified by Anaesthetist & Nurse</Text>

                    <CheckItem label="Patient identity, site, procedure & consent confirmed" checked={siIdentity} onToggle={() => setSiIdentity(!siIdentity)} />
                    <CheckItem label="Surgical site marked by operating surgeon" checked={siSiteMarked} onToggle={() => setSiSiteMarked(!siSiteMarked)} />
                    <CheckItem label="Anaesthesia machine and medication check completed" checked={siAnaesthCheck} onToggle={() => setSiAnaesthCheck(!siAnaesthCheck)} />
                    <CheckItem label="Pulse oximeter on patient and functioning" checked={siPulseOx} onToggle={() => setSiPulseOx(!siPulseOx)} />
                    <CheckItem label="Known allergies verified with patient wristband" checked={siAllergy} onToggle={() => setSiAllergy(!siAllergy)} />
                    <CheckItem label="Difficult airway or aspiration risk assessed & equipment ready" checked={siAirwayRisk} onToggle={() => setSiAirwayRisk(!siAirwayRisk)} />
                    <CheckItem label="Risk of >500ml blood loss assessed & adequate IV access verified" checked={siBloodLossRisk} onToggle={() => setSiBloodLossRisk(!siBloodLossRisk)} />
                  </View>
                )}

                {whoStage === 'TIME_OUT' && (
                  <View>
                    <Text style={styles.stageHeading}>Before Skin Incision</Text>
                    <Text style={styles.stageSub}>Entire surgical team pause and confirm verbally</Text>

                    <CheckItem label="All team members introduced by name and role" checked={toTeamIntro} onToggle={() => setToTeamIntro(!toTeamIntro)} />
                    <CheckItem label="Surgeon, Anaesthetist & Nurse confirm patient, site & procedure" checked={toPatientConfirm} onToggle={() => setToPatientConfirm(!toPatientConfirm)} />
                    <CheckItem label="Antibiotic prophylaxis administered within past 60 minutes" checked={toAntibiotic} onToggle={() => setToAntibiotic(!toAntibiotic)} />
                    <CheckItem label="Surgeon reviews anticipated critical steps, duration & blood loss" checked={toCriticalEvents} onToggle={() => setToCriticalEvents(!toCriticalEvents)} />
                    <CheckItem label="Essential diagnostic imaging displayed in theatre" checked={toImagingDisplayed} onToggle={() => setToImagingDisplayed(!toImagingDisplayed)} />
                  </View>
                )}

                {whoStage === 'SIGN_OUT' && (
                  <View>
                    <Text style={styles.stageHeading}>Before Patient Leaves Operating Theatre</Text>
                    <Text style={styles.stageSub}>Nurse, Surgeon & Anaesthetist final review</Text>

                    <CheckItem label="Nurse verbally confirms name of procedure recorded" checked={soProcedureRecorded} onToggle={() => setSoProcedureRecorded(!soProcedureRecorded)} />
                    <CheckItem label="Instrument, sponge and needle counts verified complete" checked={soCountCorrect} onToggle={() => setSoCountCorrect(!soCountCorrect)} />
                    <CheckItem label="Specimen labeled with patient UHID and full name" checked={soSpecimenLabeled} onToggle={() => setSoSpecimenLabeled(!soSpecimenLabeled)} />
                    <CheckItem label="Equipment problems or failures identified and reported" checked={soEquipmentOk} onToggle={() => setSoEquipmentOk(!soEquipmentOk)} />
                    <CheckItem label="Key concerns for PACU recovery and post-op care reviewed" checked={soPacuPlan} onToggle={() => setSoPacuPlan(!soPacuPlan)} />
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={completeWhoStage}
                disabled={savingWho}
              >
                {savingWho ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <ShieldCheck size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      {whoStage === 'SIGN_IN'
                        ? 'Save Sign-In → Proceed to Time-Out'
                        : whoStage === 'TIME_OUT'
                        ? 'Save Time-Out → Proceed to Sign-Out'
                        : 'Finalize WHO Checklist & Send to PACU'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* POST-OPERATIVE NOTE MODAL */}
      <Modal visible={postOpModalOpen} animationType="fade" transparent={true}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Post-Operative Clinical Note</Text>
              <TouchableOpacity onPress={() => setPostOpModalOpen(false)}>
                <X size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              <View style={styles.formPadding}>
                <Text style={styles.label}>Operative Findings & Procedure Summary *</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={findings}
                  onChangeText={setFindings}
                  multiline
                  placeholder="Detailed surgical findings, lesions, stenting, resections..."
                />

                <Text style={styles.label}>Implants / Prosthesis Placed</Text>
                <TextInput
                  style={styles.input}
                  value={implants}
                  onChangeText={setImplants}
                  placeholder="Serial number, manufacturer, size"
                />

                <Text style={styles.label}>Estimated Blood Loss (ml)</Text>
                <TextInput
                  style={styles.input}
                  value={bloodLoss}
                  onChangeText={setBloodLoss}
                  keyboardType="numeric"
                  placeholder="e.g. 50"
                />

                <Text style={styles.label}>PACU Recovery & Nursing Directives *</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={pacuInstructions}
                  onChangeText={setPacuInstructions}
                  multiline
                  placeholder="Extubation, puncture site monitoring, post-op analgesia, telemetry..."
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={savePostOpNote}
                disabled={savingPostOp}
              >
                {savingPostOp ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <FileCheck size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>Sign Operative Note & Complete Surgery</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function CheckItem({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <TouchableOpacity style={styles.checkRow} onPress={onToggle}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Check size={14} color="#FFFFFF" />}
      </View>
      <Text style={[styles.checkLabel, checked && styles.checkLabelChecked]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', width: '100%', maxWidth: 440, alignSelf: 'center' },
  banner: { backgroundColor: '#1565C0', padding: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  bannerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bannerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  bannerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refreshBtn: { backgroundColor: 'rgba(255,255,255,0.18)', padding: 7, borderRadius: 8 },
  bannerSub: { color: '#BFDBFE', fontSize: 12, marginTop: 4 },
  bookBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8F1FC', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, gap: 4 },
  bookBtnText: { color: '#1565C0', fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  statBox: { backgroundColor: 'rgba(255,255,255,0.12)', flex: 1, marginHorizontal: 4, padding: 10, borderRadius: 10, alignItems: 'center' },
  statNum: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#E8F1FC', fontSize: 11, marginTop: 2 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#E2E8F0' },
  filterChipActive: { backgroundColor: '#1565C0' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEE2E2', marginHorizontal: 16, marginTop: 12, padding: 10, borderRadius: 8 },
  errorText: { fontSize: 12, color: '#B91C1C', flex: 1 },
  section: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#183153', marginBottom: 12 },
  emptyBox: { backgroundColor: '#FFFFFF', padding: 28, borderRadius: 12, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#183153' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 12, marginBottom: 14, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  otBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8F1FC', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, gap: 6 },
  otBadgeText: { color: '#1565C0', fontSize: 12, fontWeight: '700' },
  priorityTag: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  tagEmergency: { backgroundColor: '#FEE2E2' },
  tagUrgent: { backgroundColor: '#FEF3C7' },
  tagElective: { backgroundColor: '#E0E7FF' },
  priorityText: { fontSize: 11, fontWeight: '700' },
  textEmergency: { color: '#DC2626' },
  textUrgent: { color: '#D97706' },
  textElective: { color: '#3730A3' },
  caseCode: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 2 },
  procedureName: { fontSize: 16, fontWeight: '700', color: '#183153' },
  patientLine: { fontSize: 13, color: '#475569', marginTop: 2 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#F8FAFC', padding: 8, borderRadius: 8, marginTop: 10 },
  metaCol: { flex: 1 },
  metaLabel: { fontSize: 11, color: '#64748B' },
  metaVal: { fontSize: 12, fontWeight: '600', color: '#183153' },
  teamBox: { marginTop: 8, padding: 8, backgroundColor: '#F1F5F9', borderRadius: 8 },
  teamText: { fontSize: 11, color: '#475569' },
  postOpSummary: { marginTop: 8, padding: 10, backgroundColor: '#E0F2F1', borderRadius: 8 },
  postOpSummaryTitle: { fontSize: 11, fontWeight: '700', color: '#00695C' },
  postOpSummaryText: { fontSize: 12, color: '#183153', marginTop: 2 },
  postOpSummaryPacu: { fontSize: 11, color: '#00695C', marginTop: 4, fontWeight: '600' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  statusIndicator: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusIndicatorText: { fontSize: 12, color: '#64748B', fontWeight: '500' },
  actionBtns: { flexDirection: 'row', gap: 6 },
  whoBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#1565C0', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6, gap: 4 },
  whoBtnText: { color: '#1565C0', fontSize: 11, fontWeight: '700' },
  postOpBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1565C0', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6, gap: 4 },
  postOpBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  doneTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  doneTagText: { color: '#00897B', fontSize: 12, fontWeight: '700' },

  // Modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  modalContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    overflow: 'hidden',
    maxHeight: '92%',
  },
  modalHeader: { backgroundColor: '#1565C0', paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  modalSub: { color: '#BFDBFE', fontSize: 12, marginTop: 2 },
  modalScroll: { flex: 1 },
  formPadding: { padding: 16 },
  chipScroll: { marginBottom: 8 },
  patientChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: '#E2E8F0', marginRight: 8 },
  patientChipActive: { backgroundColor: '#1565C0' },
  patientChipText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  patientChipTextActive: { color: '#FFFFFF' },
  label: { fontSize: 13, fontWeight: '600', color: '#475569', marginBottom: 4, marginTop: 10 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#183153' },
  textArea: { minHeight: 70, textAlignVertical: 'top' },
  grid2: { flexDirection: 'row', gap: 10 },
  prioritySelector: { flexDirection: 'row', gap: 8, marginTop: 6 },
  priorityOption: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8, backgroundColor: '#E2E8F0' },
  priorityOptionActive: { backgroundColor: '#1565C0' },
  priorityOptionText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  priorityOptionTextActive: { color: '#FFFFFF' },
  modalFooter: { backgroundColor: '#FFFFFF', padding: 16, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1565C0', paddingVertical: 14, borderRadius: 10, gap: 8 },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  // WHO Checklist Styles
  stageTabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  stageTab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  stageTabActive: { borderBottomColor: '#1565C0' },
  stageTabText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  stageTabTextActive: { color: '#1565C0', fontWeight: '700' },
  stageHeading: { fontSize: 15, fontWeight: '700', color: '#183153' },
  stageSub: { fontSize: 12, color: '#64748B', marginBottom: 16, marginTop: 2 },
  checkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  checkboxChecked: { backgroundColor: '#1565C0', borderColor: '#1565C0' },
  checkLabel: { fontSize: 13, color: '#475569', flex: 1 },
  checkLabelChecked: { color: '#183153', fontWeight: '500' },
});
