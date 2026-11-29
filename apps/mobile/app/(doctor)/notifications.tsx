import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell,
  AlertTriangle,
  Calendar,
  FlaskConical,
  HeartPulse,
  Clock,
  CheckCircle2,
  Check,
  ShieldAlert,
  ArrowRight,
  Filter,
} from 'lucide-react-native';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

type NotificationCategory = 'ALL' | 'CRITICAL' | 'APPOINTMENT' | 'LAB_RESULT';

export default function DoctorNotificationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const workspace = useDoctorWorkspace();

  const [category, setCategory] = useState<NotificationCategory>('ALL');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const notifications = workspace.data?.notifications ?? [];

  const handleMarkAsRead = async (id: string) => {
    setMarkingId(id);
    try {
      await apiRequest(`/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      });
      await workspace.refetch();
    } catch {
      // Fallback
    } finally {
      setMarkingId(null);
    }
  };

  const filteredNotifications = notifications.filter((item) => {
    if (category === 'ALL') return true;
    if (category === 'CRITICAL') {
      return (
        item.type === 'CRITICAL_ALERT' ||
        item.title?.toLowerCase().includes('critical') ||
        item.title?.toLowerCase().includes('panic') ||
        item.title?.toLowerCase().includes('abnormal')
      );
    }
    if (category === 'APPOINTMENT') return item.type === 'APPOINTMENT';
    if (category === 'LAB_RESULT') return item.type === 'LAB_RESULT' || item.type?.includes('RAD');
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <View style={styles.container}>
      {/* Category Filter Pills */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          <Pressable
            style={[styles.filterPill, category === 'ALL' && styles.activeFilterPill]}
            onPress={() => setCategory('ALL')}
          >
            <Text style={[styles.filterText, category === 'ALL' && styles.activeFilterText]}>
              All ({notifications.length})
            </Text>
          </Pressable>

          <Pressable
            style={[styles.filterPill, category === 'CRITICAL' && styles.activeFilterPill]}
            onPress={() => setCategory('CRITICAL')}
          >
            <AlertTriangle
              size={12}
              color={category === 'CRITICAL' ? '#FFFFFF' : '#EF4444'}
            />
            <Text style={[styles.filterText, category === 'CRITICAL' && styles.activeFilterText]}>
              Critical / Panic
            </Text>
          </Pressable>

          <Pressable
            style={[styles.filterPill, category === 'APPOINTMENT' && styles.activeFilterPill]}
            onPress={() => setCategory('APPOINTMENT')}
          >
            <Calendar
              size={12}
              color={category === 'APPOINTMENT' ? '#FFFFFF' : '#4F46E5'}
            />
            <Text style={[styles.filterText, category === 'APPOINTMENT' && styles.activeFilterText]}>
              Appointments
            </Text>
          </Pressable>

          <Pressable
            style={[styles.filterPill, category === 'LAB_RESULT' && styles.activeFilterPill]}
            onPress={() => setCategory('LAB_RESULT')}
          >
            <FlaskConical
              size={12}
              color={category === 'LAB_RESULT' ? '#FFFFFF' : '#059669'}
            />
            <Text style={[styles.filterText, category === 'LAB_RESULT' && styles.activeFilterText]}>
              Lab & Diagnostics
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      <ScrollView
        style={styles.listArea}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={workspace.isRefetching}
            onRefresh={() => void workspace.refetch()}
            colors={[UyirinaiTheme.colors.primary]}
          />
        }
      >
        {workspace.isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
            <Text style={styles.loadingText}>Fetching clinical alerts...</Text>
          </View>
        ) : filteredNotifications.length === 0 ? (
          <View style={styles.centerBox}>
            <CheckCircle2 size={40} color="#10B981" />
            <Text style={styles.emptyTitle}>No Alerts Found</Text>
            <Text style={styles.emptySubtitle}>
              You have no active notifications under this filter category.
            </Text>
          </View>
        ) : (
          filteredNotifications.map((item) => {
            const isCritical =
              item.type === 'CRITICAL_ALERT' ||
              item.title?.toLowerCase().includes('critical') ||
              item.title?.toLowerCase().includes('abnormal') ||
              item.title?.toLowerCase().includes('panic');

            const isAppointment = item.type === 'APPOINTMENT';
            const isLab = item.type === 'LAB_RESULT';

            return (
              <View
                key={item.id}
                style={[
                  styles.notificationCard,
                  !item.isRead && styles.unreadCard,
                  isCritical && styles.criticalCard,
                ]}
              >
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.iconCircle,
                      isCritical
                        ? styles.criticalIconCircle
                        : isAppointment
                        ? styles.apptIconCircle
                        : styles.labIconCircle,
                    ]}
                  >
                    {isCritical ? (
                      <AlertTriangle size={16} color="#DC2626" />
                    ) : isAppointment ? (
                      <Calendar size={16} color="#4F46E5" />
                    ) : (
                      <FlaskConical size={16} color="#059669" />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.notificationTitle,
                        isCritical && styles.criticalTitleText,
                      ]}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.notificationType}>
                      {isCritical
                        ? 'CRITICAL CLINICAL ESCALATION'
                        : isAppointment
                        ? 'OPD / APPOINTMENT UPDATE'
                        : 'DIAGNOSTIC REPORT RELEASE'}
                    </Text>
                  </View>

                  {!item.isRead && <View style={styles.unreadDot} />}
                </View>

                <Text style={styles.notificationMessage}>{item.message}</Text>

                <View style={styles.cardFooter}>
                  {item.isRead ? (
                    <View style={styles.readBadge}>
                      <Check size={11} color="#64748B" />
                      <Text style={styles.readBadgeText}>Acknowledged</Text>
                    </View>
                  ) : (
                    <Pressable
                      style={styles.ackBtn}
                      onPress={() => void handleMarkAsRead(item.id)}
                      disabled={markingId === item.id}
                    >
                      {markingId === item.id ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.ackBtnText}>Acknowledge</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  filterBar: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterScroll: {
    paddingHorizontal: 16,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
  },
  activeFilterPill: {
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  filterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  activeFilterText: {
    color: '#FFFFFF',
  },

  listArea: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    gap: 12,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },

  notificationCard: {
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
    gap: 8,
  },
  unreadCard: {
    backgroundColor: '#F8FAFF',
    borderColor: '#C7D2FE',
  },
  criticalCard: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FCA5A5',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  criticalIconCircle: {
    backgroundColor: '#FEE2E2',
  },
  apptIconCircle: {
    backgroundColor: '#EEF2FF',
  },
  labIconCircle: {
    backgroundColor: '#ECFDF5',
  },
  notificationTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  criticalTitleText: {
    color: '#991B1B',
  },
  notificationType: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    marginTop: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  notificationMessage: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
    paddingTop: 8,
  },
  readBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  readBadgeText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  ackBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  ackBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11.5,
  },

  centerBox: {
    padding: 36,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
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
