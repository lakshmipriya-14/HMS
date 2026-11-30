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
  RefreshControl,
  Pressable,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Search,
  Users,
  Filter,
  User,
  Phone,
  Calendar,
  FileText,
  HeartPulse,
  BedDouble,
  ChevronRight,
  AlertCircle,
  FlaskConical,
  X,
  Stethoscope,
  Pill,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorPatientsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [patients, setPatients] = useState<any[]>([]);
  const [inpatients, setInpatients] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'OPD' | 'IPD'>('ALL');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Admission Modal State
  const [admitModalOpen, setAdmitModalOpen] = useState(false);
  const [selectedPatientForAdmit, setSelectedPatientForAdmit] = useState<any | null>(null);
  const [wards, setWards] = useState<any[]>([]);
  const [beds, setBeds] = useState<any[]>([]);
  const [selectedWardId, setSelectedWardId] = useState('');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [initialDiagnosis, setInitialDiagnosis] = useState('');
  const [admissionReason, setAdmissionReason] = useState('Consultant Inpatient Order');
  const [admitting, setAdmitting] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [loadingBeds, setLoadingBeds] = useState(false);

  const loadBedsForWard = async (wardId: string) => {
    setSelectedWardId(wardId);
    setSelectedBedId('');
    setLoadingBeds(true);
    try {
      const res = await apiRequest<any[]>(`/wards/${encodeURIComponent(wardId)}/beds`);
      const availableBeds = (Array.isArray(res?.data) ? res.data : []).filter(
        (b) => b.status === 'AVAILABLE'
      );
      setBeds(availableBeds);
      if (availableBeds.length > 0) {
        setSelectedBedId(availableBeds[0].id);
      }
    } catch {
      setBeds([]);
    } finally {
      setLoadingBeds(false);
    }
  };

  const handleOpenAdmitModal = async (patient: any) => {
    setSelectedPatientForAdmit(patient);
    setInitialDiagnosis('');
    setAdmissionReason('Direct OPD Admission by Consultant');
    setSelectedWardId('');
    setSelectedBedId('');
    setBeds([]);
    setAdmitModalOpen(true);
    setLoadingWards(true);
    try {
      const res = await apiRequest<any[]>('/wards');
      const list = Array.isArray(res?.data) ? res.data : [];
      setWards(list);
      if (list.length > 0) {
        setSelectedWardId(list[0].id);
        void loadBedsForWard(list[0].id);
      }
    } catch {
      setWards([]);
    } finally {
      setLoadingWards(false);
    }
  };

  const handleConfirmAdmission = async () => {
    if (!selectedPatientForAdmit || !selectedWardId || !selectedBedId) {
      Alert.alert('Required', 'Please select both a Ward and an Available Bed.');
      return;
    }
    if (!initialDiagnosis.trim()) {
      Alert.alert('Required', 'Please enter a Provisional / Initial Diagnosis.');
      return;
    }

    setAdmitting(true);
    try {
      const payload = {
        patientId: selectedPatientForAdmit.id,
        wardId: selectedWardId,
        bedId: selectedBedId,
        admittingDoctorId: user?.doctorProfileId,
        admissionReason: admissionReason.trim() || 'Consultant Inpatient Order',
        initialDiagnosis: initialDiagnosis.trim(),
      };

      const res = await apiRequest<any>('/wards/admit', {
        method: 'POST',
        body: payload,
      });

      // Update local state so patient immediately appears as IPD
      setInpatients((prev) => [
        {
          id: res?.data?.id || `adm-${Date.now()}`,
          patientId: selectedPatientForAdmit.id,
          patient: selectedPatientForAdmit,
          ward: wards.find((w) => w.id === selectedWardId),
          bed: beds.find((b) => b.id === selectedBedId),
        },
        ...prev,
      ]);

      setAdmitModalOpen(false);
      Alert.alert(
        'Admission Confirmed',
        `${selectedPatientForAdmit.firstName} ${selectedPatientForAdmit.lastName} has been admitted to Inpatient (IPD) care.`
      );
    } catch (err) {
      Alert.alert(
        'Admission Failed',
        err instanceof Error ? err.message : 'Could not process admission.'
      );
    } finally {
      setAdmitting(false);
    }
  };

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const [patientRes, inpatRes] = await Promise.all([
        apiRequest<any[]>(
          `/patients${searchQuery.trim() ? `?search=${encodeURIComponent(searchQuery.trim())}` : ''}`
        ),
        apiRequest<any[]>('/doctors/inpatients').catch(() => ({ data: [] })),
      ]);

      setPatients(Array.isArray(patientRes?.data) ? patientRes.data : []);
      setInpatients(Array.isArray(inpatRes?.data) ? inpatRes.data : []);
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load patient directory.');
      }
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadData(true);
  };

  const admittedPatientIds = new Set(inpatients.map((ip) => ip.patientId || ip.patient?.id));

  const filteredPatients = patients.filter((p) => {
    const isIPD = admittedPatientIds.has(p.id);
    if (filterType === 'IPD' && !isIPD) return false;
    if (filterType === 'OPD' && isIPD) return false;
    return true;
  });

  const getAge = (dobString?: string) => {
    if (!dobString) return 'Adult';
    const birth = new Date(dobString);
    const diff = Date.now() - birth.getTime();
    const ageDate = new Date(diff);
    return `${Math.abs(ageDate.getUTCFullYear() - 1970)} yrs`;
  };

  return (
    <View style={styles.container}>
      {/* Search Header */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Search size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Patient Name, UHID, Phone..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <X size={16} color="#94A3B8" />
            </Pressable>
          )}
        </View>

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          <Pressable
            style={[styles.filterPill, filterType === 'ALL' && styles.activeFilterPill]}
            onPress={() => setFilterType('ALL')}
          >
            <Text style={[styles.filterPillText, filterType === 'ALL' && styles.activeFilterPillText]}>
              All Patients ({patients.length})
            </Text>
          </Pressable>

          <Pressable
            style={[styles.filterPill, filterType === 'OPD' && styles.activeFilterPill]}
            onPress={() => setFilterType('OPD')}
          >
            <Text style={[styles.filterPillText, filterType === 'OPD' && styles.activeFilterPillText]}>
              Outpatients (OPD)
            </Text>
          </Pressable>

          <Pressable
            style={[styles.filterPill, filterType === 'IPD' && styles.activeFilterPill]}
            onPress={() => setFilterType('IPD')}
          >
            <Text style={[styles.filterPillText, filterType === 'IPD' && styles.activeFilterPillText]}>
              Admitted (IPD) ({inpatients.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Patient List */}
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
            <Text style={styles.loadingText}>Searching patient records...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.centerBox}>
            <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable style={styles.retryBtn} onPress={() => void loadData()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredPatients.length === 0 ? (
          <View style={styles.centerBox}>
            <Users size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Patients Found</Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery
                ? 'No patient matched the given search criteria.'
                : 'No patients found under this filter.'}
            </Text>
          </View>
        ) : (
          filteredPatients.map((patient) => {
            const isIPD = admittedPatientIds.has(patient.id);
            const fullName = `${patient.firstName} ${patient.lastName}`.trim();
            const age = getAge(patient.dateOfBirth);
            const bloodGroup = patient.bloodGroup?.replace('_', ' ') || 'N/A';
            const allergies = Array.isArray(patient.allergies) ? patient.allergies : [];

            return (
              <View key={patient.id} style={styles.patientCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatarCircle}>
                    <User size={20} color={UyirinaiTheme.colors.primary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.patientName} numberOfLines={1}>
                        {fullName}
                      </Text>
                      <View
                        style={[
                          styles.admissionBadge,
                          isIPD ? styles.ipdBadge : styles.opdBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.admissionBadgeText,
                            isIPD ? { color: '#B45309' } : { color: '#047857' },
                          ]}
                        >
                          {isIPD ? 'INPATIENT (IPD)' : 'OUTPATIENT (OPD)'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.patientMeta}>
                      UHID: {patient.uhid} · {patient.gender} · {age} · Blood: {bloodGroup}
                    </Text>
                  </View>
                </View>

                {allergies.length > 0 && (
                  <View style={styles.allergyBanner}>
                    <AlertCircle size={13} color="#DC2626" />
                    <Text style={styles.allergyText} numberOfLines={1}>
                      Allergies: {allergies.join(', ')}
                    </Text>
                  </View>
                )}

                <View style={styles.contactRow}>
                  <Phone size={12} color="#64748B" />
                  <Text style={styles.contactText}>
                    {patient.phone || 'Phone not provided'} · Reg: {patient.createdAt?.slice(0, 10)}
                  </Text>
                </View>

                {/* Actions */}
                <View style={styles.cardActions}>
                  <Pressable
                    style={styles.actionBtnSecondary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/patient-history',
                        params: { id: patient.id },
                      } as any)
                    }
                  >
                    <FileText size={13} color={UyirinaiTheme.colors.primary} />
                    <Text style={styles.actionBtnSecondaryText}>Full EHR</Text>
                  </Pressable>

                  {!isIPD && (
                    <Pressable
                      style={styles.actionBtnAdmit}
                      onPress={() => void handleOpenAdmitModal(patient)}
                    >
                      <BedDouble size={13} color="#D97706" />
                      <Text style={styles.actionBtnAdmitText}>Admit</Text>
                    </Pressable>
                  )}

                  <Pressable
                    style={styles.actionBtnSecondary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/prescriptions',
                        params: {
                          patientId: patient.id,
                          patientName: fullName,
                          uhid: patient.uhid,
                        },
                      } as any)
                    }
                  >
                    <Pill size={13} color="#DB2777" />
                    <Text style={[styles.actionBtnSecondaryText, { color: '#DB2777' }]}>
                      Prescribe
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionBtnSecondary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/investigations',
                        params: {
                          patientId: patient.id,
                          patientName: fullName,
                          uhid: patient.uhid,
                          mode: 'NEW_ORDER',
                        },
                      } as any)
                    }
                  >
                    <FlaskConical size={13} color={UyirinaiTheme.colors.secondary} />
                    <Text style={[styles.actionBtnSecondaryText, { color: UyirinaiTheme.colors.secondary }]}>
                      Labs
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionBtnPrimary}
                    onPress={() =>
                      router.push({
                        pathname: '/(doctor)/consultations',
                        params: {
                          patientId: patient.id,
                          patientName: fullName,
                          uhid: patient.uhid,
                        },
                      } as any)
                    }
                  >
                    <Stethoscope size={13} color="#FFFFFF" />
                    <Text style={styles.actionBtnPrimaryText}>Consult</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* ADMIT TO WARD MODAL */}
      {selectedPatientForAdmit && (
        <Modal
          visible={admitModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setAdmitModalOpen(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Admit to Inpatient (IPD) Ward</Text>
                  <Text style={styles.modalSubtitle}>
                    {selectedPatientForAdmit.firstName} {selectedPatientForAdmit.lastName} · UHID: {selectedPatientForAdmit.uhid}
                  </Text>
                </View>
                <Pressable onPress={() => setAdmitModalOpen(false)} style={{ padding: 4 }}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                {/* Select Ward */}
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalInputLabel}>
                    Select Inpatient Ward <Text style={{ color: '#EF4444' }}>*</Text>
                  </Text>
                  {loadingWards ? (
                    <ActivityIndicator color={UyirinaiTheme.colors.primary} />
                  ) : (
                    <View style={styles.pickerChipsRow}>
                      {wards.map((w) => (
                        <Pressable
                          key={w.id}
                          style={[
                            styles.chipBtn,
                            selectedWardId === w.id && styles.chipBtnActive,
                          ]}
                          onPress={() => void loadBedsForWard(w.id)}
                        >
                          <Text
                            style={[
                              styles.chipBtnText,
                              selectedWardId === w.id && styles.chipBtnTextActive,
                            ]}
                          >
                            {w.name} ({w.availableBeds ?? 0} free)
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                {/* Select Bed */}
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalInputLabel}>
                    Select Available Bed <Text style={{ color: '#EF4444' }}>*</Text>
                  </Text>
                  {loadingBeds ? (
                    <ActivityIndicator color={UyirinaiTheme.colors.primary} />
                  ) : beds.length === 0 ? (
                    <Text style={{ fontSize: 12, color: '#DC2626', marginVertical: 4 }}>
                      No available beds in this ward. Please select another ward.
                    </Text>
                  ) : (
                    <View style={styles.pickerChipsRow}>
                      {beds.map((b) => (
                        <Pressable
                          key={b.id}
                          style={[
                            styles.chipBtn,
                            selectedBedId === b.id && styles.chipBtnActive,
                          ]}
                          onPress={() => setSelectedBedId(b.id)}
                        >
                          <Text
                            style={[
                              styles.chipBtnText,
                              selectedBedId === b.id && styles.chipBtnTextActive,
                            ]}
                          >
                            Bed {b.bedNumber} ({b.type})
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                {/* Provisional Diagnosis */}
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalInputLabel}>
                    Provisional / Initial Diagnosis <Text style={{ color: '#EF4444' }}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.modalTextInput}
                    placeholder="e.g. Acute coronary syndrome / Severe pneumonia"
                    placeholderTextColor="#94A3B8"
                    value={initialDiagnosis}
                    onChangeText={setInitialDiagnosis}
                  />
                </View>

                {/* Admission Reason */}
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalInputLabel}>Admission Directive / Reason</Text>
                  <TextInput
                    style={[styles.modalTextInput, { minHeight: 48 }]}
                    multiline
                    placeholder="Clinical reason for hospital admission..."
                    placeholderTextColor="#94A3B8"
                    value={admissionReason}
                    onChangeText={setAdmissionReason}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <Pressable
                  style={styles.modalCancelBtn}
                  onPress={() => setAdmitModalOpen(false)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={styles.modalConfirmBtn}
                  onPress={handleConfirmAdmission}
                  disabled={admitting}
                >
                  {admitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <BedDouble size={14} color="#FFFFFF" />
                      <Text style={styles.modalConfirmText}>Confirm Admission</Text>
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
  searchSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  activeFilterPill: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  filterPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  activeFilterPillText: {
    color: '#FFFFFF',
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  patientCard: {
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
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.primaryLight,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  patientName: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    flex: 1,
  },
  admissionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ipdBadge: {
    backgroundColor: '#FEF3C7',
  },
  opdBadge: {
    backgroundColor: '#DCFCE7',
  },
  admissionBadgeText: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  patientMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  allergyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  allergyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
    flex: 1,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  contactText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 10,
  },
  actionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionBtnSecondaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  actionBtnAdmit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  actionBtnAdmitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  actionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  actionBtnPrimaryText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Modal strictly constrained to mobile viewport
  modalOverlay: {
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
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalInputGroup: {
    marginBottom: 12,
    gap: 4,
  },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  modalTextInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#0F172A',
  },
  pickerChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipBtnActive: {
    backgroundColor: UyirinaiTheme.colors.primary,
    borderColor: UyirinaiTheme.colors.primary,
  },
  chipBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  chipBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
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
  modalConfirmBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#D97706',
  },
  modalConfirmText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Center States
  centerBox: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    color: UyirinaiTheme.colors.error,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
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
});
