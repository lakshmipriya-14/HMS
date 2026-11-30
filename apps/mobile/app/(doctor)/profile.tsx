import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Edit3,
  LogOut,
  Mail,
  Phone,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { mobileApiClient } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout, updateUser } = useAuth();
  const workspace = useDoctorWorkspace();
  const profile = workspace.data?.profile;

  const [togglingStatus, setTogglingStatus] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');

  // Edit profile & experience modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [cabinRoom, setCabinRoom] = useState('');
  const [experienceYearsInput, setExperienceYearsInput] = useState('0');
  const [consultationFee, setConsultationFee] = useState('500');
  const [doctorBio, setDoctorBio] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (profile) {
      setLocalAvatar(profile.avatarUrl || user?.avatarUrl || null);
      setContactPhone(profile.phone || '');
      setContactEmail(profile.email || user?.email || '');
      setCabinRoom(profile.consultationRoom || '');
      setExperienceYearsInput(String(profile.experienceYears ?? 0));
      if (profile.consultationFee !== undefined && profile.consultationFee !== null) {
        setConsultationFee(String(profile.consultationFee));
      }
      setDoctorBio(profile.bio || '');
    }
  }, [profile, user]);

  const invalidateDoctorCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['doctor-workspace'] }),
      queryClient.invalidateQueries({ queryKey: ['doctors'] }),
      workspace.refetch(),
    ]);
  };

  const handlePickPhoto = async () => {
    setPhotoError('');
    setPhotoSuccess('');
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setPhotoError('Media library permission is required to choose a profile image.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.4,
        base64: true,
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
          context.drawImage(
            image,
            (image.width - side) / 2,
            (image.height - side) / 2,
            side,
            side,
            0,
            0,
            240,
            240
          );
          dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        } else if (asset.base64) {
          const mime = asset.mimeType || 'image/jpeg';
          dataUrl = `data:${mime};base64,${asset.base64}`;
        }

        if (!dataUrl) {
          setPhotoError('Unable to read image data.');
          return;
        }

        const res = await mobileApiClient.doctor.updatePhoto(dataUrl);
        const savedAvatar = res?.data?.avatarUrl || dataUrl;
        setLocalAvatar(savedAvatar);
        updateUser({ avatarUrl: savedAvatar });
        await invalidateDoctorCaches();
        setPhotoSuccess('Profile photo updated.');
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Photo selection cancelled or failed.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const openEditModal = () => {
    setSaveError('');
    setSaveSuccess(false);
    if (profile) {
      setContactPhone(profile.phone || '');
      setContactEmail(profile.email || user?.email || '');
      setCabinRoom(profile.consultationRoom || '');
      setExperienceYearsInput(String(profile.experienceYears ?? 0));
      setConsultationFee(String(profile.consultationFee ?? 500));
      setDoctorBio(profile.bio || '');
    }
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    setSaveError('');
    const parsedExp = Number(experienceYearsInput.trim());
    if (!Number.isFinite(parsedExp) || parsedExp < 0 || parsedExp > 70) {
      setSaveError('Enter years of experience between 0 and 70.');
      return;
    }
    const parsedFee = Number(consultationFee.trim() || 0);
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      setSaveError('Enter a valid consultation fee.');
      return;
    }

    setSavingContact(true);
    try {
      await mobileApiClient.doctor.updateProfile({
        phone: contactPhone.trim(),
        email: contactEmail.trim(),
        consultationFee: parsedFee,
        bio: doctorBio.trim(),
        experienceYears: Math.round(parsedExp),
        consultationRoom: cabinRoom.trim(),
      });
      updateUser({
        ...(contactEmail.trim() ? { email: contactEmail.trim().toLowerCase() } : {}),
      });
      setSaveSuccess(true);
      await invalidateDoctorCaches();
      setTimeout(() => {
        setEditModalVisible(false);
        setSaveSuccess(false);
      }, 700);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save profile changes.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleToggleDuty = async (val: boolean) => {
    if (!user?.doctorProfileId || togglingStatus) return;
    setTogglingStatus(true);
    try {
      await mobileApiClient.doctor.updateAvailability(val);
      await invalidateDoctorCaches();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update duty status.';
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(msg);
      else Alert.alert('Update Failed', msg);
    } finally {
      setTogglingStatus(false);
    }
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

  const doctorName = profile
    ? `Dr. ${profile.firstName} ${profile.lastName}`
    : user?.firstName
    ? `Dr. ${user.firstName} ${user.lastName || ''}`.trim()
    : 'Dr. Consultant';

  const avatarInitial1 = profile?.firstName?.[0] || user?.firstName?.[0] || 'D';
  const avatarInitial2 = profile?.lastName?.[0] || user?.lastName?.[0] || 'R';
  const avatarInitials = `${avatarInitial1}${avatarInitial2}`.toUpperCase();
  const licenseNum = profile?.licenseNumber || 'N/A';
  const employeeCode = user?.employeeCode || 'EMP-DOC';
  const displayedAvatar = localAvatar || profile?.avatarUrl || user?.avatarUrl || null;
  const experienceYears = profile?.experienceYears ?? 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={workspace.isRefetching}
          onRefresh={() => workspace.refetch()}
          colors={[UyirinaiTheme.colors.primary]}
          tintColor={UyirinaiTheme.colors.primary}
        />
      }
    >
      {workspace.isLoading && !profile ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={UyirinaiTheme.colors.primary} />
          <Text style={styles.loadingText}>Loading doctor profile...</Text>
        </View>
      ) : !profile ? (
        <View style={styles.centerBox}>
          <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
          <Text style={styles.errorText}>Doctor profile record could not be loaded.</Text>
        </View>
      ) : (
        <View style={styles.mobileWrapper}>
          {/* 1. Profile Photo & Credentials Card */}
          <View style={styles.headerCard}>
            <View style={styles.avatarWrapper}>
              <View style={styles.avatarCircle}>
                {displayedAvatar ? (
                  <Image source={{ uri: displayedAvatar }} style={styles.avatarImage} />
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
                accessibilityLabel="Upload or change doctor profile photo"
              >
                {photoUploading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Camera size={16} color="#FFFFFF" />
                )}
              </Pressable>
            </View>

            {photoUploading && <Text style={styles.photoUpdatingText}>Updating profile picture...</Text>}
            {!!photoError && <Text style={styles.photoErrorText}>{photoError}</Text>}
            {!!photoSuccess && <Text style={styles.photoSuccessText}>{photoSuccess}</Text>}

            <Text style={styles.profileName}>{doctorName}</Text>

            <View style={styles.badgePill}>
              <Text style={styles.badgePillText}>
                {profile.specialization} · {experienceYears} yrs exp
              </Text>
            </View>

            <View style={styles.headerActionsRow}>
              <Pressable style={styles.photoActionButton} onPress={handlePickPhoto} disabled={photoUploading}>
                <Camera size={14} color={UyirinaiTheme.colors.secondary} />
                <Text style={styles.photoActionText}>
                  {displayedAvatar ? 'Change Photo' : 'Upload Photo'}
                </Text>
              </Pressable>

              <Pressable style={styles.editHeaderButton} onPress={openEditModal}>
                <Edit3 size={14} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.editHeaderButtonText}>Edit Profile & Experience</Text>
              </Pressable>
            </View>
          </View>

          {/* 2. Personal & Practice Credentials */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionTitleRow}>
                <User size={18} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.sectionTitle}>Professional Details</Text>
              </View>
              <Pressable style={styles.inlineEditBtn} onPress={openEditModal}>
                <Edit3 size={14} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.inlineEditText}>Edit</Text>
              </Pressable>
            </View>

            <View style={styles.detailsGrid}>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Full Name</Text>
                <Text style={styles.gridValue}>{doctorName}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Specialization</Text>
                <Text style={styles.gridValueHighlight}>{profile.specialization || 'General Medicine'}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Medical License</Text>
                <Text style={styles.gridValue}>{licenseNum}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Designation</Text>
                <Text style={styles.gridValue}>
                  {profile.designation?.replace(/_/g, ' ') || 'Consultant Physician'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Years of Experience</Text>
                <Text style={styles.gridValueHighlight}>{experienceYears} Years</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Department</Text>
                <Text style={styles.gridValue}>{profile.department || 'General Medicine'}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Assigned Branch</Text>
                <Text style={styles.gridValue}>{profile.branch || 'Main Branch'}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Employee Code</Text>
                <Text style={styles.gridValue}>{employeeCode}</Text>
              </View>
            </View>

            {!!profile.bio && (
              <View style={styles.bioBox}>
                <Text style={styles.gridLabel}>Clinical Bio</Text>
                <Text style={styles.bioText}>{profile.bio}</Text>
              </View>
            )}
          </View>

          {/* 3. Contact & Practice Information */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionTitleRow}>
                <Phone size={18} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.sectionTitle}>Contact & Room Info</Text>
              </View>
              <Pressable style={styles.inlineEditBtn} onPress={openEditModal}>
                <Edit3 size={14} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.inlineEditText}>Edit</Text>
              </Pressable>
            </View>

            <View style={styles.contactItemRow}>
              <View style={styles.contactIconWrap}>
                <Phone size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>Primary Contact Phone</Text>
                <Text style={styles.contactItemValue}>{contactPhone || 'Not recorded'}</Text>
              </View>
            </View>

            <View style={styles.contactItemRow}>
              <View style={styles.contactIconWrap}>
                <Mail size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>Hospital Email</Text>
                <Text style={styles.contactItemValue}>{contactEmail || 'Not recorded'}</Text>
              </View>
            </View>

            <View style={styles.contactItemRow}>
              <View style={styles.contactIconWrap}>
                <Building2 size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>Consultation Room</Text>
                <Text style={styles.contactItemValue}>{cabinRoom || 'Not assigned'}</Text>
              </View>
            </View>

            <View style={[styles.contactItemRow, { borderBottomWidth: 0 }]}>
              <View style={styles.contactIconWrap}>
                <CreditCard size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>OPD Consultation Fee</Text>
                <Text style={styles.contactItemValue}>₹{consultationFee}</Text>
              </View>
            </View>
          </View>

          {/* 4. Duty & Availability Settings */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Stethoscope size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Duty & Availability</Text>
            </View>

            <View style={styles.dutyBox}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.dutyTitle}>Consultation Availability Today</Text>
                <Text style={styles.dutySubtitle}>
                  {profile.isAvailableToday
                    ? 'Active · Ready to accept OPD walk-ins & scheduled appointments'
                    : 'Off Duty · OPD queue paused for consultations'}
                </Text>
              </View>
              {togglingStatus ? (
                <ActivityIndicator size="small" color={UyirinaiTheme.colors.primary} />
              ) : (
                <Switch
                  value={profile.isAvailableToday}
                  onValueChange={handleToggleDuty}
                  trackColor={{ false: '#E2E8F0', true: UyirinaiTheme.colors.primaryLight }}
                  thumbColor={profile.isAvailableToday ? UyirinaiTheme.colors.primary : '#94A3B8'}
                />
              )}
            </View>

            <Pressable
              style={styles.navActionRow}
              onPress={() => router.push('/(doctor)/schedule')}
            >
              <View style={styles.navIconWrap}>
                <Clock size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.navActionTitle}>Duty Hours & OPD Schedule</Text>
                <Text style={styles.navActionSub}>View or edit weekly working hours</Text>
              </View>
              <ChevronRight size={17} color="#94A3B8" />
            </Pressable>
          </View>

          {/* 5. Academic Qualifications */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Briefcase size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Degrees & Qualifications</Text>
            </View>

            {profile.qualifications && profile.qualifications.length > 0 ? (
              profile.qualifications.map((q) => (
                <View key={q.id} style={styles.qualRow}>
                  <Text style={styles.qualDegree}>{q.degree}</Text>
                  <Text style={styles.qualInst}>
                    {q.institution} ({q.yearPassed})
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.noLeaveText}>No qualifications recorded yet.</Text>
            )}
          </View>

          {/* 6. Leave Requests & History (Single Unified Section) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <CalendarClock size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Leave Requests & History</Text>
            </View>

            <Pressable
              style={styles.navActionRow}
              accessibilityRole="button"
              onPress={() => router.push('/(doctor)/leaves')}
            >
              <View style={styles.navIconWrap}>
                <CalendarClock size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.navActionTitle}>Leave Requests & History</Text>
                <Text style={styles.navActionSub}>
                  Submit new leave requests and view approved, pending & rejected leaves ({profile.leaves?.length ?? 0})
                </Text>
              </View>
              <ChevronRight size={17} color="#94A3B8" />
            </Pressable>
          </View>

          {/* 7. Log Out Button */}
          <Pressable
            style={styles.logoutBtn}
            onPress={() => void handleLogout()}
            disabled={loggingOut}
          >
            {loggingOut ? (
              <ActivityIndicator size="small" color="#EF4444" />
            ) : (
              <>
                <LogOut size={16} color="#EF4444" />
                <Text style={styles.logoutBtnText}>Sign Out from Workspace</Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      {/* Edit Profile & Experience Modal */}
      <Modal visible={editModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile & Practice</Text>
              <Pressable onPress={() => setEditModalVisible(false)} hitSlop={10}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {saveSuccess ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={32} color="#16A34A" />
                <Text style={styles.successText}>Profile updated successfully!</Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 450 }}>
                {!!saveError && (
                  <View style={styles.errorBanner}>
                    <AlertCircle size={14} color="#DC2626" />
                    <Text style={styles.errorBannerText}>{saveError}</Text>
                  </View>
                )}

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Years of Clinical Experience</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. 8"
                    value={experienceYearsInput}
                    onChangeText={setExperienceYearsInput}
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Primary Phone Number</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="+91 ..."
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Hospital Email Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="doctor@hospital.org"
                    value={contactEmail}
                    onChangeText={setContactEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Consultation Room / Cabin</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="e.g. Room 104, OPD Block B"
                    value={cabinRoom}
                    onChangeText={setCabinRoom}
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>OPD Consultation Fee (₹)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="500"
                    value={consultationFee}
                    onChangeText={setConsultationFee}
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Professional Bio / Notes</Text>
                  <TextInput
                    style={[styles.modalInput, { minHeight: 68 }]}
                    placeholder="Brief clinical background & focus areas..."
                    value={doctorBio}
                    onChangeText={setDoctorBio}
                    multiline
                    numberOfLines={3}
                  />
                </View>

                <Pressable
                  style={styles.modalSubmitBtn}
                  onPress={handleSaveProfile}
                  disabled={savingContact}
                >
                  {savingContact ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSubmitBtnText}>Save Profile Changes</Text>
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
  mobileWrapper: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 14 },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
  },
  avatarWrapper: { position: 'relative', marginBottom: 12 },
  avatarCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: UyirinaiTheme.colors.primary,
    overflow: 'hidden',
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%', borderRadius: 46 },
  avatarFallback: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontSize: 32, fontWeight: '800', color: UyirinaiTheme.colors.primaryDark },
  cameraButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: UyirinaiTheme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  photoUpdatingText: { fontSize: 12, color: UyirinaiTheme.colors.primary, fontWeight: '600', marginBottom: 6 },
  photoErrorText: { fontSize: 12, color: UyirinaiTheme.colors.error, fontWeight: '600', marginBottom: 6 },
  photoSuccessText: { fontSize: 12, color: '#16A34A', fontWeight: '700', marginBottom: 6 },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  badgePill: {
    backgroundColor: '#E0F2F1',
    borderWidth: 1,
    borderColor: '#B2DFDB',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 12,
  },
  badgePillText: { fontSize: 12.5, fontWeight: '700', color: '#00695C' },
  headerActionsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  photoActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#E0F2F1',
    borderWidth: 1,
    borderColor: '#B2DFDB',
  },
  photoActionText: { fontSize: 12.5, fontWeight: '700', color: '#00695C' },
  editHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#E8F1FC',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  editHeaderButtonText: { fontSize: 12.5, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: UyirinaiTheme.borderRadius.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderDefault,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionHeaderBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  inlineEditBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inlineEditText: { fontSize: 12, fontWeight: '700', color: UyirinaiTheme.colors.primary },
  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  gridLabel: { fontSize: 11, fontWeight: '600', color: '#64748B', marginBottom: 3 },
  gridValue: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  gridValueHighlight: { fontSize: 13, fontWeight: '800', color: UyirinaiTheme.colors.primary },
  bioBox: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bioText: { fontSize: 12.5, color: '#334155', lineHeight: 18 },
  contactItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  contactIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTextWrap: { flex: 1 },
  contactItemLabel: { fontSize: 11, fontWeight: '600', color: '#64748B', marginBottom: 2 },
  contactItemValue: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  dutyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  dutyTitle: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  dutySubtitle: { fontSize: 11, color: '#64748B', marginTop: 2 },
  navActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  navIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navActionTitle: { fontSize: 13.5, fontWeight: '800', color: UyirinaiTheme.colors.textPrimary },
  navActionSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  qualRow: {
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qualDegree: { fontSize: 13, fontWeight: '700', color: UyirinaiTheme.colors.textPrimary },
  qualInst: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  noLeaveText: { fontSize: 12, color: '#94A3B8' },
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
  logoutBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxWidth: 460,
    padding: 18,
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
  successBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24, gap: 8 },
  successText: { fontSize: 14, fontWeight: '700', color: '#16A34A', textAlign: 'center' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  errorBannerText: { fontSize: 12, color: '#991B1B', fontWeight: '600', flex: 1 },
  centerBox: { padding: 36, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 13, color: '#64748B' },
  errorText: { fontSize: 13, color: UyirinaiTheme.colors.error },
});
