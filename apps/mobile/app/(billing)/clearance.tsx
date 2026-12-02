import React, { useState, useMemo, useEffect, useCallback } from 'react';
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
} from 'react-native';
import {
  CheckCircle2,
  FileCheck,
  Pill,
  FlaskConical,
  HeartPulse,
  CreditCard,
  Printer,
  ShieldAlert,
  X,
  Search,
  RefreshCw,
} from 'lucide-react-native';
import { apiRequest, mobileApiClient } from '../../services/api';

type DeptKey = 'pharmacy' | 'laboratory' | 'nursing' | 'billing';
type ApiDepartment = 'PHARMACY' | 'LAB' | 'NURSING' | 'BILLING';

interface ClearanceDeptState {
  signed: boolean;
  officer?: string;
  time?: string;
  note?: string;
}

interface ClearancePatient {
  id: string;
  isFallback?: boolean;
  uhid: string;
  admissionId: string;
  name: string;
  age: number;
  gender: string;
  ward: string;
  bed: string;
  admittedOn: string;
  dischargedOn?: string;
  attendingDoctor: string;
  diagnosis: string;
  financials: {
    totalCharges: number;
    advancePaid: number;
    insuranceApproved: number;
    balancePayable: number;
  };
  clearances: {
    pharmacy: ClearanceDeptState;
    laboratory: ClearanceDeptState;
    nursing: ClearanceDeptState;
    billing: ClearanceDeptState;
  };
  dischargeApproved: boolean;
  gatePassNo?: string;
}

const DEPT_TO_API: Record<DeptKey, ApiDepartment> = {
  pharmacy: 'PHARMACY',
  laboratory: 'LAB',
  nursing: 'NURSING',
  billing: 'BILLING',
};

const FALLBACK_CLEARANCE_PATIENTS: ClearancePatient[] = [
  {
    id: 'clr-01',
    isFallback: true,
    uhid: 'KZN-2026-0042',
    admissionId: 'ADM-2026-091',
    name: 'Meenakshi Sundaram',
    age: 58,
    gender: 'Female',
    ward: 'Cardiology ICCU',
    bed: 'Bed 04',
    admittedOn: '21 Nov 2026',
    attendingDoctor: 'Dr. Rajesh Kannan (Cardiothoracic)',
    diagnosis: 'Unstable Angina s/p PTCA Stenting',
    financials: {
      totalCharges: 145000,
      advancePaid: 25000,
      insuranceApproved: 110000,
      balancePayable: 10000,
    },
    clearances: {
      pharmacy: {
        signed: true,
        officer: 'Pharm. K. Sundar',
        time: 'Today 09:15 AM',
        note: 'All unused vials returned & reconciled',
      },
      laboratory: {
        signed: true,
        officer: 'Path. Dr. Malathi',
        time: 'Today 09:40 AM',
        note: 'Final post-op Troponin & CBC verified',
      },
      nursing: {
        signed: true,
        officer: 'Nurse Priya K.',
        time: 'Today 10:05 AM',
        note: 'Femoral sheath removed, vitals stable (BP 124/82)',
      },
      billing: {
        signed: false,
        note: 'Co-pay balance ₹10,000 pending settlement',
      },
    },
    dischargeApproved: false,
  },
  {
    id: 'clr-02',
    isFallback: true,
    uhid: 'KZN-2026-0019',
    admissionId: 'ADM-2026-088',
    name: 'Suresh Kumar',
    age: 44,
    gender: 'Male',
    ward: 'Orthopaedic General Ward',
    bed: 'Bed 12',
    admittedOn: '19 Nov 2026',
    attendingDoctor: 'Dr. Anitha Varma (Orthopaedics)',
    diagnosis: 'Closed Fracture Right Tibia - ORIF Implantation',
    financials: {
      totalCharges: 82000,
      advancePaid: 40000,
      insuranceApproved: 42000,
      balancePayable: 0,
    },
    clearances: {
      pharmacy: {
        signed: true,
        officer: 'Pharm. A. Kumar',
        time: '23 Nov 04:30 PM',
        note: 'Discharge kit dispensed',
      },
      laboratory: {
        signed: true,
        officer: 'Lab Tech. Vignesh',
        time: '23 Nov 05:00 PM',
        note: 'All pre/post blood panels complete',
      },
      nursing: {
        signed: true,
        officer: 'Nurse Deepa S.',
        time: 'Today 08:30 AM',
        note: 'Cast check normal, mobility trained with crutches',
      },
      billing: {
        signed: true,
        officer: 'Cashier Senthil',
        time: 'Today 09:00 AM',
        note: '100% Settled via Star Health TPA + Advance',
      },
    },
    dischargeApproved: true,
    gatePassNo: 'GP-2026-0442',
  },
];

function formatShortDateTime(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return undefined;
  return d.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function calcAge(dob?: string | null): number {
  if (!dob) return 0;
  const parsed = new Date(dob);
  if (!Number.isFinite(parsed.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - parsed.getTime()) / (365.25 * 24 * 3600 * 1000)));
}

function mapClearanceRecord(raw: any): ClearancePatient {
  const patient = raw.patient || {};
  const docUser = raw.admittingDoctor?.employee?.user;
  const docName = docUser
    ? `Dr. ${docUser.firstName || ''} ${docUser.lastName || ''}`.trim()
    : 'Attending Consultant';
  const deptName = raw.admittingDoctor?.department?.name;

  const invoices = Array.isArray(raw.invoices) ? raw.invoices : [];
  const totalCharges =
    raw.financialSummary?.totalBilled ??
    invoices.reduce((sum: number, inv: any) => sum + Number(inv.totalAmount || 0), 0);
  const paidAmount =
    raw.financialSummary?.paidAmount ??
    invoices.reduce((sum: number, inv: any) => sum + Number(inv.paidAmount || 0), 0);
  const insuranceApproved =
    raw.financialSummary?.insuranceApproved ??
    invoices.reduce((sum: number, inv: any) => {
      const claims = Array.isArray(inv.claims) ? inv.claims : [];
      return (
        sum +
        claims
          .filter((c: any) => ['APPROVED', 'PARTIALLY_APPROVED', 'SETTLED'].includes(String(c.status || '').toUpperCase()))
          .reduce((cSum: number, c: any) => cSum + Number(c.approvedAmount || 0), 0)
      );
    }, 0);
  const balancePayable =
    raw.financialSummary?.balance ?? Math.max(0, Math.round((totalCharges - paidAmount) * 100) / 100);

  const pharmacySigned = Boolean(raw.pharmacyCleared);
  const labSigned = Boolean(raw.labCleared);
  const nursingSigned = Boolean(raw.nursingCleared);
  const billingSigned = Boolean(raw.billingCleared);
  const allCleared = pharmacySigned && labSigned && nursingSigned && billingSigned;

  return {
    id: raw.admissionId || raw.id,
    isFallback: false,
    uhid: patient.uhid || 'N/A',
    admissionId: raw.admissionNumber || raw.id,
    name: `${patient.firstName || 'Inpatient'} ${patient.lastName || ''}`.trim(),
    age: calcAge(patient.dateOfBirth),
    gender: patient.gender || 'Unknown',
    ward: raw.ward?.name || 'General Ward',
    bed: raw.bed?.bedNumber ? `Bed ${raw.bed.bedNumber}` : 'Assigned Bed',
    admittedOn: formatShortDateTime(raw.admittedAt) || 'Admitted',
    dischargedOn: formatShortDateTime(raw.dischargedAt),
    attendingDoctor: deptName ? `${docName} (${deptName})` : docName,
    diagnosis: raw.initialDiagnosis || raw.admissionReason || 'Inpatient Care',
    financials: {
      totalCharges,
      advancePaid: Math.max(0, paidAmount - insuranceApproved),
      insuranceApproved,
      balancePayable,
    },
    clearances: {
      pharmacy: {
        signed: pharmacySigned,
        officer: raw.pharmacyClearedBy || undefined,
        time: formatShortDateTime(raw.pharmacyClearedAt),
        note: pharmacySigned
          ? `Cleared ${formatShortDateTime(raw.pharmacyClearedAt) || ''}`.trim()
          : 'Awaiting pharmacy stock & medication reconciliation',
      },
      laboratory: {
        signed: labSigned,
        officer: raw.labClearedBy || undefined,
        time: formatShortDateTime(raw.labClearedAt),
        note: labSigned
          ? `Cleared ${formatShortDateTime(raw.labClearedAt) || ''}`.trim()
          : 'Awaiting final lab authorization check',
      },
      nursing: {
        signed: nursingSigned,
        officer: raw.nursingClearedBy || undefined,
        time: formatShortDateTime(raw.nursingClearedAt),
        note: nursingSigned
          ? `Cleared ${formatShortDateTime(raw.nursingClearedAt) || ''}`.trim()
          : 'Awaiting ward handover & line removal sign-off',
      },
      billing: {
        signed: billingSigned,
        officer: raw.billingClearedBy || undefined,
        time: formatShortDateTime(raw.billingClearedAt),
        note: billingSigned
          ? `Settled & cleared ${formatShortDateTime(raw.billingClearedAt) || ''}`.trim()
          : balancePayable > 0
          ? `Outstanding balance ₹${balancePayable.toLocaleString('en-IN')} pending`
          : 'Ready for final cashier sign-off',
      },
    },
    dischargeApproved: allCleared,
    gatePassNo: raw.gatePassNumber || undefined,
  };
}

export default function DischargeClearanceScreen() {
  const [patients, setPatients] = useState<ClearancePatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<ClearancePatient | null>(null);
  const [slipModalVisible, setSlipModalVisible] = useState(false);

  const loadAdmissions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<any[]>('/wards/admissions');
      const rawAdmissions = Array.isArray(res?.data) ? res.data : [];

      if (rawAdmissions.length === 0) {
        setPatients(FALLBACK_CLEARANCE_PATIENTS);
        setUsingFallback(true);
        return;
      }

      const settled = await Promise.allSettled(
        rawAdmissions.map((adm) => mobileApiClient.wards.getClearance(adm.id)),
      );

      const mapped = rawAdmissions.map((adm, idx) => {
        const result = settled[idx];
        if (result.status === 'fulfilled' && result.value?.data) {
          return mapClearanceRecord(result.value.data);
        }
        return mapClearanceRecord(adm);
      });

      setPatients(mapped);
      setUsingFallback(false);
    } catch {
      setPatients((prev) => (prev.length > 0 ? prev : FALLBACK_CLEARANCE_PATIENTS));
      setUsingFallback(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmissions();
  }, [loadAdmissions]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadAdmissions();
  };

  // Toggle specific clearance sign-off
  const toggleClearance = async (patientId: string, dept: DeptKey) => {
    const target = patients.find((p) => p.id === patientId);
    if (!target) return;

    const current = target.clearances[dept];
    const nextSigned = !current.signed;

    if (target.isFallback) {
      setPatients((prev) =>
        prev.map((pat) => {
          if (pat.id !== patientId) return pat;
          const updatedDept: ClearanceDeptState = {
            ...pat.clearances[dept],
            signed: nextSigned,
            officer: nextSigned ? 'Cashier / Desk Officer' : undefined,
            time: nextSigned ? 'Just now' : undefined,
            note: nextSigned ? 'Digitally authorized at station (demo)' : 'Sign-off revoked',
          };
          const newClearances = { ...pat.clearances, [dept]: updatedDept };
          const allSigned =
            newClearances.pharmacy.signed &&
            newClearances.laboratory.signed &&
            newClearances.nursing.signed &&
            newClearances.billing.signed;
          const updatedPatient: ClearancePatient = {
            ...pat,
            clearances: newClearances,
            dischargeApproved: allSigned,
            gatePassNo:
              allSigned && !pat.gatePassNo
                ? `GP-2026-${Math.floor(1000 + Math.random() * 9000)}`
                : pat.gatePassNo,
          };
          if (selectedPatient?.id === patientId) {
            setSelectedPatient(updatedPatient);
          }
          return updatedPatient;
        }),
      );
      return;
    }

    const key = `${patientId}:${dept}`;
    setSavingKey(key);
    try {
      const res = await mobileApiClient.wards.updateClearance(patientId, {
        department: DEPT_TO_API[dept],
        cleared: nextSigned,
      });

      if (res?.data) {
        const updatedPatient = mapClearanceRecord(res.data);
        setPatients((prev) => prev.map((p) => (p.id === patientId ? updatedPatient : p)));
        if (selectedPatient?.id === patientId) {
          setSelectedPatient(updatedPatient);
        }
        if (updatedPatient.dischargeApproved && updatedPatient.gatePassNo && nextSigned) {
          Alert.alert(
            '4-Way Clearance Complete',
            `Gate Pass ${updatedPatient.gatePassNo} has been generated for ${updatedPatient.name}.`,
          );
        }
      }
    } catch (err: any) {
      Alert.alert(
        'Clearance Update Failed',
        err?.message || 'Unable to persist departmental clearance.',
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleIssueGatePass = async (pat: ClearancePatient) => {
    if (pat.isFallback) {
      setSelectedPatient(pat);
      setSlipModalVisible(true);
      return;
    }

    if (pat.gatePassNo) {
      setSelectedPatient(pat);
      setSlipModalVisible(true);
      return;
    }

    setSavingKey(`${pat.id}:gatepass`);
    try {
      const res = await mobileApiClient.wards.updateClearance(pat.id, {
        department: 'BILLING',
        cleared: true,
      });
      if (res?.data) {
        const updated = mapClearanceRecord(res.data);
        setPatients((prev) => prev.map((p) => (p.id === pat.id ? updated : p)));
        setSelectedPatient(updated);
        setSlipModalVisible(true);
      }
    } catch (err: any) {
      Alert.alert('Gate Pass Error', err?.message || 'Could not generate gate pass.');
    } finally {
      setSavingKey(null);
    }
  };

  const filteredPatients = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.uhid.toLowerCase().includes(q) ||
        p.admissionId.toLowerCase().includes(q) ||
        p.bed.toLowerCase().includes(q),
    );
  }, [patients, search]);

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>IPD Discharge Clearance Hub</Text>
            <Text style={styles.sub}>
              4-Way Multi-Department Sign-off & Official Gate Pass Generation
            </Text>
          </View>
          <TouchableOpacity style={styles.refreshIconBtn} onPress={onRefresh}>
            <RefreshCw size={15} color="#1565C0" />
          </TouchableOpacity>
        </View>

        <View style={[styles.syncBadge, usingFallback ? styles.syncBadgeFallback : styles.syncBadgeLive]}>
          <Text style={[styles.syncBadgeText, usingFallback ? { color: '#92400E' } : { color: '#065F46' }]}>
            {usingFallback
              ? 'Demo Fallback (0 live admissions returned)'
              : `Live PostgreSQL Sync • ${patients.length} IPD Admission(s)`}
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Search size={16} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Patient name, UHID, Admission #, or Bed..."
            value={search}
            onChangeText={setSearch}
            placeholderTextColor="#94A3B8"
          />
        </View>
      </View>

      {/* Patient Clearance Cards */}
      <ScrollView
        style={styles.listContainer}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1565C0']} />}
      >
        {loading && patients.length === 0 ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color="#1565C0" />
            <Text style={styles.loadingText}>Loading IPD Discharge Clearances...</Text>
          </View>
        ) : (
          filteredPatients.map((pat) => {
            const signedCount = [
              pat.clearances.pharmacy.signed,
              pat.clearances.laboratory.signed,
              pat.clearances.nursing.signed,
              pat.clearances.billing.signed,
            ].filter(Boolean).length;

            return (
              <View key={pat.id} style={styles.patientCard}>
                {/* Header Info */}
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>{pat.name}</Text>
                    <Text style={styles.patientMeta}>
                      {pat.uhid} • {pat.admissionId} • {pat.bed} ({pat.ward})
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      pat.dischargeApproved ? styles.statusApproved : styles.statusProgress,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        pat.dischargeApproved ? styles.textApproved : styles.textProgress,
                      ]}
                    >
                      {pat.dischargeApproved
                        ? pat.gatePassNo
                          ? `GP: ${pat.gatePassNo}`
                          : 'GATE PASS READY'
                        : `${signedCount}/4 SIGNED`}
                    </Text>
                  </View>
                </View>

                <Text style={styles.diagText}>
                  <Text style={{ fontWeight: '700' }}>Dx: </Text>
                  {pat.diagnosis}
                </Text>
                <Text style={styles.docText}>Consultant: {pat.attendingDoctor}</Text>

                {/* 4-Way Digital Clearance Checklist */}
                <View style={styles.checklistSection}>
                  <Text style={styles.checklistTitle}>4-Way Departmental Sign-off Verification</Text>

                  {(
                    [
                      {
                        key: 'pharmacy' as DeptKey,
                        label: '1. Pharmacy Clearance',
                        desc: 'Dispensed meds reconciled, unused returns processed',
                        Icon: Pill,
                      },
                      {
                        key: 'laboratory' as DeptKey,
                        label: '2. Laboratory Clearance',
                        desc: 'All diagnostic test reports authorized & finalized',
                        Icon: FlaskConical,
                      },
                      {
                        key: 'nursing' as DeptKey,
                        label: '3. Nursing Ward Handover Clearance',
                        desc: 'Catheters & lines removed, discharge vitals documented',
                        Icon: HeartPulse,
                      },
                      {
                        key: 'billing' as DeptKey,
                        label: '4. Final Billing Settlement',
                        desc: 'Advance deducted, TPA approved, balance paid in full',
                        Icon: CreditCard,
                      },
                    ] as const
                  ).map(({ key, label, desc, Icon }) => {
                    const deptState = pat.clearances[key];
                    const isSavingThis = savingKey === `${pat.id}:${key}`;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[styles.checkRow, deptState.signed && styles.checkRowSigned]}
                        onPress={() => void toggleClearance(pat.id, key)}
                        disabled={isSavingThis}
                      >
                        <View style={styles.checkLeft}>
                          <Icon size={16} color={deptState.signed ? '#1565C0' : '#64748B'} />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.checkLabel}>{label}</Text>
                            <Text style={styles.checkDesc}>{desc}</Text>
                            {(deptState.officer || deptState.note) && (
                              <Text style={styles.signNote}>
                                {deptState.officer || 'Pending'}
                                {deptState.note ? ` • ${deptState.note}` : ''}
                              </Text>
                            )}
                          </View>
                        </View>
                        {isSavingThis ? (
                          <ActivityIndicator size="small" color="#1565C0" />
                        ) : (
                          <CheckCircle2
                            size={20}
                            color={deptState.signed ? '#1565C0' : '#CBD5E1'}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Financial Calculation Bar */}
                <View style={styles.financeBox}>
                  <View style={styles.financeItem}>
                    <Text style={styles.finLabel}>Total IPD Bill</Text>
                    <Text style={styles.finVal}>₹{pat.financials.totalCharges.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.financeItem}>
                    <Text style={styles.finLabel}>Paid / Advance</Text>
                    <Text style={styles.finVal}>-₹{pat.financials.advancePaid.toLocaleString('en-IN')}</Text>
                  </View>
                  {pat.financials.insuranceApproved > 0 && (
                    <View style={styles.financeItem}>
                      <Text style={styles.finLabel}>TPA Covered</Text>
                      <Text style={styles.finVal}>
                        -₹{pat.financials.insuranceApproved.toLocaleString('en-IN')}
                      </Text>
                    </View>
                  )}
                  <View style={styles.financeItem}>
                    <Text style={styles.finLabel}>Net Balance</Text>
                    <Text
                      style={[
                        styles.finVal,
                        { color: pat.financials.balancePayable > 0 ? '#DC2626' : '#1565C0' },
                      ]}
                    >
                      ₹{pat.financials.balancePayable.toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.actionRow}>
                  {pat.dischargeApproved ? (
                    <TouchableOpacity
                      style={styles.gatePassBtn}
                      onPress={() => void handleIssueGatePass(pat)}
                      disabled={savingKey === `${pat.id}:gatepass`}
                    >
                      {savingKey === `${pat.id}:gatepass` ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <FileCheck size={16} color="#FFFFFF" />
                      )}
                      <Text style={styles.gatePassBtnText}>
                        View Official Discharge Slip & Gate Pass
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.pendingActionBtn}
                      onPress={() => {
                        Alert.alert(
                          'Clearance in Progress',
                          'Tap the departmental sign-off rows above to persist each clearance and auto-generate the Gate Pass.',
                        );
                      }}
                    >
                      <ShieldAlert size={16} color="#F59E0B" />
                      <Text style={styles.pendingActionText}>
                        Complete all 4 sign-offs to issue Gate Pass
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Official Discharge Clearance Slip Modal */}
      <Modal visible={slipModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.slipHospital}>UYIRINAI MULTISPECIALITY HOSPITALS</Text>
                <Text style={styles.slipSub}>Official Inpatient Discharge Clearance Slip & Gate Pass</Text>
              </View>
              <TouchableOpacity onPress={() => setSlipModalVisible(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }}>
              {/* Gate Pass Code Banner */}
              <View style={styles.gatePassBanner}>
                <Text style={styles.gatePassLabel}>SECURITY GATE PASS NO</Text>
                <Text style={styles.gatePassCode}>{selectedPatient?.gatePassNo || 'PENDING'}</Text>
                <Text style={styles.gatePassSub}>Valid for Patient Ward Departure</Text>
              </View>

              {/* Patient Admission Details */}
              <View style={styles.slipTable}>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Patient Name:</Text>
                  <Text style={styles.slipColVal}>{selectedPatient?.name}</Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>UHID:</Text>
                  <Text style={styles.slipColVal}>{selectedPatient?.uhid}</Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Admission ID:</Text>
                  <Text style={styles.slipColVal}>{selectedPatient?.admissionId}</Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Ward / Bed:</Text>
                  <Text style={styles.slipColVal}>
                    {selectedPatient?.ward} • {selectedPatient?.bed}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Admitted On:</Text>
                  <Text style={styles.slipColVal}>{selectedPatient?.admittedOn}</Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Discharged On:</Text>
                  <Text style={styles.slipColVal}>
                    {selectedPatient?.dischargedOn || 'Cleared for Departure'}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={styles.slipColLabel}>Attending Doctor:</Text>
                  <Text style={styles.slipColVal}>{selectedPatient?.attendingDoctor}</Text>
                </View>
              </View>

              {/* Verified Clearances Badge Matrix */}
              <Text style={styles.sectionHeading}>4-Way Clearance Verification Audit</Text>
              <View style={styles.auditGrid}>
                <View style={styles.auditItem}>
                  <CheckCircle2 size={14} color="#1565C0" />
                  <Text style={styles.auditText}>
                    Pharmacy: {selectedPatient?.clearances.pharmacy.officer || 'Cleared'}
                  </Text>
                </View>
                <View style={styles.auditItem}>
                  <CheckCircle2 size={14} color="#1565C0" />
                  <Text style={styles.auditText}>
                    Laboratory: {selectedPatient?.clearances.laboratory.officer || 'Cleared'}
                  </Text>
                </View>
                <View style={styles.auditItem}>
                  <CheckCircle2 size={14} color="#1565C0" />
                  <Text style={styles.auditText}>
                    Nursing: {selectedPatient?.clearances.nursing.officer || 'Cleared'}
                  </Text>
                </View>
                <View style={styles.auditItem}>
                  <CheckCircle2 size={14} color="#1565C0" />
                  <Text style={styles.auditText}>
                    Billing: {selectedPatient?.clearances.billing.officer || 'Cleared'}
                  </Text>
                </View>
              </View>

              {/* Settlement Summary */}
              <View style={styles.settleSummary}>
                <Text style={styles.settleTitle}>Financial Settlement Certification</Text>
                <View style={styles.settleRow}>
                  <Text style={styles.settleLabel}>Total Hospital Bill:</Text>
                  <Text style={styles.settleVal}>
                    ₹{(selectedPatient?.financials.totalCharges || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.settleRow}>
                  <Text style={styles.settleLabel}>Payments / Advance Deducted:</Text>
                  <Text style={styles.settleVal}>
                    -₹{(selectedPatient?.financials.advancePaid || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
                {(selectedPatient?.financials.insuranceApproved || 0) > 0 && (
                  <View style={styles.settleRow}>
                    <Text style={styles.settleLabel}>TPA Insurance Settled:</Text>
                    <Text style={styles.settleVal}>
                      -₹{selectedPatient?.financials.insuranceApproved.toLocaleString('en-IN')}
                    </Text>
                  </View>
                )}
                <View style={[styles.settleRow, { borderTopWidth: 1, borderColor: '#CBD5E1', paddingTop: 6 }]}>
                  <Text style={styles.settleGrandLabel}>Final Balance Dues:</Text>
                  <Text style={styles.settleGrandVal}>
                    ₹{(selectedPatient?.financials.balancePayable || 0).toLocaleString('en-IN')}{' '}
                    {(selectedPatient?.financials.balancePayable || 0) === 0 ? '(PAID IN FULL)' : '(DUE)'}
                  </Text>
                </View>
              </View>

              {/* Authorized Signatures */}
              <View style={styles.signatureRow}>
                <View style={styles.signBox}>
                  <Text style={styles.signTitle}>Hospital Medical Admin</Text>
                  <Text style={styles.signSub}>Digitally Signed</Text>
                </View>
                <View style={styles.signBox}>
                  <Text style={styles.signTitle}>Chief Cashier Desk</Text>
                  <Text style={styles.signSub}>Authorized Stamp</Text>
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.printSlipBtn}
              onPress={() => {
                Alert.alert(
                  'Discharge Slip Generated',
                  `Gate Pass ${selectedPatient?.gatePassNo} verified. Ward ${selectedPatient?.bed} ready for housekeeping turnover.`,
                );
                setSlipModalVisible(false);
              }}
            >
              <Printer size={16} color="#FFFFFF" />
              <Text style={styles.printSlipBtnText}>Print Official Discharge Gate Pass</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  refreshIconBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#183153' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  syncBadge: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  syncBadgeLive: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  syncBadgeFallback: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  syncBadgeText: { fontSize: 10, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginTop: 10,
    height: 38,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#183153' },
  listContainer: { padding: 16 },
  loadingState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  patientCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  patientName: { fontSize: 16, fontWeight: '800', color: '#183153' },
  patientMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusApproved: { backgroundColor: '#DCFCE7' },
  statusProgress: { backgroundColor: '#FEF3C7' },
  statusBadgeText: { fontSize: 10, fontWeight: '800' },
  textApproved: { color: '#183153' },
  textProgress: { color: '#F59E0B' },
  diagText: { fontSize: 12, color: '#475569', marginTop: 8 },
  docText: { fontSize: 11, color: '#64748B', marginTop: 2 },
  checklistSection: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  checklistTitle: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 8 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
  },
  checkRowSigned: {
    borderColor: '#B2DFDB',
    backgroundColor: '#DCFCE7',
  },
  checkLeft: { flexDirection: 'row', gap: 10, flex: 1, alignItems: 'center' },
  checkLabel: { fontSize: 12, fontWeight: '700', color: '#183153' },
  checkDesc: { fontSize: 10, color: '#64748B', marginTop: 1 },
  signNote: { fontSize: 10, color: '#1565C0', fontWeight: '600', marginTop: 2 },
  financeBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  financeItem: { alignItems: 'center' },
  finLabel: { fontSize: 10, color: '#64748B' },
  finVal: { fontSize: 12, fontWeight: '800', color: '#183153', marginTop: 2 },
  actionRow: { marginTop: 12 },
  gatePassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1565C0',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 8,
  },
  gatePassBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  pendingActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingVertical: 10,
    gap: 8,
  },
  pendingActionText: { color: '#F59E0B', fontSize: 11, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  slipHospital: { fontSize: 13, fontWeight: '900', color: '#183153' },
  slipSub: { fontSize: 10, color: '#64748B' },
  gatePassBanner: {
    backgroundColor: '#1565C0',
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    marginVertical: 10,
  },
  gatePassLabel: { color: '#DCFCE7', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  gatePassCode: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', marginTop: 2, fontFamily: 'monospace' },
  gatePassSub: { color: '#B2DFDB', fontSize: 11, marginTop: 2 },
  slipTable: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: 8, gap: 5, marginBottom: 12 },
  slipRow: { flexDirection: 'row', justifyContent: 'space-between' },
  slipColLabel: { fontSize: 11, color: '#64748B' },
  slipColVal: { fontSize: 11, fontWeight: '700', color: '#183153' },
  sectionHeading: { fontSize: 12, fontWeight: '800', color: '#475569', marginBottom: 6 },
  auditGrid: { backgroundColor: '#E0F2F1', padding: 10, borderRadius: 8, gap: 4, marginBottom: 12 },
  auditItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  auditText: { fontSize: 11, color: '#183153', fontWeight: '600' },
  settleSummary: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', padding: 10, borderRadius: 8, marginBottom: 12 },
  settleTitle: { fontSize: 11, fontWeight: '800', color: '#475569', marginBottom: 6 },
  settleRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  settleLabel: { fontSize: 11, color: '#64748B' },
  settleVal: { fontSize: 11, fontWeight: '700', color: '#183153' },
  settleGrandLabel: { fontSize: 12, fontWeight: '800', color: '#183153' },
  settleGrandVal: { fontSize: 12, fontWeight: '900', color: '#1565C0' },
  signatureRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 10 },
  signBox: { alignItems: 'center' },
  signTitle: { fontSize: 11, fontWeight: '700', color: '#475569' },
  signSub: { fontSize: 9, color: '#94A3B8', marginTop: 2 },
  printSlipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#183153',
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 14,
    gap: 8,
  },
  printSlipBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
