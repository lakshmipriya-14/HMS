import {
  AdmissionStatus,
  AppointmentSource,
  AppointmentStatus,
  AppointmentType,
  BedStatus,
  BedType,
  BloodGroup,
  ClaimStatus,
  ConsultationStatus,
  DoctorDesignation,
  EmergencySeverity,
  Gender,
  InvoiceStatus,
  PaymentMethod,
  Priority,
  RadiologyStatus,
  Role,
  SampleStatus,
  TripStatus,
} from './enums.js';

// Auth DTOs
export interface LoginRequestDto {
  email: string;
  password: string;
  selectedRole?: Role;
}

export interface AuthUserDto {
  id: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  role: Role;
  roles: Role[];
  permissions: string[];
  hospitalId?: string;
  hospitalName?: string;
  branchId?: string;
  branchName?: string;
  departmentId?: string;
  doctorProfileId?: string;
  patientProfileId?: string;
  nurseProfileId?: string;
  employeeId?: string;
  employeeCode?: string;
  avatarUrl?: string;
}

export interface SwitchRoleRequestDto {
  role: Role;
}

export interface LoginResponseDto {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUserDto;
}

export interface RefreshTokenRequestDto {
  refreshToken: string;
}

export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
}

export interface PasswordResetProof {
  challengeId: string;
  resetToken: string;
}

export interface AuthSessionSummaryDto {
  id: string;
  issuedAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface SuperAdminDashboardDto {
  branches: number;
  activeBranches: number;
  inactiveBranches: number;
  admins: number;
  activeAdmins?: number;
  inactiveAdmins?: number;
  totalUsers?: number;
  employees: number;
  doctors: number;
  departments: number;
  patients: number;
  usersByRole?: Record<string, number>;
  branchWiseStats?: {
    id: string;
    name: string;
    code: string;
    city?: string;
    isActive: boolean;
    departmentCount: number;
    doctorCount: number;
    employeeCount: number;
    patientCount?: number;
  }[];
  recentActivities?: {
    id: string;
    action: string;
    resource: string;
    resourceId?: string | null;
    userEmail: string;
    userRole: string;
    createdAt: string;
    branchName?: string | null;
    details?: any;
  }[];
  pendingActions?: {
    pendingAppointmentRequests: number;
    inactiveBranches: number;
    unassignedAdmins: number;
  };
}

// Patient DTOs
export interface RegisterPatientDto {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: Gender;
  bloodGroup?: BloodGroup;
  email?: string;
  phone: string;
  nationalId?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  allergies?: string[];
  medicalHistoryNotes?: string;
  hospitalId: string;
  branchId?: string;
  registrationBranchId?: string;
}

export interface PatientSearchQueryDto {
  query?: string;
  uhid?: string;
  phone?: string;
  email?: string;
  page?: number;
  limit?: number;
}

export interface UpdatePatientDto {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  dateOfBirth?: string;
  gender?: Gender;
  bloodGroup?: BloodGroup;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  allergies?: string[];
  medicalHistoryNotes?: string;
}

// Appointment DTOs
export interface CreateAppointmentDto {
  requestId?: string;
  patientId: string;
  doctorId: string;
  departmentId: string;
  hospitalId: string;
  branchId?: string;
  appointmentDate: string;
  appointmentTime: string;
  appointmentType: AppointmentType;
  reasonForVisit: string;
  priority?: Priority;
  source?: AppointmentSource;
}

export interface AppointmentSlotItemDto {
  time: string;
  endTime: string;
  available: boolean;
  reason?: 'BOOKED' | 'ON_LEAVE' | 'CAPACITY_FULL' | 'PAST_TIME';
}

export interface DoctorSlotAvailabilityDto {
  doctorId: string;
  branchId: string;
  date: string;
  dayOfWeek: string;
  isOnLeave: boolean;
  consultationDurationMin: number;
  slots: AppointmentSlotItemDto[];
}

export interface BookingOptionsDto {
  branches: {
    id: string;
    name: string;
    code: string;
    city: string;
    address: string;
    phone: string;
    hospital: { id: string; name: string };
  }[];
  departments: {
    id: string;
    name: string;
    code: string;
    branchId: string;
  }[];
  doctors: {
    id: string;
    designation: string;
    specialization: string;
    consultationFee: number;
    consultationDurationMin: number;
    isAvailableToday: boolean;
    branchId: string;
    departmentId: string;
    branch: { id: string; name: string; city?: string; hospital?: { name: string } };
    department: { id: string; name: string; code: string };
    employee: { user: { firstName: string; lastName: string } };
    schedules: { id: string; dayOfWeek: string; startTime: string; endTime: string; maxPatients: number }[];
  }[];
}

export interface RescheduleAppointmentDto {
  appointmentDate: string;
  appointmentTime: string;
  reason?: string;
}

export interface CancelAppointmentDto {
  reason?: string;
}

export interface CheckInAppointmentDto {
  appointmentId: string;
  vitals?: RecordVitalsDto;
}

// Doctor & Consultation DTOs
export interface CreateConsultationDto {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  chiefComplaint: string;
  historyOfPresentIllness?: string;
  physicalExaminationNotes?: string;
  diagnosisNotes: string;
  icd10Codes?: string[];
  treatmentPlan: string;
  followUpDate?: string;
  admissionRecommended?: boolean;
  admissionDepartmentId?: string;
  admissionWardId?: string;
  admissionNotes?: string;
}

export interface PrescriptionItemDto {
  medicineId: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions: string;
  route?: string;
}

export interface CreatePrescriptionDto {
  patientId: string;
  doctorId: string;
  consultationId?: string;
  appointmentId?: string;
  notes?: string;
  items: PrescriptionItemDto[];
}

// Nursing DTOs
export interface RecordVitalsDto {
  patientId: string;
  admissionId?: string;
  temperature?: number;
  systolicBp?: number;
  diastolicBp?: number;
  pulseRate?: number;
  respiratoryRate?: number;
  oxygenSaturation?: number;
  weightKg?: number;
  heightCm?: number;
  bloodSugarMgDl?: number;
  notes?: string;
}

export interface CreateNursingTaskDto {
  patientId: string;
  admissionId: string;
  nurseId?: string;
  taskTitle: string;
  taskDescription: string;
  dueTime: string;
  priority: Priority;
}

export interface AdministerMedicationDto {
  prescriptionItemId: string;
  patientId: string;
  administeredDose: string;
  notes?: string;
}

// Laboratory DTOs
export type LabWorkflowStatus =
  | 'ORDERED'
  | 'PAYMENT_PENDING'
  | 'SCHEDULED'
  | 'SAMPLE_COLLECTION_PENDING'
  | 'COLLECTED'
  | 'PROCESSING'
  | 'RESULTS_ENTERED'
  | 'AWAITING_VERIFICATION'
  | 'VERIFICATION_REJECTED'
  | 'VERIFIED'
  | 'PUBLISHED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PARTIALLY_COMPLETED'
  | 'REPORT_AMENDED'
  | 'REJECTED';

export interface CreateLabOrderDto {
  patientId: string;
  doctorId?: string;
  encounterId?: string;
  clinicalNotes?: string;
  priority: Priority | string;
  testIds: string[];
}

export interface EnterLabResultItemDto {
  testParameterId: string;
  measuredValue: string;
  unit: string;
  referenceRange: string;
  isAbnormal: boolean;
  isCritical: boolean;
  remarks?: string;
}

export interface EnterLabResultsDto {
  orderId: string;
  results: EnterLabResultItemDto[];
  technicianNotes?: string;
  submitForVerification?: boolean;
}

// Pharmacy DTOs
export interface DispensePrescriptionDto {
  prescriptionId: string;
  pharmacistId: string;
  items: {
    prescriptionItemId: string;
    batchId: string;
    dispensedQuantity: number;
  }[];
  dispensingNotes?: string;
}

export interface AdjustStockDto {
  medicineId: string;
  batchId?: string;
  quantityChange: number;
  reason: string;
}

// Radiology DTOs
export interface CreateRadiologyOrderDto {
  patientId: string;
  doctorId?: string;
  testId: string;
  priority: Priority | string;
  clinicalIndication: string;
  specialInstructions?: string;
}

export interface UploadRadiologyReportDto {
  orderId: string;
  findings: string;
  impression: string;
  criticalAlert: boolean;
  imageUrl?: string;
}

// Wards & Admissions DTOs
export interface AdmitPatientDto {
  patientId: string;
  admittingDoctorId: string;
  wardId: string;
  bedId: string;
  admissionReason: string;
  initialDiagnosis: string;
  estimatedStayDays?: number;
}

export interface TransferBedDto {
  admissionId: string;
  targetWardId: string;
  targetBedId: string;
  reason: string;
}

export interface DischargePatientDto {
  admissionId: string;
  dischargeSummary: string;
  followUpInstructions?: string;
  medicationOnDischarge?: string;
  dischargeType?: 'NORMAL' | 'LAMA' | 'REFERRED' | 'DEATH';
  finalDiagnosis?: string;
}

export interface DoctorRoundNoteDto {
  admissionId: string;
  progressNote: string;
  diagnosisUpdate?: string;
  treatmentPlanUpdate?: string;
  followUpInstructions?: string;
}

export interface AdvancePaymentDto {
  admissionId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  notes?: string;
}

export interface IPDBillingCalculationDto {
  admissionId: string;
}

// Billing & Insurance DTOs
export interface InvoiceItemDto {
  description: string;
  category: 'CONSULTATION' | 'LAB' | 'RADIOLOGY' | 'PHARMACY' | 'ROOM' | 'PROCEDURE';
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  referenceId?: string;
}

export interface CreateInvoiceDto {
  patientId: string;
  hospitalId?: string;
  branchId?: string;
  admissionId?: string;
  appointmentId?: string;
  items: InvoiceItemDto[];
  taxPercentage?: number;
  discountAmount?: number;
  notes?: string;
}

export interface CollectPaymentDto {
  invoiceId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  idempotencyKey?: string;
  requestFingerprint?: string;
  notes?: string;
}

export interface SubmitInsuranceClaimDto {
  invoiceId: string;
  patientId: string;
  insuranceProviderId: string;
  policyNumber: string;
  claimAmount: number;
  preAuthCode?: string;
  documents?: string[];
}

// Ambulance DTOs
export interface CreateAmbulanceRequestDto {
  callerName: string;
  callerPhone: string;
  pickupLocation: string;
  destinationHospitalId: string;
  emergencySeverity: EmergencySeverity;
  patientConditionSummary: string;
  patientId?: string;
}

export interface DispatchAmbulanceDto {
  requestId: string;
  vehicleId: string;
  driverId: string;
}

export interface UpdateTripStatusDto {
  status: TripStatus;
  currentLatitude?: number;
  currentLongitude?: number;
  notes?: string;
}

// Department Admin Workspace DTOs
export interface DepartmentAdminDashboardDto {
  department: {
    id: string;
    name: string;
    code: string;
    description?: string;
    workingHours?: string;
    capacity?: number;
    headOfDepartment?: { id: string; name: string; specialization?: string } | null;
    departmentAdmin?: { id: string; name: string; email: string } | null;
    branchId?: string;
    branchName?: string;
  };
  metrics: {
    totalPatients: number;
    todayOpdRegistrations: number;
    currentIpdPatients: number;
    todayAppointments: number;
    completedConsultations: number;
    pendingConsultations: number;
    availableDoctors: number;
    totalDoctors: number;
    availableStaff: number;
    totalStaff: number;
    bedOccupancyRate: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    pendingAdmissions: number;
    pendingDischarges: number;
    pendingLabRequests: number;
    pendingRadiologyRequests: number;
    pendingDiagnosticRequests: number;
    pendingInventoryRequests: number;
    pendingLeaveRequests: number;
    pendingMaintenanceRequests: number;
  };
  recentActivities: Array<{
    id: string;
    action: string;
    resource: string;
    userName: string;
    timestamp: string;
    details?: any;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    createdAt: string;
    isRead: boolean;
  }>;
}

export interface DepartmentRequestDto {
  id?: string;
  type: 'BED' | 'DOCTOR' | 'STAFF' | 'EQUIPMENT' | 'SUPPLY' | 'PURCHASE' | 'MAINTENANCE';
  title: string;
  description: string;
  priority: 'ROUTINE' | 'URGENT' | 'STAT_EMERGENCY';
  requestedQuantity?: number;
  supportingInfo?: string;
  status: 'DRAFT' | 'SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'IN_PROGRESS' | 'COMPLETED';
  rejectionReason?: string;
  submittedAt?: string;
  updatedAt?: string;
}

export interface DoctorLeaveItemDto {
  id: string;
  startDate: string;
  endDate: string;
  reason: string;
  isApproved: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  remarks?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  durationDays: number;
  createdAt?: string | null;
}

export interface UpdateDoctorSelfProfileDto {
  phone?: string;
  email?: string;
  consultationFee?: number;
  bio?: string;
  experienceYears?: number;
  consultationRoom?: string;
}

export interface DoctorWorkspaceDto {
  profile: {
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    phone?: string | null;
    email?: string | null;
    consultationFee?: any;
    bio?: string | null;
    consultationRoom?: string | null;
    designation: string;
    specialization: string;
    licenseNumber: string;
    experienceYears: number;
    department: string;
    branch: string;
    isAvailableToday: boolean;
    consultationDurationMin: number;
    qualifications: { id: string; degree: string; institution: string; yearPassed: number }[];
    schedules: { id: string; dayOfWeek: string; startTime: string; endTime: string }[];
    leaves: DoctorLeaveItemDto[];
  };
  counts: Record<string, number>;
  notifications: { id: string; title: string; message: string; isRead: boolean; type: string }[];
}

export interface RequestDoctorLeaveDto {
  startDate: string;
  endDate: string;
  reason: string;
}

export interface BookPatientAppointmentDto {
  doctorId: string;
  branchId?: string;
  appointmentDate: string;
  appointmentTime: string;
  reasonForVisit?: string;
  appointmentType?: 'OPD' | 'FOLLOW_UP' | 'EMERGENCY';
  priority?: 'ROUTINE' | 'URGENT' | 'STAT_EMERGENCY';
}

// Phase 0 Shared Contracts (Surgery, Returns, Radiology Safety, GPS, Discharge Clearance)
export interface CreateSurgeryCaseDto {
  patientId: string;
  surgeonId?: string;
  procedureName: string;
  otRoom: string;
  scheduledDate: string;
  scheduledTime: string;
  estimatedDurationMin?: number;
  anaesthesiaType: string;
  anaesthetistName?: string;
  priority?: 'ELECTIVE' | 'URGENT' | 'EMERGENCY';
}

export interface UpdateWhoChecklistDto {
  stage: 'SIGN_IN' | 'TIME_OUT' | 'SIGN_OUT';
  checklist: Record<string, boolean>;
}

export interface CompletePostOpNoteDto {
  operativeFindings: string;
  implantsUsed?: string;
  estimatedBloodLossMl?: number;
  pacuInstructions: string;
}

export interface CreateMedicineReturnDto {
  medicineId: string;
  batchId: string;
  patientId?: string;
  quantity: number;
  returnType: 'PATIENT_RETURN' | 'EXPIRED_WASTAGE' | 'DAMAGED_DISPOSAL';
  reason: string;
  disposition: 'QUARANTINE' | 'BIO_WASTE_INCINERATION' | 'VENDOR_CREDIT' | 'RESTOCKED';
}

export interface RadiologySafetyScreeningDto {
  creatinineVerified: boolean;
  creatinineValue?: string;
  pregnancyCleared: boolean;
  pregnancyStatus?: string;
  mriMetalCleared: boolean;
  safetyNotes?: string;
}

export interface UpdateAmbulanceLocationDto {
  currentLat: number;
  currentLng: number;
  speedKmh?: number;
  etaMinutes?: number;
  erRedFlag?: boolean;
}

export interface UpdateDischargeClearanceDto {
  department: 'PHARMACY' | 'LAB' | 'NURSING' | 'BILLING';
  cleared: boolean;
  gatePassNumber?: string;
}
