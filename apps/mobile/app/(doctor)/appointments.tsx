import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Pressable,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  Calendar,
  Clock,
  Search,
  Filter,
  CheckCircle2,
  ChevronRight,
  AlertCircle,
  Play,
  User,
  Phone,
  FileText,
  RotateCcw,
  X,
  Stethoscope,
} from 'lucide-react-native';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

type TabType = 'TODAY' | 'WAITING' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

export default function DoctorAppointmentsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: TabType }>();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>(params.tab || 'TODAY');

  useEffect(() => {
    if (params.tab) {
      setActiveTab(params.tab);
    }
  }, [params.tab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [todayQueue, setTodayQueue] = useState<any[]>([]);
  const [allAppointments, setAllAppointments] = useState<any[]>([]);

  // Selected appointment details modal
  const [selectedApt, setSelectedApt] = useState<any | null>(null);

  const fetchAppointments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const todayDay = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'short',
      }).format(new Date());

      const [queueRes, allRes] = await Promise.all([
        apiRequest<any[]>(
          `/appointments/queue?doctorId=${encodeURIComponent(user?.doctorProfileId ?? '')}`
        ),
        apiRequest<any[]>(
          `/appointments?doctorId=${encodeURIComponent(user?.doctorProfileId ?? '')}`
        ).catch(() => ({ data: [] })),
      ]);

      setTodayQueue(Array.isArray(queueRes?.data) ? queueRes.data : []);
      setAllAppointments(Array.isArray(allRes?.data) ? allRes.data : []);
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load appointments.');
      }
    } finally {
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, [user?.doctorProfileId]);

  useEffect(() => {
    void fetchAppointments(false);
  }, [fetchAppointments]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchAppointments(true);
  };

  // Filter list based on selected Tab and Search Query
  const todayDay = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
  }).format(new Date());

  const getFilteredList = () => {
    let list: any[] = [];

    switch (activeTab) {
      case 'TODAY':
        list = todayQueue;
        break;
      case 'WAITING':
        list = todayQueue.filter(
          (apt) => apt.status === 'CHECKED_IN' || apt.status === 'WAITING'
        );
        break;
      case 'UPCOMING':
        list = allAppointments.filter(
          (apt) =>
            String(apt.appointmentDate).slice(0, 10) >= todayDay &&
            apt.status !== 'COMPLETED' &&
            apt.status !== 'CANCELLED' &&
            apt.status !== 'NO_SHOW'
        );
        break;
      case 'COMPLETED':
        list = allAppointments.filter((apt) => apt.status === 'COMPLETED');
        break;
      case 'CANCELLED':
        list = allAppointments.filter(
          (apt) => apt.status === 'CANCELLED' || apt.status === 'NO_SHOW'
        );
        break;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((apt) => {
        const name = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.toLowerCase();
        const uhid = (apt.patient?.uhid || '').toLowerCase();
        const token = String(apt.tokenNumber || apt.token || '');
        return name.includes(q) || uhid.includes(q) || token.includes(q);
      });
    }

    return list;
  };

  const filteredList = getFilteredList();

  const handleStartConsultation = (apt: any) => {
    setSelectedApt(null);
    const patientName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim();
    router.push({
      pathname: '/(doctor)/consultations',
      params: {
        appointmentId: apt.id,
        patientId: apt.patientId,
        patientName,
        uhid: apt.patient?.uhid,
        reason: apt.reasonForVisit,
      },
    } as any);
  };

  const handleViewPatientHistory = (patientId: string) => {
    setSelectedApt(null);
    router.push({
      pathname: '/(doctor)/patient-history',
      params: { id: patientId },
    } as any);
  };

  return (
    <View style={styles.container}>
      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Search size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by Patient Name, UHID, Token..."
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
      </View>

      {/* Tabs Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsContainer}
      >
        <Pressable
          style={[styles.tabBtn, activeTab === 'TODAY' && styles.activeTabBtn]}
          onPress={() => setActiveTab('TODAY')}
        >
          <Text style={[styles.tabText, activeTab === 'TODAY' && styles.activeTabText]}>
            Today's OPD ({todayQueue.length})
          </Text>
        </Pressable>

        <Pressable
          style={[styles.tabBtn, activeTab === 'WAITING' && styles.activeTabBtn]}
          onPress={() => setActiveTab('WAITING')}
        >
          <Text style={[styles.tabText, activeTab === 'WAITING' && styles.activeTabText]}>
            Waiting (
            {
              todayQueue.filter((a) => a.status === 'CHECKED_IN' || a.status === 'WAITING')
                .length
            }
            )
          </Text>
        </Pressable>

        <Pressable
          style={[styles.tabBtn, activeTab === 'UPCOMING' && styles.activeTabBtn]}
          onPress={() => setActiveTab('UPCOMING')}
        >
          <Text style={[styles.tabText, activeTab === 'UPCOMING' && styles.activeTabText]}>
            Upcoming
          </Text>
        </Pressable>

        <Pressable
          style={[styles.tabBtn, activeTab === 'COMPLETED' && styles.activeTabBtn]}
          onPress={() => setActiveTab('COMPLETED')}
        >
          <Text style={[styles.tabText, activeTab === 'COMPLETED' && styles.activeTabText]}>
            Completed
          </Text>
        </Pressable>

        <Pressable
          style={[styles.tabBtn, activeTab === 'CANCELLED' && styles.activeTabBtn]}
          onPress={() => setActiveTab('CANCELLED')}
        >
          <Text style={[styles.tabText, activeTab === 'CANCELLED' && styles.activeTabText]}>
            Cancelled / No Show
          </Text>
        </Pressable>
      </ScrollView>

      {/* Appointment List */}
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
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
            <Text style={styles.loadingText}>Loading appointment queue...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.centerBox}>
            <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable style={styles.retryBtn} onPress={() => void fetchAppointments()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredList.length === 0 ? (
          <View style={styles.centerBox}>
            <CheckCircle2 size={40} color="#10B981" />
            <Text style={styles.emptyTitle}>No Appointments Found</Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery
                ? 'No appointments matched your search query.'
                : 'There are no appointments in this category.'}
            </Text>
          </View>
        ) : (
          filteredList.map((apt) => {
            const isWaiting = apt.status === 'CHECKED_IN' || apt.status === 'WAITING';
            const isInProgress = apt.status === 'IN_PROGRESS';
            const isCompleted = apt.status === 'COMPLETED';
            const isCancelled = apt.status === 'CANCELLED' || apt.status === 'NO_SHOW';
            const tokenNum = apt.tokenNumber ?? apt.token ?? apt.slotNumber ?? '1';
            const patientName = `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim() || 'Patient';

            return (
              <Pressable
                key={apt.id}
                style={styles.aptCard}
                onPress={() => setSelectedApt(apt)}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.tokenBadge}>
                    <Text style={styles.tokenPrefix}>TOKEN</Text>
                    <Text style={styles.tokenDigit}>#{tokenNum}</Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardPatientName} numberOfLines={1}>
                      {patientName}
                    </Text>
                    <Text style={styles.cardPatientMeta}>
                      UHID: {apt.patient?.uhid} · {apt.patient?.gender || 'N/A'} · Age: {apt.patient?.age || 'Adult'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      isWaiting
                        ? styles.pillWaiting
                        : isInProgress
                        ? styles.pillProgress
                        : isCompleted
                        ? styles.pillCompleted
                        : isCancelled
                        ? styles.pillCancelled
                        : styles.pillScheduled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        isWaiting
                          ? { color: '#B45309' }
                          : isInProgress
                          ? { color: '#4338CA' }
                          : isCompleted
                          ? { color: '#047857' }
                          : isCancelled
                          ? { color: '#B91C1C' }
                          : { color: '#475569' },
                      ]}
                    >
                      {apt.status?.replace('_', ' ')}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.metaRow}>
                    <Clock size={13} color="#64748B" />
                    <Text style={styles.metaTime}>
                      {apt.appointmentDate?.slice(0, 10)} at {apt.appointmentTime || '10:00 AM'}
                    </Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={styles.metaType}>{apt.type || 'Regular Consultation'}</Text>
                  </View>

                  {apt.reasonForVisit ? (
                    <Text style={styles.complaintText} numberOfLines={2}>
                      Chief Complaint: {apt.reasonForVisit}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.cardFooter}>
                  <Pressable
                    style={styles.historyBtn}
                    onPress={() => handleViewPatientHistory(apt.patientId)}
                  >
                    <FileText size={13} color={UyirinaiTheme.colors.primary} />
                    <Text style={styles.historyBtnText}>Medical History</Text>
                  </Pressable>

                  {!isCancelled && (
                    <Pressable
                      style={styles.startConsultBtn}
                      onPress={() => handleStartConsultation(apt)}
                    >
                      <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
                      <Text style={styles.startConsultBtnText}>
                        {isInProgress ? 'Resume Consultation' : isCompleted ? 'View Summary' : 'Start Consultation'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Appointment Detail Modal */}
      {selectedApt && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setSelectedApt(null)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Appointment Details</Text>
                  <Text style={styles.modalSubtitle}>Token #{selectedApt.tokenNumber ?? selectedApt.token ?? '1'}</Text>
                </View>
                <Pressable onPress={() => setSelectedApt(null)} style={styles.modalClose}>
                  <X size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 380 }}>
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>PATIENT INFORMATION</Text>
                  <Text style={styles.modalFieldVal}>
                    {selectedApt.patient?.firstName} {selectedApt.patient?.lastName}
                  </Text>
                  <Text style={styles.modalFieldSub}>UHID: {selectedApt.patient?.uhid}</Text>
                  <Text style={styles.modalFieldSub}>Gender: {selectedApt.patient?.gender} · Blood Group: {selectedApt.patient?.bloodGroup || 'N/A'}</Text>
                  <Text style={styles.modalFieldSub}>Phone: {selectedApt.patient?.phone || 'Not recorded'}</Text>
                </View>

                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>APPOINTMENT SCHEDULE</Text>
                  <Text style={styles.modalFieldVal}>
                    {selectedApt.appointmentDate?.slice(0, 10)} ({selectedApt.appointmentTime || '10:00 AM'})
                  </Text>
                  <Text style={styles.modalFieldSub}>Department: {selectedApt.department?.name || 'General'}</Text>
                  <Text style={styles.modalFieldSub}>Status: {selectedApt.status}</Text>
                </View>

                {selectedApt.reasonForVisit ? (
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionLabel}>REASON FOR VISIT / CHIEF COMPLAINT</Text>
                    <Text style={styles.modalFieldVal}>{selectedApt.reasonForVisit}</Text>
                  </View>
                ) : null}
              </ScrollView>

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.modalHistoryAction}
                  onPress={() => handleViewPatientHistory(selectedApt.patientId)}
                >
                  <Text style={styles.modalHistoryText}>Full EHR History</Text>
                </Pressable>
                <Pressable
                  style={styles.modalConsultAction}
                  onPress={() => handleStartConsultation(selectedApt)}
                >
                  <Text style={styles.modalConsultText}>
                    {selectedApt.status === 'COMPLETED' ? 'View Notes' : 'Open Consultation'}
                  </Text>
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
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  searchSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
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
  tabsContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  activeTabBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  aptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tokenBadge: {
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  tokenPrefix: {
    fontSize: 8,
    fontWeight: '800',
    color: '#4F46E5',
    letterSpacing: 0.5,
  },
  tokenDigit: {
    fontSize: 15,
    fontWeight: '900',
    color: '#4F46E5',
  },
  cardPatientName: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  cardPatientMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pillWaiting: { backgroundColor: '#FEF3C7' },
  pillProgress: { backgroundColor: '#EEF2FF' },
  pillCompleted: { backgroundColor: '#DCFCE7' },
  pillCancelled: { backgroundColor: '#FEE2E2' },
  pillScheduled: { backgroundColor: '#F1F5F9' },
  statusPillText: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  cardBody: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 8,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaTime: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  metaDot: {
    color: '#94A3B8',
  },
  metaType: {
    fontSize: 11.5,
    fontWeight: '600',
    color: UyirinaiTheme.colors.primary,
  },
  complaintText: {
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '500',
    backgroundColor: '#F8FAFC',
    padding: 6,
    borderRadius: 6,
    marginTop: 4,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
  },
  historyBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  startConsultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  startConsultBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Center Boxes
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

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 12,
    color: UyirinaiTheme.colors.primary,
    fontWeight: '700',
  },
  modalClose: {
    padding: 4,
  },
  modalSection: {
    marginBottom: 12,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
  },
  modalSectionLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  modalFieldVal: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalFieldSub: {
    fontSize: 11.5,
    color: '#475569',
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  modalHistoryAction: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
  },
  modalHistoryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  modalConsultAction: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
  },
  modalConsultText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
