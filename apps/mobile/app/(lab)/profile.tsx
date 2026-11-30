import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FlaskConical,
  LogOut,
  Mail,
  Phone,
  QrCode,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';
import { mobileApiClient } from '../../services/api';

export default function LabProfileScreen() {
  const { user, logout, updateUser } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [loggingOut, setLoggingOut] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(user?.avatarUrl || null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Profile edit modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [firstNameInput, setFirstNameInput] = useState(user?.firstName || '');
  const [lastNameInput, setLastNameInput] = useState(user?.lastName || '');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['lab-self-profile', user?.id],
    enabled: !!user,
    queryFn: async () => (await mobileApiClient.laboratory.getProfile()).data,
  });

  const profile = profileQuery.data;

  useEffect(() => {
    if (!profile) return;
    if (profile.avatarUrl !== undefined) {
      setLocalAvatar(profile.avatarUrl || null);
    }
    if (!editModalVisible) {
      setFirstNameInput(profile.firstName || user?.firstName || '');
      setLastNameInput(profile.lastName || user?.lastName || '');
      setContactPhone(profile.phone || '');
      setContactEmail(profile.email || user?.email || '');
    }
  }, [profile, editModalVisible, user?.firstName, user?.lastName, user?.email]);

  const updateProfileMutation = useMutation({
    mutationFn: async (payload: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      email?: string;
    }) => (await mobileApiClient.laboratory.updateProfile(payload)).data,
    onSuccess: async (updated) => {
      await updateUser({
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email,
      });
      await queryClient.invalidateQueries({ queryKey: ['lab-self-profile'] });
      setSaveError('');
      setSaveSuccess(true);
      setTimeout(() => {
        setEditModalVisible(false);
        setSaveSuccess(false);
      }, 700);
    },
    onError: (err: any) => {
      setSaveError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to save laboratory profile changes.',
      );
    },
  });

  const handlePickPhoto = async () => {
    setPhotoError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.18,
        base64: Platform.OS !== 'web',
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPhotoUploading(true);

        let dataUrl = '';
        if (Platform.OS === 'web') {
          if (asset.file && asset.file.size > 10 * 1024 * 1024) {
            setPhotoError('Choose an image under 10 MB.');
            setPhotoUploading(false);
            return;
          }
          const image = new window.Image();
          image.src = asset.uri;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 240;
          const context = canvas.getContext('2d');
          if (!context) {
            setPhotoError('Could not process the selected photo.');
            setPhotoUploading(false);
            return;
          }
          const side = Math.min(image.width, image.height);
          context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 240, 240);
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        } else if (asset.base64) {
          dataUrl = `data:image/jpeg;base64,${asset.base64}`;
        }

        if (dataUrl) {
          const previousAvatar = localAvatar;
          setLocalAvatar(dataUrl);
          try {
            const res = await mobileApiClient.laboratory.updatePhoto(dataUrl);
            const savedUrl = res.data?.avatarUrl || dataUrl;
            setLocalAvatar(savedUrl);
            await updateUser({ avatarUrl: savedUrl });
            await queryClient.invalidateQueries({ queryKey: ['lab-self-profile'] });
          } catch (uploadErr: any) {
            setLocalAvatar(previousAvatar);
            setPhotoError(
              uploadErr?.response?.data?.message ||
                uploadErr?.message ||
                'Failed to save profile picture.',
            );
          }
        }
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Photo selection cancelled.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleOpenEditModal = () => {
    setSaveError('');
    setSaveSuccess(false);
    setFirstNameInput(profile?.firstName || user?.firstName || '');
    setLastNameInput(profile?.lastName || user?.lastName || '');
    setContactPhone(profile?.phone || '');
    setContactEmail(profile?.email || user?.email || '');
    setEditModalVisible(true);
  };

  const handleSaveContact = () => {
    if (!firstNameInput.trim() || !lastNameInput.trim()) {
      setSaveError('First name and last name are required.');
      return;
    }
    if (!contactEmail.trim()) {
      setSaveError('Email address is required.');
      return;
    }
    setSaveError('');
    updateProfileMutation.mutate({
      firstName: firstNameInput.trim(),
      lastName: lastNameInput.trim(),
      phone: contactPhone.trim(),
      email: contactEmail.trim(),
    });
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      router.replace('/(auth)/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const firstName = profile?.firstName || user?.firstName || '';
  const lastName = profile?.lastName || user?.lastName || '';
  const staffName = `${firstName} ${lastName}`.trim() || 'Lab Technician';
  const avatarInitials =
    `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase() || 'LT';
  const designation = profile?.employee?.designation || 'Lab Technician';
  const departmentName = profile?.employee?.department?.name || 'Laboratory & Diagnostics';
  const branchName =
    profile?.employee?.branch?.name ||
    profile?.branch?.name ||
    user?.branchName ||
    'Assigned Hospital Branch';
  const hospitalName = profile?.hospital?.name || 'Uyirinai Multispeciality Hospital';
  const employeeCode = profile?.employee?.employeeCode || 'Assigned at Onboarding';
  const displayPhone = profile?.phone || 'Not provided';
  const displayEmail = profile?.email || user?.email || 'Not provided';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      <View style={styles.mobileWrapper}>
        {/* 1. Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.avatarWrapper}>
            <View style={styles.avatarCircle}>
              {localAvatar ? (
                <Image source={{ uri: localAvatar }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{avatarInitials}</Text>
                </View>
              )}
            </View>

            <Pressable
              style={styles.cameraButton}
              onPress={handlePickPhoto}
              disabled={photoUploading}
              accessibilityLabel="Change profile photo"
            >
              {photoUploading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Camera size={16} color="#FFFFFF" />
              )}
            </Pressable>
          </View>

          {photoUploading && <Text style={styles.photoUpdatingText}>Uploading profile picture...</Text>}
          {!!photoError && <Text style={styles.photoErrorText}>{photoError}</Text>}

          <Text style={styles.profileName}>{staffName}</Text>

          <View style={styles.badgePill}>
            <Text style={styles.badgePillText}>
              {designation.toUpperCase()} · {employeeCode}
            </Text>
          </View>

          <Pressable style={styles.editHeaderButton} onPress={handleOpenEditModal}>
            <Edit3 size={15} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.editHeaderButtonText}>Edit Profile & Contact</Text>
          </Pressable>
        </View>

        {/* 2. Personal & Laboratory Assignment Details */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <User size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.sectionTitle}>Laboratory Station & Credentials</Text>
          </View>

          <View style={styles.detailsGrid}>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Full Legal Name</Text>
              <Text style={styles.gridValue}>{staffName}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Designation</Text>
              <Text style={styles.gridValueHighlight}>{designation}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Department</Text>
              <Text style={styles.gridValue}>{departmentName}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Employee ID</Text>
              <Text style={styles.gridValue}>{employeeCode}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Branch Facility</Text>
              <Text style={styles.gridValue}>{branchName}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Hospital</Text>
              <Text style={styles.gridValue}>{hospitalName}</Text>
            </View>
          </View>
        </View>

        {/* 3. Contact Information Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderBetween}>
            <View style={styles.sectionTitleRow}>
              <Phone size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Contact Information</Text>
            </View>
            <Pressable style={styles.inlineEditBtn} onPress={handleOpenEditModal}>
              <Edit3 size={14} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.inlineEditText}>Edit</Text>
            </Pressable>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Phone size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Lab Intercom / Phone</Text>
              <Text style={styles.contactItemValue}>{displayPhone}</Text>
            </View>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Mail size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Hospital Laboratory Email</Text>
              <Text style={styles.contactItemValue}>{displayEmail}</Text>
            </View>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Building2 size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Assigned Diagnostic Branch</Text>
              <Text style={styles.contactItemValue}>{branchName}</Text>
            </View>
          </View>
        </View>

        {/* 4. Laboratory Quick Actions */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <ShieldCheck size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.sectionTitle}>Laboratory Operations</Text>
          </View>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(lab)' as any)}>
            <View style={styles.actionLeft}>
              <FlaskConical size={18} color={UyirinaiTheme.colors.primary} />
              <View>
                <Text style={styles.actionTitle}>Laboratory Worklist & Report Entry</Text>
                <Text style={styles.actionSub}>Process orders, enter results, and verify reports</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#94A3B8" />
          </Pressable>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(lab)/samples' as any)}>
            <View style={styles.actionLeft}>
              <QrCode size={18} color="#059669" />
              <View>
                <Text style={[styles.actionTitle, { color: '#059669' }]}>Specimen Accessioning</Text>
                <Text style={styles.actionSub}>Collect barcodes and track sample intake</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#94A3B8" />
          </Pressable>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(lab)/notifications' as any)}>
            <View style={styles.actionLeft}>
              <Bell size={18} color={UyirinaiTheme.colors.primaryDark} />
              <View>
                <Text style={styles.actionTitle}>Lab Notifications & Alerts</Text>
                <Text style={styles.actionSub}>STAT requests, collections, and verification updates</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#94A3B8" />
          </Pressable>
        </View>

        {/* 5. Sign Out Button */}
        <Pressable style={styles.logoutBtn} onPress={handleLogout} disabled={loggingOut}>
          {loggingOut ? (
            <ActivityIndicator size="small" color="#EF4444" />
          ) : (
            <>
              <LogOut size={16} color="#EF4444" />
              <Text style={styles.logoutBtnText}>Sign Out from Laboratory Terminal</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Edit Modal */}
      <Modal visible={editModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Laboratory Profile</Text>
              <Pressable onPress={() => setEditModalVisible(false)} hitSlop={10}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {saveSuccess ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={32} color="#059669" />
                <Text style={styles.successText}>Profile updated successfully!</Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
                {!!saveError && (
                  <View style={styles.modalErrorBox}>
                    <Text style={styles.modalErrorText}>{saveError}</Text>
                  </View>
                )}

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>First Name</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={firstNameInput}
                    onChangeText={setFirstNameInput}
                    autoCapitalize="words"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Last Name</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={lastNameInput}
                    onChangeText={setLastNameInput}
                    autoCapitalize="words"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Lab Intercom / Phone</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
                    placeholder="e.g. +91 98765 43215"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Hospital Email Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={contactEmail}
                    onChangeText={setContactEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <Pressable
                  style={styles.modalSubmitBtn}
                  onPress={handleSaveContact}
                  disabled={updateProfileMutation.isPending}
                >
                  {updateProfileMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSubmitBtnText}>Save Changes</Text>
                  )}
                </Pressable>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  contentContainer: { padding: 16, paddingBottom: 40 },
  mobileWrapper: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 14 },

  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  avatarWrapper: { position: 'relative', marginBottom: 12 },
  avatarCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    borderColor: UyirinaiTheme.colors.primary,
    overflow: 'hidden',
    backgroundColor: UyirinaiTheme.colors.softLilac,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 45 },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UyirinaiTheme.colors.softLilac,
  },
  avatarInitials: { fontSize: 32, fontWeight: '800', color: UyirinaiTheme.colors.primaryDark },
  cameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: UyirinaiTheme.colors.white,
  },
  photoUpdatingText: { fontSize: 12, color: UyirinaiTheme.colors.primary, fontWeight: '600', marginBottom: 6 },
  photoErrorText: { fontSize: 12, color: UyirinaiTheme.colors.error, fontWeight: '600', marginBottom: 6 },
  profileName: { fontSize: 20, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary, marginBottom: 6, textAlign: 'center' },
  badgePill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 12,
  },
  badgePillText: { fontSize: 13, fontWeight: '700', color: '#047857' },
  editHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: UyirinaiTheme.colors.softLilac,
    borderWidth: 1.5,
    borderColor: UyirinaiTheme.colors.primary,
  },
  editHeaderButtonText: { fontSize: 12.5, fontWeight: '700', color: UyirinaiTheme.colors.primaryDark },

  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionHeaderBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  inlineEditBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inlineEditText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },

  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: {
    width: '48%',
    backgroundColor: UyirinaiTheme.colors.secondaryBackground,
    borderRadius: UyirinaiTheme.borderRadius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderLight,
  },
  gridLabel: { fontSize: 11, fontWeight: '600', color: UyirinaiTheme.colors.textMuted, marginBottom: 3 },
  gridValue: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  gridValueHighlight: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.primary },

  contactItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: UyirinaiTheme.colors.borderLight,
  },
  contactIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: UyirinaiTheme.colors.softGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTextWrap: { flex: 1 },
  contactItemLabel: { fontSize: 11, fontWeight: '600', color: UyirinaiTheme.colors.textMuted, marginBottom: 2 },
  contactItemValue: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },

  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  actionLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  actionTitle: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  actionSub: { fontSize: 11, color: '#64748B', marginTop: 1 },

  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    marginTop: 4,
  },
  logoutBtnText: { fontSize: 13, fontWeight: '700', color: '#EF4444' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    width: '100%',
    maxWidth: 440,
    padding: 18,
    shadowColor: UyirinaiTheme.colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  modalInputGroup: { gap: 4, marginBottom: 10 },
  modalLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalSubmitBtn: {
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  modalSubmitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  modalErrorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  modalErrorText: { fontSize: 12, fontWeight: '600', color: '#B91C1C' },
  successBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24, gap: 8 },
  successText: { fontSize: 14, fontWeight: '700', color: '#059669', textAlign: 'center' },
});
