import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  BedDouble,
  HeartPulse,
  Activity,
  AlertCircle,
  FileText,
  CheckCircle2,
  X,
  Plus,
  RefreshCw,
  User,
  ShieldCheck,
  Send,
  Pill,
  Clock,
  ArrowRight,
} from 'lucide-react-native';
import { mobileApiClient, apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorRoundsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [inpatients, setInpatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Round Note Modal
  const [roundModalOpen, setRoundModalOpen] = useState(false);
  const [selectedAdmission, setSelectedAdmission] = useState<any | null>(null);
  const [progressNote, setProgressNote] = useState('');
  const [diagnosisUpdate, setDiagnosisUpdate] = useState('');
  const [treatmentPlanUpdate, setTreatmentPlanUpdate] = useState('');
  const [followUpInstructions, setFollowUpInstructions] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Chronological Clinical Progress History Map (keyed by admissionId)
  const [historyMap, setHistoryMap] = useState<Record<string, any[]>>({});
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const fetchInpatients = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const response = await mobileApiClient.doctor.getInpatients();
      setInpatients(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      if (!silent) setInpatients([]);
      setLoadError(error instanceof Error ? error.message : 'Could not load inpatient census.');
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchInpatients(false);
  }, [fetchInpatients]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchInpatients(true);
  };

  const openRoundModal = (adm: any) => {
    setSelectedAdmission(adm);
    setProgressNote('');
    setDiagnosisUpdate('');
    setTreatmentPlanUpdate('');
    setFollowUpInstructions('');
    setRoundModalOpen(true);
  };

  const submitRoundNote = async () => {
    if (!selectedAdmission || !progressNote.trim() || savingNote) {
      Alert.alert('Required', 'Please enter a clinical progress note.');
      return;
    }
    setSavingNote(true);

    try {
      await mobileApiClient.doctor.saveRound({
        admissionId: selectedAdmission.id,
        progressNote: progressNote.trim(),
        diagnosisUpdate: diagnosisUpdate.trim() || undefined,
        treatmentPlanUpdate: treatmentPlanUpdate.trim() || undefined,
        followUpInstructions: followUpInstructions.trim() || undefined,
      });

      const newEntry = {
        id: `note-${Date.now()}`,
        roundAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        doctorName: user ? `Dr. ${user.firstName} ${user.lastName}` : 'Attending Doctor',
        progressNote: progressNote.trim(),
        diagnosisUpdate: diagnosisUpdate.trim() || undefined,
        treatmentPlanUpdate: treatmentPlanUpdate.trim() || undefined,
        followUpInstructions: followUpInstructions.trim() || undefined,
        status: 'COMMITTED',
      };

      setHistoryMap((prev) => ({
        ...prev,
        [selectedAdmission.id]: [newEntry, ...(prev[selectedAdmission.id] || [])],
      }));

      setRoundModalOpen(false);
      await fetchInpatients(true);
      Alert.alert(
        'Round Note Saved',
        'Daily clinical progress note committed to the inpatient record and shared with the nursing staff.'
      );
    } catch (error) {
      Alert.alert(
        'Save Failed',
        error instanceof Error ? error.message : 'Could not record progress note.'
      );
    } finally {
      setSavingNote(false);
    }
  };

  const criticalVitalsCount = inpatients.filter(
    (adm) => adm.vitals?.[0]?.isAbnormal === true
  ).length;

  return (
    <View style={styles.container}>
      {/* Ward Census Summary Banner */}
      <View style={styles.censusBanner}>
        <View style={styles.censusCol}>
          <Text style={styles.censusVal}>{inpatients.length}</Text>
          <Text style={styles.censusLabel}>Admitted Under Care</Text>
        </View>

        <View style={styles.censusDivider} />

        <View style={styles.censusCol}>
          <Text style={[styles.censusVal, criticalVitalsCount > 0 && { color: '#DC2626' }]}>
            {criticalVitalsCount}
          </Text>
          <Text style={styles.censusLabel}>Critical / Review Needed</Text>
        </View>

        <View style={styles.censusDivider} />

        <View style={styles.censusCol}>
          <Text style={styles.censusVal}>
            {inpatients.filter((adm) => !!adm.latestProgressNote).length}
          </Text>
          <Text style={styles.censusLabel}>Rounds Done Today</Text>
        </View>
      </View>

      <ScrollView
        style={styles.listArea}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[UyirinaiTheme.colors.primary]}
          />
        }
      >
        {loading && !refreshing ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
            <Text style={styles.loadingText}>Loading assigned inpatients...</Text>
          </View>
        ) : loadError ? (
          <View style={styles.centerBox}>
            <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
            <Text style={styles.errorText}>{loadError}</Text>
            <Pressable style={styles.retryBtn} onPress={() => void fetchInpatients(false)}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : inpatients.length === 0 ? (
          <View style={styles.centerBox}>
            <CheckCircle2 size={40} color="#10B981" />
            <Text style={styles.emptyTitle}>No Admitted Inpatients</Text>
            <Text style={styles.emptySubtitle}>
              You currently have no admitted inpatients assigned under your care.
            </Text>
          </View>
        ) : (
          inpatients.map((adm) => {
            const patient = adm.patient;
            const patientName = `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim();
            const latestVital = adm.vitals?.[0];
            const hasAbnormalVitals = latestVital?.isAbnormal === true;
            const bedInfo = `${adm.ward?.name || 'Ward'} · Bed ${adm.bed?.bedNumber || 'N/A'}`;

            return (
              <View key={adm.id} style={styles.inpatientCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.bedBadge}>
                    <BedDouble size={14} color="#4F46E5" />
                    <Text style={styles.bedBadgeText}>
                      {adm.bed?.bedNumber || 'BED'}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName} numberOfLines={1}>
                      {patientName}
                    </Text>
                    <Text style={styles.patientSubtext}>
                      UHID: {patient?.uhid} · {patient?.gender} · Admitted: {adm.admittedAt?.slice(0, 10)}
                    </Text>
                  </View>

                  <View style={styles.wardTag}>
                    <Text style={styles.wardTagText}>{adm.ward?.name || 'General Ward'}</Text>
                  </View>
                </View>

                {/* Vitals Summary Strip */}
                {latestVital ? (
                  <View
                    style={[
                      styles.vitalsStrip,
                      hasAbnormalVitals && styles.abnormalVitalsStrip,
                    ]}
                  >
                    <HeartPulse
                      size={14}
                      color={hasAbnormalVitals ? '#DC2626' : UyirinaiTheme.colors.primary}
                    />
                    <Text
                      style={[
                        styles.vitalsText,
                        hasAbnormalVitals && styles.abnormalVitalsText,
                      ]}
                    >
                      BP: {latestVital.systolicBp}/{latestVital.diastolicBp} · Pulse: {latestVital.pulseRate} bpm · SpO2: {latestVital.oxygenSaturation}%
                      {hasAbnormalVitals ? ' (ABNORMAL FLAG)' : ''}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.vitalsStrip}>
                    <Clock size={13} color="#94A3B8" />
                    <Text style={styles.noVitalsText}>No bedside vitals charted today.</Text>
                  </View>
                )}

                {/* Clinical Progress History Toggle */}
                <Pressable
                  style={styles.historyToggleBtn}
                  onPress={() =>
                    setExpandedHistoryId(expandedHistoryId === adm.id ? null : adm.id)
                  }
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Clock size={12} color={UyirinaiTheme.colors.primary} />
                    <Text style={styles.historyToggleText}>
                      Clinical Progress History ({((historyMap[adm.id]?.length || 0) + (adm.latestProgressNote ? 1 : 0))})
                    </Text>
                  </View>
                  <Text style={styles.historyToggleAction}>
                    {expandedHistoryId === adm.id ? 'Hide ▲' : 'View History ▼'}
                  </Text>
                </Pressable>

                {/* Expanded Progress History Feed */}
                {expandedHistoryId === adm.id && (
                  <View style={styles.historySectionList}>
                    {(historyMap[adm.id] || []).map((entry: any) => (
                      <View key={entry.id} style={styles.historyItemCard}>
                        <View style={styles.historyItemHeader}>
                          <Text style={styles.historyDoctorName}>{entry.doctorName}</Text>
                          <Text style={styles.historyDate}>{entry.roundAt}</Text>
                        </View>
                        <Text style={styles.historyAssessmentLabel}>Assessment / Note:</Text>
                        <Text style={styles.historyAssessmentText}>{entry.progressNote}</Text>
                        {entry.diagnosisUpdate && (
                          <Text style={styles.historySubField}>Diagnosis: {entry.diagnosisUpdate}</Text>
                        )}
                        {entry.treatmentPlanUpdate && (
                          <Text style={styles.historySubField}>Treatment Plan: {entry.treatmentPlanUpdate}</Text>
                        )}
                        {entry.followUpInstructions && (
                          <Text style={styles.historySubField}>Directives: {entry.followUpInstructions}</Text>
                        )}
                        <View style={styles.historyStatusBadge}>
                          <Text style={styles.historyStatusBadgeText}>STATUS: {entry.status}</Text>
                        </View>
                      </View>
                    ))}

                    {adm.latestProgressNote && (
                      <View style={styles.historyItemCard}>
                        <View style={styles.historyItemHeader}>
                          <Text style={styles.historyDoctorName}>Attending Physician</Text>
                          <Text style={styles.historyDate}>
                            {adm.latestRoundAt
                              ? new Date(adm.latestRoundAt).toLocaleString('en-IN', {
                                  timeZone: 'Asia/Kolkata',
                                })
                              : 'Logged on Admission'}
                          </Text>
                        </View>
                        <Text style={styles.historyAssessmentLabel}>Assessment / Note:</Text>
                        <Text style={styles.historyAssessmentText}>{adm.latestProgressNote}</Text>
                        <View style={styles.historyStatusBadge}>
                          <Text style={styles.historyStatusBadgeText}>STATUS: COMMITTED</Text>
                        </View>
                      </View>
                    )}

                    {!adm.latestProgressNote && (!historyMap[adm.id] || historyMap[adm.id].length === 0) && (
                      <Text style={styles.noHistoryText}>No round notes logged for this admission yet.</Text>
                    )}
                  </View>
                )}

                {/* Actions */}
                <View style={styles.cardActions}>
                  <Pressable
                    style={styles.actionBtnSecondary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/patient-history',
                        params: { id: patient?.id },
                      } as any)
                    }
                  >
                    <FileText size={13} color={UyirinaiTheme.colors.primary} />
                    <Text style={styles.actionBtnSecondaryText}>EHR History</Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionBtnSecondary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/prescriptions',
                        params: {
                          patientId: patient?.id,
                          patientName,
                          uhid: patient?.uhid,
                        },
                      } as any)
                    }
                  >
                    <Pill size={13} color="#DB2777" />
                    <Text style={[styles.actionBtnSecondaryText, { color: '#DB2777' }]}>
                      Med Orders
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionBtnPrimary}
                    onPress={() => openRoundModal(adm)}
                  >
                    <Plus size={13} color="#FFFFFF" />
                    <Text style={styles.actionBtnPrimaryText}>Add Round Note</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Progress Note Recording Modal */}
      {selectedAdmission && (
        <Modal
          visible={roundModalOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setRoundModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Inpatient Ward Round Note</Text>
                  <Text style={styles.modalSubtitle}>
                    {selectedAdmission.patient?.firstName} {selectedAdmission.patient?.lastName} ({selectedAdmission.ward?.name} · Bed {selectedAdmission.bed?.bedNumber})
                  </Text>
                </View>
                <Pressable onPress={() => setRoundModalOpen(false)} style={{ padding: 4 }}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>
                    Clinical Progress Note <Text style={{ color: '#EF4444' }}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.textInput, styles.multiline]}
                    placeholder="Patient condition, complaints, clinical exam, response to treatment..."
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={4}
                    value={progressNote}
                    onChangeText={setProgressNote}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Diagnosis Update (if applicable)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Updated diagnosis or revised impression..."
                    placeholderTextColor="#94A3B8"
                    value={diagnosisUpdate}
                    onChangeText={setDiagnosisUpdate}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Treatment Plan & Orders Update</Text>
                  <TextInput
                    style={[styles.textInput, styles.multiline]}
                    placeholder="IV fluids, titration, wound care, oxygen support..."
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={2}
                    value={treatmentPlanUpdate}
                    onChangeText={setTreatmentPlanUpdate}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Nursing & Follow-Up Instructions</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Specific monitoring frequency (e.g. hourly BP, I/O chart)..."
                    placeholderTextColor="#94A3B8"
                    value={followUpInstructions}
                    onChangeText={setFollowUpInstructions}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <Pressable
                  style={styles.modalCancelBtn}
                  onPress={() => setRoundModalOpen(false)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>

                <Pressable
                  style={styles.modalSaveBtn}
                  onPress={submitRoundNote}
                  disabled={savingNote}
                >
                  {savingNote ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Send size={14} color="#FFFFFF" />
                      <Text style={styles.modalSaveText}>Record Progress Note</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  censusBanner: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    alignItems: 'center',
  },
  censusCol: {
    flex: 1,
    alignItems: 'center',
  },
  censusVal: {
    fontSize: 18,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  censusLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
  },
  censusDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },

  listArea: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },

  inpatientCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  bedBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4F46E5',
  },
  patientName: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  patientSubtext: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  wardTag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  wardTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },

  vitalsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  abnormalVitalsStrip: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  vitalsText: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
    flex: 1,
  },
  abnormalVitalsText: {
    color: '#DC2626',
    fontWeight: '700',
  },
  noVitalsText: {
    fontSize: 11,
    color: '#94A3B8',
  },

  latestNoteBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    borderLeftWidth: 3,
    borderLeftColor: UyirinaiTheme.colors.primary,
  },
  latestNoteLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  latestNoteContent: {
    fontSize: 11.5,
    color: '#1E293B',
    lineHeight: 16,
  },

  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 8,
  },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionBtnSecondaryText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  actionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  actionBtnPrimaryText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Center states
  centerBox: {
    padding: 36,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  errorText: {
    fontSize: 13,
    color: UyirinaiTheme.colors.error,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 8,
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

  // History Section Styles
  historyToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    marginTop: 8,
  },
  historyToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  historyToggleAction: {
    fontSize: 11,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  historySectionList: {
    marginTop: 6,
    gap: 8,
    paddingLeft: 4,
  },
  historyItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 3,
  },
  historyItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 4,
    marginBottom: 4,
  },
  historyDoctorName: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  historyDate: {
    fontSize: 10.5,
    color: '#64748B',
  },
  historyAssessmentLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  historyAssessmentText: {
    fontSize: 12,
    color: '#0F172A',
    lineHeight: 16,
  },
  historySubField: {
    fontSize: 11,
    color: '#475569',
    fontStyle: 'italic',
  },
  historyStatusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
  },
  historyStatusBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#047857',
  },
  noHistoryText: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontStyle: 'italic',
    paddingVertical: 4,
  },

  // Modal strictly constrained to mobile viewport
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  inputGroup: {
    marginBottom: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0F172A',
  },
  multiline: {
    minHeight: 56,
    textAlignVertical: 'top',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  modalSaveBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  modalSaveText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
