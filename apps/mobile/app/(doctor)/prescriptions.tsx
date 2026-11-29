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
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Pill,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  Clock,
  User,
  X,
  AlertCircle,
  History,
  Send,
  Download,
  RotateCcw,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorPrescriptionScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    patientId?: string;
    patientName?: string;
    uhid?: string;
    consultationId?: string;
  }>();

  const [patientId, setPatientId] = useState(params.patientId || '');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [patientUHID, setPatientUHID] = useState(params.uhid || '');
  const [consultationId, setConsultationId] = useState(params.consultationId || '');

  // Patient Picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [patientList, setPatientList] = useState<any[]>([]);
  const [searchPatientQuery, setSearchPatientQuery] = useState('');
  const [searchingPatients, setSearchingPatients] = useState(false);

  // Prescription Notes
  const [generalNotes, setGeneralNotes] = useState('Low salt, avoid oily foods, drink adequate water.');

  // Current Rx Items (clean initial state, no dummy duplicates)
  const [items, setItems] = useState<any[]>([]);

  // Drug Catalog Dynamic Search
  const [drugSearchQuery, setDrugSearchQuery] = useState('');
  const [catalogMedicines, setCatalogMedicines] = useState<any[]>([]);
  const [searchingDrugs, setSearchingDrugs] = useState(false);

  // New Drug Form Fields
  const [selectedDrug, setSelectedDrug] = useState<any | null>(null);
  const [manualDrugName, setManualDrugName] = useState('');
  const [dosage, setDosage] = useState('1 Tab');
  const [route, setRoute] = useState('ORAL');
  const [frequency, setFrequency] = useState('1-0-1');
  const [durationDays, setDurationDays] = useState('7');
  const [quantity, setQuantity] = useState('14');
  const [instructions, setInstructions] = useState('After meals');

  // Submit & Success State
  const [submitting, setSubmitting] = useState(false);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [finalizedData, setFinalizedData] = useState<any | null>(null);

  // Patient Rx History Modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [patientRxHistory, setPatientRxHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Dynamic Formulary Search against backend database
  useEffect(() => {
    if (!drugSearchQuery.trim() || drugSearchQuery.length < 2) {
      setCatalogMedicines([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingDrugs(true);
      try {
        const res = await apiRequest<any[]>('/prescriptions/medicines', {
          params: { search: drugSearchQuery.trim() },
        });
        setCatalogMedicines(Array.isArray(res?.data) ? res.data : []);
      } catch {
        setCatalogMedicines([]);
      } finally {
        setSearchingDrugs(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [drugSearchQuery]);

  // Load patient list for picker
  const loadPatientsForPicker = useCallback(async () => {
    setSearchingPatients(true);
    try {
      const res = await apiRequest<any[]>('/patients', {
        params: { search: searchPatientQuery.trim() || undefined },
      });
      setPatientList(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setPatientList([]);
    } finally {
      setSearchingPatients(false);
    }
  }, [searchPatientQuery]);

  useEffect(() => {
    if (pickerOpen) {
      const timer = setTimeout(() => {
        void loadPatientsForPicker();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [pickerOpen, loadPatientsForPicker]);

  // Load Patient Rx History
  const loadPatientHistory = async () => {
    if (!patientId) {
      Alert.alert('Required', 'Please select a patient first.');
      return;
    }
    setLoadingHistory(true);
    setHistoryModalOpen(true);
    try {
      const res = await apiRequest<any[]>(`/prescriptions/patient/${encodeURIComponent(patientId)}`);
      setPatientRxHistory(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setPatientRxHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSelectMedicineFromCatalog = (med: any) => {
    setSelectedDrug(med);
    setDrugSearchQuery(med.brandName);
    setManualDrugName(med.brandName);
    setCatalogMedicines([]);
    if (med.dosageForm) {
      setDosage(`1 ${med.dosageForm}`);
    }
  };

  const handleAddMedicine = () => {
    const resolvedDrug = selectedDrug || (catalogMedicines.length > 0 ? catalogMedicines[0] : null);
    const medName = resolvedDrug
      ? `${resolvedDrug.brandName} ${resolvedDrug.strength || ''}`.trim()
      : manualDrugName.trim() || drugSearchQuery.trim();

    if (!medName) {
      Alert.alert('Required', 'Please search and select a medicine or enter a name.');
      return;
    }

    setItems((prev) => [
      ...prev,
      {
        id: `rx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        medicineId: resolvedDrug?.id || undefined,
        medicineName: medName,
        dosage: dosage.trim() || '1 Tab',
        route: route.trim() || 'ORAL',
        frequency: frequency.trim() || '1-0-1',
        durationDays: parseInt(durationDays, 10) || 5,
        quantity: parseInt(quantity, 10) || 10,
        instructions: instructions.trim() || 'After meals',
      },
    ]);

    // Reset drug form
    setSelectedDrug(null);
    setManualDrugName('');
    setDrugSearchQuery('');
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmitPrescription = async () => {
    if (!patientId) {
      Alert.alert('Required', 'Please select a patient for this prescription.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Required', 'Add at least one medicine before finalizing.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        patientId,
        doctorId: user?.doctorProfileId || (user as any)?.doctorId || undefined,
        consultationId: consultationId || undefined,
        notes: generalNotes.trim() || undefined,
        items: items.map((it) => ({
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          dosage: it.dosage,
          route: it.route || 'ORAL',
          frequency: it.frequency,
          durationDays: it.durationDays,
          instructions: it.instructions,
        })),
      };

      const res = await apiRequest<any>('/prescriptions', {
        method: 'POST',
        body: payload,
      });

      const rxNum = res?.data?.prescriptionNumber || res?.data?.id || `RX-${Date.now().toString().slice(-6)}`;
      
      setFinalizedData({
        prescriptionId: rxNum,
        patientName: patientName || 'Patient',
        uhid: patientUHID || 'N/A',
        doctorName: user ? `Dr. ${user.firstName} ${user.lastName}` : 'Attending Doctor',
        itemCount: items.length,
        dateTime: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      });
      setSuccessModalOpen(true);
    } catch (err) {
      Alert.alert(
        'Submission Failed',
        err instanceof Error ? err.message : 'Could not finalize prescription.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSummary = () => {
    Alert.alert(
      'Prescription Document Ready',
      `Prescription ${finalizedData?.prescriptionId} for ${finalizedData?.patientName} has been signed and queued at the Hospital Pharmacy Dispensing Desk.`
    );
  };

  const handleResetForNew = () => {
    setSuccessModalOpen(false);
    setItems([]);
    setGeneralNotes('Low salt, avoid oily foods, drink adequate water.');
    setFinalizedData(null);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      {/* Patient Banner */}
      <View style={styles.patientBanner}>
        <View style={styles.patientIconWrap}>
          <User size={22} color={UyirinaiTheme.colors.primary} />
        </View>

        <View style={{ flex: 1 }}>
          {patientName ? (
            <>
              <Text style={styles.patientNameText}>{patientName}</Text>
              <Text style={styles.patientMetaText}>UHID: {patientUHID || 'N/A'}</Text>
            </>
          ) : (
            <>
              <Text style={styles.patientNameText}>No Patient Selected</Text>
              <Text style={styles.patientMetaText}>Tap Select to attach a patient</Text>
            </>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {patientId ? (
            <Pressable style={styles.historyBtn} onPress={loadPatientHistory}>
              <History size={14} color={UyirinaiTheme.colors.primary} />
            </Pressable>
          ) : null}
          <Pressable style={styles.changeBtn} onPress={() => setPickerOpen(true)}>
            <Text style={styles.changeBtnText}>{patientId ? 'Change' : 'Select'}</Text>
          </Pressable>
        </View>
      </View>

      {/* Add Medication to Rx Pad Form */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionTitleRow}>
          <Pill size={16} color={UyirinaiTheme.colors.primary} />
          <Text style={styles.sectionTitle}>Add Medication</Text>
        </View>

        {/* Dynamic Medicine Search */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>
            Medicine Name (Search Formulary Database) <Text style={{ color: '#EF4444' }}>*</Text>
          </Text>
          <View style={styles.searchBox}>
            <Search size={15} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Type medicine name (e.g. Paracetamol, Metformin...)"
              placeholderTextColor="#94A3B8"
              value={selectedDrug ? selectedDrug.brandName : drugSearchQuery}
              onChangeText={(text) => {
                setSelectedDrug(null);
                setDrugSearchQuery(text);
                setManualDrugName(text);
              }}
            />
            {searchingDrugs && <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />}
            {selectedDrug && (
              <Pressable onPress={() => { setSelectedDrug(null); setDrugSearchQuery(''); }}>
                <X size={16} color="#64748B" />
              </Pressable>
            )}
          </View>

          {/* Dynamic Dropdown Results */}
          {catalogMedicines.length > 0 && !selectedDrug && (
            <View style={styles.dropdownResults}>
              {catalogMedicines.slice(0, 5).map((med) => (
                <Pressable
                  key={med.id}
                  style={styles.dropdownItem}
                  onPress={() => handleSelectMedicineFromCatalog(med)}
                >
                  <Text style={styles.dropdownBrand}>{med.brandName}</Text>
                  <Text style={styles.dropdownGeneric}>
                    {med.genericName} · {med.strength || ''} {med.dosageForm ? `(${med.dosageForm})` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Route, Dosage, Frequency & Duration Grid */}
        <View style={styles.fieldGrid}>
          <View style={styles.fieldCol}>
            <Text style={styles.inputLabel}>Dosage</Text>
            <TextInput
              style={styles.textInput}
              value={dosage}
              onChangeText={setDosage}
              placeholder="1 Tab / 5ml"
              placeholderTextColor="#94A3B8"
            />
          </View>

          <View style={styles.fieldCol}>
            <Text style={styles.inputLabel}>Route</Text>
            <TextInput
              style={styles.textInput}
              value={route}
              onChangeText={setRoute}
              placeholder="ORAL / IV / IM"
              placeholderTextColor="#94A3B8"
            />
          </View>

          <View style={styles.fieldCol}>
            <Text style={styles.inputLabel}>Frequency</Text>
            <TextInput
              style={styles.textInput}
              value={frequency}
              onChangeText={setFrequency}
              placeholder="1-0-1 / SOS"
              placeholderTextColor="#94A3B8"
            />
          </View>

          <View style={styles.fieldCol}>
            <Text style={styles.inputLabel}>Days</Text>
            <TextInput
              style={styles.textInput}
              value={durationDays}
              onChangeText={setDurationDays}
              keyboardType="numeric"
              placeholder="Days"
              placeholderTextColor="#94A3B8"
            />
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Instructions / Timing</Text>
          <TextInput
            style={styles.textInput}
            value={instructions}
            onChangeText={setInstructions}
            placeholder="e.g. After breakfast, with warm water"
            placeholderTextColor="#94A3B8"
          />
        </View>

        <Pressable style={styles.addMedBtn} onPress={handleAddMedicine}>
          <Plus size={15} color="#FFFFFF" />
          <Text style={styles.addMedBtnText}>Add Medication to Pad</Text>
        </Pressable>
      </View>

      {/* Current Prescription Pad Items */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionTitleRow}>
          <FileText size={16} color={UyirinaiTheme.colors.primary} />
          <Text style={styles.sectionTitle}>Prescription Pad ({items.length} items)</Text>
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyPad}>
            <Pill size={32} color="#CBD5E1" />
            <Text style={styles.emptyPadText}>No medicines added yet.</Text>
            <Text style={styles.emptyPadSubtext}>Search a medicine above and tap "Add Medication".</Text>
          </View>
        ) : (
          items.map((item, index) => (
            <View key={item.id} style={styles.rxItemRow}>
              <View style={styles.rxIndex}>
                <Text style={styles.rxIndexText}>{index + 1}</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.rxName}>{item.medicineName}</Text>
                <Text style={styles.rxDose}>
                  {item.dosage} · {item.frequency} · {item.durationDays} Days · {item.route || 'ORAL'}
                </Text>
                <Text style={styles.rxInstr}>{item.instructions}</Text>
              </View>

              <Pressable
                style={styles.deleteBtn}
                onPress={() => handleRemoveItem(item.id)}
              >
                <Trash2 size={16} color="#EF4444" />
              </Pressable>
            </View>
          ))
        )}

        <View style={[styles.inputGroup, { marginTop: 10 }]}>
          <Text style={styles.inputLabel}>Doctor's Advice & Lifestyle Instructions</Text>
          <TextInput
            style={[styles.textInput, styles.multiline]}
            multiline
            numberOfLines={2}
            value={generalNotes}
            onChangeText={setGeneralNotes}
            placeholder="Diet, fluid intake, exercise, follow-up instructions..."
            placeholderTextColor="#94A3B8"
          />
        </View>
      </View>

      {/* Final Submit Button */}
      <Pressable
        style={styles.submitRxBtn}
        onPress={handleSubmitPrescription}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <>
            <Send size={16} color="#FFFFFF" />
            <Text style={styles.submitRxBtnText}>Finalize & Send to Pharmacy</Text>
          </>
        )}
      </Pressable>

      <View style={{ height: 32 }} />

      {/* Patient Picker Modal */}
      <Modal visible={pickerOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Patient</Text>
              <Pressable onPress={() => setPickerOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalSearchBox}>
              <Search size={15} color="#94A3B8" />
              <TextInput
                style={{ flex: 1, fontSize: 13, color: '#0F172A' }}
                placeholder="Search by name, UHID, phone..."
                placeholderTextColor="#94A3B8"
                value={searchPatientQuery}
                onChangeText={setSearchPatientQuery}
              />
            </View>

            {searchingPatients ? (
              <ActivityIndicator color={UyirinaiTheme.colors.primary} style={{ marginVertical: 20 }} />
            ) : patientList.length === 0 ? (
              <Text style={{ textAlign: 'center', marginVertical: 20, color: '#64748B', fontSize: 13 }}>
                No patients found.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 300 }}>
                {patientList.map((p) => (
                  <Pressable
                    key={p.id}
                    style={styles.patientPickerRow}
                    onPress={() => {
                      setPatientId(p.id);
                      setPatientName(`${p.firstName || ''} ${p.lastName || ''}`.trim());
                      setPatientUHID(p.uhid || '');
                      setPickerOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerNameText}>
                        {p.firstName} {p.lastName}
                      </Text>
                      <Text style={styles.pickerMetaText}>
                        UHID: {p.uhid} · {p.gender} · {p.phone || 'No phone'}
                      </Text>
                    </View>
                    <Text style={styles.selectArrow}>Select →</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Patient Prescription History Modal */}
      <Modal visible={historyModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Patient Prescription History</Text>
              <Pressable onPress={() => setHistoryModalOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {loadingHistory ? (
              <ActivityIndicator color={UyirinaiTheme.colors.primary} style={{ marginVertical: 20 }} />
            ) : patientRxHistory.length === 0 ? (
              <Text style={{ textAlign: 'center', marginVertical: 20, color: '#64748B', fontSize: 13 }}>
                No prior prescriptions recorded.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                {patientRxHistory.map((rx) => (
                  <View key={rx.id} style={styles.historyCard}>
                    <View style={styles.historyCardHeader}>
                      <Text style={styles.historyRxNum}>Rx #{rx.prescriptionNumber || rx.id?.slice(0, 8)}</Text>
                      <Text style={styles.historyDate}>{rx.createdAt?.slice(0, 10)}</Text>
                    </View>
                    <Text style={{ fontSize: 12, color: '#475569', marginBottom: 4 }}>
                      Doctor: {rx.doctor?.user?.firstName || 'Dr. Attending'}
                    </Text>
                    {rx.items?.map((it: any, i: number) => (
                      <Text key={i} style={styles.historyMedItem}>
                        • {it.medicineName || it.medicine?.brandName} ({it.dosage}, {it.frequency})
                      </Text>
                    ))}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* SUCCESS CONFIRMATION MODAL */}
      <Modal visible={successModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.successModalCard}>
            <View style={styles.successHeader}>
              <View style={styles.successIconCircle}>
                <CheckCircle2 size={32} color="#059669" />
              </View>
              <Text style={styles.successDialogTitle}>Prescription Finalized Successfully!</Text>
              <Text style={styles.successDialogSubtitle}>
                Transmitted directly to the Hospital Pharmacy Dispensing Desk
              </Text>
            </View>

            <View style={styles.summaryDetailsBox}>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Patient Name</Text>
                <Text style={styles.summaryValue}>{finalizedData?.patientName}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Patient UHID</Text>
                <Text style={styles.summaryValue}>{finalizedData?.uhid}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Prescription ID</Text>
                <Text style={[styles.summaryValue, { color: UyirinaiTheme.colors.primary }]}>
                  {finalizedData?.prescriptionId}
                </Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Prescribing Doctor</Text>
                <Text style={styles.summaryValue}>{finalizedData?.doctorName}</Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Medications</Text>
                <Text style={[styles.summaryValue, { fontWeight: '800' }]}>
                  {finalizedData?.itemCount} items
                </Text>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Status</Text>
                <View style={styles.finalizedStatusBadge}>
                  <Text style={styles.finalizedStatusText}>FINALIZED & DISPATCHED</Text>
                </View>
              </View>
              <View style={styles.summaryDetailRow}>
                <Text style={styles.summaryLabel}>Date & Time</Text>
                <Text style={[styles.summaryValue, { fontSize: 11 }]}>{finalizedData?.dateTime}</Text>
              </View>
            </View>

            <View style={styles.successActionsCol}>
              <Pressable style={styles.actionDownloadBtn} onPress={handleDownloadSummary}>
                <Download size={15} color="#FFFFFF" />
                <Text style={styles.actionDownloadBtnText}>Download Prescription</Text>
              </Pressable>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  style={styles.actionPatientBtn}
                  onPress={() => {
                    setSuccessModalOpen(false);
                    router.push({
                      pathname: '/(doctor)/patients',
                      params: { search: finalizedData?.uhid || finalizedData?.patientName },
                    });
                  }}
                >
                  <User size={14} color={UyirinaiTheme.colors.primary} />
                  <Text style={styles.actionPatientBtnText}>Patient Profile</Text>
                </Pressable>

                <Pressable style={styles.actionNewBtn} onPress={handleResetForNew}>
                  <RotateCcw size={14} color="#475569" />
                  <Text style={styles.actionNewBtnText}>New Rx</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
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
  patientIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  patientNameText: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  patientMetaText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  historyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  changeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
  },
  changeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },

  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    paddingBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },

  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  dropdownResults: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownBrand: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  dropdownGeneric: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },

  fieldGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  fieldCol: {
    flex: 1,
    gap: 4,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 12.5,
    color: '#0F172A',
  },
  multiline: {
    minHeight: 52,
    textAlignVertical: 'top',
  },

  addMedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  addMedBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  emptyPad: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  emptyPadText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 6,
  },
  emptyPadSubtext: {
    fontSize: 11,
    color: '#94A3B8',
  },

  rxItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  rxIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rxIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primary,
  },
  rxName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  rxDose: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
    marginTop: 1,
  },
  rxInstr: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  deleteBtn: {
    padding: 6,
  },

  submitRxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: UyirinaiTheme.colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  submitRxBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Modals with strictly constrained mobile viewport
  modalOverlay: {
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
    maxHeight: '80%',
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
    fontSize: 15.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    gap: 8,
    marginBottom: 8,
  },
  patientPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  pickerNameText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  pickerMetaText: {
    fontSize: 11,
    color: '#64748B',
  },
  selectArrow: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },

  historyCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  historyRxNum: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  historyDate: {
    fontSize: 11,
    color: '#64748B',
  },
  historyMedItem: {
    fontSize: 11.5,
    color: '#334155',
    marginTop: 2,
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
    fontSize: 16.5,
    fontWeight: '800',
    color: '#065F46',
    textAlign: 'center',
  },
  successDialogSubtitle: {
    fontSize: 11.5,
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
  actionDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  actionDownloadBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  actionPatientBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionPatientBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  actionNewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
    paddingVertical: 10,
    borderRadius: 8,
  },
  actionNewBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
});
