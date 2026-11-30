import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { Clock, Edit3 } from 'lucide-react-native';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

const WEEKDAY_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export default function DoctorScheduleScreen() {
  const workspace = useDoctorWorkspace();
  const [editing, setEditing] = useState<{ id: string; startTime: string; endTime: string } | null>(null);

  const saveHours = useMutation({
    mutationFn: ({ id, startTime, endTime }: NonNullable<typeof editing>) =>
      apiRequest('/doctors/me/schedules/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { startTime, endTime },
      }),
    onSuccess: async () => {
      setEditing(null);
      await workspace.refetch();
    },
  });

  const profile = workspace.data?.profile;
  const schedule = [...(profile?.schedules ?? [])].sort(
    (a, b) => WEEKDAY_ORDER.indexOf(a.dayOfWeek) - WEEKDAY_ORDER.indexOf(b.dayOfWeek)
  );

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.wrapper}>
        <View style={styles.headerBlock}>
          <View style={styles.titleRow}>
            <Clock size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.title}>Duty Schedule & Weekly Working Hours</Text>
          </View>
          {profile && (
            <Text style={styles.subtitle}>
              {profile.branch} · {profile.department} · Slot {profile.consultationDurationMin || 15} mins
            </Text>
          )}
        </View>

        {workspace.isFetching && !profile && <ActivityIndicator accessibilityLabel="Loading schedule" />}

        {workspace.isError && (
          <Pressable style={styles.errorCard} onPress={() => void workspace.refetch()}>
            <Text style={styles.errorText} accessibilityRole="alert">
              {workspace.error.message} Tap to retry.
            </Text>
          </Pressable>
        )}

        {!workspace.isFetching && !workspace.isError && !profile && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No doctor profile is assigned.</Text>
          </View>
        )}

        {profile && (
          <>
            {schedule.length === 0 && (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No working hours configured on file.</Text>
              </View>
            )}

            {schedule.map((item) => (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.dayText}>{item.dayOfWeek}</Text>
                    <Text style={styles.hoursText}>
                      {item.startTime} – {item.endTime}
                    </Text>
                  </View>

                  {editing?.id !== item.id && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={saveHours.isPending}
                      style={styles.editBtn}
                      onPress={() => {
                        saveHours.reset();
                        setEditing(item);
                      }}
                    >
                      <Edit3 size={13} color={UyirinaiTheme.colors.primary} />
                      <Text style={styles.editBtnText}>Edit Hours</Text>
                    </Pressable>
                  )}
                </View>

                {editing?.id === item.id && (
                  <View style={styles.editPanel}>
                    <View style={styles.inputsRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Start Time (HH:mm)</Text>
                        <TextInput
                          style={styles.input}
                          accessibilityLabel="Start time"
                          value={editing.startTime}
                          onChangeText={(startTime) => setEditing({ ...editing, startTime })}
                          placeholder="09:00"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>End Time (HH:mm)</Text>
                        <TextInput
                          style={styles.input}
                          accessibilityLabel="End time"
                          value={editing.endTime}
                          onChangeText={(endTime) => setEditing({ ...editing, endTime })}
                          placeholder="17:00"
                        />
                      </View>
                    </View>

                    {saveHours.isError && (
                      <Text style={styles.errorText} accessibilityRole="alert">
                        {saveHours.error.message}
                      </Text>
                    )}

                    <View style={styles.editActionsRow}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={saveHours.isPending}
                        style={styles.cancelBtn}
                        onPress={() => setEditing(null)}
                      >
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={saveHours.isPending}
                        style={styles.saveBtn}
                        onPress={() => saveHours.mutate(editing)}
                      >
                        <Text style={styles.saveBtnText}>
                          {saveHours.isPending ? 'Saving...' : 'Save Working Hours'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    padding: 16,
    flexGrow: 1,
    backgroundColor: '#F8FAFC',
  },
  wrapper: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    gap: 10,
  },
  headerBlock: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  card: {
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  hoursText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
    marginTop: 2,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F1FC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },
  editPanel: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    minHeight: 40,
    paddingHorizontal: 10,
    fontSize: 13,
    color: UyirinaiTheme.colors.textPrimary,
  },
  editActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  cancelBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: UyirinaiTheme.colors.primary,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  errorCard: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
