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
  Switch,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  FlaskConical,
  Scan,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  User,
  X,
  Search,
  FileText,
  ChevronRight,
  ShieldAlert,
  Send,
  Eye,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

type ViewMode = 'ORDERS' | 'REPORTS' | 'NEW_ORDER';

export default function DoctorInvestigationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    patientId?: string;
    patientName?: string;
    uhid?: string;
  }>();

  const [viewMode, setViewMode] = useState<ViewMode>('ORDERS');
  const [patientId, setPatientId] = useState(params.patientId || '');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [patientUHID, setPatientUHID] = useState(params.uhid || '');

  // Patient Picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [patientList, setPatientList] = useState<any[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);

  // Catalogues
  const [labTests, setLabTests] = useState<any[]>([]);
  const [radTests, setRadTests] = useState<any[]>([]);
  const [loadingCatalogue, setLoadingCatalogue] = useState(false);

  // New Order State
  const [orderType, setOrderType] = useState<'LAB' | 'RADIOLOGY'>('LAB');
  const [selectedLabTestId, setSelectedLabTestId] = useState('');
  const [selectedRadTestId, setSelectedRadTestId] = useState('');
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT'>('ROUTINE');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [contrastRequired, setContrastRequired] = useState(false);
  const [bodyPart, setBodyPart] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Existing Orders & Reports
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [radOrders, setRadOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Report Detail Modal
  const [activeReport, setActiveReport] = useState<any | null>(null);

  // Fetch Catalogues
  const fetchCatalogues = useCallback(async () => {
    setLoadingCatalogue(true);
    try {
      const [labs, rads] = await Promise.all([
        apiRequest<any[]>('/laboratory/tests').catch(() => ({ data: [] })),
        apiRequest<any[]>('/radiology/tests').catch(() => ({ data: [] })),
      ]);
      setLabTests(Array.isArray(labs?.data) ? labs.data : []);
      setRadTests(Array.isArray(rads?.data) ? rads.data : []);
      if (labs?.data?.[0]) setSelectedLabTestId(labs.data[0].id);
      if (rads?.data?.[0]) setSelectedRadTestId(rads.data[0].id);
    } catch {
      // fallback
    } finally {
      setLoadingCatalogue(false);
    }
  }, []);

  // Fetch Existing Orders / Reports
  const fetchOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const [labWorklist, radWorklist] = await Promise.all([
        apiRequest<any[]>('/laboratory/worklist').catch(() => ({ data: [] })),
        apiRequest<any[]>('/radiology/worklist').catch(() => ({ data: [] })),
      ]);
      setLabOrders(Array.isArray(labWorklist?.data) ? labWorklist.data : []);
      setRadOrders(Array.isArray(radWorklist?.data) ? radWorklist.data : []);
    } catch {
      setLabOrders([]);
      setRadOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalogues();
    void fetchOrders();
  }, [fetchCatalogues, fetchOrders]);

  const handlePatientSelect = (p: any) => {
    setPatientId(p.id);
    setPatientName(`${p.firstName} ${p.lastName}`);
    setPatientUHID(p.uhid);
    setPickerOpen(false);
  };

  const handleCreateOrder = async () => {
    if (!patientId) {
      Alert.alert('Required', 'Please select a patient for the investigation order.');
      return;
    }

    setSubmitting(true);
    try {
      if (orderType === 'LAB') {
        if (!selectedLabTestId) {
          Alert.alert('Required', 'Please choose a laboratory test.');
          return;
        }
        await apiRequest('/laboratory/orders', {
          method: 'POST',
          body: {
            patientId,
            items: [
              {
                testId: selectedLabTestId,
                priority,
                clinicalIndication: clinicalIndication.trim() || undefined,
              },
            ],
            notes: orderNotes.trim() || undefined,
          },
        });
        Alert.alert('Lab Order Placed', 'Laboratory sample collection scheduled.');
      } else {
        if (!selectedRadTestId) {
          Alert.alert('Required', 'Please choose a radiology test.');
          return;
        }
        await apiRequest('/radiology/orders', {
          method: 'POST',
          body: {
            patientId,
            testId: selectedRadTestId,
            priority,
            clinicalIndication: clinicalIndication.trim() || undefined,
            bodyPart: bodyPart.trim() || undefined,
            contrastRequired,
          },
        });
        Alert.alert('Radiology Order Placed', 'Imaging study queued in radiology department.');
      }

      setClinicalIndication('');
      setOrderNotes('');
      setBodyPart('');
      setViewMode('ORDERS');
      void fetchOrders();
    } catch (err) {
      Alert.alert('Order Failed', err instanceof Error ? err.message : 'Could not submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Patient Header Banner */}
      <View style={styles.patientBanner}>
        <View style={styles.patientIconWrap}>
          <User size={20} color={UyirinaiTheme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.patientNameText}>{patientName || 'Select Patient for Orders'}</Text>
          <Text style={styles.patientMetaText}>
            {patientUHID ? `UHID: ${patientUHID}` : 'Select a patient to submit diagnostic orders'}
          </Text>
        </View>
        <Pressable
          style={styles.changeBtn}
          onPress={async () => {
            setSearchingPatients(true);
            setPickerOpen(true);
            try {
              const res = await apiRequest<any[]>('/patients');
              setPatientList(Array.isArray(res?.data) ? res.data : []);
            } finally {
              setSearchingPatients(false);
            }
          }}
        >
          <Text style={styles.changeBtnText}>{patientId ? 'Change' : 'Select'}</Text>
        </Pressable>
      </View>

      {/* View Mode Switcher */}
      <View style={styles.modeTabsRow}>
        <Pressable
          style={[styles.modeTab, viewMode === 'ORDERS' && styles.activeModeTab]}
          onPress={() => setViewMode('ORDERS')}
        >
          <Text style={[styles.modeTabText, viewMode === 'ORDERS' && styles.activeModeTabText]}>
            Active Orders ({labOrders.length + radOrders.length})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeTab, viewMode === 'REPORTS' && styles.activeModeTab]}
          onPress={() => setViewMode('REPORTS')}
        >
          <Text style={[styles.modeTabText, viewMode === 'REPORTS' && styles.activeModeTabText]}>
            Released Reports
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeTab, viewMode === 'NEW_ORDER' && styles.activeModeTab]}
          onPress={() => setViewMode('NEW_ORDER')}
        >
          <Plus size={13} color={viewMode === 'NEW_ORDER' ? '#FFFFFF' : UyirinaiTheme.colors.primary} />
          <Text style={[styles.modeTabText, viewMode === 'NEW_ORDER' && styles.activeModeTabText]}>
            New Order
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.contentArea}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* VIEW MODE 1: NEW ORDER FORM */}
        {viewMode === 'NEW_ORDER' ? (
          <View style={styles.formCard}>
            <View style={styles.orderTypeSwitch}>
              <Pressable
                style={[
                  styles.orderTypeBtn,
                  orderType === 'LAB' && styles.activeOrderTypeBtn,
                ]}
                onPress={() => setOrderType('LAB')}
              >
                <FlaskConical
                  size={16}
                  color={orderType === 'LAB' ? '#FFFFFF' : '#475569'}
                />
                <Text
                  style={[
                    styles.orderTypeText,
                    orderType === 'LAB' && styles.activeOrderTypeText,
                  ]}
                >
                  Laboratory Pathology
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.orderTypeBtn,
                  orderType === 'RADIOLOGY' && styles.activeOrderTypeBtn,
                ]}
                onPress={() => setOrderType('RADIOLOGY')}
              >
                <Scan
                  size={16}
                  color={orderType === 'RADIOLOGY' ? '#FFFFFF' : '#475569'}
                />
                <Text
                  style={[
                    styles.orderTypeText,
                    orderType === 'RADIOLOGY' && styles.activeOrderTypeText,
                  ]}
                >
                  Radiology Imaging
                </Text>
              </Pressable>
            </View>

            {/* Test Selector */}
            {orderType === 'LAB' ? (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Choose Lab Test</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.testChipRow}>
                  {labTests.map((t) => (
                    <Pressable
                      key={t.id}
                      style={[
                        styles.testChip,
                        selectedLabTestId === t.id && styles.activeTestChip,
                      ]}
                      onPress={() => setSelectedLabTestId(t.id)}
                    >
                      <Text
                        style={[
                          styles.testChipText,
                          selectedLabTestId === t.id && styles.activeTestChipText,
                        ]}
                      >
                        {t.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Choose Imaging Modality</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.testChipRow}>
                  {radTests.map((t) => (
                    <Pressable
                      key={t.id}
                      style={[
                        styles.testChip,
                        selectedRadTestId === t.id && styles.activeTestChip,
                      ]}
                      onPress={() => setSelectedRadTestId(t.id)}
                    >
                      <Text
                        style={[
                          styles.testChipText,
                          selectedRadTestId === t.id && styles.activeTestChipText,
                        ]}
                      >
                        {t.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <View style={[styles.inputGroup, { marginTop: 10 }]}>
                  <Text style={styles.inputLabel}>Anatomical Body Region</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. Chest / Lumbar Spine / Brain"
                    value={bodyPart}
                    onChangeText={setBodyPart}
                  />
                </View>

                <View style={styles.contrastRow}>
                  <Text style={styles.inputLabel}>IV Contrast Required</Text>
                  <Switch
                    value={contrastRequired}
                    onValueChange={setContrastRequired}
                    trackColor={{ false: '#E2E8F0', true: '#FDE047' }}
                    thumbColor={contrastRequired ? '#CA8A04' : '#94A3B8'}
                  />
                </View>
              </View>
            )}

            {/* Priority Selector */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Priority Level</Text>
              <View style={styles.priorityRow}>
                {(['ROUTINE', 'URGENT', 'STAT'] as const).map((lvl) => (
                  <Pressable
                    key={lvl}
                    style={[
                      styles.priorityBtn,
                      priority === lvl &&
                        (lvl === 'STAT'
                          ? styles.statActiveBtn
                          : lvl === 'URGENT'
                          ? styles.urgentActiveBtn
                          : styles.routineActiveBtn),
                    ]}
                    onPress={() => setPriority(lvl)}
                  >
                    <Text
                      style={[
                        styles.priorityText,
                        priority === lvl && styles.activePriorityText,
                      ]}
                    >
                      {lvl === 'STAT' ? '⚡ STAT (Emergency)' : lvl}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Clinical Indication */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Clinical Indication / Diagnosis</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Suspected diagnosis, symptoms, clinical question..."
                value={clinicalIndication}
                onChangeText={setClinicalIndication}
              />
            </View>

            {/* Order Notes */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Instructions for Lab / Radiologist</Text>
              <TextInput
                style={[styles.textInput, styles.multiline]}
                placeholder="Specific instructions or precautions..."
                multiline
                numberOfLines={2}
                value={orderNotes}
                onChangeText={setOrderNotes}
              />
            </View>

            <Pressable
              style={styles.submitOrderBtn}
              onPress={handleCreateOrder}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Send size={15} color="#FFFFFF" />
                  <Text style={styles.submitOrderBtnText}>Submit Investigation Order</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : viewMode === 'ORDERS' ? (
          /* VIEW MODE 2: ACTIVE ORDERS LIST */
          <View style={{ gap: 10 }}>
            {loadingOrders ? (
              <ActivityIndicator style={{ padding: 32 }} color={UyirinaiTheme.colors.primary} />
            ) : labOrders.length === 0 && radOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <CheckCircle2 size={36} color="#10B981" />
                <Text style={styles.emptyTitle}>No Active Orders</Text>
                <Text style={styles.emptySubtitle}>
                  All lab and radiology orders have been processed or released.
                </Text>
              </View>
            ) : (
              <>
                {labOrders.map((ord) => (
                  <View key={`lab-${ord.id}`} style={styles.orderCard}>
                    <View style={styles.orderCardHeader}>
                      <View style={[styles.orderTypeBadge, { backgroundColor: '#EEF2FF' }]}>
                        <FlaskConical size={12} color="#4F46E5" />
                        <Text style={[styles.orderTypeBadgeText, { color: '#4F46E5' }]}>
                          LAB
                        </Text>
                      </View>
                      <Text style={styles.orderNum}>#{ord.orderNumber || ord.id.slice(0, 8)}</Text>
                      <View
                        style={[
                          styles.priorityPill,
                          ord.priority === 'STAT' ? styles.statPill : styles.routinePill,
                        ]}
                      >
                        <Text style={styles.priorityPillText}>{ord.priority || 'ROUTINE'}</Text>
                      </View>
                    </View>

                    <Text style={styles.orderPatientName}>
                      {ord.patient?.firstName} {ord.patient?.lastName} ({ord.patient?.uhid})
                    </Text>

                    <Text style={styles.testSummary}>
                      Test: {ord.test?.name || ord.items?.[0]?.test?.name || 'Diagnostic Blood Panel'}
                    </Text>

                    <View style={styles.orderFooter}>
                      <Text style={styles.orderStatusText}>
                        Status: {ord.status?.replace('_', ' ')}
                      </Text>
                      <Text style={styles.orderTimeText}>
                        {ord.createdAt?.slice(0, 10)}
                      </Text>
                    </View>
                  </View>
                ))}

                {radOrders.map((ord) => (
                  <View key={`rad-${ord.id}`} style={styles.orderCard}>
                    <View style={styles.orderCardHeader}>
                      <View style={[styles.orderTypeBadge, { backgroundColor: '#FAF5FF' }]}>
                        <Scan size={12} color="#9333EA" />
                        <Text style={[styles.orderTypeBadgeText, { color: '#9333EA' }]}>
                          RADIOLOGY
                        </Text>
                      </View>
                      <Text style={styles.orderNum}>#{ord.orderNumber || ord.id.slice(0, 8)}</Text>
                      <View
                        style={[
                          styles.priorityPill,
                          ord.priority === 'STAT' ? styles.statPill : styles.routinePill,
                        ]}
                      >
                        <Text style={styles.priorityPillText}>{ord.priority || 'ROUTINE'}</Text>
                      </View>
                    </View>

                    <Text style={styles.orderPatientName}>
                      {ord.patient?.firstName} {ord.patient?.lastName} ({ord.patient?.uhid})
                    </Text>

                    <Text style={styles.testSummary}>
                      Scan: {ord.test?.name || 'Imaging Examination'} · {ord.bodyPart || 'Region indicated'}
                    </Text>

                    <View style={styles.orderFooter}>
                      <Text style={styles.orderStatusText}>
                        Status: {ord.status?.replace('_', ' ')}
                      </Text>
                      <Text style={styles.orderTimeText}>
                        {ord.createdAt?.slice(0, 10)}
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            )}
          </View>
        ) : (
          /* VIEW MODE 3: RELEASED REPORTS WITH CRITICAL FINDINGS */
          <View style={{ gap: 10 }}>
            {labOrders
              .filter((o) => o.reportReleasedAt || o.status === 'REPORTED' || o.results?.length > 0)
              .map((rep) => (
                <Pressable
                  key={`rep-${rep.id}`}
                  style={styles.reportCard}
                  onPress={() => setActiveReport(rep)}
                >
                  <View style={styles.reportHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reportPatientName}>
                        {rep.patient?.firstName} {rep.patient?.lastName} ({rep.patient?.uhid})
                      </Text>
                      <Text style={styles.reportTestName}>
                        {rep.test?.name || 'Laboratory Analysis Report'}
                      </Text>
                    </View>
                    <View style={styles.viewReportBtn}>
                      <Eye size={14} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.viewReportBtnText}>View</Text>
                    </View>
                  </View>

                  <View style={styles.reportResultsPreview}>
                    {rep.results?.slice(0, 2).map((res: any, idx: number) => (
                      <Text
                        key={idx}
                        style={[
                          styles.resultParamText,
                          res.isAbnormal && styles.abnormalResultText,
                        ]}
                      >
                        • {res.parameter?.parameterName || 'Parameter'}: {res.measuredValue} {res.unit}
                        {res.isAbnormal ? ' (CRITICAL / ABNORMAL)' : ''}
                      </Text>
                    ))}
                  </View>
                </Pressable>
              ))}

            {radOrders
              .filter((o) => o.reportReleasedAt || o.findings || o.impression)
              .map((rep) => (
                <Pressable
                  key={`radrep-${rep.id}`}
                  style={styles.reportCard}
                  onPress={() => setActiveReport(rep)}
                >
                  <View style={styles.reportHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reportPatientName}>
                        {rep.patient?.firstName} {rep.patient?.lastName} ({rep.patient?.uhid})
                      </Text>
                      <Text style={styles.reportTestName}>{rep.test?.name || 'Radiology Scan'}</Text>
                    </View>
                    <View style={styles.viewReportBtn}>
                      <Eye size={14} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.viewReportBtnText}>View</Text>
                    </View>
                  </View>

                  {rep.impression ? (
                    <Text style={styles.impressionText} numberOfLines={2}>
                      Impression: {rep.impression}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Patient Picker Modal */}
      <Modal visible={pickerOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Patient</Text>
              <Pressable onPress={() => setPickerOpen(false)}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {searchingPatients ? (
                <ActivityIndicator style={{ padding: 24 }} color={UyirinaiTheme.colors.primary} />
              ) : patientList.length === 0 ? (
                <Text style={{ textAlign: 'center', padding: 24, color: '#64748B' }}>
                  No patients found.
                </Text>
              ) : (
                patientList.map((p) => (
                  <Pressable
                    key={p.id}
                    style={styles.pickerRow}
                    onPress={() => handlePatientSelect(p)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerName}>{p.firstName} {p.lastName}</Text>
                      <Text style={styles.pickerMeta}>UHID: {p.uhid}</Text>
                    </View>
                    <Text style={styles.selectText}>Select →</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Report Details Viewer Modal */}
      {activeReport && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setActiveReport(null)}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalSheet, { maxHeight: '80%' }]}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Diagnostic Report</Text>
                  <Text style={styles.modalSubtitle}>
                    {activeReport.patient?.firstName} {activeReport.patient?.lastName} ({activeReport.patient?.uhid})
                  </Text>
                </View>
                <Pressable onPress={() => setActiveReport(null)}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ paddingVertical: 8 }}>
                {activeReport.findings ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>RADIOLOGICAL FINDINGS</Text>
                    <Text style={styles.reportTextVal}>{activeReport.findings}</Text>
                  </View>
                ) : null}

                {activeReport.impression ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>CLINICAL IMPRESSION</Text>
                    <Text style={styles.reportTextVal}>{activeReport.impression}</Text>
                  </View>
                ) : null}

                {activeReport.results && activeReport.results.length > 0 ? (
                  <View style={styles.reportSectionBox}>
                    <Text style={styles.reportSectionTitle}>MEASURED PARAMETERS</Text>
                    {activeReport.results.map((res: any, i: number) => (
                      <View key={i} style={styles.paramResultRow}>
                        <Text style={styles.paramName}>{res.parameter?.parameterName || 'Test'}</Text>
                        <Text
                          style={[
                            styles.paramVal,
                            res.isAbnormal && { color: '#DC2626', fontWeight: '800' },
                          ]}
                        >
                          {res.measuredValue} {res.unit}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </ScrollView>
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
  patientBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  patientIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  patientNameText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  patientMetaText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  changeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#EEF2FF',
  },
  changeBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },

  modeTabsRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  modeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  activeModeTab: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  modeTabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  activeModeTabText: {
    color: '#FFFFFF',
  },

  contentArea: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    gap: 12,
  },

  // Form
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  orderTypeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
  },
  orderTypeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  activeOrderTypeBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  orderTypeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  activeOrderTypeText: {
    color: '#FFFFFF',
  },
  inputGroup: {
    gap: 5,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  testChipRow: {
    flexDirection: 'row',
  },
  testChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeTestChip: {
    backgroundColor: '#EEF2FF',
    borderColor: UyirinaiTheme.colors.primary,
  },
  testChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  activeTestChipText: {
    color: UyirinaiTheme.colors.primary,
    fontWeight: '700',
  },
  contrastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEFCE8',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FEF08A',
    marginTop: 6,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  routineActiveBtn: {
    backgroundColor: '#EEF2FF',
    borderColor: '#4F46E5',
  },
  urgentActiveBtn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
  },
  statActiveBtn: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  priorityText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  activePriorityText: {
    color: UyirinaiTheme.colors.textPrimary,
    fontWeight: '800',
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
    minHeight: 52,
    textAlignVertical: 'top',
  },
  submitOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 4,
  },
  submitOrderBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Order Cards
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  orderCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  orderTypeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  orderNum: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    flex: 1,
  },
  priorityPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statPill: {
    backgroundColor: '#FEE2E2',
  },
  routinePill: {
    backgroundColor: '#F1F5F9',
  },
  priorityPillText: {
    fontSize: 9,
    fontWeight: '800',
  },
  orderPatientName: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  testSummary: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 6,
    marginTop: 4,
  },
  orderStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  orderTimeText: {
    fontSize: 11,
    color: '#94A3B8',
  },

  // Reports
  reportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reportPatientName: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  reportTestName: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  viewReportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  viewReportBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  reportResultsPreview: {
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 6,
    gap: 2,
  },
  resultParamText: {
    fontSize: 11.5,
    color: '#334155',
  },
  abnormalResultText: {
    color: '#DC2626',
    fontWeight: '700',
  },
  impressionText: {
    fontSize: 12,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    padding: 6,
    borderRadius: 6,
  },

  // Empty state
  emptyCard: {
    padding: 32,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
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

  // Modals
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
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  pickerName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  pickerMeta: {
    fontSize: 11,
    color: '#64748B',
  },
  selectText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  reportSectionBox: {
    marginBottom: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
  },
  reportSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  reportTextVal: {
    fontSize: 12.5,
    color: '#0F172A',
    lineHeight: 18,
  },
  paramResultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  paramName: {
    fontSize: 12,
    color: '#334155',
  },
  paramVal: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
});
