import type { WeeklyWorkingSchedule } from '../utils/workingSchedule.ts';

export type BookingStatus = 'مؤكد' | 'في الانتظار' | 'قيد الكشف' | 'مكتمل' | 'ملغي';

export type VisitType = 'كشف جديد' | 'متابعة';

export type SupplyOrderStatus =
  | 'جديد'
  | 'مؤكد'
  | 'قيد التجهيز'
  | 'في الطريق'
  | 'تم التسليم'
  | 'ملغي';

export type MaintenanceUrgency = 'طارئ' | 'عاجل' | 'صيانة دورية';

export type MaintenanceStatus = 'مفتوح' | 'تم تعيين مهندس' | 'جاري الإصلاح' | 'مكتمل';

export type LabOrderStatus = 'مرسل للمعمل' | 'قيد التصنيع' | 'جاهز للتسليم' | 'تم الاستلام';

export interface SupplyProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  price: number;
  inStock: boolean;
  stockQty?: number;
  lowStockThreshold?: number;
  imageUrl?: string;
}

export interface SupplierCompany {
  id: string;
  ownerId?: string;
  name: string;
  city: string;
  area: string;
  specialties: string[];
  targetSpecialty?: string;
  deliverySpeed: string;
  rating: number;
  reviewCount: number;
  verified: boolean;
  minOrder: number;
  phone: string;
  description: string;
  catalog: SupplyProduct[];
}

export interface MaintenancePackage {
  id: string;
  title: string;
  price: number;
  includes: string;
}

export interface MaintenanceCompany {
  id: string;
  ownerId?: string;
  name: string;
  city: string;
  responseTime: string;
  warrantyMonths: number;
  rating: number;
  reviewCount: number;
  verified?: boolean;
  emergency24h: boolean;
  phone: string;
  description: string;
  specialties?: string[];
  targetSpecialty?: string;
  supportedEquipment: string[];
  servicePackages: MaintenancePackage[];
}

export interface LabServicePrice {
  id: string;
  serviceName: string;
  material: string;
  pricePerUnit: number;
  warrantyYears: number;
}

export interface DentalLab {
  id: string;
  ownerId?: string;
  name: string;
  city: string;
  turnaroundDays: number;
  digitalScanSupport: boolean;
  rating: number;
  reviewCount: number;
  verified?: boolean;
  phone: string;
  description: string;
  specialties: string[];
  targetSpecialty?: string;
  pricing: LabServicePrice[];
}

export interface XrayImageItem {
  id: string;
  title: string;
  url: string;
  uploadedAt: string;
}

export interface PatientBooking {
  id: string;
  ownerId?: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  doctorName: string;
  specialty?: string;
  chairNumber: string;
  date: string;
  timeSlot: string;
  visitType?: VisitType;
  procedure: string;
  treatmentSite?: string;
  treatmentTeeth?: number[];
  treatmentColor?: string;
  treatmentCost?: number;
  paidAmount?: number;
  status: BookingStatus;
  source: 'استقبال العيادة' | 'حجز إلكتروني';
  trackingCode?: string;
  notes?: string;
  xrayImages?: XrayImageItem[];
  whatsappReminderSent?: boolean;
  whatsappReminderSentAt?: string;
  createdAt: string;
}

export type PatientGender = 'ذكر' | 'أنثى';

export type BloodType =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-'
  | 'غير محدد';

export type SpecialtyFileStatus = 'نشط' | 'متابعة' | 'مكتمل';

export interface PatientGeneralProfile {
  id: string;
  ownerId: string;
  patientKey: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  gender?: PatientGender;
  bloodType?: BloodType;
  allergies?: string;
  chronicDiseases?: string;
  currentMedications?: string;
  emergencyContact?: string;
  generalNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ToothTreatmentRecord {
  id: string;
  toothFdi: number;
  procedure: string;
  doctorName: string;
  date: string;
  sessionNumber?: number;
  color?: string;
  notes?: string;
  updatedAt?: string;
}

export interface PatientSpecialtyFile {
  id: string;
  ownerId: string;
  patientKey: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  fileCode?: string;
  attendingDoctor?: string;
  chiefComplaint?: string;
  diagnosis?: string;
  treatmentPlan?: string;
  prescriptions?: string;
  specialtyMetrics?: string;
  clinicalNotes?: string;
  treatmentSite?: string;
  treatmentTeeth?: number[];
  treatmentColor?: string;
  toothTreatments?: ToothTreatmentRecord[];
  lastVisitDate?: string;
  status: SpecialtyFileStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface ArchivedPatientSpecialtyFile {
  id: string;
  originalFileId: string;
  ownerId: string;
  patientKey: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  fileCode?: string;
  attendingDoctor?: string;
  chiefComplaint?: string;
  diagnosis?: string;
  treatmentPlan?: string;
  prescriptions?: string;
  specialtyMetrics?: string;
  clinicalNotes?: string;
  treatmentSite?: string;
  treatmentTeeth?: number[];
  treatmentColor?: string;
  toothTreatments?: ToothTreatmentRecord[];
  lastVisitDate?: string;
  status: SpecialtyFileStatus;
  archiveReason?: string;
  archivedBy: string;
  archivedByName?: string;
  archivedAt: string;
  originalCreatedAt?: string;
}

export interface SupplyOrderItem {
  productId: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
}

export interface SupplyOrder {
  id: string;
  ownerId?: string;
  customerName?: string;
  customerPhone?: string;
  supplierId: string;
  supplierOwnerId?: string;
  supplierName: string;
  items: SupplyOrderItem[];
  totalAmount: number;
  status: SupplyOrderStatus;
  deliveryAddress: string;
  notes?: string;
  confirmedAt?: string;
  stockDeducted?: boolean;
  stockRestoredAt?: string;
  createdAt: string;
}

export interface MaintenanceTicket {
  id: string;
  ownerId?: string;
  companyId: string;
  companyName: string;
  equipmentType: string;
  equipmentBrand: string;
  urgency: MaintenanceUrgency;
  preferredDate: string;
  description: string;
  status: MaintenanceStatus;
  createdAt: string;
}

export interface LabOrder {
  id: string;
  ownerId?: string;
  labId: string;
  labName: string;
  patientName: string;
  toothNumbers: string;
  material: string;
  shade: string;
  digitalImpression: boolean;
  dueDate: string;
  unitCount: number;
  estimatedCost: number;
  notes?: string;
  status: LabOrderStatus;
  createdAt: string;
}

export interface WorkspaceData {
  suppliers: SupplierCompany[];
  maintenanceCompanies: MaintenanceCompany[];
  labs: DentalLab[];
  bookings: PatientBooking[];
  supplyOrders: SupplyOrder[];
  maintenanceTickets: MaintenanceTicket[];
  labOrders: LabOrder[];
  registeredDoctors?: DoctorProfile[];
}

export type NavSection =
  | 'home'
  | 'stats'
  | 'bookings'
  | 'patients'
  | 'suppliers'
  | 'maintenance'
  | 'labs'
  | 'requests'
  | 'development'
  | 'approvals';

export type UserRole = 'doctor' | 'supplier' | 'lab' | 'maintenance' | 'company' | 'admin';

export type ClinicType = 'single' | 'polyclinic';

export type AccountApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ClinicStaffRole = 'manager' | 'doctor' | 'nursing' | 'reception';

export type InvitedClinicStaffRole = 'doctor' | 'nursing' | 'reception';

export type ClinicStaffApprovalStatus = 'pending' | 'approved' | 'suspended';

export interface ClinicMemberCustomPermissions {
  canViewFinancialStats: boolean;
  canManageExpenses: boolean;
  canDeleteBookings: boolean;
  canEditPayments: boolean;
  canEditClinicalRecords: boolean;
  canDeletePatientRecords: boolean;
  canManageSuppliesAndOrders: boolean;
  canAccessDevelopment: boolean;
}

export interface AuthUser {
  id: string;
  role: UserRole;
  fullName: string;
  entityName: string;
  email: string;
  phone: string;
  clinicAddress?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
  clinicType?: ClinicType;
  clinicRole?: ClinicStaffRole;
  clinicCustomPermissions?: Partial<ClinicMemberCustomPermissions>;
  specialty?: string;
  targetSpecialty?: string;
  companyType?: 'maintenance' | 'lab';
  invitedClinicOwnerId?: string;
  invitedClinicName?: string;
  isClinicStaffSignup?: boolean;
  approvalStatus?: AccountApprovalStatus;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface ClinicDoctorMember {
  id: string;
  clinicOwnerId: string;
  clinicName: string;
  name: string;
  email: string;
  specialty: string;
  staffRole?: InvitedClinicStaffRole;
  approvalStatus?: ClinicStaffApprovalStatus;
  customPermissions?: Partial<ClinicMemberCustomPermissions>;
  phone?: string;
  chairNumber?: string;
  memberUid?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ClinicMembershipSummary {
  clinicOwnerId: string;
  clinicName: string;
  doctorName: string;
  specialty: string;
  staffRole: InvitedClinicStaffRole;
  approvalStatus: ClinicStaffApprovalStatus;
  customPermissions?: Partial<ClinicMemberCustomPermissions>;
  clinicDoctorId: string;
}

export interface AvailableClinicOption {
  ownerId: string;
  clinicName: string;
  doctorName?: string;
  specialty?: string;
  city?: string;
  area?: string;
}

export interface DoctorProfile {
  id: string;
  ownerId?: string;
  fullLabel: string;
  name: string;
  title: string;
  specialty: string;
  clinicName?: string;
  city: string;
  area: string;
  clinicAddress?: string;
  chairNumber: string;
  experienceYears: number;
  consultationFee: number;
  rating: number;
  reviewCount: number;
  workingDays: string;
  workingHours: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
  languages: string[];
  qualifications: string;
  bio: string;
  phone: string;
}

export type ServiceEntityType = 'supplier' | 'lab' | 'maintenance';

export interface ServiceReview {
  id: string;
  ownerId: string;
  authorName: string;
  authorEntity?: string;
  entityType: ServiceEntityType;
  entityId: string;
  entityName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DailySummaryNotificationSettings {
  id: string;
  ownerId: string;
  enabled: boolean;
  scheduleTime: string;
  includeFinancials: boolean;
  lastSentDate?: string;
  lastSentAt?: string;
  lastSummaryTitle?: string;
  lastSummaryBody?: string;
}

export interface DailyPushToast {
  title: string;
  body: string;
  sentAt: string;
  deliveredViaBrowser: boolean;
  isAutomatic: boolean;
}

export type ClinicExpenseCategory = 'إيجار' | 'رواتب' | 'صيانة' | 'مرافق' | 'أخرى';

export interface ClinicExpense {
  id: string;
  ownerId?: string;
  title: string;
  category: ClinicExpenseCategory;
  amount: number;
  date: string;
  createdAt?: string;
}

export interface PlatformAggregateCounts {
  totalUsers: number;
  pendingUsers: number;
  approvedUsers: number;
  rejectedUsers: number;
  totalBookings: number;
  cancelledBookings: number;
}

export interface ArchivedDoctorRecord {
  id: string;
  originalUid: string;
  fullName: string;
  entityName: string;
  email?: string;
  phone?: string;
  specialty?: string;
  clinicType?: ClinicType;
  clinicAddress?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  previousStatus: AccountApprovalStatus;
  archiveReason?: string;
  rejectionReason?: string;
  archivedBy: string;
  archivedAt: string;
  originalCreatedAt?: string;
}

export interface BookedSlotEntry {
  id: string;
  ownerId: string;
  doctorName: string;
  chairNumber: string;
  date: string;
  timeSlot: string;
}

export interface BookingTrackerRecord {
  trackingCode: string;
  bookingId: string;
  ownerId: string;
  clinicName: string;
  doctorName: string;
  specialty?: string;
  chairNumber: string;
  date: string;
  timeSlot: string;
  status: BookingStatus;
  phoneLast4: string;
  autoConfirmed: boolean;
  updatedAt?: string;
}

export type MergerType =
  | 'اندماج مع عيادات تخصصية'
  | 'انضمام لشبكة بولي كلينيك'
  | 'شراكة تشغيل وإدارة';

export type MergerVisibilityScope = 'same-governorate' | 'all-governorates';

export type MergerOfferStatus = 'نشط' | 'مغلق';

export interface MergerOffer {
  id: string;
  ownerId: string;
  doctorName: string;
  clinicName: string;
  specialty?: string;
  mergerType: MergerType;
  city: string;
  area?: string;
  scope: MergerVisibilityScope;
  chairsCount?: number;
  notes?: string;
  contactPhone?: string;
  status: MergerOfferStatus;
  createdAt: string;
  updatedAt: string;
}

