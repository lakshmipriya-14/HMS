import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DoctorLeaveItemDto } from '@multispeciality-hms/contracts';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileClock,
  MessageSquare,
  Send,
  XCircle,
} from 'lucide-react-native';
import { mobileApiClient } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';

type StatusFilter = 'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED';

const FILTER_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'REJECTED', label: 'Rejected' },
];

function computeDuration(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime()) || e < s) return null;
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
}

export default function DoctorLeavesScreen() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  const leavesQuery = useQuery({
    queryKey: ['doctor-leaves', user?.id],
    enabled: !!user?.doctorProfileId,
    queryFn: async () => {
      const res = await mobileApiClient.doctor.getLeaves();
      return res.data ?? [];
    },
  });

  useFocusEffect(
    useCallback(() => {
      void leavesQuery.refetch();
    }, [leavesQuery.refetch])
  );

  const submitLeave = useMutation({
    mutationFn: () =>
      mobileApiClient.doctor.requestLeave({
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      setStartDate('');
      setEndDate('');
      setReason('');
      setFormError('');
      setSuccessMsg('Leave request submitted for administrator review.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['doctor-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['doctor-workspace'] }),
        leavesQuery.refetch(),
      ]);
    },
    onError: (err) => {
      setSuccessMsg('');
      setFormError(err instanceof Error ? err.message : 'Unable to submit leave request.');
    },
  });

  const handleSubmit = () => {
    setFormError('');
    setSuccessMsg('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim()) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
      setFormError('Select valid start and end dates in YYYY-MM-DD format.');
      return;
    }
    if (!reason.trim()) {
      setFormError('Enter a reason for the leave request.');
      return;
    }
    submitLeave.mutate();
  };

  const duration = useMemo(() => computeDuration(startDate.trim(), endDate.trim()), [startDate, endDate]);
  const leaves: DoctorLeaveItemDto[] = leavesQuery.data ?? [];

  const summary = useMemo(() => {
    const approved = leaves.filter((l) => l.status === 'APPROVED');
    const pending = leaves.filter((l) => l.status === 'PENDING');
    const rejected = leaves.filter((l) => l.status === 'REJECTED');
    return {
      total: leaves.length,
      approved: approved.length,
      pending: pending.length,
      rejected: rejected.length,
    };
  }, [leaves]);

  const filteredLeaves = useMemo(() => {
    if (filter === 'ALL') return leaves;
    return leaves.filter((item) => item.status === filter);
  }, [leaves, filter]);

  const badgeForStatus = (status: DoctorLeaveItemDto['status']) => {
    if (status === 'APPROVED') {
      return { bg: '#DCFCE7', text: '#15803D', label: 'Approved', Icon: CheckCircle2 };
    }
    if (status === 'REJECTED') {
      return { bg: '#FEE2E2', text: '#DC2626', label: 'Rejected', Icon: XCircle };
    }
    return { bg: '#FEF3C7', text: '#B45309', label: 'Pending', Icon: Clock };
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={leavesQuery.isRefetching}
          onRefresh={() => void leavesQuery.refetch()}
          colors={[UyirinaiTheme.colors.primary]}
        />
      }
    >
      <View style={styles.wrapper}>
        {/* Merged Section 1: Submit New Leave Request */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <CalendarPlus size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.cardTitle}>Request Leave</Text>
          </View>

          {!!formError && (
            <View style={styles.errorBanner}>
              <AlertCircle size={14} color="#DC2626" />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          )}

          {!!successMsg && (
            <View style={styles.successBanner}>
              <CheckCircle2 size={14} color="#16A34A" />
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          )}

          <View style={styles.datesRow}>
            <View style={styles.dateCol}>
              <Text style={styles.label}>Start Date</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    backgroundColor: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    padding: '9px 10px',
                    fontSize: 13,
                    color: '#183153',
                  }}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  value={startDate}
                  onChangeText={setStartDate}
                />
              )}
            </View>

            <View style={styles.dateCol}>
              <Text style={styles.label}>End Date</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    backgroundColor: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    padding: '9px 10px',
                    fontSize: 13,
                    color: '#183153',
                  }}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  value={endDate}
                  onChangeText={setEndDate}
                />
              )}
            </View>
          </View>

          {duration !== null && (
            <View style={styles.durationPreview}>
              <Clock size={13} color={UyirinaiTheme.colors.secondary} />
              <Text style={styles.durationPreviewText}>
                Duration: {duration} {duration === 1 ? 'day' : 'days'}
              </Text>
            </View>
          )}

          <View style={{ gap: 4 }}>
            <Text style={styles.label}>Reason for Leave</Text>
            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
              placeholder="e.g. Medical conference, CME training, personal leave..."
              multiline
              maxLength={500}
              value={reason}
              onChangeText={setReason}
            />
          </View>

          <Pressable
            style={[styles.submitBtn, submitLeave.isPending && { opacity: 0.7 }]}
            disabled={submitLeave.isPending}
            onPress={handleSubmit}
          >
            {submitLeave.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Send size={14} color="#FFFFFF" />
                <Text style={styles.submitBtnText}>Submit Leave Request</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Merged Section 2: Complete Leave Requests & Leave History */}
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <FileClock size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.cardTitle}>Leave History & Request Statuses</Text>
          </View>

          <View style={styles.summaryRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNum}>{summary.total}</Text>
              <Text style={styles.statLbl}>Total</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: '#16A34A' }]}>{summary.approved}</Text>
              <Text style={styles.statLbl}>Approved</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: '#D97706' }]}>{summary.pending}</Text>
              <Text style={styles.statLbl}>Pending</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statNum, { color: '#DC2626' }]}>{summary.rejected}</Text>
              <Text style={styles.statLbl}>Rejected</Text>
            </View>
          </View>

          <View style={styles.filterRow}>
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setFilter(opt.key)}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {leavesQuery.isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />
              <Text style={styles.mutedText}>Loading leave history...</Text>
            </View>
          ) : leavesQuery.isError ? (
            <View style={styles.centerBox}>
              <AlertCircle size={30} color={UyirinaiTheme.colors.error} />
              <Text style={styles.errorText}>
                {leavesQuery.error instanceof Error
                  ? leavesQuery.error.message
                  : 'Unable to load leave history.'}
              </Text>
              <Pressable style={styles.retryBtn} onPress={() => void leavesQuery.refetch()}>
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : filteredLeaves.length === 0 ? (
            <View style={styles.emptyBox}>
              <Calendar size={30} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Leave Records Found</Text>
              <Text style={styles.emptySub}>
                {filter === 'ALL'
                  ? 'You have not submitted any leave requests yet.'
                  : `No ${filter.toLowerCase()} leave requests found.`}
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filteredLeaves.map((item) => {
                const badge = badgeForStatus(item.status);
                const StatusIcon = badge.Icon;
                return (
                  <View key={item.id} style={styles.leaveItemCard}>
                    <View style={styles.itemHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.dateRow}>
                          <Calendar size={13} color={UyirinaiTheme.colors.primary} />
                          <Text style={styles.dateText}>
                            {item.startDate.slice(0, 10)} to {item.endDate.slice(0, 10)}
                          </Text>
                        </View>
                        <Text style={styles.durationText}>
                          Duration: {item.durationDays} {item.durationDays === 1 ? 'day' : 'days'}
                        </Text>
                      </View>

                      <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                        <StatusIcon size={11} color={badge.text} />
                        <Text style={[styles.statusText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    <View style={styles.reasonBox}>
                      <Text style={styles.boxLabel}>Leave Reason</Text>
                      <Text style={styles.boxText}>{item.reason}</Text>
                    </View>

                    {!!item.remarks && (
                      <View
                        style={[
                          styles.remarksBox,
                          item.status === 'REJECTED'
                            ? { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }
                            : { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <MessageSquare
                            size={12}
                            color={item.status === 'REJECTED' ? '#DC2626' : '#15803D'}
                          />
                          <Text
                            style={[
                              styles.boxLabel,
                              {
                                color: item.status === 'REJECTED' ? '#991B1B' : '#166534',
                                marginBottom: 0,
                              },
                            ]}
                          >
                            {item.status === 'REJECTED'
                              ? 'Rejection Remarks'
                              : item.status === 'APPROVED'
                              ? 'Approval Remarks'
                              : 'Admin Remarks'}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.boxText,
                            { color: item.status === 'REJECTED' ? '#991B1B' : '#166534', marginTop: 3 },
                          ]}
                        >
                          {item.remarks}
                        </Text>
                        {item.reviewedAt && (
                          <Text style={styles.metaFooter}>
                            Reviewed {item.reviewedAt.slice(0, 10)}
                            {item.reviewedBy ? ` by ${item.reviewedBy}` : ''}
                          </Text>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 36 },
  wrapper: { width: '100%', maxWidth: 820, alignSelf: 'center', gap: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  datesRow: { flexDirection: 'row', gap: 10 },
  dateCol: { flex: 1, gap: 4 },
  label: { fontSize: 12, fontWeight: '700', color: '#475569' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: UyirinaiTheme.colors.textPrimary,
  },
  durationPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E0F2F1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  durationPreviewText: { fontSize: 12, fontWeight: '700', color: '#00695C' },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 11,
    borderRadius: 10,
  },
  submitBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 9,
  },
  errorBannerText: { fontSize: 12, color: '#991B1B', fontWeight: '600', flex: 1 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    padding: 9,
  },
  successBannerText: { fontSize: 12, color: '#166534', fontWeight: '600', flex: 1 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statNum: { fontSize: 18, fontWeight: '900', color: UyirinaiTheme.colors.textPrimary },
  statLbl: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
  },
  filterPillActive: { backgroundColor: UyirinaiTheme.colors.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  leaveItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  itemHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateText: { fontSize: 13.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  durationText: { fontSize: 11.5, fontWeight: '600', color: '#64748B', marginTop: 2 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: { fontSize: 10.5, fontWeight: '800', textTransform: 'uppercase' },
  reasonBox: {
    backgroundColor: '#FFFFFF',
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  remarksBox: { padding: 9, borderRadius: 8, borderWidth: 1 },
  boxLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', marginBottom: 3, textTransform: 'uppercase' },
  boxText: { fontSize: 12.5, color: UyirinaiTheme.colors.textPrimary, lineHeight: 18 },
  metaFooter: { fontSize: 10.5, color: '#64748B', marginTop: 4 },
  centerBox: { padding: 24, alignItems: 'center', gap: 8 },
  mutedText: { fontSize: 12.5, color: '#64748B' },
  errorText: { fontSize: 12.5, color: UyirinaiTheme.colors.error, textAlign: 'center' },
  retryBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  emptyBox: { alignItems: 'center', paddingVertical: 20, gap: 6 },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center' },
});
