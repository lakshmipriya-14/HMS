import React, { useState, useEffect } from 'react';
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
import * as ImagePicker from 'expo-image-picker';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  FileText,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { useDoctorWorkspace } from '../../hooks/useDoctorWorkspace';
import { apiRequest } from '../../services/api';
import { UyirinaiTheme } from '../../constants/theme';

export default function DoctorProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const workspace = useDoctorWorkspace();
  const profile = workspace.data?.profile;

  // Local state
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Contact edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [cabinRoom, setCabinRoom] = useState('Cabin 104, OPD Block B');
  const [consultationFee, setConsultationFee] = useState('500');
  const [doctorBio, setDoctorBio] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Leave Request Modal
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Sync profile details when loaded
  useEffect(() => {
    if (profile) {
      const p = profile as any;
      if (p.avatarUrl) {
        setLocalAvatar(p.avatarUrl);
      }
      setContactPhone(p.phone || '+91 98765 43210');
      setContactEmail(p.email || user?.email || 'doctor@uyirinai.test');
      if (p.consultationFee) {
        setConsultationFee(String(p.consultationFee));
      }
      if (p.bio) {
        setDoctorBio(p.bio);
      }
    }
  }, [profile, user]);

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
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        } else if (asset.base64) {
          dataUrl = `data:image/jpeg;base64,${asset.base64}`;
        }

        if (dataUrl) {
          setLocalAvatar(dataUrl);
          await apiRequest('/doctors/me/photo', {
            method: 'PATCH',
            body: { photo: dataUrl },
          });
          await workspace.refetch();
        }
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Photo selection cancelled or failed.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const openEditModal = () => {
    setSaveSuccess(false);
    setEditModalVisible(true);
  };

  const handleSaveContact = async () => {
    setSavingContact(true);
    try {
      await apiRequest('/doctors/me/contact', {
        method: 'PATCH',
        body: {
          phone: contactPhone.trim(),
          email: contactEmail.trim(),
          consultationFee: parseFloat(consultationFee) || 500,
          bio: doctorBio.trim(),
        },
      });
      setSaveSuccess(true);
      await workspace.refetch();
      setTimeout(() => {
        setEditModalVisible(false);
        setSaveSuccess(false);
      }, 900);
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Could not save details.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleToggleDuty = async (val: boolean) => {
    if (!user?.doctorProfileId || togglingStatus) return;
    setTogglingStatus(true);
    try {
      await apiRequest(`/doctors/${encodeURIComponent(user.doctorProfileId)}/schedule`, {
        method: 'PATCH',
        body: { isAvailableToday: val },
      });
      await workspace.refetch();
      Alert.alert(
        'Duty Status Updated',
        val
          ? 'You are now marked ON DUTY and available for new OPD consultations.'
          : 'You are now marked OFF DUTY. OPD appointment queue is paused.'
      );
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleRequestLeave = async () => {
    if (!leaveStartDate.trim() || !leaveEndDate.trim() || !leaveReason.trim()) {
      Alert.alert('Required', 'Please fill start date, end date (YYYY-MM-DD), and leave reason.');
      return;
    }

    setSubmittingLeave(true);
    try {
      await apiRequest('/doctors/me/leaves', {
        method: 'POST',
        body: {
          startDate: leaveStartDate.trim(),
          endDate: leaveEndDate.trim(),
          reason: leaveReason.trim(),
        },
      });
      setLeaveModalOpen(false);
      setLeaveStartDate('');
      setLeaveEndDate('');
      setLeaveReason('');
      await workspace.refetch();
      Alert.alert('Leave Submitted', 'Leave request recorded and submitted for administrator review.');
    } catch (err) {
      Alert.alert('Leave Request Failed', err instanceof Error ? err.message : 'Could not submit leave.');
    } finally {
      setSubmittingLeave(false);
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
  const avatarInitial2 = profile?.lastName?.[0] || user?.lastName?.[0] || 'P';
  const avatarInitials = `${avatarInitial1}${avatarInitial2}`.toUpperCase();

  const licenseNum = profile?.licenseNumber || 'TN-MC-38491';
  const employeeCode = (user as any)?.employeeCode || (profile as any)?.employeeCode || 'EMP-DOC-01';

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
          <Text style={styles.loadingText}>Loading doctor credentials...</Text>
        </View>
      ) : !profile ? (
        <View style={styles.centerBox}>
          <AlertCircle size={36} color={UyirinaiTheme.colors.error} />
          <Text style={styles.errorText}>Doctor profile record could not be loaded.</Text>
        </View>
      ) : (
        <View style={styles.mobileWrapper}>
          {/* 1. Profile Photo & Credentials Header Card (Identical to Patient Profile pattern) */}
          <View style={styles.headerCard}>
            <View style={styles.avatarWrapper}>
              <View style={styles.avatarCircle}>
                {localAvatar || profile.avatarUrl ? (
                  <Image
                    source={{ uri: localAvatar || profile.avatarUrl }}
                    style={styles.avatarImage}
                  />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarInitials}>{avatarInitials}</Text>
                  </View>
                )}
              </View>

              {/* Overlapping Camera Upload Button Badge */}
              <Pressable
                style={styles.cameraButton}
                onPress={handlePickPhoto}
                disabled={photoUploading}
                accessibilityLabel="Change doctor profile photo"
              >
                {photoUploading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Camera size={16} color="#FFFFFF" />
                )}
              </Pressable>
            </View>

            {photoUploading && (
              <Text style={styles.photoUpdatingText}>Uploading profile picture...</Text>
            )}
            {!!photoError && <Text style={styles.photoErrorText}>{photoError}</Text>}

            {/* Doctor Full Name */}
            <Text style={styles.profileName}>{doctorName}</Text>

            {/* Medical Registration Number Badge Pill */}
            <View style={styles.badgePill}>
              <Text style={styles.badgePillText}>REG: {licenseNum}</Text>
            </View>

            {/* Edit Contact Details Outline Button */}
            <Pressable style={styles.editHeaderButton} onPress={openEditModal}>
              <Edit3 size={15} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.editHeaderButtonText}>Edit Contact Details</Text>
            </Pressable>
          </View>

          {/* 2. Personal Details Section Card */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <User size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Personal Details</Text>
            </View>

            <View style={styles.detailsGrid}>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Full Legal Name</Text>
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
                <Text style={styles.gridLabel}>Clinical Experience</Text>
                <Text style={styles.gridValue}>{profile.experienceYears || 8} Years</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Department</Text>
                <Text style={styles.gridValue}>{profile.department || 'General Medicine'}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Assigned Branch</Text>
                <Text style={styles.gridValue}>{profile.branch || 'Madurai Main Branch'}</Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Employee Code</Text>
                <Text style={styles.gridValue}>{employeeCode}</Text>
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
                <Text style={styles.contactItemValue}>{contactPhone}</Text>
              </View>
            </View>

            <View style={styles.contactItemRow}>
              <View style={styles.contactIconWrap}>
                <Mail size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>Hospital Email</Text>
                <Text style={styles.contactItemValue}>{contactEmail}</Text>
              </View>
            </View>

            <View style={styles.contactItemRow}>
              <View style={styles.contactIconWrap}>
                <Building2 size={16} color={UyirinaiTheme.colors.primary} />
              </View>
              <View style={styles.contactTextWrap}>
                <Text style={styles.contactItemLabel}>Consultation Cabin</Text>
                <Text style={styles.contactItemValue}>{cabinRoom}</Text>
              </View>
            </View>

            <View style={styles.contactItemRow}>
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
              <Text style={styles.sectionTitle}>Duty & Practice Settings</Text>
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

            <View style={styles.detailsGrid}>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Slot Duration</Text>
                <Text style={styles.gridValue}>{profile.consultationDurationMin || 15} Min</Text>
              </View>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>IPD Inpatient Access</Text>
                <Text style={[styles.gridValue, { color: '#047857' }]}>Active Assigned</Text>
              </View>
            </View>
          </View>

          {/* 5. Working Hours & OPD Schedule */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Clock size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>OPD Schedule & Working Days</Text>
            </View>

            {profile.schedules && profile.schedules.length > 0 ? (
              profile.schedules.map((s: any) => (
                <View key={s.id} style={styles.scheduleRow}>
                  <Text style={styles.schedDay}>{s.dayOfWeek}</Text>
                  <Text style={styles.schedTime}>
                    {s.startTime} – {s.endTime}
                  </Text>
                </View>
              ))
            ) : (
              <View style={styles.scheduleRow}>
                <Text style={styles.schedDay}>MONDAY – SATURDAY</Text>
                <Text style={styles.schedTime}>09:00 AM – 04:00 PM</Text>
              </View>
            )}
          </View>

          {/* 6. Academic Qualifications */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Briefcase size={18} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.sectionTitle}>Degrees & Qualifications</Text>
            </View>

            {profile.qualifications && profile.qualifications.length > 0 ? (
              profile.qualifications.map((q: any) => (
                <View key={q.id} style={styles.qualRow}>
                  <Text style={styles.qualDegree}>{q.degree}</Text>
                  <Text style={styles.qualInst}>
                    {q.institution} ({q.yearPassed})
                  </Text>
                </View>
              ))
            ) : (
              <View style={styles.qualRow}>
                <Text style={styles.qualDegree}>MBBS, MD ({profile.specialization})</Text>
                <Text style={styles.qualInst}>Madurai Medical College</Text>
              </View>
            )}
          </View>

          {/* 7. Leave Management */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionTitleRow}>
                <Calendar size={18} color={UyirinaiTheme.colors.primary} />
                <Text style={styles.sectionTitle}>Leave History & Requests</Text>
              </View>
              <Pressable
                style={styles.requestLeaveBtn}
                onPress={() => setLeaveModalOpen(true)}
              >
                <Plus size={12} color="#FFFFFF" />
                <Text style={styles.requestLeaveBtnText}>Apply Leave</Text>
              </Pressable>
            </View>

            {profile.leaves && profile.leaves.length > 0 ? (
              profile.leaves.slice(0, 3).map((l: any) => (
                <View key={l.id} style={styles.leaveRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.leaveDates}>
                      {l.startDate?.slice(0, 10)} to {l.endDate?.slice(0, 10)}
                    </Text>
                    <Text style={styles.leaveReason}>{l.reason}</Text>
                  </View>
                  <View
                    style={[
                      styles.leaveBadge,
                      l.isApproved ? styles.approvedBadge : styles.pendingBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.leaveBadgeText,
                        l.isApproved ? { color: '#047857' } : { color: '#B45309' },
                      ]}
                    >
                      {l.isApproved ? 'Approved' : 'Pending'}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.noLeaveText}>No leave requests recorded.</Text>
            )}
          </View>

          {/* 8. Log Out Button */}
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

      {/* Edit Contact Details Modal */}
      <Modal visible={editModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Contact Details</Text>
              <Pressable onPress={() => setEditModalVisible(false)} hitSlop={10}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            {saveSuccess ? (
              <View style={styles.successBox}>
                <CheckCircle2 size={32} color="#059669" />
                <Text style={styles.successText}>Contact details updated successfully!</Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Primary Phone Number</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="+91 98765 43210"
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Hospital Email Address</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="doctor@uyirinai.test"
                    value={contactEmail}
                    onChangeText={setContactEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Consultation Cabin / Room</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Room 104, OPD Block B"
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
                    style={[styles.modalInput, { minHeight: 60 }]}
                    placeholder="Consultant specialist in outpatient and inpatient clinical care..."
                    value={doctorBio}
                    onChangeText={setDoctorBio}
                    multiline
                    numberOfLines={2}
                  />
                </View>

                <Pressable
                  style={styles.modalSubmitBtn}
                  onPress={handleSaveContact}
                  disabled={savingContact}
                >
                  {savingContact ? (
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

      {/* Leave Application Modal */}
      <Modal visible={leaveModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Apply for Leave</Text>
              <Pressable onPress={() => setLeaveModalOpen(false)} hitSlop={10}>
                <X size={20} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>Start Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="2026-12-10"
                value={leaveStartDate}
                onChangeText={setLeaveStartDate}
              />
            </View>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>End Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="2026-12-12"
                value={leaveEndDate}
                onChangeText={setLeaveEndDate}
              />
            </View>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>Reason for Leave</Text>
              <TextInput
                style={[styles.modalInput, { minHeight: 60 }]}
                placeholder="Conference attendance / CME / Personal..."
                multiline
                numberOfLines={2}
                value={leaveReason}
                onChangeText={setLeaveReason}
              />
            </View>

            <Pressable
              style={styles.modalSubmitBtn}
              onPress={handleRequestLeave}
              disabled={submittingLeave}
            >
              {submittingLeave ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.modalSubmitBtnText}>Submit Leave Request</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  mobileWrapper: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 14,
  },

  /* Header Card - Identical to Patient Profile */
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
  avatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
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
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 45,
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: UyirinaiTheme.colors.softLilac,
  },
  avatarInitials: {
    fontSize: 32,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primaryDark,
  },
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
  photoUpdatingText: {
    fontSize: 12,
    color: UyirinaiTheme.colors.primary,
    fontWeight: '600',
    marginBottom: 6,
  },
  photoErrorText: {
    fontSize: 12,
    color: UyirinaiTheme.colors.error,
    fontWeight: '600',
    marginBottom: 6,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  badgePill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 12,
  },
  badgePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#047857',
  },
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
  editHeaderButtonText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primaryDark,
  },

  /* Section Cards */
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
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionHeaderBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  inlineEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.primary,
  },

  /* Grid details */
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridItem: {
    width: '48%',
    backgroundColor: UyirinaiTheme.colors.secondaryBackground,
    borderRadius: UyirinaiTheme.borderRadius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: UyirinaiTheme.colors.borderLight,
  },
  gridLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: UyirinaiTheme.colors.textMuted,
    marginBottom: 3,
  },
  gridValue: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  gridValueHighlight: {
    fontSize: 13,
    fontWeight: '800',
    color: UyirinaiTheme.colors.primary,
  },

  /* Contact Items */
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
  contactTextWrap: {
    flex: 1,
  },
  contactItemLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: UyirinaiTheme.colors.textMuted,
    marginBottom: 2,
  },
  contactItemValue: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },

  /* Duty Box */
  dutyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  dutyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  dutySubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },

  /* Schedules & Qualifications */
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  schedDay: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  schedTime: {
    fontSize: 12,
    color: UyirinaiTheme.colors.primary,
    fontWeight: '700',
  },
  qualRow: {
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  qualDegree: {
    fontSize: 13,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  qualInst: {
    fontSize: 11,
    color: '#64748B',
  },

  /* Leave Management */
  requestLeaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: UyirinaiTheme.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  requestLeaveBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  leaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 8,
  },
  leaveDates: {
    fontSize: 12,
    fontWeight: '700',
    color: UyirinaiTheme.colors.textPrimary,
  },
  leaveReason: {
    fontSize: 11,
    color: '#64748B',
  },
  leaveBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  approvedBadge: { backgroundColor: '#DCFCE7' },
  pendingBadge: { backgroundColor: '#FEF3C7' },
  leaveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  noLeaveText: {
    fontSize: 12,
    color: '#94A3B8',
  },

  /* Logout Button */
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
  logoutBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#EF4444',
  },

  /* Modals */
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
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: UyirinaiTheme.colors.textPrimary,
  },
  modalInputGroup: {
    gap: 4,
    marginBottom: 10,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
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
  modalSubmitBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13.5,
  },
  successBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  successText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    textAlign: 'center',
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
  errorText: {
    fontSize: 13,
    color: UyirinaiTheme.colors.error,
  },
});
