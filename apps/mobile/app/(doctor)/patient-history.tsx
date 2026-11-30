import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Download, FlaskConical, History, Plus, Scan } from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';
import { exportDirectoryFile } from '../../services/downloadHelper';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { getLabStatusMeta } from './investigations';

type LabResultRow = {
  id?: string;
  measuredValue: string;
  unit: string;
  referenceRange?: string;
  isAbnormal: boolean;
  isCritical?: boolean;
  remarks?: string | null;
  technicianNotes?: string | null;
  parameter: { id?: string; parameterName: string; unit?: string; normalRangeStr?: string | null };
};

type ReleasedLabOrder = {
  id: string;
  orderNumber: string;
  status?: string;
  workflowStatus?: string;
  priority?: string;
  createdAt?: string;
  reportReleasedAt: string | null;
  clinicalNotes?: string | null;
  releasedBy?: { firstName: string; lastName: string } | null;
  orderItems?: { labTest: { id: string; testCode: string; name: string; category: string } }[];
  results: LabResultRow[];
};

type PendingLabOrder = {
  id: string;
  orderNumber: string;
  status: string;
  priority: string;
  createdAt: string;
  clinicalNotes?: string | null;
  orderItems?: { labTest: { id: string; testCode: string; name: string; category: string } }[];
};

type HistoryData = {
  patient: {
    firstName: string;
    lastName: string;
    uhid: string;
    gender: string;
    dateOfBirth: string;
    bloodGroup: string | null;
    allergies: string[];
    medicalHistoryNotes: string | null;
  };
  consultations: { id: string; createdAt: string; chiefComplaint: string; diagnosisNotes: string; treatmentPlan: string }[];
  prescriptions: {
    id: string;
    prescriptionNumber: string;
    createdAt: string;
    dispensingStatus: string;
    notes: string | null;
    items: {
      medicine: { brandName: string; strength: string };
      dosage: string;
      route: string;
      frequency: string;
      durationDays: number;
      instructions: string;
    }[];
  }[];
  labs: ReleasedLabOrder[];
  pendingLabs?: PendingLabOrder[];
  radiology: { id: string; reportReleasedAt?: string; test: { name: string }; findings: string | null; impression: string | null }[];
  vitals: {
    id: string;
    createdAt: string;
    systolicBp: number | null;
    diastolicBp: number | null;
    pulseRate: number | null;
    oxygenSaturation: number | null;
  }[];
  admissions: {
    id: string;
    admissionNumber: string;
    admittedAt: string;
    dischargedAt: string | null;
    dischargeSummary: string | null;
    status: string;
    ward: { name: string };
    bed: { bedNumber: string };
  }[];
  followUps: { id: string; appointmentDate: string; appointmentTime: string; status: string; reasonForVisit: string }[];
};

function HistorySection({
  title,
  rows,
}: {
  title: string;
  rows: { id: string; label: string; details: (string | null)[]; exportPdf?: () => void }[];
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{title}</Text>
      {rows.length === 0 && <Text style={styles.detail}>No records available in your scope.</Text>}
      {rows.map((row) => (
        <View key={row.id} style={styles.card}>
          <Text style={styles.label}>{row.label}</Text>
          {row.details.filter(Boolean).map((value, index) => (
            <Text key={index} style={styles.detail}>
              {value}
            </Text>
          ))}
          {row.exportPdf && (
            <Pressable accessibilityRole="button" style={styles.exportButton} onPress={row.exportPdf}>
              <Text style={styles.exportText}>Export prescription PDF</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const date = (value?: string | null) => (value ? String(value).slice(0, 10) : '—');

export default function DoctorPatientHistory() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { data: workspace } = useDoctorWorkspace();
  const [exportError, setExportError] = React.useState('');

  const history = useQuery({
    queryKey: ['doctor-patient-history', user?.id, user?.hospitalId, user?.branchId, id],
    enabled: !!id && user?.permissions.includes('PATIENTS:VIEW') === true,
    queryFn: async () => {
      const response = await apiRequest<HistoryData>(`/doctors/me/patients/${encodeURIComponent(id ?? '')}/history`);
      return response.data;
    },
  });

  const record: HistoryData | undefined = history.data;

  const exportPrescription = (row: HistoryData['prescriptions'][number]) => {
    if (!record || !workspace) return;
    setExportError('');
    const preview = typeof document !== 'undefined' ? window.open('', '_blank') : undefined;
    const doctor = workspace.profile;
    const summary = `${row.prescriptionNumber} · ${date(row.createdAt)} · ${record.patient.firstName} ${record.patient.lastName} (${record.patient.uhid}) · Dr. ${doctor.firstName} ${doctor.lastName} (${doctor.licenseNumber})`;
    void exportDirectoryFile(
      'pdf',
      row.prescriptionNumber,
      summary,
      ['Medicine', 'Strength', 'Dose', 'Route', 'Frequency', 'Days', 'Instructions', 'Prescription notes'],
      row.items.map((item) => [
        item.medicine.brandName,
        item.medicine.strength,
        item.dosage,
        item.route,
        item.frequency,
        item.durationDays,
        item.instructions,
        row.notes,
      ]),
      preview ?? undefined,
    ).catch((error: Error) => {
      preview?.close();
      setExportError(error.message);
    });
  };

  const exportLabReportPdf = (rep: ReleasedLabOrder) => {
    if (!record) return;
    setExportError('');
    const preview = typeof document !== 'undefined' ? window.open('', '_blank') : undefined;
    const panelName = (rep.orderItems || []).map((i) => i.labTest?.name).filter(Boolean).join(', ') || 'Laboratory Report';
    const verifier = rep.releasedBy ? `${rep.releasedBy.firstName} ${rep.releasedBy.lastName}` : 'Authorized Laboratory Pathologist';
    const summary = `${rep.orderNumber} · ${panelName} · ${record.patient.firstName} ${record.patient.lastName} (${record.patient.uhid}) · Published ${date(rep.reportReleasedAt)} · Verified by ${verifier}`;
    void exportDirectoryFile(
      'pdf',
      rep.orderNumber,
      summary,
      ['Test Parameter', 'Value', 'Unit', 'Reference Range', 'Flag'],
      rep.results.map((r) => [
        r.parameter.parameterName,
        r.measuredValue,
        r.unit || r.parameter.unit || '',
        r.referenceRange || r.parameter.normalRangeStr || '—',
        r.isCritical ? 'CRITICAL PANIC' : r.isAbnormal ? 'ABNORMAL' : 'Normal',
      ]),
      preview ?? undefined,
    ).catch((error: Error) => {
      preview?.close();
      setExportError(error.message);
    });
  };

  const findPreviousParameterResult = (currentOrder: ReleasedLabOrder, item: LabResultRow) => {
    if (!record?.labs?.length) return null;
    const currentTs = new Date(currentOrder.reportReleasedAt || currentOrder.createdAt || 0).getTime();
    const olderOrders = record.labs
      .filter(
        (o) =>
          o.id !== currentOrder.id &&
          new Date(o.reportReleasedAt || o.createdAt || 0).getTime() < currentTs,
      )
      .sort(
        (a, b) =>
          new Date(b.reportReleasedAt || b.createdAt || 0).getTime() -
          new Date(a.reportReleasedAt || a.createdAt || 0).getTime(),
      );

    for (const prev of olderOrders) {
      const match = prev.results.find(
        (r) =>
          (item.parameter.id && r.parameter.id === item.parameter.id) ||
          r.parameter.parameterName === item.parameter.parameterName,
      );
      if (match) {
        return {
          measuredValue: match.measuredValue,
          unit: match.unit || match.parameter.unit || '',
          date: date(prev.reportReleasedAt || prev.createdAt),
        };
      }
    }
    return null;
  };

  const navigateToOrderInvestigations = () => {
    if (!id || !record) return;
    router.push({
      pathname: '/(doctor)/investigations',
      params: {
        patientId: id,
        patientName: `${record.patient.firstName} ${record.patient.lastName}`.trim(),
        uhid: record.patient.uhid,
        mode: 'NEW_ORDER',
      },
    } as any);
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {history.isLoading && <ActivityIndicator accessibilityLabel="Loading patient history" color={UyirinaiTheme.colors.primary} />}
      {!!exportError && <Text accessibilityRole="alert" style={styles.errorText}>{exportError}</Text>}
      {history.isError && (
        <Pressable accessibilityRole="button" onPress={() => void history.refetch()}>
          <Text accessibilityRole="alert" style={styles.errorText}>
            {history.error.message} Tap to retry.
          </Text>
        </Pressable>
      )}
      {!history.isLoading && !history.isError && !record && <Text style={styles.detail}>No patient history available.</Text>}

      {record && (
        <>
          <View style={styles.card}>
            <Text style={styles.heading}>
              {record.patient.firstName} {record.patient.lastName}
            </Text>
            <Text style={styles.detail}>
              {record.patient.uhid} · {record.patient.gender} · {date(record.patient.dateOfBirth)}
            </Text>
            <Text style={styles.detail}>Blood group {record.patient.bloodGroup ?? 'on file unavailable'}</Text>
            <Text style={styles.detail}>Allergies: {record.patient.allergies.join(', ') || 'None recorded'}</Text>
            <Text style={styles.detail}>{record.patient.medicalHistoryNotes ?? 'No medical history note on file.'}</Text>

            <View style={styles.quickActionRow}>
              <Pressable style={styles.orderLabBtn} onPress={navigateToOrderInvestigations}>
                <FlaskConical size={14} color="#FFFFFF" />
                <Text style={styles.orderLabBtnText}>Order Lab Tests / Scans</Text>
              </Pressable>
            </View>
          </View>

          {user?.permissions.includes('CONSULTATIONS:VIEW') && (
            <HistorySection
              title="Consultations"
              rows={record.consultations.map((row) => ({
                id: row.id,
                label: date(row.createdAt),
                details: [row.chiefComplaint, row.diagnosisNotes, row.treatmentPlan],
              }))}
            />
          )}

          {user?.permissions.includes('PRESCRIPTIONS:VIEW') && (
            <HistorySection
              title="Prescribed medicines"
              rows={record.prescriptions.map((row) => ({
                id: row.id,
                label: row.prescriptionNumber + ' · ' + row.dispensingStatus,
                exportPdf: workspace ? () => exportPrescription(row) : undefined,
                details: row.items.map(
                  (item) =>
                    `${item.medicine.brandName} ${item.medicine.strength} · ${item.dosage} · ${item.route} · ${item.frequency} · ${item.durationDays} days`,
                ),
              }))}
            />
          )}

          {/* Dedicated Lab Reports Section */}
          {(user?.permissions.includes('LAB_RESULTS:VIEW') || user?.permissions.includes('LAB_ORDERS:VIEW')) && (
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.heading}>Lab Reports</Text>
                {user?.permissions.includes('LAB_ORDERS:CREATE') && (
                  <Pressable style={styles.inlineAddBtn} onPress={navigateToOrderInvestigations}>
                    <Plus size={13} color={UyirinaiTheme.colors.primary} />
                    <Text style={styles.inlineAddBtnText}>Prescribe Lab Test</Text>
                  </Pressable>
                )}
              </View>

              {/* Pending Lab Tests */}
              {record.pendingLabs && record.pendingLabs.length > 0 && (
                <View style={{ gap: 8 }}>
                  {record.pendingLabs.map((ord) => {
                    const meta = getLabStatusMeta(ord.status);
                    const testNames = (ord.orderItems || []).map((i) => i.labTest?.name).filter(Boolean).join(', ');
                    return (
                      <View key={ord.id} style={styles.pendingLabCard}>
                        <View style={styles.labTopRow}>
                          <Text style={styles.label}>
                            {ord.orderNumber} · {testNames || 'Laboratory Test Order'}
                          </Text>
                          <View style={[styles.badgePill, { backgroundColor: meta.bg }]}>
                            <Text style={[styles.badgeText, { color: meta.text }]}>{meta.label}</Text>
                          </View>
                        </View>
                        <Text style={styles.detail}>
                          Ordered: {date(ord.createdAt)} · Priority: {ord.priority}
                          {ord.clinicalNotes ? ` · ${ord.clinicalNotes}` : ''}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Finalized Reports */}
              {record.labs.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.detail}>No finalized laboratory reports released yet.</Text>
                </View>
              ) : (
                record.labs.map((rep) => {
                  const statusMeta = getLabStatusMeta(rep.workflowStatus || rep.status || 'PUBLISHED');
                  const testNames = (rep.orderItems || []).map((i) => i.labTest?.name).filter(Boolean).join(', ');
                  return (
                    <View key={rep.id} style={styles.card}>
                      <View style={styles.labTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>
                            {rep.orderNumber} · {testNames || 'Laboratory Report'}
                          </Text>
                          <Text style={styles.subMetaText}>
                            Published: {date(rep.reportReleasedAt)}
                            {rep.releasedBy
                              ? ` · Verified by ${rep.releasedBy.firstName} ${rep.releasedBy.lastName}`
                              : ''}
                          </Text>
                        </View>
                        <View style={[styles.badgePill, { backgroundColor: statusMeta.bg }]}>
                          <Text style={[styles.badgeText, { color: statusMeta.text }]}>{statusMeta.label}</Text>
                        </View>
                      </View>

                      <View style={styles.resultsListBox}>
                        {rep.results.map((item, index) => {
                          const prev = findPreviousParameterResult(rep, item);
                          const unit = item.unit || item.parameter.unit || '';
                          const refRange = item.referenceRange || item.parameter.normalRangeStr || '—';
                          return (
                            <View key={item.id || index} style={styles.paramRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.paramName}>{item.parameter.parameterName}</Text>
                                <Text style={styles.subMetaText}>Ref: {refRange} {unit}</Text>
                                {prev && (
                                  <View style={styles.prevRow}>
                                    <History size={11} color="#64748B" />
                                    <Text style={styles.subMetaText}>
                                      Previous ({prev.date}): {prev.measuredValue} {prev.unit}
                                    </Text>
                                  </View>
                                )}
                              </View>
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text
                                  style={[
                                    styles.paramVal,
                                    item.isCritical
                                      ? styles.criticalVal
                                      : item.isAbnormal
                                      ? styles.abnormalVal
                                      : null,
                                  ]}
                                >
                                  {item.measuredValue} {unit}
                                </Text>
                                {(item.isCritical || item.isAbnormal) && (
                                  <Text style={item.isCritical ? styles.criticalVal : styles.abnormalVal}>
                                    {item.isCritical ? 'CRITICAL' : 'ABNORMAL'}
                                  </Text>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        style={styles.pdfBtn}
                        onPress={() => exportLabReportPdf(rep)}
                      >
                        <Download size={14} color="#FFFFFF" />
                        <Text style={styles.pdfBtnText}>Download Lab Report PDF</Text>
                      </Pressable>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {user?.permissions.includes('RADIOLOGY_REPORTS:VIEW') && (
            <HistorySection
              title="Released imaging reports"
              rows={record.radiology.map((row) => ({
                id: row.id,
                label: row.test.name + (row.reportReleasedAt ? ` · ${date(row.reportReleasedAt)}` : ''),
                details: [row.findings, row.impression],
              }))}
            />
          )}

          {user?.permissions.includes('VITALS:VIEW') && (
            <HistorySection
              title="Vitals"
              rows={record.vitals.map((row) => ({
                id: row.id,
                label: date(row.createdAt),
                details: [
                  row.systolicBp != null && row.diastolicBp != null ? `BP ${row.systolicBp}/${row.diastolicBp}` : null,
                  row.pulseRate != null ? `Pulse ${row.pulseRate}` : null,
                  row.oxygenSaturation != null ? `SpO₂ ${row.oxygenSaturation}%` : null,
                ],
              }))}
            />
          )}

          {user?.permissions.includes('ADMISSIONS:VIEW') && (
            <HistorySection
              title="Admissions and discharges"
              rows={record.admissions.map((row) => ({
                id: row.id,
                label: row.admissionNumber + ' · ' + row.status,
                details: [
                  `${row.ward.name} · Bed ${row.bed.bedNumber}`,
                  `Admitted ${date(row.admittedAt)}`,
                  row.dischargedAt ? `Discharged ${date(row.dischargedAt)}` : null,
                  row.dischargeSummary,
                ],
              }))}
            />
          )}

          {user?.permissions.includes('APPOINTMENTS:VIEW') && (
            <HistorySection
              title="Follow-up appointments"
              rows={record.followUps.map((row) => ({
                id: row.id,
                label: `${date(row.appointmentDate)} · ${row.appointmentTime} · ${row.status}`,
                details: [row.reasonForVisit],
              }))}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#F8FAFC', padding: 16, gap: 14, flexGrow: 1 },
  section: { gap: 8 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { color: UyirinaiTheme.colors.primary, fontSize: 16, fontWeight: '800' },
  label: { color: '#183153', fontWeight: '700', fontSize: 13.5 },
  detail: { color: '#475569', fontSize: 12.5 },
  subMetaText: { color: '#64748B', fontSize: 11 },
  errorText: { color: '#DC2626', fontSize: 13, fontWeight: '700' },
  card: {
    padding: 14,
    gap: 6,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  pendingLabCard: {
    padding: 12,
    gap: 4,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  quickActionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  orderLabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  orderLabBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  inlineAddBtnText: { color: UyirinaiTheme.colors.primary, fontSize: 11.5, fontWeight: '700' },
  labTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  badgePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 10.5, fontWeight: '800' },
  resultsListBox: { backgroundColor: '#F8FAFC', borderRadius: 8, padding: 10, gap: 6, marginTop: 4 },
  paramRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 5,
    gap: 8,
  },
  paramName: { fontSize: 12.5, fontWeight: '700', color: '#183153' },
  paramVal: { fontSize: 13, fontWeight: '800', color: '#183153' },
  abnormalVal: { fontSize: 11, fontWeight: '800', color: '#D97706' },
  criticalVal: { fontSize: 11, fontWeight: '900', color: '#DC2626' },
  prevRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  pdfBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  exportButton: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 },
  exportText: { color: UyirinaiTheme.colors.primary, fontWeight: '700' },
});
