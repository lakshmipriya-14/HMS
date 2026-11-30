import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  ChevronRight,
  FlaskConical,
  LogOut,
  Mail,
  Phone,
  QrCode,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { useAuth } from '../hooks/useAuth';
import { mobileApiClient } from '../services/api';
import { UyirinaiTheme } from '../constants/theme';

type LabMenuPanel = 'PROFILE' | 'NOTIFICATIONS' | null;

interface LabHeaderMenuContextValue {
  activePanel: LabMenuPanel;
  openProfile: () => void;
  openNotifications: () => void;
  close: () => void;
}

const LabHeaderMenuContext = createContext<LabHeaderMenuContextValue | undefined>(undefined);

export function LabProfileMenuProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [activePanel, setActivePanel] = useState<LabMenuPanel>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [bounds, setBounds] = useState({ width: 390, height: 760 });

  const profileQuery = useQuery({
    queryKey: ['lab-self-profile', user?.id],
    enabled: !!user,
    queryFn: async () => (await mobileApiClient.laboratory.getProfile()).data,
  });

  const notificationsQuery = useQuery({
    queryKey: ['lab-notifications', user?.id],
    enabled: !!user,
    refetchInterval: 15_000,
    queryFn: async () => (await mobileApiClient.notifications.getNotifications()).data ?? [],
  });

  const markReadMutation = useMutation({
    mutationFn: async (id?: string) =>
      id ? mobileApiClient.notifications.markAsRead(id) : mobileApiClient.notifications.markAllAsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lab-notifications'] });
    },
  });

  const close = useCallback(() => setActivePanel(null), []);
  const openProfile = useCallback(() => setActivePanel((prev) => (prev === 'PROFILE' ? null : 'PROFILE')), []);
  const openNotifications = useCallback(
    () => setActivePanel((prev) => (prev === 'NOTIFICATIONS' ? null : 'NOTIFICATIONS')),
    [],
  );

  const profile = profileQuery.data;
  const avatarUrl = profile?.avatarUrl || user?.avatarUrl || null;
  const notifications: any[] = Array.isArray(notificationsQuery.data) ? notificationsQuery.data : [];

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl, user?.id]);

  useEffect(() => {
    if (!activePanel) return;
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      setActivePanel(null);
      return true;
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActivePanel(null);
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => {
      backSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('keydown', onKeyDown);
      }
    };
  }, [activePanel]);

  const handleNavigate = (path: string) => {
    setActivePanel(null);
    router.push(path as any);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      setActivePanel(null);
      await logout();
      router.replace('/(auth)/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = profile
    ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim()
    : `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Lab Technician';
  const designation = profile?.employee?.designation || 'Lab Technician';
  const departmentName = profile?.employee?.department?.name || 'Laboratory & Diagnostics';
  const branchName = profile?.employee?.branch?.name || profile?.branch?.name || user?.branchName || 'Hospital Branch';
  const employeeCode = profile?.employee?.employeeCode || 'STAFF-LAB';
  const email = profile?.email || user?.email || '';
  const phone = profile?.phone || 'Not provided';

  const isCompactHeight = bounds.height < 470;
  const isVeryNarrow = bounds.width < 340;
  const useBottomSheet = isCompactHeight || isVeryNarrow;
  const topAnchor = Math.max(insets.top, 0) + 56;
  const bottomSafe = Math.max(insets.bottom, 12);
  const cardWidth = useBottomSheet ? Math.min(bounds.width - 16, 400) : Math.min(bounds.width - 20, 340);
  const cardMaxHeight = useBottomSheet
    ? Math.max(240, bounds.height - Math.max(insets.top, 12) - bottomSafe - 16)
    : Math.max(240, bounds.height - topAnchor - bottomSafe - 12);

  return (
    <LabHeaderMenuContext.Provider value={{ activePanel, openProfile, openNotifications, close }}>
      <View
        style={styles.portalHost}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setBounds((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
          }
        }}
      >
        {children}

        {activePanel && (
          <View style={styles.inScreenOverlay} pointerEvents="box-none">
            <Pressable
              style={[
                styles.overlayBackdrop,
                useBottomSheet ? styles.overlayBottomAlign : styles.overlayTopRightAlign,
                useBottomSheet
                  ? { paddingBottom: bottomSafe, paddingHorizontal: 8 }
                  : { paddingTop: topAnchor, paddingRight: 10, paddingLeft: 10 },
              ]}
              onPress={close}
              accessibilityLabel="Close menu"
            >
              <Pressable
                style={[
                  styles.dropdownCard,
                  useBottomSheet && styles.bottomSheetCard,
                  { width: cardWidth, maxHeight: cardMaxHeight },
                ]}
                onPress={(e) => e.stopPropagation()}
                accessibilityViewIsModal
              >
                {activePanel === 'PROFILE' ? (
                  <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.cardScrollContent}>
                    <View style={styles.dropdownHeader}>
                      <View style={styles.headerBadge}>
                        <FlaskConical size={13} color={UyirinaiTheme.colors.primaryDark} />
                        <Text style={styles.dropdownTag}>LAB TECHNICIAN</Text>
                      </View>
                      <Pressable onPress={close} accessibilityLabel="Close profile menu" style={styles.closeBtn}>
                        <X size={18} color={UyirinaiTheme.colors.textSecondary} />
                      </Pressable>
                    </View>

                    <View style={styles.profileSummaryRow}>
                      <View style={styles.dropdownAvatarCircle}>
                        {avatarUrl && !avatarFailed ? (
                          <Image source={{ uri: avatarUrl }} style={styles.dropdownAvatarImage} onError={() => setAvatarFailed(true)} />
                        ) : (
                          <User size={22} color={UyirinaiTheme.colors.primaryDark} />
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.dropdownName} numberOfLines={1}>
                          {displayName}
                        </Text>
                        <Text style={styles.specializationPill} numberOfLines={1}>
                          {designation.toUpperCase()}
                        </Text>
                        <Text style={styles.subtext} numberOfLines={1}>
                          {departmentName} · {branchName}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.detailsBox}>
                      <View style={styles.detailRow}>
                        <ShieldCheck size={14} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.detailText} numberOfLines={1}>
                          Staff ID: {employeeCode}
                        </Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Mail size={14} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.detailText} numberOfLines={1}>
                          {email}
                        </Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Phone size={14} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.detailText} numberOfLines={1}>
                          {phone}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.sectionLabel}>ACCOUNT & WORKSPACE</Text>

                    <Pressable style={styles.menuItem} onPress={() => handleNavigate('/(lab)/profile')}>
                      <View style={styles.menuIconWrap}>
                        <User size={16} color={UyirinaiTheme.colors.primaryDark} />
                      </View>
                      <Text style={styles.menuItemText}>View & Update Profile</Text>
                      <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                    </Pressable>

                    <Pressable style={styles.menuItem} onPress={() => handleNavigate('/(lab)/notifications')}>
                      <View style={[styles.menuIconWrap, { backgroundColor: '#E0F2F1' }]}>
                        <Bell size={16} color={UyirinaiTheme.colors.secondary} />
                      </View>
                      <Text style={styles.menuItemText}>Lab Notifications</Text>
                      <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                    </Pressable>

                    <Pressable style={styles.menuItem} onPress={() => handleNavigate('/(lab)')}>
                      <View style={styles.menuIconWrap}>
                        <FlaskConical size={16} color={UyirinaiTheme.colors.primaryDark} />
                      </View>
                      <Text style={styles.menuItemText}>Laboratory Worklist</Text>
                      <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                    </Pressable>

                    <Pressable style={styles.menuItem} onPress={() => handleNavigate('/(lab)/samples')}>
                      <View style={styles.menuIconWrap}>
                        <QrCode size={16} color={UyirinaiTheme.colors.primaryDark} />
                      </View>
                      <Text style={styles.menuItemText}>Specimen Accessioning</Text>
                      <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                    </Pressable>

                    <Pressable style={styles.menuItem} onPress={() => handleNavigate('/(lab)/alerts')}>
                      <View style={[styles.menuIconWrap, { backgroundColor: '#FEE2E2' }]}>
                        <AlertTriangle size={16} color="#DC2626" />
                      </View>
                      <Text style={styles.menuItemText}>Critical Panic Alerts</Text>
                      <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable style={styles.logoutBtn} onPress={() => void handleLogout()} disabled={loggingOut}>
                      {loggingOut ? (
                        <ActivityIndicator size="small" color={UyirinaiTheme.colors.error} />
                      ) : (
                        <>
                          <LogOut size={16} color={UyirinaiTheme.colors.error} />
                          <Text style={styles.logoutBtnText}>Sign Out</Text>
                        </>
                      )}
                    </Pressable>
                  </ScrollView>
                ) : (
                  <View style={styles.cardScrollContent}>
                    <View style={styles.dropdownHeader}>
                      <View style={styles.headerBadge}>
                        <Bell size={13} color={UyirinaiTheme.colors.primaryDark} />
                        <Text style={styles.dropdownTag}>LAB NOTIFICATIONS</Text>
                      </View>
                      <Pressable onPress={close} accessibilityLabel="Close notifications" style={styles.closeBtn}>
                        <X size={18} color={UyirinaiTheme.colors.textSecondary} />
                      </Pressable>
                    </View>

                    {notifications.some((n) => !n.isRead) && (
                      <Pressable
                        style={styles.markAllBtn}
                        disabled={markReadMutation.isPending}
                        onPress={() => markReadMutation.mutate(undefined)}
                      >
                        <CheckCheck size={14} color={UyirinaiTheme.colors.primary} />
                        <Text style={styles.markAllText}>Mark all as read</Text>
                      </Pressable>
                    )}

                    <ScrollView style={{ maxHeight: 280 }} showsVerticalScrollIndicator={false}>
                      {notificationsQuery.isLoading ? (
                        <ActivityIndicator style={{ padding: 20 }} color={UyirinaiTheme.colors.primary} />
                      ) : notificationsQuery.isError ? (
                        <Pressable onPress={() => void notificationsQuery.refetch()} style={{ padding: 16 }}>
                          <Text style={styles.errorText}>Could not load notifications. Tap to retry.</Text>
                        </Pressable>
                      ) : notifications.length === 0 ? (
                        <Text style={styles.emptyNoticeText}>No laboratory notifications yet.</Text>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <Pressable
                            key={n.id}
                            style={[styles.noticeCard, !n.isRead && styles.noticeCardUnread]}
                            onPress={() => {
                              if (!n.isRead) markReadMutation.mutate(n.id);
                              handleNavigate('/(lab)');
                            }}
                          >
                            <View style={styles.noticeTop}>
                              <Text style={styles.noticeTitle} numberOfLines={1}>
                                {n.title}
                              </Text>
                              {!n.isRead && <View style={styles.unreadDot} />}
                            </View>
                            <Text style={styles.noticeMsg} numberOfLines={2}>
                              {n.message}
                            </Text>
                            <Text style={styles.noticeTime}>
                              {n.createdAt ? new Date(n.createdAt).toLocaleString() : 'Recent'}
                            </Text>
                          </Pressable>
                        ))
                      )}
                    </ScrollView>

                    <View style={styles.divider} />

                    <Pressable style={styles.viewAllBtn} onPress={() => handleNavigate('/(lab)/notifications')}>
                      <Text style={styles.viewAllBtnText}>View All Lab Notifications</Text>
                      <ChevronRight size={15} color="#FFFFFF" />
                    </Pressable>
                  </View>
                )}
              </Pressable>
            </Pressable>
          </View>
        )}
      </View>
    </LabHeaderMenuContext.Provider>
  );
}

export function LabHeaderRight() {
  const menu = useContext(LabHeaderMenuContext);
  const { user } = useAuth();
  const router = useRouter();
  const shakeAnimation = useRef(new Animated.Value(0)).current;
  const [avatarFailed, setAvatarFailed] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['lab-self-profile', user?.id],
    enabled: !!user,
    queryFn: async () => (await mobileApiClient.laboratory.getProfile()).data,
  });

  const notificationsQuery = useQuery({
    queryKey: ['lab-notifications', user?.id],
    enabled: !!user,
    refetchInterval: 15_000,
    queryFn: async () => (await mobileApiClient.notifications.getNotifications()).data ?? [],
  });

  const notifications: any[] = Array.isArray(notificationsQuery.data) ? notificationsQuery.data : [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    let animationLoop: Animated.CompositeAnimation | null = null;
    if (unreadCount > 0) {
      animationLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(shakeAnimation, { toValue: -5, duration: 90, useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(shakeAnimation, { toValue: 5, duration: 90, useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(shakeAnimation, { toValue: 0, duration: 90, useNativeDriver: Platform.OS !== 'web' }),
          Animated.delay(4000),
        ]),
      );
      animationLoop.start();
    } else {
      shakeAnimation.setValue(0);
    }
    return () => {
      animationLoop?.stop();
    };
  }, [unreadCount, shakeAnimation]);

  const avatarUrl = profileQuery.data?.avatarUrl || user?.avatarUrl || null;
  const initials = `${user?.firstName?.[0] || 'L'}${user?.lastName?.[0] || 'T'}`.toUpperCase();

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl, user?.id]);

  return (
    <View style={styles.headerRightRow}>
      {/* Notification Bell Button */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Lab notifications, ${unreadCount} unread`}
        style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        onPress={() => (menu ? menu.openNotifications() : router.push('/(lab)/notifications' as any))}
      >
        <Animated.View
          style={{
            transform: [
              {
                rotate: shakeAnimation.interpolate({
                  inputRange: [-5, 5],
                  outputRange: ['-10deg', '10deg'],
                }),
              },
            ],
          }}
        >
          <Bell size={20} color={UyirinaiTheme.colors.textPrimary} />
        </Animated.View>
        {unreadCount > 0 && (
          <View style={styles.badgeContainer}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        )}
      </Pressable>

      {/* Lab Technician Profile Icon */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open lab technician profile menu"
        style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarButtonPressed]}
        onPress={() => (menu ? menu.openProfile() : router.push('/(lab)/profile' as any))}
      >
        <View style={styles.avatarInnerCircle}>
          {avatarUrl && !avatarFailed ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImage} onError={() => setAvatarFailed(true)} />
          ) : (
            <Text style={styles.initialsText}>{initials}</Text>
          )}
          <View style={styles.onlineDot} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  portalHost: { flex: 1, position: 'relative' },
  inScreenOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 9999, elevation: 9999 },
  overlayBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.35)' },
  overlayTopRightAlign: { justifyContent: 'flex-start', alignItems: 'flex-end' },
  overlayBottomAlign: { justifyContent: 'flex-end', alignItems: 'center' },
  dropdownCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 16,
    overflow: 'hidden',
  },
  bottomSheetCard: { borderRadius: 20 },
  cardScrollContent: { padding: 14 },
  headerRightRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 14 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconBtnPressed: { opacity: 0.75, backgroundColor: '#E2E8F0' },
  badgeContainer: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800', textAlign: 'center' },
  avatarButton: { padding: 2 },
  avatarButtonPressed: { opacity: 0.8 },
  avatarInnerCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E8F1FC',
    borderWidth: 1.5,
    borderColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarImage: { width: 35, height: 35, borderRadius: 17.5 },
  initialsText: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.primaryDark },
  onlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  dropdownHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  dropdownTag: { fontSize: 10, fontWeight: '800', color: UyirinaiTheme.colors.primaryDark, letterSpacing: 0.4 },
  closeBtn: { padding: 4 },
  profileSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  dropdownAvatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E8F1FC',
    borderWidth: 1.5,
    borderColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dropdownAvatarImage: { width: 46, height: 46, borderRadius: 23 },
  dropdownName: { fontSize: 15, fontWeight: '800', color: '#183153' },
  specializationPill: { fontSize: 10, fontWeight: '800', color: UyirinaiTheme.colors.secondary, marginTop: 1 },
  subtext: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  detailsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  detailText: { fontSize: 11.5, color: '#334155', fontWeight: '600', flex: 1 },
  divider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 10 },
  sectionLabel: { fontSize: 10, fontWeight: '800', color: '#94A3B8', letterSpacing: 0.5, marginBottom: 6 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  menuIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemText: { fontSize: 13, fontWeight: '700', color: '#183153', flex: 1 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    paddingVertical: 10,
    borderRadius: 10,
  },
  logoutBtnText: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.error },
  markAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-end', marginBottom: 8 },
  markAllText: { fontSize: 11.5, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  emptyNoticeText: { fontSize: 12.5, color: '#64748B', textAlign: 'center', paddingVertical: 20 },
  errorText: { fontSize: 12, color: '#DC2626', fontWeight: '700', textAlign: 'center' },
  noticeCard: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
    gap: 3,
  },
  noticeCardUnread: { backgroundColor: '#E8F1FC', borderColor: '#BFDBFE' },
  noticeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  noticeTitle: { fontSize: 12.5, fontWeight: '800', color: '#183153', flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: UyirinaiTheme.colors.primary },
  noticeMsg: { fontSize: 11.5, color: '#475569', lineHeight: 16 },
  noticeTime: { fontSize: 10, color: '#64748B', fontWeight: '600' },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  viewAllBtnText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
});
