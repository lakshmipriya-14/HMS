import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Stethoscope,
  HeartPulse,
  Save,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  AlertCircle,
  FileText,
  Pill,
  FlaskConical,
  Scissors,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { UyirinaiTheme } from '../../constants/theme';
import { getSpecialtyTemplate } from '../../constants/specialtyTemplates';

export default function DoctorConsultationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const workspace = useDoctorWorkspace();
  const profile = workspace.data?.profile;
  const specialtyTemplate = getSpecialtyTemplate(profile?.specialization);

  const params = useLocalSearchParams<{
    appointmentId?: string;
    patientId?: string;
    patientName?: string;
    uhid?: string;
    tokenNumber?: string;
    reason?: string;
  }>();

  // Consultation Session State
  const [appointmentId, setAppointmentId] = useState(params.appointmentId || '');
  const [patientId, setPatientId] = useState(params.patientId || '');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [patientUHID, setPatientUHID] = useState(params.uhid || '');

  // Patient Picker State (if opened directly without params)
  const [pickerModalOpen, setPickerModalOpen] = useState(false);
  const [todayQueue, setTodayQueue] = useState<any[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);

  // Form Fields
  const [consultationType, setConsultationType] = useState<'OPD' | 'IPD'>('OPD');
  const [chiefComplaint, setChiefComplaint] = useState(params.reason || '');
  const [historyOfPresentIllness, setHistoryOfPresentIllness] = useState('');
  const [pastMedicalHistory, setPastMedicalHistory] = useState('');
  const [physicalExamNotes, setPhysicalExamNotes] = useState('');

  // Vitals
  const [systolicBp, setSystolicBp] = useState('120');
  const [diastolicBp, setDiastolicBp] = useState('80');
  const [pulseRate, setPulseRate] = useState('72');
  const [temperature, setTemperature] = useState('98.6');
  const [oxygenSaturation, setOxygenSaturation] = useState('98');

  // Diagnosis
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState('');
  const [secondaryDiagnosis, setSecondaryDiagnosis] = useState('');
  const [icd10Codes, setIcd10Codes] = useState('');
  const [treatmentPlan, setTreatmentPlan] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [admissionRecommended, setAdmissionRecommended] = useState(false);

  // Specialty Dynamic Fields
  const [specialtyFieldValues, setSpecialtyFieldValues] = useState<Record<string, string>>({});

  // Loading & Finalized state
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [finalizedSummary, setFinalizedSummary] = useState<any | null>(null);
  const [successModalOpen, setSuccessModalOpen] = useState(false);

  // Follow-up & Amendment state
  const [followDate, setFollowDate] = useState('');
  const [followTime, setFollowTime] = useState('10:00');
  const [followInstructions, setFollowInstructions] = useState('');
  const [schedulingFollowUp, setSchedulingFollowUp] = useState(false);

  const [amendmentReason, setAmendmentReason] = useState('');
  const [amendmentNote, setAmendmentNote] = useState('');
  const [savingAmendment, setSavingAmendment] = useState(false);

  // Fetch today's queue for picker if needed
  const loadTodayQueue = useCallback(async () => {
    if (!user?.doctorProfileId) return;
    setLoadingQueue(true);
    try {
      const res = await apiRequest<any[]>(
        `/appointments/queue?doctorId=${encodeURIComponent(user.doctorProfileId)}`
      );
      setTodayQueue(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setTodayQueue([]);
    } finally {
      setLoadingQueue(false);
    }
  }, [user?.doctorProfileId]);

  // Load draft if appointmentId exists
  const loadDraft = useCallback(async (aptId: string) => {
    if (!aptId) return;
    setLoadingDraft(true);
    try {
      const res = await apiRequest<any>(
        `/consultations/appointment/${encodeURIComponent(aptId)}/draft`
      );
      const draft = res.data;
      if (draft) {
        if (draft.chiefComplaint) setChiefComplaint(draft.chiefComplaint);
        if (draft.historyOfPresentIllness) setHistoryOfPresentIllness(draft.historyOfPresentIllness);
        if (draft.physicalExamNotes) setPhysicalExamNotes(draft.physicalExamNotes);
        if (draft.diagnosisNotes) setPrimaryDiagnosis(draft.diagnosisNotes);
        if (draft.treatmentPlan) setTreatmentPlan(draft.treatmentPlan);
        if (draft.admissionRecommended !== undefined) setAdmissionRecommended(draft.admissionRecommended);
        if (draft.icd10Codes && Array.isArray(draft.icd10Codes)) {
          setIcd10Codes(draft.icd10Codes.join(', '));
        }
      }
    } catch {
      // Draft not found is normal for brand new consultations
    } finally {
      setLoadingDraft(false);
    }
  }, []);

  useEffect(() => {
    if (params.appointmentId) {
      setAppointmentId(params.appointmentId);
      void loadDraft(params.appointmentId);
    } else if (!patientId && !params.patientId) {
      void loadTodayQueue();
    }
  }, [params.appointmentId, loadDraft, loadTodayQueue, patientId, params.patientId]);

  const handleSelectAppointment = (apt: any) => {
    setAppointmentId(apt.id);
    setPatientId(apt.patientId);
    setPatientName(`${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim());
    setPatientUHID(apt.patient?.uhid || '');
    if (apt.reasonForVisit) setChiefComplaint(apt.reasonForVisit);
    setPickerModalOpen(false);
    void loadDraft(apt.id);
  };

  const handleSaveDraft = async () => {
    if (!patientId || savingDraft) {
      Alert.alert('Required', 'Please select a patient first.');
      return;
    }
    setSavingDraft(true);
    try {
      await apiRequest('/consultations/draft', {
        method: 'POST',
        body: {
          patientId,
          appointmentId: appointmentId || undefined,
          chiefComplaint: chiefComplaint.trim() || 'General consultation',
          historyOfPresentIllness: historyOfPresentIllness.trim() || undefined,
          physicalExamNotes: physicalExamNotes.trim() || undefined,
          diagnosisNotes: primaryDiagnosis.trim() || undefined,
          treatmentPlan: treatmentPlan.trim() || undefined,
          admissionRecommended,
          icd10Codes: icd10Codes
            ? icd10Codes.split(',').map((s) => s.trim()).filter(Boolean)
            : undefined,
        },
      });
      Alert.alert('Draft Saved', 'Consultation draft saved successfully.');
    } catch (err) {
      Alert.alert('Save Draft Failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleFinalize = async () => {
    if (!patientId) {
      Alert.alert('Required', 'Please select a patient.');
      return;
    }
    if (!chiefComplaint.trim()) {
      Alert.alert('Required', 'Chief Complaint is required to finalize.');
      return;
    }
    if (!primaryDiagnosis.trim()) {
      Alert.alert('Required', 'Primary Diagnosis is required to finalize.');
      return;
    }
    if (!treatmentPlan.trim()) {
      Alert.alert('Required', 'Treatment Plan is required to finalize.');
      return;
    }

    setFinalizing(true);
    try {
      // Compile specialty-specific notes
      const specialtySummary = Object.entries(specialtyFieldValues)
        .filter(([_, val]) => !!val.trim())
        .map(([key, val]) => `${key}: ${val}`)
        .join(' | ');

      const combinedClinicalNotes = [
        clinicalNotes.trim(),
        specialtySummary ? `[${specialtyTemplate.title}]: ${specialtySummary}` : null,
      ]
        .filter(Boolean)
        .join('\n\n');

      const payload = {
        patientId,
        appointmentId: appointmentId || undefined,
        chiefComplaint: chiefComplaint.trim(),
        historyOfPresentIllness: historyOfPresentIllness.trim() || undefined,
        physicalExamNotes: physicalExamNotes.trim() || undefined,
        diagnosisNotes: primaryDiagnosis.trim(),
        treatmentPlan: treatmentPlan.trim(),
        clinicalNotes: combinedClinicalNotes || undefined,
        admissionRecommended,
        icd10Codes: icd10Codes
          ? icd10Codes.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
      };

      const res = await apiRequest<any>('/consultations', {
        method: 'POST',
        body: payload,
      });

      setFinalizedSummary(res.data);
      setSuccessModalOpen(true);
    } catch (err) {
      Alert.alert('Finalize Failed', err instanceof Error ? err.message : 'Could not finalize consultation.');
    } finally {
      setFinalizing(false);
    }
  };

  const handleScheduleFollowUp = async () => {
    if (!finalizedSummary?.id || !followDate.trim() || schedulingFollowUp) {
      Alert.alert('Required', 'Enter a valid follow-up date (YYYY-MM-DD).');
      return;
    }
    setSchedulingFollowUp(true);
    try {
      await apiRequest(`/consultations/${encodeURIComponent(finalizedSummary.id)}/follow-ups`, {
        method: 'POST',
        body: {
          date: followDate.trim(),
          time: followTime.trim() || '10:00',
          instructions: followInstructions.trim() || 'Regular follow-up consultation',
        },
      });
      Alert.alert('Follow-Up Scheduled', `Appointment linked for ${followDate}.`);
      setFollowDate('');
      setFollowInstructions('');
    } catch (err) {
      Alert.alert('Schedule Failed', err instanceof Error ? err.message : 'Could not schedule follow-up.');
    } finally {
      setSchedulingFollowUp(false);
    }
  };

  const handleAddAmendment = async () => {
    if (!finalizedSummary?.id || !amendmentReason.trim() || !amendmentNote.trim() || savingAmendment) {
      Alert.alert('Required', 'Please enter both amendment reason and clinical note.');
      return;
    }
    setSavingAmendment(true);
    try {
      const res = await apiRequest<any>(
        `/consultations/${encodeURIComponent(finalizedSummary.id)}/amendments`,
        {
          method: 'POST',
          body: {
            reason: amendmentReason.trim(),
            note: amendmentNote.trim(),
          },
        }
      );
      setFinalizedSummary({
        ...finalizedSummary,
        amendments: [...(finalizedSummary.amendments || []), res.data],
      });
      setAmendmentReason('');
      setAmendmentNote('');
      Alert.alert('Amendment Recorded', 'Auditable amendment has been logged.');
    } catch (err) {
      Alert.alert('Amendment Failed', err instanceof Error ? err.message : 'Could not save amendment.');
    } finally {
      setSavingAmendment(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Patient Spotlight Header */}
        <View style={styles.patientBanner}>
          <View style={styles.patientBannerIcon}>
            <User size={22} color={UyirinaiTheme.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            {patientName ? (
              <>
                <Text style={styles.bannerPatientName}>{patientName}</Text>
                <Text style={styles.bannerPatientMeta}>
                  UHID: {patientUHID || 'N/A'}{' '}
                  {params.tokenNumber ? `· Token #${params.tokenNumber}` : appointmentId ? '· Active Encounter' : ''}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.bannerPatientName}>No Patient Selected</Text>
                <Text style={styles.bannerPatientMeta}>Select from today's OPD queue to begin</Text>
              </>
            )}
          </View>
          <Pressable
            style={styles.changePatientBtn}
            onPress={() => {
              void loadTodayQueue();
              setPickerModalOpen(true);
            }}
          >
            <Text style={styles.changePatientBtnText}>
              {patientName ? 'Change' : 'Select'}
            </Text>
          </Pressable>
        </View>

        {loadingDraft && (
          <View style={styles.draftLoadingPill}>
            <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />
            <Text style={styles.draftLoadingText}>Loading saved consultation draft...</Text>
          </View>
        )}

        {/* Finalized Banner if complete */}
        {finalizedSummary && (
          <View style={styles.finalizedBanner}>
            <ShieldCheck size={20} color="#059669" />
            <View style={{ flex: 1 }}>
              <Text style={styles.finalizedTitle}>Consultation Finalized & Signed</Text>
              <Text style={styles.finalizedSubtitle}>
                ID: {finalizedSummary.id.slice(0, 8)} · Locked against silent edits
              </Text>
            </View>
          </View>
        )}

        {/* SECTION 1: ENCOUNTER ESSENTIALS */}
        <View style={styles.formCard}>
          <View style={styles.cardTitleRow}>
            <Stethoscope size={16} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.cardTitle}>Encounter & Symptoms</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              Chief Complaint <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Chest pain radiating to left arm for 2 hours"
              placeholderTextColor="#94A3B8"
              value={chiefComplaint}
              onChangeText={setChiefComplaint}
              editable={!finalizedSummary}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>History of Present Illness (HPI)</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              placeholder="Onset, duration, severity, aggravating/relieving factors..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              value={historyOfPresentIllness}
              onChangeText={setHistoryOfPresentIllness}
              editable={!finalizedSummary}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Past Medical & Surgical History</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Known comorbidities, previous admissions, drug allergies..."
              placeholderTextColor="#94A3B8"
              value={pastMedicalHistory}
              onChangeText={setPastMedicalHistory}
              editable={!finalizedSummary}
            />
          </View>
        </View>

        {/* SECTION 2: CLINICAL VITALS */}
        <View style={styles.formCard}>
          <View style={styles.cardTitleRow}>
            <HeartPulse size={16} color="#EF4444" />
            <Text style={styles.cardTitle}>Bedside Vitals</Text>
          </View>

          <View style={styles.vitalsRow}>
            <View style={styles.vitalCol}>
              <Text style={styles.vitalLabel}>BP (SYS)</Text>
              <TextInput
                style={styles.vitalInput}
                keyboardType="numeric"
                value={systolicBp}
                onChangeText={setSystolicBp}
                placeholder="120"
                editable={!finalizedSummary}
              />
              <Text style={styles.vitalUnit}>mmHg</Text>
            </View>

            <View style={styles.vitalCol}>
              <Text style={styles.vitalLabel}>BP (DIA)</Text>
              <TextInput
                style={styles.vitalInput}
                keyboardType="numeric"
                value={diastolicBp}
                onChangeText={setDiastolicBp}
                placeholder="80"
                editable={!finalizedSummary}
              />
              <Text style={styles.vitalUnit}>mmHg</Text>
            </View>

            <View style={styles.vitalCol}>
              <Text style={styles.vitalLabel}>PULSE</Text>
              <TextInput
                style={styles.vitalInput}
                keyboardType="numeric"
                value={pulseRate}
                onChangeText={setPulseRate}
                placeholder="72"
                editable={!finalizedSummary}
              />
              <Text style={styles.vitalUnit}>bpm</Text>
            </View>

            <View style={styles.vitalCol}>
              <Text style={styles.vitalLabel}>SpO2</Text>
              <TextInput
                style={styles.vitalInput}
                keyboardType="numeric"
                value={oxygenSaturation}
                onChangeText={setOxygenSaturation}
                placeholder="98"
                editable={!finalizedSummary}
              />
              <Text style={styles.vitalUnit}>%</Text>
            </View>
          </View>

          <View style={[styles.inputGroup, { marginTop: 10 }]}>
            <Text style={styles.inputLabel}>Physical Examination Findings</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              placeholder="Systemic examination findings (CVS, Respiratory, Abdomen, CNS)..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={2}
              value={physicalExamNotes}
              onChangeText={setPhysicalExamNotes}
              editable={!finalizedSummary}
            />
          </View>
        </View>

        {/* SECTION 3: SPECIALTY-SPECIFIC CLINICAL TEMPLATE */}
        <View style={styles.formCard}>
          <View style={styles.cardTitleRow}>
            <View
              style={[
                styles.specialtyDot,
                { backgroundColor: specialtyTemplate.color },
              ]}
            />
            <Text style={styles.cardTitle}>{specialtyTemplate.title}</Text>
          </View>
          <Text style={styles.specialtySubtext}>
            Tailored fields for {profile?.specialization || 'Clinical Medicine'}
          </Text>

          {specialtyTemplate.fields.map((field) => (
            <View key={field.id} style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                {field.label} {field.unit ? `(${field.unit})` : ''}
              </Text>
              <TextInput
                style={[
                  styles.textInput,
                  field.type === 'multiline' && styles.multilineInput,
                ]}
                placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                placeholderTextColor="#94A3B8"
                multiline={field.type === 'multiline'}
                numberOfLines={field.type === 'multiline' ? 2 : 1}
                value={specialtyFieldValues[field.id] || ''}
                onChangeText={(val) =>
                  setSpecialtyFieldValues((prev) => ({ ...prev, [field.id]: val }))
                }
                editable={!finalizedSummary}
              />
            </View>
          ))}
        </View>

        {/* SECTION 4: DIAGNOSIS & TREATMENT PLAN */}
        <View style={styles.formCard}>
          <View style={styles.cardTitleRow}>
            <FileText size={16} color="#059669" />
            <Text style={styles.cardTitle}>Diagnosis & Treatment Plan</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              Primary Diagnosis <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. Acute Coronary Syndrome (NSTEMI)"
              placeholderTextColor="#94A3B8"
              value={primaryDiagnosis}
              onChangeText={setPrimaryDiagnosis}
              editable={!finalizedSummary}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>ICD-10 Code(s)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g. I21.4, I10"
              placeholderTextColor="#94A3B8"
              value={icd10Codes}
              onChangeText={setIcd10Codes}
              editable={!finalizedSummary}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>
              Treatment Plan & Clinical Orders <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              placeholder="Therapeutic management, interventions, dietary restriction..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              value={treatmentPlan}
              onChangeText={setTreatmentPlan}
              editable={!finalizedSummary}
            />
          </View>

          {/* Admission Recommendation Toggle */}
          <View style={styles.admissionRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.admissionLabel}>Recommend Inpatient (IPD) Admission</Text>
              <Text style={styles.admissionSubtext}>
                Triggers ward admission workflow in Ward Manager workspace
              </Text>
            </View>
            <Switch
              value={admissionRecommended}
              onValueChange={setAdmissionRecommended}
              disabled={!!finalizedSummary}
              trackColor={{ false: '#E2E8F0', true: '#FDE047' }}
              thumbColor={admissionRecommended ? '#CA8A04' : '#94A3B8'}
            />
          </View>
        </View>

        {/* ACTION BUTTONS (IF NOT YET FINALIZED) */}
        {!finalizedSummary ? (
          <View style={styles.actionsRow}>
            <Pressable
              style={styles.draftBtn}
              onPress={handleSaveDraft}
              disabled={savingDraft}
            >
              {savingDraft ? (
                <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />
              ) : (
                <>
                  <Save size={15} color={UyirinaiTheme.colors.primary} />
                  <Text style={styles.draftBtnText}>Save Draft</Text>
                </>
              )}
            </Pressable>

            <Pressable
              style={styles.finalizeBtn}
              onPress={handleFinalize}
              disabled={finalizing}
            >
              {finalizing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <CheckCircle2 size={15} color="#FFFFFF" />
                  <Text style={styles.finalizeBtnText}>Finalize & Sign</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : (
          /* POST-FINALIZATION: FOLLOW-UP & AUDITABLE AMENDMENTS */
          <View style={styles.postFinalizeSection}>
            {/* Schedule Follow-up */}
            <View style={styles.formCard}>
              <View style={styles.cardTitleRow}>
                <Calendar size={16} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.cardTitle}>Schedule Patient Follow-Up</Text>
              </View>

              <View style={styles.vitalsRow}>
                <View style={[styles.vitalCol, { flex: 2 }]}>
                  <Text style={styles.vitalLabel}>DATE (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.vitalInput}
                    placeholder="2026-12-05"
                    value={followDate}
                    onChangeText={setFollowDate}
                  />
                </View>

                <View style={[styles.vitalCol, { flex: 1 }]}>
                  <Text style={styles.vitalLabel}>TIME</Text>
                  <TextInput
                    style={styles.vitalInput}
                    placeholder="10:00"
                    value={followTime}
                    onChangeText={setFollowTime}
                  />
                </View>
              </View>

              <TextInput
                style={[styles.textInput, { marginTop: 8 }]}
                placeholder="Follow-up instructions (e.g. review fasting blood sugar)..."
                placeholderTextColor="#94A3B8"
                value={followInstructions}
                onChangeText={setFollowInstructions}
              />

              <Pressable
                style={styles.followUpBtn}
                onPress={handleScheduleFollowUp}
                disabled={schedulingFollowUp}
              >
                {schedulingFollowUp ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.followUpBtnText}>Confirm Follow-Up Appointment</Text>
                )}
              </Pressable>
            </View>

            {/* Auditable Amendments */}
            <View style={styles.formCard}>
              <View style={styles.cardTitleRow}>
                <RotateCcw size={16} color="#D97706" />
                <Text style={styles.cardTitle}>Record Audited Amendment</Text>
              </View>
              <Text style={styles.amendmentDisclaimer}>
                Finalized consultations cannot be overwritten. Amendments create a versioned audit trail.
              </Text>

              <TextInput
                style={[styles.textInput, { marginBottom: 8 }]}
                placeholder="Reason for amendment (e.g. Additional lab report review)..."
                placeholderTextColor="#94A3B8"
                value={amendmentReason}
                onChangeText={setAmendmentReason}
              />

              <TextInput
                style={[styles.textInput, styles.multilineInput]}
                placeholder="Clinical amendment details..."
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={2}
                value={amendmentNote}
                onChangeText={setAmendmentNote}
              />

              <Pressable
                style={styles.amendBtn}
                onPress={handleAddAmendment}
                disabled={savingAmendment}
              >
                {savingAmendment ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.amendBtnText}>Add Certified Amendment</Text>
                )}
              </Pressable>
            </View>
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Patient Picker Modal */}
      <Modal visible={pickerModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalSheetHeader}>
              <Text style={styles.modalSheetTitle}>Select Today's Patient</Text>
              <Pressable onPress={() => setPickerModalOpen(false)} style={{ padding: 4 }}>
                <Text style={{ fontSize: 18, color: '#64748B' }}>✕</Text>
              </Pressable>
            </View>

            {loadingQueue ? (
              <View style={{ padding: 32, alignItems: 'center' }}>
                <ActivityIndicator color={UyirinaiTheme.colors.primary} />
                <Text style={{ marginTop: 8, color: '#64748B' }}>Loading OPD queue...</Text>
              </View>
            ) : todayQueue.length === 0 ? (
              <View style={{ padding: 32, alignItems: 'center' }}>
                <AlertCircle size={32} color="#94A3B8" />
                <Text style={{ fontWeight: '700', marginTop: 8 }}>No OPD Patients Waiting</Text>
                <Text style={{ fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 }}>
                  No appointments are checked in today for your doctor profile.
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {todayQueue.map((apt) => (
                  <Pressable
                    key={apt.id}
                    style={styles.queuePickerItem}
                    onPress={() => handleSelectAppointment(apt)}
                  >
                    <View style={styles.pickerToken}>
                      <Text style={styles.pickerTokenText}>#{apt.tokenNumber ?? apt.token ?? '1'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerName}>
                        {apt.patient?.firstName} {apt.patient?.lastName}
                      </Text>
                      <Text style={styles.pickerMeta}>
                        UHID: {apt.patient?.uhid} · {apt.status}
                      </Text>
                    </View>
                    <ChevronRight size={16} color="#94A3B8" />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* FINALIZATION SUCCESS MODAL */}
      <Modal visible={successModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.successModalCard}>
            <View style={styles.successHeader}>
              <View style={styles.successIconCircle}>
                <CheckCircle2 size={32} color="#059669" />
              </View>
              <Text style={styles.successDialogTitle}>Clinical Encounter Finalized</Text>
              <Text style={styles.successDialogSubtitle}>
                Digitally signed and committed to the patient EHR
              </Text>
            </View>

            <View style={styles.summaryDetailsBox}>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Patient Name</Text>
                <Text style={styles.summaryValue}>{patientName || 'Patient'}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Patient UHID</Text>
                <Text style={styles.summaryValue}>{patientUHID || 'N/A'}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Encounter ID</Text>
                <Text style={[styles.summaryValue, { color: UyirinaiTheme.colors.primary }]}>
                  {finalizedSummary?.id ? finalizedSummary.id.slice(0, 13) : 'ENC-VERIFIED'}
                </Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Attending Doctor</Text>
                <Text style={styles.summaryValue}>
                  {user ? `Dr. ${user.firstName} ${user.lastName}` : 'Attending Doctor'}
                </Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Primary Diagnosis</Text>
                <Text style={[styles.summaryValue, { fontWeight: '800' }]}>{primaryDiagnosis}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Status</Text>
                <View style={styles.finalizedStatusBadge}>
                  <Text style={styles.finalizedStatusText}>FINALIZED & SIGNED</Text>
                </View>
              </View>
            </View>

            <View style={styles.successActionsCol}>
              <Pressable
                style={styles.actionRxBtn}
                onPress={() => {
                  setSuccessModalOpen(false);
                  router.push({
                    pathname: '/(doctor)/prescriptions',
                    params: {
                      patientId,
                      patientName,
                      uhid: patientUHID,
                      consultationId: finalizedSummary?.id,
                    },
                  });
                }}
              >
                <Pill size={16} color="#FFFFFF" />
                <Text style={styles.actionRxBtnText}>Prescribe Medicines (Rx)</Text>
              </Pressable>

              <Pressable
                style={[styles.actionRxBtn, { backgroundColor: UyirinaiTheme.colors.secondary }]}
                onPress={() => {
                  setSuccessModalOpen(false);
                  router.push({
                    pathname: '/(doctor)/investigations',
                    params: {
                      patientId,
                      patientName,
                      uhid: patientUHID,
                      mode: 'NEW_ORDER',
                    },
                  } as any);
                }}
              >
                <FlaskConical size={16} color="#FFFFFF" />
                <Text style={styles.actionRxBtnText}>Order Lab Tests / Scans</Text>
              </Pressable>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  style={styles.actionProfileBtn}
                  onPress={() => {
                    setSuccessModalOpen(false);
                    router.push({
                      pathname: '/(doctor)/patients',
                      params: { search: patientUHID || patientName },
                    });
                  }}
                >
                  <User size={14} color={UyirinaiTheme.colors.primary} />
                  <Text style={styles.actionProfileBtnText}>View EHR</Text>
                </Pressable>

                <Pressable
                  style={styles.actionDashboardBtn}
                  onPress={() => {
                    setSuccessModalOpen(false);
                    router.push('/(doctor)');
                  }}
                >
                  <Text style={styles.actionDashboardBtnText}>Dashboard</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  contentContainer: {
    padding: 16,
    gap: 14,
  },
  patientBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  patientBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerPatientName: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  bannerPatientMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  changePatientBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
  },
  changePatientBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  draftLoadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    padding: 8,
    borderRadius: 8,
  },
  draftLoadingText: {
    fontSize: 11.5,
    color: '#166534',
    fontWeight: '600',
  },
  finalizedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  finalizedTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#065F46',
  },
  finalizedSubtitle: {
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },

  // Form Cards
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    paddingBottom: 8,
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  specialtyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  specialtySubtext: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  inputGroup: {
    gap: 5,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  requiredStar: {
    color: UyirinaiTheme.colors.error,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  multilineInput: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  vitalsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  vitalCol: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  vitalLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.3,
  },
  vitalInput: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    textAlign: 'center',
    paddingVertical: 2,
    minWidth: 40,
  },
  vitalUnit: {
    fontSize: 9,
    color: '#94A3B8',
    fontWeight: '600',
  },
  admissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEFCE8',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FEF08A',
    marginTop: 4,
  },
  admissionLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#854D0E',
  },
  admissionSubtext: {
    fontSize: 10.5,
    color: '#A16207',
    marginTop: 1,
  },

  // Actions
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  draftBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.primaryLight,
  },
  draftBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  finalizeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  finalizeBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Post finalize
  postFinalizeSection: {
    gap: 14,
  },
  followUpBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  followUpBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },
  amendmentDisclaimer: {
    fontSize: 11,
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: 6,
  },
  amendBtn: {
    backgroundColor: '#D97706',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  amendBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },

  // Picker Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    maxHeight: '75%',
  },
  modalSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 12,
    marginBottom: 8,
  },
  modalSheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  queuePickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  pickerToken: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerTokenText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4F46E5',
  },
  pickerName: {
    fontSize: 14,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  pickerMeta: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },

  // Success Modal
  successModalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  successHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  successIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  successDialogTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#065F46',
    textAlign: 'center',
  },
  successDialogSubtitle: {
    fontSize: 12,
    color: '#047857',
    textAlign: 'center',
    marginTop: 3,
  },
  summaryDetailsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  summaryDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  finalizedStatusBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  finalizedStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  successActionsCol: {
    gap: 10,
  },
  actionRxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  actionRxBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  actionProfileBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionProfileBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  actionDashboardBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionDashboardBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
});
