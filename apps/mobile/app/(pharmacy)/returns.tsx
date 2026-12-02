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
import { CreateMedicineReturnDto } from '@multispeciality-hms/contracts';
import {
  AlertOctagon,
  CheckCircle2,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { mobileApiClient } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

export interface ReturnBatchOption {
  id: string;
  batchNumber: string;
  expiryDate?: string;
  quantity: number;
}

export interface ReturnMedicineOption {
  id: string;
  code?: string;
  brandName: string;
  genericName?: string;
  strength?: string;
  batches: ReturnBatchOption[];
}

export interface ReturnMemoItem {
  id: string;
  memoNumber: string;
  uhid?: string;
  patientName?: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  type: CreateMedicineReturnDto['returnType'];
  reason: string;
  disposition: CreateMedicineReturnDto['disposition'];
  recordedBy: string;
  date: string;
}

const FALLBACK_MEDICINES: ReturnMedicineOption[] = [
  {
    id: 'med-aml-5',
    brandName: 'Amlodipine 5mg (Norvasc)',
    genericName: 'Amlodipine Besylate',
    strength: '5mg',
    batches: [
      { id: 'bat-aml-1', batchNumber: 'BT-AML-2025A', expiryDate: '2027-03-31', quantity: 120 },
    ],
  },
  {
    id: 'med-pan-40',
    brandName: 'Pantoprazole 40mg (Pan-40)',
    genericName: 'Pantoprazole Sodium',
    strength: '40mg',
    batches: [
      { id: 'bat-pan-1', batchNumber: 'BT-PAN-2025X', expiryDate: '2027-06-30', quantity: 85 },
    ],
  },
  {
    id: 'med-cef-1g',
    brandName: 'Ceftriaxone 1g Injection (Monocef)',
    genericName: 'Ceftriaxone',
    strength: '1g',
    batches: [
      { id: 'bat-cef-1', batchNumber: 'BT-CEF-2024Z', expiryDate: '2026-12-31', quantity: 24 },
    ],
  },
];

const FALLBACK_MEMOS: ReturnMemoItem[] = [
  {
    id: 'memo-1',
    memoNumber: 'MEMO-2026-0041',
    uhid: 'UHID-2026-0001',
    patientName: 'Ramesh Kannan',
    medicineName: 'Amlodipine 5mg (Norvasc)',
    batchNumber: 'BT-AML-2025A',
    quantity: 10,
    type: 'PATIENT_RETURN',
    reason: 'Physician switched to Telmisartan due to ankle edema',
    disposition: 'QUARANTINE',
    recordedBy: 'Karthik Raja',
    date: 'Demo Fallback',
  },
  {
    id: 'memo-2',
    memoNumber: 'MEMO-2026-0040',
    medicineName: 'Ceftriaxone 1g Injection (Monocef)',
    batchNumber: 'BT-CEF-2024Z',
    quantity: 12,
    type: 'EXPIRED_WASTAGE',
    reason: 'Reached 30-day pre-expiry quarantine threshold',
    disposition: 'BIO_WASTE_INCINERATION',
    recordedBy: 'Karthik Raja',
    date: 'Demo Fallback',
  },
];

function formatDateLabel(value?: string): string {
  if (!value) return 'Just now';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapApiReturn(row: any): ReturnMemoItem {
  const medLabel = [row.medicine?.brandName, row.medicine?.strength].filter(Boolean).join(' ');
  const recorder = row.recordedBy
    ? `${row.recordedBy.firstName || ''} ${row.recordedBy.lastName || ''}`.trim()
    : 'Hospital Pharmacist';
  const patName = row.patient
    ? `${row.patient.firstName || ''} ${row.patient.lastName || ''}`.trim()
    : undefined;

  return {
    id: row.id,
    memoNumber: row.memoNumber || 'MEMO-PENDING',
    uhid: row.patient?.uhid || undefined,
    patientName: patName || undefined,
    medicineName: medLabel || row.medicine?.genericName || 'Medicine',
    batchNumber: row.batch?.batchNumber || 'N/A',
    quantity: Number(row.quantity) || 0,
    type: row.returnType || 'PATIENT_RETURN',
    reason: row.reason || '',
    disposition: row.disposition || 'QUARANTINE',
    recordedBy: recorder || 'Pharmacist',
    date: formatDateLabel(row.createdAt),
  };
}

export default function PharmacyReturnsScreen() {
  const { user } = useAuth();
  const [memos, setMemos] = useState<ReturnMemoItem[]>([]);
  const [medicines, setMedicines] = useState<ReturnMedicineOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [filterType, setFilterType] = useState<'ALL' | 'RETURNS' | 'WASTAGE'>('ALL');
  const [modalVisible, setModalVisible] = useState(false);

  // Modal Form State
  const [medSearch, setMedSearch] = useState('');
  const [selectedMedicineId, setSelectedMedicineId] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [memoType, setMemoType] = useState<CreateMedicineReturnDto['returnType']>('PATIENT_RETURN');
  const [disposition, setDisposition] = useState<CreateMedicineReturnDto['disposition']>('QUARANTINE');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [returnsRes, medsRes] = await Promise.all([
        mobileApiClient.pharmacy.getReturns(user?.branchId),
        mobileApiClient.pharmacy.getMedicines(),
      ]);

      const rawReturns = Array.isArray(returnsRes?.data) ? returnsRes.data : [];
      setMemos(rawReturns.map(mapApiReturn));

      const rawMeds: ReturnMedicineOption[] = (Array.isArray(medsRes?.data) ? medsRes.data : []).map((m: any) => ({
        id: m.id,
        code: m.code,
        brandName: [m.brandName, m.strength].filter(Boolean).join(' '),
        genericName: m.genericName,
        strength: m.strength,
        batches: Array.isArray(m.batches)
          ? m.batches.map((b: any) => ({
              id: b.id,
              batchNumber: b.batchNumber,
              expiryDate: b.expiryDate,
              quantity: Number(b.quantity) || 0,
            }))
          : [],
      }));

      setMedicines(rawMeds);
      if (rawMeds.length > 0) {
        const defaultMed = rawMeds.find((m) => m.batches.length > 0) || rawMeds[0];
        setSelectedMedicineId((prev) => prev || defaultMed.id);
        setSelectedBatchId((prev) => prev || defaultMed.batches[0]?.id || '');
      }
      setOfflineMode(false);
    } catch {
      setOfflineMode(true);
      setMemos((prev) => (prev.length > 0 ? prev : FALLBACK_MEMOS));
      setMedicines((prev) => (prev.length > 0 ? prev : FALLBACK_MEDICINES));
      setSelectedMedicineId((prev) => prev || FALLBACK_MEDICINES[0].id);
      setSelectedBatchId((prev) => prev || FALLBACK_MEDICINES[0].batches[0].id);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.branchId]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const selectedMedicine = useMemo(
    () => medicines.find((m) => m.id === selectedMedicineId),
    [medicines, selectedMedicineId]
  );

  const filteredMedicines = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return medicines.slice(0, 12);
    return medicines
      .filter(
        (m) =>
          m.brandName.toLowerCase().includes(q) ||
          (m.genericName || '').toLowerCase().includes(q) ||
          (m.code || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [medicines, medSearch]);

  const selectMedicine = (med: ReturnMedicineOption) => {
    setSelectedMedicineId(med.id);
    setSelectedBatchId(med.batches[0]?.id || '');
    setFormError('');
  };

  const handleSelectReturnType = (nextType: CreateMedicineReturnDto['returnType']) => {
    setMemoType(nextType);
    if (nextType !== 'PATIENT_RETURN' && disposition === 'RESTOCKED') {
      setDisposition('QUARANTINE');
    }
    setFormError('');
  };

  const openModal = () => {
    setFormError('');
    if (!selectedMedicineId && medicines.length > 0) {
      const first = medicines.find((m) => m.batches.length > 0) || medicines[0];
      setSelectedMedicineId(first.id);
      setSelectedBatchId(first.batches[0]?.id || '');
    }
    setModalVisible(true);
  };

  const handleSaveMemo = async () => {
    setFormError('');
    const parsedQty = parseInt(quantity, 10);
    if (!selectedMedicineId || !selectedBatchId) {
      setFormError('Please select a medicine and an active branch batch.');
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      setFormError('Quantity must be a positive whole number.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Please enter a clinical or audit justification.');
      return;
    }

    const dto: CreateMedicineReturnDto = {
      medicineId: selectedMedicineId,
      batchId: selectedBatchId,
      ...(memoType === 'PATIENT_RETURN' && patientId.trim() ? { patientId: patientId.trim() } : {}),
      quantity: parsedQty,
      returnType: memoType,
      reason: reason.trim(),
      disposition,
    };

    setSubmitting(true);
    try {
      const res = await mobileApiClient.pharmacy.recordReturn(dto);
      const created = res?.data;
      const memoNum = created?.memoNumber || 'MEMO';
      setBannerMessage(`Audit voucher ${memoNum} persisted to inventory ledger.`);
      Alert.alert('Memo Logged', `Audit voucher ${memoNum} created and inventory updated.`);
      setModalVisible(false);
      setReason('');
      setQuantity('1');
      setPatientId('');
      await loadData(false);
    } catch (err: any) {
      if (offlineMode) {
        const batchObj = selectedMedicine?.batches.find((b) => b.id === selectedBatchId);
        const newMemo: ReturnMemoItem = {
          id: `memo-${Date.now()}`,
          memoNumber: `MEMO-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          uhid: memoType === 'PATIENT_RETURN' && patientId.trim() ? patientId.trim() : undefined,
          medicineName: selectedMedicine?.brandName || 'Medicine',
          batchNumber: batchObj?.batchNumber || 'BATCH',
          quantity: parsedQty,
          type: memoType,
          reason: reason.trim(),
          disposition,
          recordedBy: user ? `${user.firstName} ${user.lastName}` : 'Hospital Pharmacist',
          date: 'Offline Preview',
        };
        setMemos((prev) => [newMemo, ...prev]);
        setBannerMessage(`Backend offline — preview memo ${newMemo.memoNumber} added locally.`);
        setModalVisible(false);
        setReason('');
      } else {
        const msg = err?.message || 'Unable to record return/wastage memo.';
        setFormError(msg);
        Alert.alert('Submission Failed', msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMemos = memos.filter((m) => {
    if (filterType === 'RETURNS') return m.type === 'PATIENT_RETURN';
    if (filterType === 'WASTAGE') return m.type !== 'PATIENT_RETURN';
    return true;
  });

  const dispositionOptions: Array<{
    key: CreateMedicineReturnDto['disposition'];
    label: string;
    disabled?: boolean;
  }> = [
    { key: 'QUARANTINE', label: 'Quarantine Stash' },
    {
      key: 'RESTOCKED',
      label: 'Restock to Shelf',
      disabled: memoType !== 'PATIENT_RETURN',
    },
    { key: 'BIO_WASTE_INCINERATION', label: 'Bio-Hazard Incineration' },
    { key: 'VENDOR_CREDIT', label: 'Vendor Credit Claim' },
  ];

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Returns &amp; Wastage Ledger</Text>
            <Text style={styles.sub}>
              {offlineMode
                ? 'Offline Demo Mode · Connect API for live ledger sync'
                : 'PostgreSQL Persisted Audit & Stock Adjustment Memos'}
            </Text>
          </View>
          <TouchableOpacity style={styles.newMemoBtn} onPress={openModal}>
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.newMemoBtnText}>Log Memo</Text>
          </TouchableOpacity>
        </View>

        {!!bannerMessage && (
          <View style={styles.successBanner}>
            <CheckCircle2 size={14} color="#0F766E" />
            <Text style={styles.successBannerText}>{bannerMessage}</Text>
          </View>
        )}

        {/* Filter Tabs */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterPill, filterType === 'ALL' && styles.filterPillActive]}
            onPress={() => setFilterType('ALL')}
          >
            <Text style={[styles.filterText, filterType === 'ALL' && styles.filterTextActive]}>
              All Vouchers ({memos.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterPill, filterType === 'RETURNS' && styles.filterPillActive]}
            onPress={() => setFilterType('RETURNS')}
          >
            <RotateCcw size={12} color={filterType === 'RETURNS' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.filterText, filterType === 'RETURNS' && styles.filterTextActive]}>
              Patient Returns
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterPill, filterType === 'WASTAGE' && styles.filterPillActive]}
            onPress={() => setFilterType('WASTAGE')}
          >
            <AlertOctagon size={12} color={filterType === 'WASTAGE' ? '#FFFFFF' : '#64748B'} />
            <Text style={[styles.filterText, filterType === 'WASTAGE' && styles.filterTextActive]}>
              Expired &amp; Wastage
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main List */}
      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} />}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.loadingText}>Loading pharmacy returns ledger...</Text>
          </View>
        ) : filteredMemos.length === 0 ? (
          <View style={styles.centerBox}>
            <Package size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Return or Wastage Memos</Text>
            <Text style={styles.emptySub}>Tap &quot;Log Memo&quot; to record a patient return or stock disposal.</Text>
          </View>
        ) : (
          filteredMemos.map((memo) => {
            const isReturn = memo.type === 'PATIENT_RETURN';

            return (
              <View key={memo.id} style={styles.memoCard}>
                <View style={styles.cardHeader}>
                  <View style={styles.memoIdBadge}>
                    <Text style={styles.memoIdText}>{memo.memoNumber}</Text>
                  </View>
                  <View
                    style={[
                      styles.typeBadge,
                      isReturn ? styles.typeReturn : styles.typeWastage,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeBadgeText,
                        isReturn ? styles.typeReturnText : styles.typeWastageText,
                      ]}
                    >
                      {memo.type.replace(/_/g, ' ')}
                    </Text>
                  </View>
                </View>

                <Text style={styles.drugTitle}>{memo.medicineName}</Text>
                <Text style={styles.batchSub}>
                  Batch: <Text style={styles.batchBold}>{memo.batchNumber}</Text> · Qty:{' '}
                  <Text style={styles.batchBold}>{memo.quantity} units</Text>
                </Text>

                {(memo.patientName || memo.uhid) && (
                  <Text style={styles.patientLine}>
                    Patient: {memo.patientName || 'Patient'} {memo.uhid ? `(${memo.uhid})` : ''}
                  </Text>
                )}

                <View style={styles.reasonBox}>
                  <Text style={styles.reasonLabel}>Clinical / Audit Justification:</Text>
                  <Text style={styles.reasonText}>{memo.reason}</Text>
                </View>

                <View style={styles.footerRow}>
                  <View style={styles.dispositionPill}>
                    <ShieldCheck size={12} color="#1565C0" />
                    <Text style={styles.dispositionText}>{memo.disposition.replace(/_/g, ' ')}</Text>
                  </View>
                  <Text style={styles.dateMeta}>
                    {memo.date} · {memo.recordedBy}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* ======================================================== */}
      {/* LOG RETURN / WASTAGE MODAL                               */}
      {/* ======================================================== */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Log Stock Return or Wastage</Text>
                <Text style={styles.modalSub}>Official Pharmacy Audit Voucher Protocol</Text>
              </View>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseBtn}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {!!formError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              )}

              {/* Type Select */}
              <Text style={styles.inputLabel}>Classification Type:</Text>
              <View style={styles.typeRow}>
                <TouchableOpacity
                  style={[styles.typeSelectBtn, memoType === 'PATIENT_RETURN' && styles.typeSelectBtnActive]}
                  onPress={() => handleSelectReturnType('PATIENT_RETURN')}
                >
                  <Text style={[styles.typeSelectText, memoType === 'PATIENT_RETURN' && styles.typeSelectTextActive]}>
                    Patient Return
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.typeSelectBtn, memoType === 'EXPIRED_WASTAGE' && styles.typeSelectBtnActive]}
                  onPress={() => handleSelectReturnType('EXPIRED_WASTAGE')}
                >
                  <Text style={[styles.typeSelectText, memoType === 'EXPIRED_WASTAGE' && styles.typeSelectTextActive]}>
                    Expired Stock
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.typeSelectBtn, memoType === 'DAMAGED_DISPOSAL' && styles.typeSelectBtnActive]}
                  onPress={() => handleSelectReturnType('DAMAGED_DISPOSAL')}
                >
                  <Text style={[styles.typeSelectText, memoType === 'DAMAGED_DISPOSAL' && styles.typeSelectTextActive]}>
                    Damaged / Broken
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Medicine Picker */}
              <Text style={styles.inputLabel}>Select Medicine (Formulary):</Text>
              <View style={styles.searchWrap}>
                <Search size={14} color="#64748B" />
                <TextInput
                  style={styles.searchInput}
                  value={medSearch}
                  onChangeText={setMedSearch}
                  placeholder="Filter medicine by name or code..."
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerStrip}>
                {filteredMedicines.map((med) => {
                  const active = med.id === selectedMedicineId;
                  return (
                    <TouchableOpacity
                      key={med.id}
                      style={[styles.pickerChip, active && styles.pickerChipActive]}
                      onPress={() => selectMedicine(med)}
                    >
                      <Text style={[styles.pickerChipTitle, active && styles.pickerChipTextActive]}>
                        {med.brandName}
                      </Text>
                      <Text style={[styles.pickerChipSub, active && styles.pickerChipSubActive]}>
                        {med.batches.length} batch{med.batches.length === 1 ? '' : 'es'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Batch Picker */}
              <Text style={styles.inputLabel}>Select Branch Batch:</Text>
              {!selectedMedicine || selectedMedicine.batches.length === 0 ? (
                <Text style={styles.noBatchText}>No active branch batches available for this medicine.</Text>
              ) : (
                <View style={styles.dispRow}>
                  {selectedMedicine.batches.map((b) => {
                    const active = b.id === selectedBatchId;
                    const exp = b.expiryDate ? String(b.expiryDate).slice(0, 10) : 'N/A';
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.dispPill, active && styles.dispPillActive]}
                        onPress={() => {
                          setSelectedBatchId(b.id);
                          setFormError('');
                        }}
                      >
                        <Text style={[styles.dispText, active && styles.dispTextActive]}>
                          {b.batchNumber} · Qty {b.quantity} · Exp {exp}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {memoType === 'PATIENT_RETURN' && (
                <>
                  <Text style={styles.inputLabel}>Patient UHID or ID (Optional):</Text>
                  <TextInput
                    style={styles.input}
                    value={patientId}
                    onChangeText={setPatientId}
                    placeholder="e.g. UHID-2026-0001"
                    placeholderTextColor="#94A3B8"
                  />
                </>
              )}

              <Text style={styles.inputLabel}>Units Count:</Text>
              <TextInput
                style={styles.input}
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="numeric"
                placeholder="Qty"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.inputLabel}>Disposal / Disposition Route:</Text>
              <View style={styles.dispRow}>
                {dispositionOptions.map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    disabled={item.disabled}
                    style={[
                      styles.dispPill,
                      disposition === item.key && styles.dispPillActive,
                      item.disabled && styles.dispPillDisabled,
                    ]}
                    onPress={() => setDisposition(item.key)}
                  >
                    <Text
                      style={[
                        styles.dispText,
                        disposition === item.key && styles.dispTextActive,
                        item.disabled && styles.dispTextDisabled,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Reason / Remarks:</Text>
              <TextInput
                style={[styles.input, { height: 68 }]}
                multiline
                value={reason}
                onChangeText={setReason}
                placeholder="Describe reason for return or disposal..."
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)} disabled={submitting}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, submitting && { opacity: 0.65 }]}
                onPress={handleSaveMemo}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <CheckCircle2 size={16} color="#FFFFFF" />
                    <Text style={styles.confirmBtnText}>File Audit Memo</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 18, fontWeight: '800', color: '#183153' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  newMemoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1565C0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  newMemoBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  successBannerText: { fontSize: 12, fontWeight: '600', color: '#0F766E', flex: 1 },
  filterRow: { flexDirection: 'row', marginTop: 12, gap: 8, flexWrap: 'wrap' },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  filterPillActive: { backgroundColor: '#1565C0' },
  filterText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '800' },
  scroll: { flex: 1, padding: 14 },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56 },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 12 },
  emptySub: { fontSize: 12, color: '#64748B', marginTop: 4, textAlign: 'center' },
  memoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#183153',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  memoIdBadge: { backgroundColor: '#E8F1FC', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  memoIdText: { fontSize: 11, fontWeight: '800', color: '#1565C0' },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  typeReturn: { backgroundColor: '#E8F1FC' },
  typeReturnText: { color: '#1565C0', fontSize: 10, fontWeight: '800' },
  typeWastage: { backgroundColor: '#FEE2E2' },
  typeWastageText: { color: '#DC2626', fontSize: 10, fontWeight: '800' },
  typeBadgeText: { fontSize: 10, fontWeight: '800' },
  drugTitle: { fontSize: 15, fontWeight: '800', color: '#183153' },
  batchSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  batchBold: { fontWeight: '700', color: '#183153' },
  patientLine: { fontSize: 12, color: '#475569', marginTop: 4, fontWeight: '500' },
  reasonBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  reasonLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  reasonText: { fontSize: 12, color: '#475569', marginTop: 2 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 8 },
  dispositionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dispositionText: { fontSize: 10, fontWeight: '700', color: '#1565C0' },
  dateMeta: { fontSize: 11, color: '#94A3B8', flexShrink: 1, textAlign: 'right' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '92%', paddingBottom: 20 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#183153' },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  modalCloseBtn: { padding: 4 },
  modalBody: { padding: 18 },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  errorText: { color: '#B91C1C', fontSize: 12, fontWeight: '600' },
  inputLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 12, marginBottom: 6 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#183153', padding: 0 },
  pickerStrip: { flexDirection: 'row', marginBottom: 4 },
  pickerChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    marginRight: 8,
  },
  pickerChipActive: { borderColor: '#1565C0', backgroundColor: '#E8F1FC' },
  pickerChipTitle: { fontSize: 12, fontWeight: '700', color: '#1E293B' },
  pickerChipTextActive: { color: '#1565C0' },
  pickerChipSub: { fontSize: 10, color: '#64748B', marginTop: 2 },
  pickerChipSubActive: { color: '#1D4ED8' },
  noBatchText: { fontSize: 12, color: '#DC2626', fontStyle: 'italic' },
  input: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#183153',
  },
  typeRow: { flexDirection: 'row', gap: 6 },
  typeSelectBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  typeSelectBtnActive: { borderColor: '#1565C0', backgroundColor: '#E8F1FC' },
  typeSelectText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  typeSelectTextActive: { color: '#1565C0', fontWeight: '800' },
  dispRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dispPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  dispPillActive: { borderColor: '#1565C0', backgroundColor: '#E8F1FC' },
  dispPillDisabled: { opacity: 0.4 },
  dispText: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  dispTextActive: { color: '#1565C0', fontWeight: '800' },
  dispTextDisabled: { color: '#94A3B8' },
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: '#1565C0',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
