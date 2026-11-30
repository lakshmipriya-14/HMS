import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BedDouble,
  Calendar,
  LayoutDashboard,
  Users,
} from 'lucide-react-native';
import { WorkspaceGate } from '../../components/WorkspaceGate';
import {
  DoctorHeaderRight,
  DoctorProfileMenuProvider,
} from '../../components/DoctorHeaderRight';
import { DoctorHeaderLeft, DoctorNavHistoryProvider } from '../../components/DoctorHeaderLeft';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorTabsLayout() {
  const insets = useSafeAreaInsets();

  const bottomInset = Math.max(insets.bottom, Platform.OS === 'web' ? 8 : 10);
  const tabHeight = 56 + bottomInset;

  return (
    <WorkspaceGate home="/(doctor)">
      <DoctorProfileMenuProvider>
        <DoctorNavHistoryProvider>
          <Tabs
            initialRouteName="index"
            backBehavior="history"
            screenOptions={{
              headerShown: true,
              headerStyle: {
                backgroundColor: UyirinaiTheme.colors.white,
                borderBottomWidth: 1,
                borderBottomColor: UyirinaiTheme.colors.borderLight,
              },
              headerTintColor: UyirinaiTheme.colors.textPrimary,
              headerTitleAlign: 'left',
              headerTitleStyle: {
                fontWeight: '700',
                fontSize: 17,
                color: UyirinaiTheme.colors.textPrimary,
              },
              headerLeft: () => <DoctorHeaderLeft />,
              headerRight: () => <DoctorHeaderRight />,
            tabBarActiveTintColor: UyirinaiTheme.colors.primary,
            tabBarInactiveTintColor: UyirinaiTheme.colors.textMuted,
            tabBarStyle: {
              height: tabHeight,
              paddingBottom: bottomInset,
              paddingTop: 6,
              backgroundColor: UyirinaiTheme.colors.white,
              borderTopWidth: 1,
              borderTopColor: UyirinaiTheme.colors.borderLight,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -2 },
              shadowOpacity: 0.05,
              shadowRadius: 4,
              elevation: 8,
            },
            tabBarItemStyle: {
              minHeight: 48,
              paddingVertical: 2,
            },
            tabBarLabelStyle: {
              fontSize: 11,
              fontWeight: '700',
              marginBottom: 2,
            },
          }}
        >
          {/* 1. Doctor Dashboard */}
          <Tabs.Screen
            name="index"
            options={{
              title: 'Dashboard',
              headerTitle: 'Doctor Workspace',
              tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
            }}
          />

          {/* 2. Appointment Management */}
          <Tabs.Screen
            name="appointments"
            options={{
              title: 'Appointments',
              headerTitle: 'Appointment Management',
              tabBarIcon: ({ color, size }) => <Calendar color={color} size={size} />,
            }}
          />

          {/* 3. Patient Management & EHR */}
          <Tabs.Screen
            name="patients"
            options={{
              title: 'Patients',
              headerTitle: 'Patient Directory',
              tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
            }}
          />

          {/* 4. Inpatient Rounds */}
          <Tabs.Screen
            name="rounds"
            options={{
              title: 'Inpatients',
              headerTitle: 'Ward Rounds & Inpatients',
              tabBarIcon: ({ color, size }) => <BedDouble color={color} size={size} />,
            }}
          />

          {/* --- Hidden Clinical Sub-screens --- */}

          {/* 5. Clinical Consultations */}
          <Tabs.Screen
            name="consultations"
            options={{
              title: 'Consultation',
              headerTitle: 'Clinical Encounter',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/appointments" />,
            }}
          />

          {/* 6. Digital Prescriptions */}
          <Tabs.Screen
            name="prescriptions"
            options={{
              title: 'Prescriptions',
              headerTitle: 'Digital Prescription Pad',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/consultations" />,
            }}
          />

          {/* 7. Investigations (Lab & Radiology) */}
          <Tabs.Screen
            name="investigations"
            options={{
              title: 'Investigations',
              headerTitle: 'Diagnostic Orders & Reports',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)" />,
            }}
          />

          {/* 8. Surgery OT Schedule */}
          <Tabs.Screen
            name="surgery"
            options={{
              title: 'Surgery OT',
              headerTitle: 'Operation Theatre Schedule',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)" />,
            }}
          />

          {/* 9. Reports & Analytics */}
          <Tabs.Screen
            name="reports"
            options={{
              title: 'Reports',
              headerTitle: 'Clinical Reports & Statistics',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)" />,
            }}
          />

          {/* 10. Notifications & Escalations */}
          <Tabs.Screen
            name="notifications"
            options={{
              title: 'Alerts',
              headerTitle: 'Clinical Alerts & Notifications',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)" />,
            }}
          />

          {/* 11. Profile & Availability */}
          <Tabs.Screen
            name="profile"
            options={{
              title: 'Profile',
              headerTitle: 'Doctor Profile & Availability',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)" />,
            }}
          />

          {/* Duty Schedule */}
          <Tabs.Screen
            name="schedule"
            options={{
              title: 'Schedule',
              headerTitle: 'Duty Schedule & Hours',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/profile" />,
            }}
          />

          {/* Patient History Timeline */}
          <Tabs.Screen
            name="patient-history"
            options={{
              title: 'Patient History',
              headerTitle: 'Clinical Medical Record',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/patients" />,
            }}
          />

          {/* Live Patient Queue */}
          <Tabs.Screen
            name="live-queue"
            options={{
              title: 'Live Queue',
              headerTitle: 'OPD Live Queue',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/appointments" />,
            }}
          />

          {/* Leave Requests & History */}
          <Tabs.Screen
            name="leaves"
            options={{
              title: 'Leave Requests & History',
              headerTitle: 'Leave Requests & History',
              href: null,
              headerLeft: () => <DoctorHeaderLeft showBack fallbackHref="/(doctor)/profile" />,
            }}
          />
          </Tabs>
        </DoctorNavHistoryProvider>
      </DoctorProfileMenuProvider>
    </WorkspaceGate>
  );
}
