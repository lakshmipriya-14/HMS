import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  AlertCircle,
  Boxes,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Edit3,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Pill,
  RotateCcw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../hooks/useAuth';
import { UyirinaiTheme } from '../../constants/theme';
import { apiRequest } from '../../services/api';

export default function PharmacyProfileScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const [loggingOut, setLoggingOut] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(user?.avatarUrl || null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Contact edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [contactPhone, setContactPhone] = useState(user?.phone || '+91 98765 43214');
  const [contactEmail, setContactEmail] = useState(user?.email || 'pharmacy@uyirinai.com');
  const [counterDesk, setCounterDesk] = useState('Central Pharmacy Dispense Counter 03');
  const [shiftTime, setShiftTime] = useState('Day Dispense Shift (08:00 AM – 04:00 PM)');
  const [savingContact, setSavingContact] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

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
          setLocalAvatar(dataUrl);
          await apiRequest('/patients/me/photo', {
            method: 'PATCH',
            body: { photo: dataUrl },
          }).catch(() => null);
        }
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Photo selection cancelled.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSaveContact = () => {
    setSavingContact(true);
    setTimeout(() => {
      setSavingContact(false);
      setSaveSuccess(true);
      setTimeout(() => {
        setEditModalVisible(false);
        setSaveSuccess(false);
      }, 800);
    }, 400);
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

  const staffName = `${user?.firstName || 'Karthik'} ${user?.lastName || 'Raja'}`.trim();
  const avatarInitials = `${user?.firstName?.[0] || 'K'}${user?.lastName?.[0] || 'R'}`.toUpperCase();
  const licenseNumber = 'TN-PH-49201';
  const employeeCode = (user as any)?.employeeCode || 'EMP-PHARM-01';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
      <View style={styles.mobileWrapper}>
        {/* 1. Header Card matching Patient Profile */}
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
            <Text style={styles.badgePillText}>PHARMACIST · LIC: {licenseNumber}</Text>
          </View>

          <Pressable style={styles.editHeaderButton} onPress={() => setEditModalVisible(true)}>
            <Edit3 size={15} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.editHeaderButtonText}>Edit Contact Details</Text>
          </Pressable>
        </View>

        {/* 2. Personal & Pharmacy Assignment Details */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <User size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.sectionTitle}>Pharmacy Credentials & Station</Text>
          </View>

          <View style={styles.detailsGrid}>
            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Full Legal Name</Text>
              <Text style={styles.gridValue}>{staffName}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Clinical Designation</Text>
              <Text style={styles.gridValueHighlight}>Registered Pharmacist</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Pharmacy License</Text>
              <Text style={styles.gridValue}>{licenseNumber}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Dispensing Counter</Text>
              <Text style={styles.gridValue}>{counterDesk}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Assigned Branch</Text>
              <Text style={styles.gridValue}>Madurai Main Branch</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Operating Shift</Text>
              <Text style={styles.gridValue}>{shiftTime}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Employee ID</Text>
              <Text style={styles.gridValue}>{employeeCode}</Text>
            </View>

            <View style={styles.gridItem}>
              <Text style={styles.gridLabel}>Formulary Authority</Text>
              <Text style={[styles.gridValue, { color: '#047857' }]}>Full Schedule H</Text>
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
            <Pressable style={styles.inlineEditBtn} onPress={() => setEditModalVisible(true)}>
              <Edit3 size={14} color={UyirinaiTheme.colors.primary} />
              <Text style={styles.inlineEditText}>Edit</Text>
            </Pressable>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Phone size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Counter Ext / Contact Phone</Text>
              <Text style={styles.contactItemValue}>{contactPhone}</Text>
            </View>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Mail size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Hospital Pharmacy Email</Text>
              <Text style={styles.contactItemValue}>{contactEmail}</Text>
            </View>
          </View>

          <View style={styles.contactItemRow}>
            <View style={styles.contactIconWrap}>
              <Building2 size={16} color={UyirinaiTheme.colors.primary} />
            </View>
            <View style={styles.contactTextWrap}>
              <Text style={styles.contactItemLabel}>Dispensary Station</Text>
              <Text style={styles.contactItemValue}>Ground Floor Central Pharmacy Block</Text>
            </View>
          </View>
        </View>

        {/* 4. Pharmacy Quick Actions */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <ShieldCheck size={18} color={UyirinaiTheme.colors.primary} />
            <Text style={styles.sectionTitle}>Pharmacy Operations</Text>
          </View>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(pharmacy)' as any)}>
            <View style={styles.actionLeft}>
              <Pill size={18} color={UyirinaiTheme.colors.primary} />
              <View>
                <Text style={styles.actionTitle}>Active Prescription Dispensing Queue</Text>
                <Text style={styles.actionSub}>Fulfill doctor digital prescriptions</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#94A3B8" />
          </Pressable>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(pharmacy)/inventory' as any)}>
            <View style={styles.actionLeft}>
              <Boxes size={18} color="#059669" />
              <View>
                <Text style={[styles.actionTitle, { color: '#059669' }]}>Stock & Expiry Audit Control</Text>
                <Text style={styles.actionSub}>Track batch numbers, shelf stock, and alerts</Text>
              </View>
            </View>
            <ChevronRight size={16} color="#94A3B8" />
          </Pressable>

          <Pressable style={styles.actionRow} onPress={() => router.push('/(pharmacy)/returns' as any)}>
            <View style={styles.actionLeft}>
              <RotateCcw size={18} color={UyirinaiTheme.colors.primary} />
              <View>
                <Text style={styles.actionTitle}>Returns & Wastage Audit</Text>
                <Text style={styles.actionSub}>Log damaged, expired, or returned medicines</Text>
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
              <Text style={styles.logoutBtnText}>Sign Out from Pharmacy Terminal</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Edit Modal */}
      <Modal visible={editModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Pharmacy Contact Details</Text>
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
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 360 }}>
                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Counter Contact Phone</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={contactPhone}
                    onChangeText={setContactPhone}
                    keyboardType="phone-pad"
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

                <View style={styles.modalInputGroup}>
                  <Text style={styles.modalLabel}>Dispense Counter Location</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={counterDesk}
                    onChangeText={setCounterDesk}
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
  successBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24, gap: 8 },
  successText: { fontSize: 14, fontWeight: '700', color: '#059669', textAlign: 'center' },
});
