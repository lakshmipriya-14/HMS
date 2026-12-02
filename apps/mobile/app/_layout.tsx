import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../hooks/useAuth';
import { useRealtime } from '../hooks/useRealtime';
import { View, Text, TouchableOpacity, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { UyirinaiTheme } from '../constants/theme';

const queryClient = new QueryClient();

function RealtimeAlertHost() {
  const { latestAlert, dismissAlert } = useRealtime();

  useEffect(() => {
    if (!latestAlert || latestAlert.severity === 'critical') return;
    const timer = setTimeout(() => {
      dismissAlert();
    }, 6000);
    return () => clearTimeout(timer);
  }, [latestAlert, dismissAlert]);

  if (!latestAlert) return null;

  const isCritical = latestAlert.severity === 'critical';
  const isWarning = latestAlert.severity === 'warning';

  return (
    <View pointerEvents="box-none" style={styles.bannerOverlay}>
      <View
        style={[
          styles.bannerCard,
          isCritical
            ? styles.bannerCritical
            : isWarning
            ? styles.bannerWarning
            : styles.bannerInfo,
        ]}
      >
        <View style={styles.bannerTextWrap}>
          <Text style={[styles.bannerTitle, isCritical && { color: '#991B1B' }]}>
            {latestAlert.title}
          </Text>
          <Text style={styles.bannerMessage} numberOfLines={2}>
            {latestAlert.message}
          </Text>
        </View>
        <TouchableOpacity onPress={dismissAlert} style={styles.bannerDismissBtn}>
          <Text style={styles.bannerDismissText}>Dismiss</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function RootLayout() {
  const { width, height } = useWindowDimensions();
  const content = (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: UyirinaiTheme.colors.white } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="home" />
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(super-admin)" />
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="(department-admin)" />
        <Stack.Screen name="(doctor)" />
        <Stack.Screen name="(nurse)" />
        <Stack.Screen name="(reception)" />
        <Stack.Screen name="(pharmacy)" />
        <Stack.Screen name="(lab)" />
        <Stack.Screen name="(radiology)" />
        <Stack.Screen name="(billing)" />
        <Stack.Screen name="(ambulance)" />
        <Stack.Screen name="(patient)" />
      </Stack>
      <RealtimeAlertHost />
    </View>
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <StatusBar style="dark" backgroundColor={UyirinaiTheme.colors.surface} />
        {Platform.OS === 'web' && width > 500 ? (
          <View style={styles.webWrapper}>
            <View style={[styles.phoneFrame, { maxHeight: Math.min(height - 24, 920) }]}>
              {content}
            </View>
          </View>
        ) : Platform.OS === 'web' ? (
          <View style={styles.webMobileWrapper}>{content}</View>
        ) : (
          content
        )}
      </AuthProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  webMobileWrapper: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: UyirinaiTheme.colors.background,
  },
  webWrapper: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: UyirinaiTheme.colors.heading,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  phoneFrame: {
    width: '100%',
    maxWidth: 430,
    height: '100%',
    backgroundColor: UyirinaiTheme.colors.white,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: UyirinaiTheme.colors.border,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
  },
  bannerOverlay: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    zIndex: 999,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 6,
  },
  bannerCritical: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  bannerWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  bannerInfo: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: UyirinaiTheme.colors.heading,
  },
  bannerMessage: {
    fontSize: 11,
    color: UyirinaiTheme.colors.bodyText,
    marginTop: 2,
  },
  bannerDismissBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bannerDismissText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
});
