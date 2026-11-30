import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  FlaskConical,
  QrCode,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { mobileApiClient } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

type FilterTab = 'ALL' | 'UNREAD' | 'ORDERS' | 'VERIFICATION' | 'SAMPLES';

interface LabNotificationItem {
  id: string;
  title?: string;
  message?: string;
  type?: string;
  isRead?: boolean;
  createdAt?: string;
}

function classifyNotification(item: LabNotificationItem) {
  const text = `${item.title || ''} ${item.message || ''} ${item.type || ''}`.toUpperCase();
  const isUrgent =
    text.includes('STAT') ||
    text.includes('URGENT') ||
    text.includes('CRITICAL') ||
    text.includes('PANIC') ||
    text.includes('CORRECTION');
  const isVerification =
    text.includes('VERIF') ||
    text.includes('CORRECTION') ||
    text.includes('APPROVED') ||
    text.includes('REJECT');
  const isSample = text.includes('SAMPLE') || text.includes('COLLECT') || text.includes('BARCODE');
  const isOrder = text.includes('ORDER') || text.includes('STAT') || text.includes('URGENT');

  return { isUrgent, isVerification, isSample, isOrder };
}

function formatTimestamp(raw?: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function LabNotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [filter, setFilter] = useState<FilterTab>('ALL');

  const notificationsQuery = useQuery({
    queryKey: ['lab-notifications', user?.id],
    enabled: !!user,
    refetchInterval: 15_000,
    queryFn: async () => (await mobileApiClient.notifications.getNotifications()).data ?? [],
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => mobileApiClient.notifications.markAsRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lab-notifications'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => mobileApiClient.notifications.markAllAsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lab-notifications'] });
    },
  });

  const notifications: LabNotificationItem[] = useMemo(
    () => (Array.isArray(notificationsQuery.data) ? notificationsQuery.data : []),
    [notificationsQuery.data],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      const kind = classifyNotification(item);
      if (filter === 'UNREAD') return !item.isRead;
      if (filter === 'ORDERS') return kind.isOrder;
      if (filter === 'VERIFICATION') return kind.isVerification;
      if (filter === 'SAMPLES') return kind.isSample;
      return true;
    });
  }, [notifications, filter]);

  const handleOpenNotification = (item: LabNotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    const kind = classifyNotification(item);
    if (kind.isSample) {
      router.push('/(lab)/samples' as any);
      return;
    }
    if (item.title?.toUpperCase().includes('CRITICAL') || item.title?.toUpperCase().includes('PANIC')) {
      router.push('/(lab)/alerts' as any);
      return;
    }
    router.push('/(lab)' as any);
  };

  const filters: { key: FilterTab; label: string }[] = [
    { key: 'ALL', label: `All (${notifications.length})` },
    { key: 'UNREAD', label: `Unread (${unreadCount})` },
    { key: 'ORDERS', label: 'New / STAT Orders' },
    { key: 'SAMPLES', label: 'Sample Assignments' },
    { key: 'VERIFICATION', label: 'Verification & Corrections' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={notificationsQuery.isRefetching}
          onRefresh={() => void notificationsQuery.refetch()}
        />
      }
    >
      <View style={styles.wrapper}>
        <View style={styles.headerBanner}>
          <View style={styles.headerBannerLeft}>
            <View style={styles.bannerIconWrap}>
              <Bell size={20} color={UyirinaiTheme.colors.primaryDark} />
            </View>
            <View style={styles.bannerTextWrap}>
              <Text style={styles.bannerTitle}>Laboratory Activity & Alerts</Text>
              <Text style={styles.bannerSub}>
                {unreadCount > 0
                  ? `${unreadCount} unread laboratory notification${unreadCount > 1 ? 's' : ''}`
                  : 'All laboratory notifications are read'}
              </Text>
            </View>
          </View>

          {unreadCount > 0 && (
            <Pressable
              style={styles.markAllBtn}
              onPress={() => markAllReadMutation.mutate()}
              disabled={markAllReadMutation.isPending}
            >
              {markAllReadMutation.isPending ? (
                <ActivityIndicator size="small" color={UyirinaiTheme.colors.primaryDark} />
              ) : (
                <>
                  <CheckCheck size={14} color={UyirinaiTheme.colors.primaryDark} />
                  <Text style={styles.markAllBtnText}>Mark all read</Text>
                </>
              )}
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {filters.map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {notificationsQuery.isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
            <Text style={styles.stateSub}>Loading laboratory notifications...</Text>
          </View>
        ) : notificationsQuery.isError ? (
          <View style={styles.stateBox}>
            <AlertTriangle size={28} color={UyirinaiTheme.colors.error} />
            <Text style={styles.stateTitle}>Unable to load notifications</Text>
            <Text style={styles.stateSub}>
              Please check your connection and pull to retry.
            </Text>
            <Pressable style={styles.retryBtn} onPress={() => void notificationsQuery.refetch()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.stateBox}>
            <Bell size={30} color={UyirinaiTheme.colors.textMuted} />
            <Text style={styles.stateTitle}>No Notifications</Text>
            <Text style={styles.stateSub}>
              {filter === 'ALL'
                ? 'New test orders, STAT requests, sample assignments, and verification updates will appear here.'
                : 'No laboratory notifications match the selected filter.'}
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((item) => {
              const kind = classifyNotification(item);
              const unread = !item.isRead;
              const Icon = kind.isUrgent
                ? item.title?.toUpperCase().includes('CORRECTION')
                  ? RotateCcw
                  : AlertTriangle
                : kind.isSample
                  ? QrCode
                  : kind.isVerification
                    ? ShieldCheck
                    : FlaskConical;

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenNotification(item)}
                  style={[
                    styles.card,
                    unread && styles.cardUnread,
                    kind.isUrgent && unread && styles.cardUrgent,
                  ]}
                >
                  <View
                    style={[
                      styles.cardIconWrap,
                      kind.isUrgent ? styles.cardIconUrgent : styles.cardIconNormal,
                    ]}
                  >
                    <Icon
                      size={18}
                      color={kind.isUrgent ? '#DC2626' : UyirinaiTheme.colors.primaryDark}
                    />
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.cardTopRow}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {item.title || 'Laboratory Event'}
                      </Text>
                      {unread && <View style={styles.unreadDot} />}
                    </View>

                    {!!item.message && (
                      <Text style={styles.cardMessage}>{item.message}</Text>
                    )}

                    <View style={styles.cardMetaRow}>
                      <View style={styles.timeRow}>
                        <Clock size={12} color={UyirinaiTheme.colors.textMuted} />
                        <Text style={styles.timeText}>{formatTimestamp(item.createdAt)}</Text>
                      </View>

                      {unread && (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            markReadMutation.mutate(item.id);
                          }}
                          style={styles.readChip}
                        >
                          <Text style={styles.readChipText}>Mark read</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 40 },
  wrapper: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 14 },

  headerBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    padding: 14,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  headerBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  bannerIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: UyirinaiTheme.colors.softLilac,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTextWrap: { flex: 1 },
  bannerTitle: { fontSize: 16, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  bannerSub: { fontSize: 12, color: UyirinaiTheme.colors.textSecondary, marginTop: 2 },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.softLilac,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  markAllBtnText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primaryDark },

  filterRow: { gap: 8, paddingVertical: 2 },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
  },
  filterPillActive: {
    backgroundColor: UyirinaiTheme.colors.primary,
    borderColor: UyirinaiTheme.colors.primary,
  },
  filterPillText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.textSecondary },
  filterPillTextActive: { color: '#FFFFFF' },

  stateBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  stateTitle: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  stateSub: {
    fontSize: 12.5,
    color: UyirinaiTheme.colors.textSecondary,
    textAlign: 'center',
    maxWidth: 360,
  },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  retryBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },

  list: { gap: 10 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.lg,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  cardUnread: {
    borderColor: UyirinaiTheme.colors.primary,
    backgroundColor: '#FBF9FF',
  },
  cardUrgent: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  cardIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  cardIconNormal: { backgroundColor: UyirinaiTheme.colors.softLilac },
  cardIconUrgent: { backgroundColor: '#FEE2E2' },
  cardBody: { flex: 1, gap: 4 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: UyirinaiTheme.colors.primary },
  cardMessage: { fontSize: 13, color: UyirinaiTheme.colors.textSecondary, lineHeight: 18 },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timeText: { fontSize: 11.5, color: UyirinaiTheme.colors.textMuted, fontWeight: '600' },
  readChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: UyirinaiTheme.colors.softLilac,
  },
  readChipText: { fontSize: 11, fontWeight: '700', color: UyirinaiTheme.colors.primaryDark },
});
