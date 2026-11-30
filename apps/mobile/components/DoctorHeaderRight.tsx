import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  Calendar,
  CalendarClock,
  ChevronRight,
  Clock,
  LogOut,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useDoctorWorkspace } from '../hooks/useDoctorWorkspace';
import { useAuth } from '../hooks/useAuth';
import { UyirinaiTheme } from '../constants/theme';
import { mobileApiClient } from '../services/api';

interface DoctorProfileMenuContextValue {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

const DoctorProfileMenuContext = createContext<DoctorProfileMenuContextValue | undefined>(undefined);

export function DoctorProfileMenuProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [bounds, setBounds] = useState({ width: 390, height: 760 });

  const workspace = useDoctorWorkspace();
  const profile = workspace.data?.profile;
  const isAvailableToday = profile?.isAvailableToday ?? true;

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  const avatarUrl = profile?.avatarUrl || user?.avatarUrl || null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl, user?.id]);

  useEffect(() => {
    if (!isOpen) return;

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      setIsOpen(false);
      return true;
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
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
  }, [isOpen]);

  const doctorName = profile
    ? `Dr. ${profile.firstName} ${profile.lastName}`.trim()
    : `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Doctor';
  const specialization = profile?.specialization || 'Consultant Physician';
  const department = profile?.department || 'Clinical Medicine';
  const branch = profile?.branch || 'Main Campus';
  const licenseNumber = profile?.licenseNumber || 'REG-PENDING';
  const experienceYears = profile?.experienceYears ?? 0;

  const handleToggleAvailability = async (newVal: boolean) => {
    if (!user?.doctorProfileId || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await mobileApiClient.doctor.updateAvailability(newVal);
      await queryClient.invalidateQueries({ queryKey: ['doctor-workspace'] });
    } catch {
      // handled cleanly by state revert on next refetch
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleNavigate = (path: string) => {
    setIsOpen(false);
    router.push(path as any);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      setIsOpen(false);
      await logout();
      router.replace('/(auth)/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const isCompactHeight = bounds.height < 470;
  const isVeryNarrow = bounds.width < 340;
  const useBottomSheet = isCompactHeight || isVeryNarrow;
  const topAnchor = Math.max(insets.top, 0) + (Platform.OS === 'web' ? 56 : 56);
  const bottomSafe = Math.max(insets.bottom, 12);
  const cardWidth = useBottomSheet
    ? Math.min(bounds.width - 16, 400)
    : Math.min(bounds.width - 20, 320);
  const cardMaxHeight = useBottomSheet
    ? Math.max(240, bounds.height - Math.max(insets.top, 12) - bottomSafe - 16)
    : Math.max(240, bounds.height - topAnchor - bottomSafe - 12);

  return (
    <DoctorProfileMenuContext.Provider value={{ isOpen, open, close, toggle }}>
      <View
        style={styles.portalHost}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setBounds((prev) =>
              prev.width === width && prev.height === height ? prev : { width, height }
            );
          }
        }}
      >
        {children}

        {isOpen && (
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
              accessibilityLabel="Close doctor menu"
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
                <ScrollView
                  bounces={false}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.cardScrollContent}
                >
                  <View style={styles.dropdownHeader}>
                    <View style={styles.headerBadge}>
                      <Stethoscope size={13} color={UyirinaiTheme.colors.primaryDark} />
                      <Text style={styles.dropdownTag}>DOCTOR WORKSPACE</Text>
                    </View>
                    <Pressable
                      onPress={close}
                      accessibilityLabel="Close menu"
                      accessibilityRole="button"
                      hitSlop={10}
                      style={styles.closeBtn}
                    >
                      <X size={18} color={UyirinaiTheme.colors.textSecondary} />
                    </Pressable>
                  </View>

                  <View style={styles.profileSummaryRow}>
                    <View style={styles.dropdownAvatarCircle}>
                      {avatarUrl && !avatarFailed ? (
                        <Image
                          source={{ uri: avatarUrl }}
                          style={styles.dropdownAvatarImage}
                          onError={() => setAvatarFailed(true)}
                        />
                      ) : (
                        <User size={22} color={UyirinaiTheme.colors.primaryDark} />
                      )}
                      <View
                        style={[
                          styles.dutyStatusDot,
                          { backgroundColor: isAvailableToday ? '#10B981' : '#F59E0B' },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.dropdownName} numberOfLines={1}>
                        {doctorName}
                      </Text>
                      <Text style={styles.specializationPill} numberOfLines={1}>
                        {specialization.toUpperCase()}
                      </Text>
                      <Text style={styles.subtext} numberOfLines={1}>
                        {department} · {branch}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.detailsBox}>
                    <View style={styles.detailRow}>
                      <ShieldCheck size={14} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.detailText} numberOfLines={1}>
                        Reg: {licenseNumber} · {experienceYears} yrs exp
                      </Text>
                    </View>
                    <View style={styles.statusToggleRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.statusLabel}>Consultation Availability</Text>
                        <Text style={styles.statusSubtext}>
                          {isAvailableToday ? 'On Duty · Accepting OPD Tokens' : 'Off Duty · Queue Paused'}
                        </Text>
                      </View>
                      {updatingStatus ? (
                        <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />
                      ) : (
                        <Switch
                          value={isAvailableToday}
                          onValueChange={handleToggleAvailability}
                          trackColor={{ false: '#E2E8F0', true: UyirinaiTheme.colors.primaryLight }}
                          thumbColor={isAvailableToday ? UyirinaiTheme.colors.primary : '#94A3B8'}
                        />
                      )}
                    </View>
                  </View>

                  <View style={styles.menuDivider} />

                  <Pressable
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
                    accessibilityRole="button"
                    onPress={() => handleNavigate('/(doctor)/profile')}
                  >
                    <User size={17} color={UyirinaiTheme.colors.primaryDark} />
                    <Text style={styles.menuItemText}>My Clinical Profile</Text>
                    <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
                    accessibilityRole="button"
                    onPress={() => handleNavigate('/(doctor)/leaves')}
                  >
                    <CalendarClock size={17} color={UyirinaiTheme.colors.primaryDark} />
                    <Text style={styles.menuItemText}>Leave Requests & History</Text>
                    <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
                    accessibilityRole="button"
                    onPress={() => handleNavigate('/(doctor)/schedule')}
                  >
                    <Clock size={17} color={UyirinaiTheme.colors.primaryDark} />
                    <Text style={styles.menuItemText}>Duty Hours & Schedule</Text>
                    <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
                    accessibilityRole="button"
                    onPress={() => handleNavigate('/(doctor)/reports')}
                  >
                    <Calendar size={17} color={UyirinaiTheme.colors.primaryDark} />
                    <Text style={styles.menuItemText}>Clinical Statistics & Activity</Text>
                    <ChevronRight size={16} color={UyirinaiTheme.colors.textMuted} />
                  </Pressable>

                  <View style={styles.menuDivider} />

                  <Pressable
                    style={({ pressed }) => [
                      styles.menuItem,
                      styles.logoutItem,
                      pressed && styles.menuItemPressed,
                    ]}
                    accessibilityRole="button"
                    disabled={loggingOut}
                    onPress={() => void handleLogout()}
                  >
                    <LogOut size={17} color={UyirinaiTheme.colors.error} />
                    <Text style={styles.logoutText}>
                      {loggingOut ? 'Signing out...' : 'Log Out'}
                    </Text>
                  </Pressable>
                </ScrollView>
              </Pressable>
            </Pressable>
          </View>
        )}
      </View>
    </DoctorProfileMenuContext.Provider>
  );
}

export function DoctorHeaderRight() {
  const router = useRouter();
  const { user } = useAuth();
  const profileMenu = useContext(DoctorProfileMenuContext);
  const shakeAnimation = useRef(new Animated.Value(0)).current;
  const [avatarFailed, setAvatarFailed] = useState(false);

  const workspace = useDoctorWorkspace();
  const profile = workspace.data?.profile;
  const avatarUrl = profile?.avatarUrl || user?.avatarUrl || null;
  const isAvailableToday = profile?.isAvailableToday ?? true;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  const notifications = workspace.data?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    let animationLoop: Animated.CompositeAnimation | null = null;
    if (unreadCount > 0) {
      animationLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(shakeAnimation, {
            toValue: -6,
            duration: 90,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnimation, {
            toValue: 6,
            duration: 90,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(shakeAnimation, {
            toValue: 0,
            duration: 90,
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.delay(3000),
        ])
      );
      animationLoop.start();
    } else {
      shakeAnimation.setValue(0);
    }
    return () => {
      animationLoop?.stop();
    };
  }, [unreadCount, shakeAnimation]);

  const initials = profile?.firstName && profile?.lastName
    ? `${profile.firstName[0]}${profile.lastName[0]}`.toUpperCase()
    : 'DR';

  return (
    <View style={styles.headerRightContainer}>
      {/* Notification Bell */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Clinical alerts, ${unreadCount} unread`}
        style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        onPress={() => router.push('/(doctor)/notifications' as any)}
      >
        <Animated.View style={{ transform: [{ rotate: shakeAnimation.interpolate({
          inputRange: [-6, 6],
          outputRange: ['-12deg', '12deg'],
        }) }] }}>
          <Bell size={21} color={UyirinaiTheme.colors.textPrimary} />
        </Animated.View>
        {unreadCount > 0 && (
          <View style={styles.badgeContainer}>
            <Text style={styles.badgeText}>
              {unreadCount > 9 ? '9+' : unreadCount}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Doctor Avatar Menu Button */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open doctor profile menu"
        style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarButtonPressed]}
        onPress={() => profileMenu?.toggle()}
      >
        <View style={styles.avatarInnerCircle}>
          {avatarUrl && !avatarFailed ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatarImage}
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <Text style={styles.initialsText}>{initials}</Text>
          )}
          <View
            style={[
              styles.headerDutyDot,
              { backgroundColor: isAvailableToday ? '#10B981' : '#F59E0B' },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  portalHost: {
    flex: 1,
  },
  headerRightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 14,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  iconBtnPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }],
  },
  badgeContainer: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: UyirinaiTheme.colors.error,
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  avatarButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    padding: 2,
    backgroundColor: '#EEF2FF',
    borderWidth: 1.5,
    borderColor: UyirinaiTheme.colors.primaryLight,
  },
  avatarButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  avatarInnerCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
    backgroundColor: UyirinaiTheme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  initialsText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerDutyDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },

  // Modal / Dropdown Overlay
  inScreenOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
  },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  overlayTopRightAlign: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
  },
  overlayBottomAlign: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dropdownCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bottomSheetCard: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  cardScrollContent: {
    paddingBottom: 4,
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dropdownTag: {
    fontSize: 10.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primaryDark,
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 4,
  },
  profileSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  dropdownAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.primaryLight,
  },
  dropdownAvatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  dutyStatusDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  dropdownName: {
    fontSize: 15.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  specializationPill: {
    fontSize: 11,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
    marginTop: 2,
  },
  subtext: {
    fontSize: 11,
    color: UyirinaiTheme.colors.textSecondary,
    marginTop: 1,
  },
  detailsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 11.5,
    color: UyirinaiTheme.colors.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  statusToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    marginTop: 2,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  statusSubtext: {
    fontSize: 10.5,
    color: UyirinaiTheme.colors.textSecondary,
    marginTop: 1,
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 8,
    gap: 10,
  },
  menuItemPressed: {
    backgroundColor: '#F1F5F9',
  },
  menuItemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: UyirinaiTheme.colors.textPrimary,
  },
  logoutItem: {
    marginTop: 2,
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.error,
  },
});
