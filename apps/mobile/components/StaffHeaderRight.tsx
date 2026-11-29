import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { UyirinaiTheme } from '../constants/theme';
import { useAuth } from '../hooks/useAuth';
import { mobileApiClient } from '../services/api';

interface StaffHeaderRightProps {
  notificationsRoute?: string;
  profileRoute?: string;
  unreadCount?: number;
  isAvailable?: boolean;
}

export function StaffHeaderRight({
  notificationsRoute = '/(nurse)/notifications',
  profileRoute = '/(nurse)/profile',
  unreadCount: propUnreadCount,
  isAvailable = true,
}: StaffHeaderRightProps) {
  const router = useRouter();
  const { user } = useAuth();
  const shakeAnimation = useRef(new Animated.Value(0)).current;
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(propUnreadCount ?? 0);

  // If unreadCount not passed, fetch from notifications API
  useEffect(() => {
    if (propUnreadCount !== undefined) {
      setUnreadCount(propUnreadCount);
      return;
    }
    let isMounted = true;
    mobileApiClient.notifications
      .getNotifications()
      .then((res) => {
        if (isMounted && res?.data) {
          const unread = res.data.filter((n: any) => !n.isRead).length;
          setUnreadCount(unread);
        }
      })
      .catch(() => null);

    return () => {
      isMounted = false;
    };
  }, [propUnreadCount]);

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
          Animated.delay(3500),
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

  const initials = `${user?.firstName?.[0] || 'U'}${user?.lastName?.[0] || ''}`.toUpperCase();
  const avatarUrl = user?.avatarUrl;

  return (
    <View style={styles.headerRightContainer}>
      {/* Notification Bell Icon */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Notifications, ${unreadCount} unread`}
        style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        onPress={() => router.push(notificationsRoute as any)}
      >
        <Animated.View
          style={{
            transform: [
              {
                rotate: shakeAnimation.interpolate({
                  inputRange: [-6, 6],
                  outputRange: ['-12deg', '12deg'],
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

      {/* Staff Avatar Button with Online Green Dot */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarButtonPressed]}
        onPress={() => router.push(profileRoute as any)}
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
              styles.dutyDot,
              { backgroundColor: isAvailable ? '#10B981' : '#F59E0B' },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconBtnPressed: {
    opacity: 0.75,
    backgroundColor: '#E2E8F0',
  },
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
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
  },
  avatarButton: {
    padding: 2,
  },
  avatarButtonPressed: {
    opacity: 0.8,
  },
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
  avatarImage: {
    width: 35,
    height: 35,
    borderRadius: 17.5,
  },
  initialsText: {
    fontSize: 13,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primaryDark,
  },
  dutyDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
