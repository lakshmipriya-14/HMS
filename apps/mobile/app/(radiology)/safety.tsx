import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RadiologySafetyScreeningDto } from '@multispeciality-hms/contracts';
import {
  Check,
  CheckCircle2,
  Scan,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { mobileApiClient } from '../../services/api';

export interface SafetyScreeningCase {
  id: string;
  orderNumber: string;
  uhid: string;
  patientName: string;
  age?: number;
  gender: string;
  scanName: string;
  modality: string;
  status: string;
  clinicalIndication: string;
  requiresContrast: boolean;
  creatinineVerified: boolean;
  creatinineValue: string;
  pregnancyCleared: boolean;
  pregnancyStatus: string;
  mriMetalCleared: boolean;
  safetyNotes: string;
  safetyClearedAt?: string | null;
  safetyClearedByName?: string;
  cleared: boolean;
}

const INITIAL_SAFETY_CASES: SafetyScreeningCase[] = [
  {
    id: 'safe-1',
    orderNumber: 'RAD-2026-0001',
    uhid: 'UHID-2026-0001',
    patientName: 'Ramesh Kannan',
    age: 38,
    gender: 'MALE',
    scanName: 'CT Coronary Angiogram with IV Contrast',
    modality: 'CT',
    status: 'ORDERED',
    clinicalIndication: 'Suspected ischemic heart disease',
    requiresContrast: true,
    creatinineVerified: false,
    creatinineValue: 'Serum Creatinine: 0.9 mg/dL (eGFR: 88 mL/min)',
    pregnancyCleared: true,
    pregnancyStatus: 'Not Applicable (Male)',
    mriMetalCleared: false,
    safetyNotes: '',
    cleared: false,
  },
  {
    id: 'safe-2',
    orderNumber: 'RAD-2026-0002',
    uhid: 'UHID-2026-0002',
    patientName: 'Lakshmi Devi',
    age: 32,
    gender: 'FEMALE',
    scanName: 'MRI Brain & Cervical Spine (3.0T)',
    modality: 'MRI',
    status: 'PATIENT_PREPARED',
    clinicalIndication: 'Persistent occipital headache and paresthesia',
    requiresContrast: false,
    creatinineVerified: true,
    creatinineValue: 'N/A (Non-contrast MRI)',
    pregnancyCleared: true,
    pregnancyStatus: 'LMP: 14 days ago (UPT Negative verified)',
    mriMetalCleared: true,
    safetyNotes: 'No pacemaker or aneurysm clips reported.',
    safetyClearedAt: new Date().toISOString(),
    safetyClearedByName: 'Anand Kumar',
    cleared: true,
  },
];

function computeAge(dob?: string): number | undefined {
  if (!dob) return undefined;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return undefined;
  const diffMs = Date.now() - birth.getTime();
  return Math.max(0, Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000)));
}

function mapWorklistOrder(row: any): SafetyScreeningCase {
  const modality = String(row.test?.modality || 'X_RAY').toUpperCase();
  const patientName = row.patient
    ? `${row.patient.firstName || ''} ${row.patient.lastName || ''}`.trim()
    : 'Patient';
  const officerName = row.safetyClearedBy
    ? `${row.safetyClearedBy.firstName || ''} ${row.safetyClearedBy.lastName || ''}`.trim()
    : undefined;
  const status = String(row.status || 'ORDERED');
  const cleared =
    Boolean(row.safetyClearedAt) ||
    ['PATIENT_PREPARED', 'SCAN_IN_PROGRESS', 'PROCEDURE_COMPLETED', 'REPORT_RELEASED'].includes(status);

  return {
    id: row.id,
    orderNumber: row.orderNumber || row.id,
    uhid: row.patient?.uhid || 'UHID-N/A',
    patientName: patientName || 'Patient',
    age: computeAge(row.patient?.dateOfBirth),
    gender: String(row.patient?.gender || 'UNKNOWN'),
    scanName: row.test?.name || 'Imaging Study',
    modality,
    status,
    clinicalIndication: row.clinicalIndication || 'Diagnostic imaging workup',
    requiresContrast: Boolean(row.test?.requiresContrast) || modality.includes('CT') || modality.includes('MRI'),
    creatinineVerified: Boolean(row.creatinineVerified),
    creatinineValue: row.creatinineValue || '',
    pregnancyCleared: Boolean(row.pregnancyCleared),
    pregnancyStatus: row.pregnancyStatus || '',
    mriMetalCleared: Boolean(row.mriMetalCleared),
    safetyNotes: row.safetyNotes || '',
    safetyClearedAt: row.safetyClearedAt || null,
    safetyClearedByName: officerName,
    cleared,
  };
}

export default function RadiologySafetyScreen() {
  const [cases, setCases] = useState<SafetyScreeningCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'CLEARED'>('ALL');
  const [bannerMessage, setBannerMessage] = useState('');

  // Modal Form State
  const [activeCase, setActiveCase] = useState<SafetyScreeningCase | null>(null);
  const [creatinineVerified, setCreatinineVerified] = useState(false);
  const [creatinineValue, setCreatinineValue] = useState('');
  const [pregnancyCleared, setPregnancyCleared] = useState(false);
  const [pregnancyStatus, setPregnancyStatus] = useState('');
  const [mriMetalCleared, setMriMetalCleared] = useState(false);
  const [safetyNotes, setSafetyNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadWorklist = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await mobileApiClient.radiology.getWorklist();
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCases(rows.map(mapWorklistOrder));
      setOfflineMode(false);
    } catch {
      setOfflineMode(true);
      setCases((prev) => (prev.length > 0 ? prev : INITIAL_SAFETY_CASES));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorklist(false);
  }, [loadWorklist]);

  const openScreeningModal = (item: SafetyScreeningCase) => {
    const isMale = item.gender.toUpperCase() === 'MALE';
    setActiveCase(item);
    setCreatinineVerified(item.creatinineVerified);
    setCreatinineValue(item.creatinineValue || (item.requiresContrast ? 'eGFR > 60 mL/min' : 'Not Required'));
    setPregnancyCleared(item.pregnancyCleared || isMale);
    setPregnancyStatus(item.pregnancyStatus || (isMale ? 'Not Applicable (Male)' : 'LMP verified / UPT Negative'));
    setMriMetalCleared(item.mriMetalCleared || !item.modality.includes('MRI'));
    setSafetyNotes(item.safetyNotes || '');
    setFormError('');
  };

  const handleSubmitScreening = async () => {
    if (!activeCase) return;
    setFormError('');

    if (activeCase.requiresContrast && !creatinineVerified) {
      setFormError('Creatinine / renal clearance verification is mandatory for contrast studies.');
      return;
    }
    if (activeCase.modality.includes('MRI') && !mriMetalCleared) {
      setFormError('MRI ferromagnetic & pacemaker screening clearance is mandatory.');
      return;
    }

    const dto: RadiologySafetyScreeningDto = {
      creatinineVerified,
      creatinineValue: creatinineValue.trim() || undefined,
      pregnancyCleared,
      pregnancyStatus: pregnancyStatus.trim() || undefined,
      mriMetalCleared,
      safetyNotes: safetyNotes.trim() || undefined,
    };

    setSubmitting(true);
    try {
      await mobileApiClient.radiology.submitSafetyScreening(activeCase.id, dto);
      setBannerMessage(`Safety clearance persisted for ${activeCase.orderNumber} (${activeCase.patientName}).`);
      Alert.alert('Patient Cleared', 'Pre-scan radiation & contrast safety verified and saved.');
      setActiveCase(null);
      await loadWorklist(false);
    } catch (err: any) {
      if (offlineMode) {
        setCases((prev) =>
          prev.map((c) =>
            c.id === activeCase.id
              ? {
                  ...c,
                  ...dto,
                  creatinineValue: dto.creatinineValue || '',
                  pregnancyStatus: dto.pregnancyStatus || '',
                  safetyNotes: dto.safetyNotes || '',
                  status: 'PATIENT_PREPARED',
                  safetyClearedAt: new Date().toISOString(),
                  cleared: true,
                }
              : c
          )
        );
        setBannerMessage(`Offline preview: Safety clearance recorded locally for ${activeCase.orderNumber}.`);
        setActiveCase(null);
      } else {
        const msg = err?.message || 'Unable to save pre-scan safety screening.';
        setFormError(msg);
        Alert.alert('Submission Failed', msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = cases.filter((c) => {
    if (statusFilter === 'PENDING' && c.cleared) return false;
    if (statusFilter === 'CLEARED' && !c.cleared) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      c.patientName.toLowerCase().includes(q) ||
      c.uhid.toLowerCase().includes(q) ||
      c.scanName.toLowerCase().includes(q) ||
      c.orderNumber.toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pre-Scan Safety Clearance</Text>
            <Text style={styles.sub}>
              {offlineMode
                ? 'Offline Demo Mode · Connect API for live worklist sync'
                : 'Creatinine · Pregnancy · Ferromagnetic Protocols'}
            </Text>
          </View>
          <View style={styles.badge}>
            <ShieldCheck size={14} color="#1565C0" />
            <Text style={styles.badgeText}>ALARA Compliant</Text>
          </View>
        </View>

        {!!bannerMessage && (
          <View style={styles.successBanner}>
            <CheckCircle2 size={14} color="#0F766E" />
            <Text style={styles.successBannerText}>{bannerMessage}</Text>
          </View>
        )}

        <View style={styles.searchBar}>
          <Search size={16} color="#64748B" />
          <TextInput
            style={styles.input}
            placeholder="Search order #, patient UHID, or scan name..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <View style={styles.filterRow}>
          {(['ALL', 'PENDING', 'CLEARED'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.filterPill, statusFilter === tab && styles.filterPillActive]}
              onPress={() => setStatusFilter(tab)}
            >
              <Text style={[styles.filterText, statusFilter === tab && styles.filterTextActive]}>
                {tab === 'ALL' ? `All (${cases.length})` : tab === 'PENDING' ? 'Pending Check' : 'Cleared'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadWorklist(true)} />}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.loadingText}>Loading radiology worklist...</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.centerBox}>
            <Scan size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Radiology Orders Matching Filter</Text>
            <Text style={styles.emptySub}>Pull down to refresh worklist orders.</Text>
          </View>
        ) : (
          filtered.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.modalityTag}>
                  <Text style={styles.modalityText}>{item.modality}</Text>
                </View>
                <View style={styles.orderBadge}>
                  <Text style={styles.orderBadgeText}>{item.orderNumber}</Text>
                </View>
                <View style={[styles.statusChip, item.cleared ? styles.statusClearedChip : styles.statusPendingChip]}>
                  <Text style={[styles.statusChipText, item.cleared ? styles.statusClearedText : styles.statusPendingText]}>
                    {item.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>

              <Text style={styles.patientLine}>
                {item.patientName}{' '}
                <Text style={styles.uhidText}>
                  ({item.uhid}
                  {item.age !== undefined ? ` · ${item.age}y` : ''} · {item.gender})
                </Text>
              </Text>
              <Text style={styles.scanTitle}>{item.scanName}</Text>

              {/* Checkpoints */}
              <View style={styles.checklist}>
                <View style={styles.checkItem}>
                  <View style={[styles.checkIcon, !item.creatinineVerified && styles.checkIconPending]}>
                    {item.creatinineVerified ? (
                      <Check size={12} color="#1565C0" />
                    ) : (
                      <ShieldAlert size={11} color="#B45309" />
                    )}
                  </View>
                  <Text style={styles.checkLabel}>
                    Creatinine Clearance:{' '}
                    <Text style={styles.checkVal}>
                      {item.creatinineVerified ? item.creatinineValue || 'Verified' : 'Pending Verification'}
                    </Text>
                  </Text>
                </View>

                <View style={styles.checkItem}>
                  <View style={[styles.checkIcon, !item.pregnancyCleared && styles.checkIconPending]}>
                    {item.pregnancyCleared ? (
                      <Check size={12} color="#1565C0" />
                    ) : (
                      <ShieldAlert size={11} color="#B45309" />
                    )}
                  </View>
                  <Text style={styles.checkLabel}>
                    Pregnancy Screening:{' '}
                    <Text style={styles.checkVal}>
                      {item.pregnancyCleared ? item.pregnancyStatus || 'Cleared' : 'Pending Check'}
                    </Text>
                  </Text>
                </View>

                <View style={styles.checkItem}>
                  <View style={[styles.checkIcon, !item.mriMetalCleared && styles.checkIconPending]}>
                    {item.mriMetalCleared ? (
                      <Check size={12} color="#1565C0" />
                    ) : (
                      <ShieldAlert size={11} color="#B45309" />
                    )}
                  </View>
                  <Text style={styles.checkLabel}>
                    MRI Pacemaker &amp; Metal Check:{' '}
                    <Text style={styles.checkVal}>{item.mriMetalCleared ? 'Cleared' : 'Pending'}</Text>
                  </Text>
                </View>

                {!!item.safetyNotes && (
                  <Text style={styles.notesPreview}>Notes: {item.safetyNotes}</Text>
                )}
              </View>

              <View style={styles.actionRow}>
                {item.cleared ? (
                  <View style={styles.clearedRow}>
                    <View style={styles.clearedPill}>
                      <ShieldCheck size={14} color="#0F766E" />
                      <Text style={styles.clearedText}>
                        Safety Cleared{item.safetyClearedByName ? ` by ${item.safetyClearedByName}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity style={styles.editBtn} onPress={() => openScreeningModal(item)}>
                      <Text style={styles.editBtnText}>Update</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.signBtn} onPress={() => openScreeningModal(item)}>
                    <Check size={14} color="#FFFFFF" />
                    <Text style={styles.signBtnText}>Screen &amp; Certify Safety</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Pre-Scan Safety Verification Modal */}
      <Modal
        visible={Boolean(activeCase)}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setActiveCase(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Pre-Scan Safety Checklist</Text>
                <Text style={styles.modalSub}>
                  {activeCase?.patientName} ({activeCase?.uhid}) · {activeCase?.scanName}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setActiveCase(null)} style={styles.modalCloseBtn}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {!!formError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              )}

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Creatinine / eGFR Clearance Verified</Text>
                  <Text style={styles.fieldHint}>Mandatory prior to IV iodinated / gadolinium contrast</Text>
                </View>
                <Switch value={creatinineVerified} onValueChange={setCreatinineVerified} />
              </View>
              <TextInput
                style={styles.textField}
                value={creatinineValue}
                onChangeText={setCreatinineValue}
                placeholder="e.g. Serum Creatinine 0.9 mg/dL (eGFR 88)"
                placeholderTextColor="#94A3B8"
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Pregnancy Screening Cleared</Text>
                  <Text style={styles.fieldHint}>ALARA radiation protection confirmation</Text>
                </View>
                <Switch value={pregnancyCleared} onValueChange={setPregnancyCleared} />
              </View>
              <TextInput
                style={styles.textField}
                value={pregnancyStatus}
                onChangeText={setPregnancyStatus}
                placeholder="e.g. UPT Negative / LMP 14 days ago / N/A"
                placeholderTextColor="#94A3B8"
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>MRI Ferromagnetic &amp; Pacemaker Cleared</Text>
                  <Text style={styles.fieldHint}>Verify absence of metallic implants, clips, or pacemaker</Text>
                </View>
                <Switch value={mriMetalCleared} onValueChange={setMriMetalCleared} />
              </View>

              <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Safety Notes &amp; Prep Remarks:</Text>
              <TextInput
                style={[styles.textField, { height: 70 }]}
                multiline
                value={safetyNotes}
                onChangeText={setSafetyNotes}
                placeholder="Contrast allergy history, hydration advice, IV cannula gauge..."
                placeholderTextColor="#94A3B8"
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setActiveCase(null)} disabled={submitting}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, submitting && { opacity: 0.65 }]}
                onPress={handleSubmitScreening}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <ShieldCheck size={16} color="#FFFFFF" />
                    <Text style={styles.confirmBtnText}>Certify &amp; Prepare Patient</Text>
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
  header: { backgroundColor: '#FFFFFF', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 18, fontWeight: '800', color: '#183153' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#1565C0' },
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
  input: { flex: 1, fontSize: 13, color: '#183153', padding: 0 },
  filterRow: { flexDirection: 'row', marginTop: 10, gap: 8 },
  filterPill: { backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  filterPillActive: { backgroundColor: '#1565C0' },
  filterText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  filterTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1, padding: 14 },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56 },
  loadingText: { marginTop: 10, fontSize: 13, color: '#64748B' },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 12 },
  emptySub: { fontSize: 12, color: '#64748B', marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  modalityTag: { backgroundColor: '#475569', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  modalityText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  orderBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 },
  orderBadgeText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  statusChip: { marginLeft: 'auto', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  statusPendingChip: { backgroundColor: '#FEF3C7' },
  statusClearedChip: { backgroundColor: '#CCFBF1' },
  statusChipText: { fontSize: 10, fontWeight: '800' },
  statusPendingText: { color: '#B45309' },
  statusClearedText: { color: '#0F766E' },
  patientLine: { fontSize: 14, fontWeight: '700', color: '#183153', marginTop: 8 },
  uhidText: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  scanTitle: { fontSize: 14, fontWeight: '800', color: '#183153', marginTop: 4 },
  checklist: { backgroundColor: '#F8FAFC', borderRadius: 8, padding: 10, marginTop: 10, gap: 6 },
  checkItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIconPending: { backgroundColor: '#FEF3C7' },
  checkLabel: { fontSize: 11, color: '#475569', flex: 1 },
  checkVal: { fontWeight: '700', color: '#183153' },
  notesPreview: { fontSize: 11, color: '#475569', marginTop: 4, fontStyle: 'italic' },
  actionRow: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  signBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: '#1565C0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  signBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  clearedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  clearedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 1,
  },
  clearedText: { color: '#0F766E', fontSize: 12, fontWeight: '700' },
  editBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  editBtnText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%', paddingBottom: 20 },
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
    marginBottom: 10,
  },
  errorText: { color: '#B91C1C', fontSize: 12, fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 6,
    gap: 12,
  },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  fieldHint: { fontSize: 11, color: '#64748B', marginTop: 1 },
  textField: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#183153',
  },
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
