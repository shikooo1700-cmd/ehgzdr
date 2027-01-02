import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { resolveLocationFromAddress } from '../data/egyptLocations.ts';
import { INITIAL_WORKSPACE_DATA } from '../data/seedData.ts';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  AccountApprovalStatus,
  ArchivedDoctorRecord,
  ArchivedPatientSpecialtyFile,
  AuthUser,
  BloodType,
  BookedSlotEntry,
  BookingStatus,
  BookingTrackerRecord,
  ClinicDoctorMember,
  ClinicExpense,
  ClinicExpenseCategory,
  ClinicMemberCustomPermissions,
  ClinicMembershipSummary,
  ClinicStaffApprovalStatus,
  ClinicStaffRole,
  ClinicType,
  DailySummaryNotificationSettings,
  DentalLab,
  DoctorProfile,
  InvitedClinicStaffRole,
  LabOrder,
  LabOrderStatus,
  MaintenanceCompany,
  MaintenanceStatus,
  MaintenanceTicket,
  MaintenanceUrgency,
  MergerOffer,
  MergerOfferStatus,
  MergerType,
  MergerVisibilityScope,
  PatientBooking,
  PatientGender,
  PatientGeneralProfile,
  PatientSpecialtyFile,
  PlatformAggregateCounts,
  ServiceEntityType,
  ServiceReview,
  SpecialtyFileStatus,
  SupplierCompany,
  SupplyOrder,
  SupplyOrderItem,
  SupplyOrderStatus,
  SupplyProduct,
  ToothTreatmentRecord,
  UserRole,
  VisitType,
  WorkspaceData,
  XrayImageItem,
} from '../types/dental.ts';
import {
  areWorkingSchedulesEqual,
  normalizeWorkingSchedule,
  type WeeklyWorkingSchedule,
} from '../utils/workingSchedule.ts';
import {
  normalizeClinicCustomPermissions,
  normalizeClinicStaffApprovalStatus,
  normalizeClinicStaffRole,
  normalizeInvitedClinicStaffRole,
} from '../utils/clinicPermissions.ts';

export const USER_BOOKINGS_PAGE_SIZE = 150;
export const USER_ORDERS_PAGE_SIZE = 100;
export const ADMIN_PAGE_SIZE = 80;
export const REVIEWS_PAGE_SIZE = 100;
export const CLINIC_EXPENSES_LIMIT = 200;

export type FirestoreCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PaginationMeta {
  lastDoc: FirestoreCursor;
  hasMore: boolean;
}

function sanitizeXrayImages(items?: XrayImageItem[]): XrayImageItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 10).map((item) => ({
    id: clip(item.id, 64, `xray-${Date.now()}`),
    title: clip(item.title, 120, 'صورة أشعة'),
    url: clip(item.url, 400),
    uploadedAt: clip(item.uploadedAt, 64, new Date().toISOString()),
  }));
}

function sanitizeTeeth(teeth?: number[]): number[] {
  if (!Array.isArray(teeth)) return [];
  return Array.from(
    new Set(
      teeth.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 11 && n <= 85)
    )
  )
    .sort((a, b) => a - b)
    .slice(0, 32);
}

function sanitizeToothTreatments(items?: unknown): ToothTreatmentRecord[] {
  if (!Array.isArray(items)) return [];
  const valid: ToothTreatmentRecord[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<ToothTreatmentRecord>;
    const fdi = Number(item.toothFdi);
    if (!Number.isInteger(fdi) || fdi < 11 || fdi > 85) continue;
    const procedure = clip(item.procedure, 200);
    if (!procedure) continue;
    const entry: ToothTreatmentRecord = {
      id: clip(item.id, 64, `tt-${fdi}-${Date.now()}`),
      toothFdi: fdi,
      procedure,
      doctorName: clip(item.doctorName, 140, 'طبيب العيادة'),
      date: clip(item.date, 20, new Date().toISOString().slice(0, 10)),
    };
    const rawSession = Number(item.sessionNumber);
    if (Number.isInteger(rawSession) && rawSession >= 1 && rawSession <= 99) {
      entry.sessionNumber = rawSession;
    }
    const color = clip(item.color, 20);
    if (color) entry.color = color;
    const notes = clip(item.notes, 500);
    if (notes) entry.notes = notes;
    const updatedAt = clip(item.updatedAt, 64);
    if (updatedAt) entry.updatedAt = updatedAt;
    valid.push(entry);
    if (valid.length >= 100) break;
  }
  return valid;
}

function clip(value: string | undefined, max: number, fallback = ''): string {
  const str = (value ?? fallback).trim();
  return str.length > max ? str.slice(0, max) : str;
}

function uidPrefix(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'usr';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned.slice(0, 120) || `id-${Date.now()}`;
}

function stableAsciiHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

const TRACKING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateTrackingCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * TRACKING_CODE_ALPHABET.length);
    suffix += TRACKING_CODE_ALPHABET[idx];
  }
  return `SND-${suffix}`;
}

export function normalizeTrackingCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
}

export function extractPhoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 4) return digits.slice(-4);
  return digits.padStart(4, '0');
}

function toIsoTimestamp(val: unknown): string {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function mapDocToBooking(d: QueryDocumentSnapshot<DocumentData>, includeOwner = false): PatientBooking {
  const data = d.data();
  const base: PatientBooking = {
    id: String(data.id || d.id),
    patientName: String(data.patientName || ''),
    patientPhone: String(data.patientPhone || ''),
    patientNationalId:
      typeof data.patientNationalId === 'string' && data.patientNationalId.trim()
        ? data.patientNationalId.trim()
        : undefined,
    patientAge: typeof data.patientAge === 'number' ? data.patientAge : undefined,
    doctorName: String(data.doctorName || ''),
    specialty:
      typeof data.specialty === 'string' && data.specialty.trim()
        ? data.specialty.trim()
        : undefined,
    chairNumber: String(data.chairNumber || 'عيادة 1'),
    date: String(data.date || ''),
    timeSlot: String(data.timeSlot || ''),
    visitType: data.visitType as VisitType | undefined,
    procedure: String(data.procedure || ''),
    treatmentSite:
      typeof data.treatmentSite === 'string' && data.treatmentSite.trim()
        ? data.treatmentSite
        : undefined,
    treatmentTeeth: Array.isArray(data.treatmentTeeth)
      ? sanitizeTeeth(data.treatmentTeeth as number[])
      : undefined,
    treatmentColor:
      typeof data.treatmentColor === 'string' && data.treatmentColor.trim()
        ? data.treatmentColor
        : undefined,
    treatmentCost: typeof data.treatmentCost === 'number' ? data.treatmentCost : 0,
    paidAmount: typeof data.paidAmount === 'number' ? data.paidAmount : 0,
    status: data.status as BookingStatus,
    source: data.source as PatientBooking['source'],
    trackingCode:
      typeof data.trackingCode === 'string' && data.trackingCode.trim()
        ? data.trackingCode.trim()
        : undefined,
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    xrayImages: Array.isArray(data.xrayImages) ? (data.xrayImages as XrayImageItem[]) : undefined,
    whatsappReminderSent: Boolean(data.whatsappReminderSent),
    whatsappReminderSentAt:
      typeof data.whatsappReminderSentAt === 'string' ? data.whatsappReminderSentAt : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
  };
  if (includeOwner && typeof data.ownerId === 'string') {
    base.ownerId = data.ownerId;
  }
  return base;
}

export function resolveNormalizedAccountRole(
  rawRole: UserRole | undefined,
  companyType?: 'maintenance' | 'lab'
): UserRole {
  if (rawRole === 'company') {
    return companyType === 'lab' ? 'lab' : 'maintenance';
  }
  if (
    rawRole === 'doctor' ||
    rawRole === 'supplier' ||
    rawRole === 'lab' ||
    rawRole === 'maintenance' ||
    rawRole === 'admin'
  ) {
    return rawRole;
  }
  return 'doctor';
}

function mapDocToAuthUser(d: QueryDocumentSnapshot<DocumentData>): AuthUser {
  const data = d.data();
  const rawRole = (data.role as UserRole) || 'doctor';
  const clinicType: ClinicType | undefined =
    rawRole === 'doctor' && (data.clinicType === 'single' || data.clinicType === 'polyclinic')
      ? (data.clinicType as ClinicType)
      : undefined;
  const legacyCompanyType: 'maintenance' | 'lab' | undefined =
    (rawRole === 'company' || rawRole === 'lab' || rawRole === 'maintenance') &&
    (data.companyType === 'maintenance' || data.companyType === 'lab')
      ? (data.companyType as 'maintenance' | 'lab')
      : undefined;
  const role = resolveNormalizedAccountRole(rawRole, legacyCompanyType);
  const specialty =
    role === 'doctor' && typeof data.specialty === 'string' && data.specialty.trim()
      ? data.specialty.trim()
      : undefined;
  const targetSpecialty =
    role !== 'doctor' &&
    role !== 'admin' &&
    typeof data.targetSpecialty === 'string' &&
    data.targetSpecialty.trim()
      ? data.targetSpecialty.trim()
      : undefined;
  const invitedClinicOwnerId =
    role === 'doctor' &&
    typeof data.invitedClinicOwnerId === 'string' &&
    data.invitedClinicOwnerId.trim()
      ? data.invitedClinicOwnerId.trim()
      : undefined;
  const invitedClinicName =
    role === 'doctor' &&
    typeof data.invitedClinicName === 'string' &&
    data.invitedClinicName.trim()
      ? data.invitedClinicName.trim()
      : undefined;
  const clinicRole: ClinicStaffRole | undefined =
    role === 'doctor'
      ? invitedClinicOwnerId
        ? normalizeInvitedClinicStaffRole(data.clinicRole)
        : normalizeClinicStaffRole(data.clinicRole) || 'manager'
      : undefined;
  const clinicAddress =
    role === 'doctor' && typeof data.clinicAddress === 'string' && data.clinicAddress.trim()
      ? data.clinicAddress.trim()
      : undefined;
  const consultationFee =
    role === 'doctor' &&
    typeof data.consultationFee === 'number' &&
    Number.isFinite(data.consultationFee)
      ? Math.max(0, Math.min(100000, data.consultationFee))
      : undefined;
  const workingDays =
    role === 'doctor' && typeof data.workingDays === 'string' && data.workingDays.trim()
      ? data.workingDays.trim()
      : undefined;
  const workingHours =
    role === 'doctor' && typeof data.workingHours === 'string' && data.workingHours.trim()
      ? data.workingHours.trim()
      : undefined;
  const workingSchedule =
    role === 'doctor' ? normalizeWorkingSchedule(data.workingSchedule) : undefined;
  const autoConfirmOnlineBookings =
    role === 'doctor'
      ? typeof data.autoConfirmOnlineBookings === 'boolean'
        ? data.autoConfirmOnlineBookings
        : true
      : undefined;
  return {
    id: String(data.uid || d.id),
    role,
    clinicType,
    clinicRole,
    specialty,
    targetSpecialty,
    companyType: legacyCompanyType,
    invitedClinicOwnerId,
    invitedClinicName,
    isClinicStaffSignup: role === 'doctor' && Boolean(data.isClinicStaffSignup),
    fullName: String(data.displayName || 'مستخدم'),
    entityName: String(data.entityName || 'عيادة مسجلة عبر Google'),
    email: '',
    phone: String(data.phone || ''),
    clinicAddress,
    consultationFee,
    workingDays,
    workingHours,
    workingSchedule,
    autoConfirmOnlineBookings,
    approvalStatus: (data.approvalStatus as AccountApprovalStatus) || 'pending',
    rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
    reviewedAt: toIsoTimestamp(data.updatedAt),
  };
}

function mapDocToServiceReview(d: QueryDocumentSnapshot<DocumentData>): ServiceReview {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    ownerId: String(data.ownerId || ''),
    authorName: String(data.authorName || 'طبيب'),
    authorEntity:
      typeof data.authorEntity === 'string' && data.authorEntity.trim()
        ? data.authorEntity.trim()
        : undefined,
    entityType: data.entityType as ServiceEntityType,
    entityId: String(data.entityId || ''),
    entityName: String(data.entityName || ''),
    rating: Math.max(1, Math.min(5, Math.round(Number(data.rating) || 5))),
    comment: String(data.comment || ''),
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: data.updatedAt ? toIsoTimestamp(data.updatedAt) : undefined,
  };
}

export const ADMIN_BOOTSTRAP_EMAIL = 'shikooo1700@gmail.com';

export interface FirestoreApprovalResult {
  approvalStatus: AccountApprovalStatus;
  role: UserRole;
  fullName?: string;
  clinicType?: ClinicType;
  clinicRole?: ClinicStaffRole;
  clinicCustomPermissions?: Partial<ClinicMemberCustomPermissions>;
  specialty?: string;
  targetSpecialty?: string;
  companyType?: 'maintenance' | 'lab';
  invitedClinicOwnerId?: string;
  invitedClinicName?: string;
  clinicStaffApprovalStatus?: ClinicStaffApprovalStatus;
  ownClinicApproved?: boolean;
  ownEntityName?: string;
  isClinicStaffSignup?: boolean;
  joinRequestSent?: boolean;
  clinicMemberships?: ClinicMembershipSummary[];
  entityName?: string;
  phone?: string;
  clinicAddress?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
  rejectionReason?: string;
  workspaceSeeded?: boolean;
}

export interface EnsureUserProfileOptions {
  role?: UserRole;
  fullName?: string;
  clinicType?: ClinicType;
  specialty?: string;
  targetSpecialty?: string;
  companyType?: 'maintenance' | 'lab';
  entityName?: string;
  phone?: string;
  isClinicStaffSignup?: boolean;
  requestedStaffRole?: 'nursing' | 'reception';
  requestedClinicOwnerId?: string;
  requestedClinicName?: string;
}

export async function ensureUserProfiles(
  user: User,
  options: EnsureUserProfileOptions | UserRole = 'doctor'
): Promise<FirestoreApprovalResult> {
  const opts: EnsureUserProfileOptions =
    typeof options === 'string' ? { role: options } : options;
  const rawRequestedRole: UserRole =
    opts.role && ['doctor', 'supplier', 'lab', 'maintenance', 'company'].includes(opts.role)
      ? opts.role
      : 'doctor';
  const requestedRole: UserRole =
    rawRequestedRole === 'company'
      ? opts.companyType === 'lab'
        ? 'lab'
        : 'maintenance'
      : rawRequestedRole;
  const requestedClinicType: ClinicType | undefined =
    requestedRole === 'doctor'
      ? opts.clinicType === 'polyclinic'
        ? 'polyclinic'
        : opts.clinicType === 'single'
          ? 'single'
          : undefined
      : undefined;
  const requestedSpecialty: string | undefined =
    requestedRole === 'doctor' && typeof opts.specialty === 'string' && opts.specialty.trim()
      ? clip(opts.specialty, 100)
      : undefined;
  const requestedTargetSpecialty: string | undefined =
    requestedRole !== 'doctor' &&
    typeof opts.targetSpecialty === 'string' &&
    opts.targetSpecialty.trim()
      ? clip(opts.targetSpecialty, 100)
      : undefined;
  const requestedCompanyType: 'maintenance' | 'lab' | undefined =
    rawRequestedRole === 'company'
      ? opts.companyType === 'lab'
        ? 'lab'
        : opts.companyType === 'maintenance'
          ? 'maintenance'
          : undefined
      : undefined;

  const isBootstrapAdmin =
    Boolean(user.emailVerified) && user.email?.trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
  const userDocRef = doc(db, 'users', user.uid);
  const privateDocRef = doc(db, 'users', user.uid, 'private', 'profile');
  const explicitFullName = typeof opts.fullName === 'string' ? opts.fullName.trim() : '';
  const fallbackDisplayName = clip(
    explicitFullName || user.displayName || user.email?.split('@')[0],
    120,
    'طبيب العيادة'
  );
  const email = clip(user.email || '', 160, 'user@sanad.dental');
  const defaultEntityName =
    requestedRole === 'doctor'
      ? requestedClinicType === 'polyclinic'
        ? `مركز ${fallbackDisplayName}`
        : `عيادة ${fallbackDisplayName}`
      : requestedRole === 'supplier'
        ? `توريدات ${fallbackDisplayName}`
        : requestedRole === 'lab'
          ? `معمل ${fallbackDisplayName}`
          : `شركة صيانة ${fallbackDisplayName}`;
  const requestedEntity = clip(opts.entityName, 140, defaultEntityName);
  const requestedPhone = clip(opts.phone || user.phoneNumber || '', 30, '');

  let resolvedRole: UserRole = isBootstrapAdmin ? 'admin' : requestedRole;
  let approvalStatus: AccountApprovalStatus = isBootstrapAdmin ? 'approved' : 'pending';
  let resolvedClinicType: ClinicType | undefined =
    resolvedRole === 'doctor' ? requestedClinicType || 'single' : undefined;
  let resolvedSpecialty: string | undefined =
    resolvedRole === 'doctor' ? requestedSpecialty : undefined;
  let resolvedTargetSpecialty: string | undefined =
    resolvedRole !== 'doctor' && resolvedRole !== 'admin' ? requestedTargetSpecialty : undefined;
  let resolvedCompanyType: 'maintenance' | 'lab' | undefined;
  let resolvedDisplayName = fallbackDisplayName;
  let resolvedEntityName = isBootstrapAdmin ? 'إدارة منصة احجز' : requestedEntity;
  let resolvedPhone = requestedPhone;
  let resolvedClinicAddress: string | undefined;
  let resolvedConsultationFee: number | undefined;
  let resolvedWorkingDays: string | undefined;
  let resolvedWorkingHours: string | undefined;
  let resolvedWorkingSchedule: WeeklyWorkingSchedule | undefined;
  let resolvedAutoConfirmOnlineBookings: boolean | undefined;
  let resolvedInvitedClinicOwnerId: string | undefined;
  let resolvedInvitedClinicName: string | undefined;
  let resolvedClinicRole: ClinicStaffRole | undefined =
    resolvedRole === 'doctor' ? 'manager' : undefined;
  let resolvedClinicCustomPermissions: Partial<ClinicMemberCustomPermissions> | undefined;
  let resolvedIsClinicStaffSignup =
    resolvedRole === 'doctor' &&
    (Boolean(opts.isClinicStaffSignup) ||
      opts.requestedStaffRole === 'nursing' ||
      opts.requestedStaffRole === 'reception');
  let resolvedJoinRequestSent = false;
  let rejectionReason: string | undefined;
  let workspaceSeeded = isBootstrapAdmin;

  try {
    let existingUser;
    try {
      existingUser = await getDocFromServer(userDocRef);
    } catch {
      existingUser = await getDoc(userDocRef);
    }
    if (!existingUser.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: resolvedDisplayName,
        entityName: resolvedEntityName,
        role: resolvedRole,
        approvalStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (resolvedRole === 'doctor' && resolvedClinicType) {
        payload.clinicType = resolvedClinicType;
      }
      if (resolvedRole === 'doctor') {
        payload.clinicRole = 'manager';
      }
      if (resolvedRole === 'doctor' && resolvedIsClinicStaffSignup) {
        payload.isClinicStaffSignup = true;
      }
      if (resolvedRole === 'doctor' && resolvedSpecialty) {
        payload.specialty = resolvedSpecialty;
      }
      if (resolvedRole !== 'doctor' && resolvedRole !== 'admin' && resolvedTargetSpecialty) {
        payload.targetSpecialty = resolvedTargetSpecialty;
      }
      if (resolvedPhone) {
        payload.phone = resolvedPhone;
      }
      await setDoc(userDocRef, payload);
    } else {
      const data = existingUser.data();
      const existingRole = data.role as UserRole | undefined;
      const existingStatus = data.approvalStatus as AccountApprovalStatus | undefined;
      const existingClinicType: ClinicType | undefined =
        data.clinicType === 'single' || data.clinicType === 'polyclinic'
          ? (data.clinicType as ClinicType)
          : undefined;
      const existingSpecialty: string | undefined =
        typeof data.specialty === 'string' && data.specialty.trim()
          ? clip(data.specialty, 100)
          : undefined;
      const existingTargetSpecialty: string | undefined =
        typeof data.targetSpecialty === 'string' && data.targetSpecialty.trim()
          ? clip(data.targetSpecialty, 100)
          : undefined;
      const existingCompanyType: 'maintenance' | 'lab' | undefined =
        data.companyType === 'maintenance' || data.companyType === 'lab'
          ? (data.companyType as 'maintenance' | 'lab')
          : undefined;
      resolvedRole = isBootstrapAdmin ? 'admin' : existingRole || requestedRole;
      approvalStatus = isBootstrapAdmin ? 'approved' : existingStatus || 'pending';
      resolvedClinicType =
        resolvedRole === 'doctor' ? existingClinicType || requestedClinicType : undefined;
      resolvedSpecialty =
        resolvedRole === 'doctor' ? existingSpecialty || requestedSpecialty : undefined;
      resolvedTargetSpecialty =
        resolvedRole !== 'doctor' && resolvedRole !== 'admin'
          ? existingTargetSpecialty || requestedTargetSpecialty
          : undefined;
      resolvedCompanyType =
        resolvedRole === 'company' ? existingCompanyType || requestedCompanyType : undefined;
      const existingName =
        typeof data.displayName === 'string' && data.displayName.trim()
          ? data.displayName.trim()
          : '';
      resolvedDisplayName = clip(
        explicitFullName || existingName || user.displayName || user.email?.split('@')[0],
        120,
        'طبيب العيادة'
      );
      resolvedEntityName =
        typeof data.entityName === 'string' && data.entityName.trim()
          ? data.entityName.trim()
          : resolvedEntityName;
      resolvedPhone =
        typeof data.phone === 'string' && data.phone.trim() ? data.phone.trim() : resolvedPhone;
      resolvedClinicAddress =
        resolvedRole === 'doctor' && typeof data.clinicAddress === 'string' && data.clinicAddress.trim()
          ? data.clinicAddress.trim()
          : undefined;
      resolvedConsultationFee =
        resolvedRole === 'doctor' &&
        typeof data.consultationFee === 'number' &&
        Number.isFinite(data.consultationFee)
          ? Math.max(0, Math.min(100000, data.consultationFee))
          : undefined;
      resolvedWorkingDays =
        resolvedRole === 'doctor' && typeof data.workingDays === 'string' && data.workingDays.trim()
          ? data.workingDays.trim()
          : undefined;
      resolvedWorkingHours =
        resolvedRole === 'doctor' && typeof data.workingHours === 'string' && data.workingHours.trim()
          ? data.workingHours.trim()
          : undefined;
      resolvedWorkingSchedule =
        resolvedRole === 'doctor' ? normalizeWorkingSchedule(data.workingSchedule) : undefined;
      resolvedAutoConfirmOnlineBookings =
        resolvedRole === 'doctor'
          ? typeof data.autoConfirmOnlineBookings === 'boolean'
            ? data.autoConfirmOnlineBookings
            : true
          : undefined;
      resolvedInvitedClinicOwnerId =
        resolvedRole === 'doctor' &&
        typeof data.invitedClinicOwnerId === 'string' &&
        data.invitedClinicOwnerId.trim()
          ? data.invitedClinicOwnerId.trim()
          : undefined;
      if (resolvedRole === 'doctor') {
        resolvedIsClinicStaffSignup =
          Boolean(data.isClinicStaffSignup) || Boolean(opts.isClinicStaffSignup);
        if (
          resolvedIsClinicStaffSignup &&
          !data.isClinicStaffSignup &&
          approvalStatus !== 'approved'
        ) {
          await updateDoc(userDocRef, {
            isClinicStaffSignup: true,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
      resolvedInvitedClinicName =
        resolvedRole === 'doctor' &&
        typeof data.invitedClinicName === 'string' &&
        data.invitedClinicName.trim()
          ? data.invitedClinicName.trim()
          : undefined;
      resolvedClinicRole =
        resolvedRole === 'doctor'
          ? resolvedInvitedClinicOwnerId
            ? normalizeInvitedClinicStaffRole(data.clinicRole)
            : normalizeClinicStaffRole(data.clinicRole) || 'manager'
          : undefined;
      rejectionReason =
        typeof data.rejectionReason === 'string' && data.rejectionReason.trim()
          ? data.rejectionReason.trim()
          : undefined;

      if (existingStatus && (!isBootstrapAdmin || existingStatus === 'approved')) {
        const needsNameUpdate = resolvedDisplayName !== existingName;
        const needsClinicTypeUpdate =
          resolvedRole === 'doctor' && !existingClinicType && Boolean(requestedClinicType);
        const needsSpecialtyUpdate =
          resolvedRole === 'doctor' && !existingSpecialty && Boolean(requestedSpecialty);
        const needsTargetSpecialtyUpdate =
          resolvedRole !== 'doctor' &&
          resolvedRole !== 'admin' &&
          !existingTargetSpecialty &&
          Boolean(requestedTargetSpecialty);
        const needsCompanyTypeUpdate =
          resolvedRole === 'company' && !existingCompanyType && Boolean(requestedCompanyType);
        if (
          needsNameUpdate ||
          needsClinicTypeUpdate ||
          needsSpecialtyUpdate ||
          needsTargetSpecialtyUpdate ||
          needsCompanyTypeUpdate
        ) {
          const updatePayload: Record<string, unknown> = {
            displayName: resolvedDisplayName,
            updatedAt: serverTimestamp(),
          };
          if (needsClinicTypeUpdate && requestedClinicType) {
            updatePayload.clinicType = requestedClinicType;
          }
          if (needsSpecialtyUpdate && requestedSpecialty) {
            updatePayload.specialty = requestedSpecialty;
          }
          if (needsTargetSpecialtyUpdate && requestedTargetSpecialty) {
            updatePayload.targetSpecialty = requestedTargetSpecialty;
          }
          if (needsCompanyTypeUpdate && requestedCompanyType) {
            updatePayload.companyType = requestedCompanyType;
          }
          await updateDoc(userDocRef, updatePayload);
        }
      } else if (isBootstrapAdmin) {
        await updateDoc(userDocRef, {
          displayName: resolvedDisplayName,
          role: 'admin',
          approvalStatus: 'approved',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const existingPrivate = await getDoc(privateDocRef);
    if (!existingPrivate.exists()) {
      await setDoc(privateDocRef, {
        uid: user.uid,
        displayName: resolvedDisplayName,
        email,
        role: resolvedRole,
        workspaceSeeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const priv = existingPrivate.data();
      workspaceSeeded = Boolean(priv.workspaceSeeded);
      if (priv.displayName !== resolvedDisplayName || priv.email !== email) {
        await updateDoc(privateDocRef, {
          displayName: resolvedDisplayName,
          email,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/profile`);
  }

  let resolvedClinicStaffApprovalStatus: ClinicStaffApprovalStatus | undefined;
  const collectedMembershipsByOwner = new Map<string, ClinicMembershipSummary>();
  const ownClinicApproved = approvalStatus === 'approved';
  const ownEntityName = resolvedEntityName;

  if (resolvedRole === 'doctor' && user.emailVerified && user.email) {
    const normalizedEmail = user.email.trim().toLowerCase();
    try {
      // 1. Read all existing clinicMemberships for this UID across any number of clinics
      const existingMembershipsSnap = await getDocs(
        query(
          collection(db, 'clinicMemberships'),
          where('memberUid', '==', user.uid),
          limit(25)
        )
      );
      for (const mDoc of existingMembershipsSnap.docs) {
        const mData = mDoc.data();
        const ownerId = String(mData.clinicOwnerId || '').trim();
        if (!ownerId || ownerId === user.uid) continue;
        collectedMembershipsByOwner.set(ownerId, {
          clinicOwnerId: ownerId,
          clinicName: clip(
            typeof mData.clinicName === 'string' ? mData.clinicName : undefined,
            140,
            'عيادة طبية'
          ),
          doctorName: clip(
            typeof mData.doctorName === 'string' ? mData.doctorName : undefined,
            120,
            resolvedDisplayName
          ),
          specialty: clip(
            typeof mData.specialty === 'string' ? mData.specialty : undefined,
            100,
            resolvedSpecialty || 'أسنان'
          ),
          staffRole: normalizeInvitedClinicStaffRole(mData.staffRole),
          approvalStatus: normalizeClinicStaffApprovalStatus(mData.approvalStatus),
          customPermissions: normalizeClinicCustomPermissions(mData.customPermissions),
          clinicDoctorId: String(mData.clinicDoctorId || ''),
        });
      }

      // 2. Scan ALL clinicDoctors invites matching this verified email (supports multiple clinics)
      const inviteSnap = await getDocs(
        query(
          collection(db, 'clinicDoctors'),
          where('email', '==', normalizedEmail),
          limit(25)
        )
      );
      for (const inviteDoc of inviteSnap.docs) {
        const inviteData = inviteDoc.data();
        const clinicOwnerId = String(inviteData.clinicOwnerId || '').trim();
        if (!clinicOwnerId || clinicOwnerId === user.uid) continue;

        const clinicName = clip(
          typeof inviteData.clinicName === 'string' ? inviteData.clinicName : undefined,
          140,
          'عيادة طبية'
        );
        const doctorName = clip(
          typeof inviteData.name === 'string' ? inviteData.name : undefined,
          120,
          resolvedDisplayName
        );
        const inviteSpecialty = clip(
          typeof inviteData.specialty === 'string' ? inviteData.specialty : undefined,
          100,
          resolvedSpecialty || 'أسنان'
        );
        const inviteStaffRole: InvitedClinicStaffRole = normalizeInvitedClinicStaffRole(
          inviteData.staffRole
        );
        const inviteApprovalStatus: ClinicStaffApprovalStatus =
          normalizeClinicStaffApprovalStatus(inviteData.approvalStatus);
        const inviteCustomPermissions = normalizeClinicCustomPermissions(
          inviteData.customPermissions
        );

        try {
          // Link this verified user's UID on every inviting clinic so each manager sees who verified
          if (inviteData.memberUid !== user.uid) {
            try {
              await updateDoc(inviteDoc.ref, {
                memberUid: user.uid,
                updatedAt: serverTimestamp(),
              });
            } catch (linkErr) {
              console.warn('Could not link memberUid on clinic invite:', linkErr);
            }
          }

          const existingSummary = collectedMembershipsByOwner.get(clinicOwnerId);
          if (existingSummary) {
            // Keep existing membership doc state authoritative (it carries live manager approval/role)
            continue;
          }

          if (inviteApprovalStatus !== 'approved') {
            collectedMembershipsByOwner.set(clinicOwnerId, {
              clinicOwnerId,
              clinicName,
              doctorName,
              specialty: inviteSpecialty,
              staffRole: inviteStaffRole,
              approvalStatus: inviteApprovalStatus,
              customPermissions: inviteCustomPermissions,
              clinicDoctorId: inviteDoc.id,
            });
            continue;
          }

          const membershipId = sanitizeId(`${clinicOwnerId}_${user.uid}`);
          const membershipRef = doc(db, 'clinicMemberships', membershipId);
          const membershipSnap = await getDoc(membershipRef);
          if (!membershipSnap.exists()) {
            const newMembershipPayload: Record<string, unknown> = {
              id: membershipId,
              clinicOwnerId,
              memberUid: user.uid,
              clinicDoctorId: inviteDoc.id,
              clinicName,
              doctorName,
              specialty: inviteSpecialty,
              staffRole: inviteStaffRole,
              approvalStatus: 'approved',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (inviteCustomPermissions) {
              newMembershipPayload.customPermissions = inviteCustomPermissions;
            }
            await setDoc(membershipRef, newMembershipPayload);
            collectedMembershipsByOwner.set(clinicOwnerId, {
              clinicOwnerId,
              clinicName,
              doctorName,
              specialty: inviteSpecialty,
              staffRole: inviteStaffRole,
              approvalStatus: 'approved',
              customPermissions: inviteCustomPermissions,
              clinicDoctorId: inviteDoc.id,
            });
          } else {
            const existingMembershipData = membershipSnap.data();
            collectedMembershipsByOwner.set(clinicOwnerId, {
              clinicOwnerId,
              clinicName: clip(
                typeof existingMembershipData.clinicName === 'string'
                  ? existingMembershipData.clinicName
                  : clinicName,
                140,
                clinicName
              ),
              doctorName: clip(
                typeof existingMembershipData.doctorName === 'string'
                  ? existingMembershipData.doctorName
                  : doctorName,
                120,
                doctorName
              ),
              specialty: clip(
                typeof existingMembershipData.specialty === 'string'
                  ? existingMembershipData.specialty
                  : inviteSpecialty,
                100,
                inviteSpecialty
              ),
              staffRole: normalizeInvitedClinicStaffRole(existingMembershipData.staffRole),
              approvalStatus: normalizeClinicStaffApprovalStatus(
                existingMembershipData.approvalStatus
              ),
              customPermissions: normalizeClinicCustomPermissions(
                existingMembershipData.customPermissions
              ),
              clinicDoctorId: String(existingMembershipData.clinicDoctorId || inviteDoc.id),
            });
          }
        } catch (claimErr) {
          console.warn('Could not claim clinic membership:', claimErr);
        }
      }

      // 2b. If nursing/reception user registered with a target clinic, submit a direct pending join request
      const requestedStaffRole =
        opts.requestedStaffRole === 'nursing' || opts.requestedStaffRole === 'reception'
          ? opts.requestedStaffRole
          : undefined;
      const requestedClinicOwnerId =
        typeof opts.requestedClinicOwnerId === 'string' && opts.requestedClinicOwnerId.trim()
          ? opts.requestedClinicOwnerId.trim()
          : undefined;
      if (
        requestedStaffRole &&
        requestedClinicOwnerId &&
        requestedClinicOwnerId !== user.uid &&
        !collectedMembershipsByOwner.has(requestedClinicOwnerId)
      ) {
        const requestedClinicName = clip(
          opts.requestedClinicName || resolvedEntityName,
          140,
          'عيادة طبية'
        );
        const defaultSpec = requestedStaffRole === 'nursing' ? 'تمريض' : 'ريسبشن واستقبال';
        const joinId = sanitizeId(`join_${requestedClinicOwnerId}_${user.uid}`);
        const joinRef = doc(db, 'clinicDoctors', joinId);
        try {
          const existingJoinSnap = await getDoc(joinRef);
          if (!existingJoinSnap.exists()) {
            await setDoc(joinRef, {
              id: joinId,
              clinicOwnerId: requestedClinicOwnerId,
              clinicName: requestedClinicName,
              name: resolvedDisplayName,
              email: normalizedEmail,
              specialty: defaultSpec,
              staffRole: requestedStaffRole,
              approvalStatus: 'pending',
              phone: resolvedPhone || '',
              chairNumber: '',
              memberUid: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            resolvedJoinRequestSent = true;
            collectedMembershipsByOwner.set(requestedClinicOwnerId, {
              clinicOwnerId: requestedClinicOwnerId,
              clinicName: requestedClinicName,
              doctorName: resolvedDisplayName,
              specialty: defaultSpec,
              staffRole: requestedStaffRole,
              approvalStatus: 'pending',
              clinicDoctorId: joinId,
            });
          } else {
            const jData = existingJoinSnap.data();
            collectedMembershipsByOwner.set(requestedClinicOwnerId, {
              clinicOwnerId: requestedClinicOwnerId,
              clinicName: clip(
                typeof jData.clinicName === 'string' ? jData.clinicName : requestedClinicName,
                140,
                requestedClinicName
              ),
              doctorName: clip(
                typeof jData.name === 'string' ? jData.name : resolvedDisplayName,
                120,
                resolvedDisplayName
              ),
              specialty: clip(
                typeof jData.specialty === 'string' ? jData.specialty : defaultSpec,
                100,
                defaultSpec
              ),
              staffRole: normalizeInvitedClinicStaffRole(jData.staffRole || requestedStaffRole),
              approvalStatus: normalizeClinicStaffApprovalStatus(jData.approvalStatus),
              clinicDoctorId: existingJoinSnap.id,
            });
          }
        } catch (joinErr) {
          console.warn('Could not submit clinic join request:', joinErr);
        }
      }

      // 3. Pick active clinic workspace cleanly across own clinic + all invited clinics
      const allMemberships = Array.from(collectedMembershipsByOwner.values());
      const approvedMemberships = allMemberships.filter(
        (m) => m.approvalStatus === 'approved'
      );
      const preferredClinic = readPreferredClinicId(user.uid);

      let chosenMembership: ClinicMembershipSummary | undefined;
      let shouldClearInvited = false;

      if (preferredClinic === 'own' && ownClinicApproved) {
        shouldClearInvited = Boolean(resolvedInvitedClinicOwnerId);
      } else if (preferredClinic && preferredClinic !== 'own') {
        chosenMembership = approvedMemberships.find(
          (m) => m.clinicOwnerId === preferredClinic
        );
      }

      if (!chosenMembership && !shouldClearInvited) {
        if (resolvedInvitedClinicOwnerId) {
          const currentActive = approvedMemberships.find(
            (m) => m.clinicOwnerId === resolvedInvitedClinicOwnerId
          );
          if (currentActive) {
            chosenMembership = currentActive;
          } else if (ownClinicApproved) {
            shouldClearInvited = true;
          } else if (approvedMemberships.length > 0) {
            chosenMembership = approvedMemberships[0];
          } else {
            const existingNonApproved = allMemberships.find(
              (m) => m.clinicOwnerId === resolvedInvitedClinicOwnerId
            );
            if (existingNonApproved) {
              resolvedClinicStaffApprovalStatus = existingNonApproved.approvalStatus;
              resolvedInvitedClinicName = existingNonApproved.clinicName;
              resolvedClinicRole = existingNonApproved.staffRole;
            } else {
              shouldClearInvited = true;
            }
          }
        } else if (!ownClinicApproved) {
          if (approvedMemberships.length > 0) {
            chosenMembership = approvedMemberships[0];
          } else if (allMemberships.length > 0) {
            const fallback =
              allMemberships.find((m) => m.approvalStatus === 'pending') ||
              allMemberships[0];
            resolvedClinicStaffApprovalStatus = fallback.approvalStatus;
            resolvedInvitedClinicName = fallback.clinicName;
            resolvedClinicRole = fallback.staffRole;
            resolvedDisplayName = fallback.doctorName;
            resolvedSpecialty = fallback.specialty;
          }
        }
      }

      if (shouldClearInvited) {
        await updateDoc(userDocRef, {
          invitedClinicOwnerId: deleteField(),
          invitedClinicName: deleteField(),
          clinicRole: 'manager',
          updatedAt: serverTimestamp(),
        });
        resolvedInvitedClinicOwnerId = undefined;
        resolvedInvitedClinicName = undefined;
        resolvedClinicRole = 'manager';
      } else if (chosenMembership) {
        const needsUserSync =
          resolvedInvitedClinicOwnerId !== chosenMembership.clinicOwnerId ||
          resolvedInvitedClinicName !== chosenMembership.clinicName ||
          resolvedClinicRole !== chosenMembership.staffRole;
        if (needsUserSync) {
          await updateDoc(userDocRef, {
            invitedClinicOwnerId: chosenMembership.clinicOwnerId,
            invitedClinicName: chosenMembership.clinicName,
            clinicRole: chosenMembership.staffRole,
            updatedAt: serverTimestamp(),
          });
        }
        resolvedInvitedClinicOwnerId = chosenMembership.clinicOwnerId;
        resolvedInvitedClinicName = chosenMembership.clinicName;
        resolvedClinicRole = chosenMembership.staffRole;
        resolvedClinicCustomPermissions = chosenMembership.customPermissions;
        resolvedClinicStaffApprovalStatus = 'approved';
        if (!ownClinicApproved) {
          resolvedEntityName = chosenMembership.clinicName;
          resolvedDisplayName = chosenMembership.doctorName;
          resolvedSpecialty = chosenMembership.specialty;
          resolvedClinicType = 'polyclinic';
        }
      }
    } catch (syncErr) {
      console.warn('Could not complete clinic invite/membership sync:', syncErr);
    }
  }

  return {
    approvalStatus,
    role: resolveNormalizedAccountRole(resolvedRole, resolvedCompanyType),
    fullName: resolvedDisplayName,
    clinicType: resolvedClinicType,
    clinicRole: resolvedClinicRole,
    clinicCustomPermissions: resolvedClinicCustomPermissions,
    specialty: resolvedSpecialty,
    targetSpecialty: resolvedTargetSpecialty,
    companyType: resolvedCompanyType,
    invitedClinicOwnerId: resolvedInvitedClinicOwnerId,
    invitedClinicName: resolvedInvitedClinicName,
    clinicStaffApprovalStatus: resolvedClinicStaffApprovalStatus,
    ownClinicApproved,
    ownEntityName,
    isClinicStaffSignup: resolvedIsClinicStaffSignup,
    joinRequestSent: resolvedJoinRequestSent,
    clinicMemberships: Array.from(collectedMembershipsByOwner.values()),
    entityName: resolvedEntityName,
    phone: resolvedPhone,
    clinicAddress: resolvedClinicAddress,
    consultationFee: resolvedConsultationFee,
    workingDays: resolvedWorkingDays,
    workingHours: resolvedWorkingHours,
    workingSchedule: resolvedWorkingSchedule,
    autoConfirmOnlineBookings: resolvedAutoConfirmOnlineBookings,
    rejectionReason,
    workspaceSeeded,
  };
}

function isPlatformAdminQueueCandidate(u: AuthUser): boolean {
  if (u.role === 'admin') return false;
  // Clinic staff (doctor/nursing/reception) require clinic manager approval only, never admin approval
  if (
    u.role === 'doctor' &&
    (Boolean(u.invitedClinicOwnerId) || Boolean(u.isClinicStaffSignup)) &&
    u.approvalStatus !== 'approved'
  ) {
    return false;
  }
  return true;
}

export function subscribeFirestoreRegistrations(
  onUpdate: (users: AuthUser[], meta?: PaginationMeta) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users'),
    orderBy('createdAt', 'desc'),
    limit(ADMIN_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map(mapDocToAuthUser)
        .filter(isPlatformAdminQueueCandidate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onUpdate(list, {
        lastDoc,
        hasMore: snap.docs.length === ADMIN_PAGE_SIZE,
      });
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );
}

export async function loadMoreAdminRegistrations(
  cursor: QueryDocumentSnapshot<DocumentData>
): Promise<{ users: AuthUser[]; meta: PaginationMeta }> {
  try {
    const q = query(
      collection(db, 'users'),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(ADMIN_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const users = snap.docs
      .map(mapDocToAuthUser)
      .filter(isPlatformAdminQueueCandidate);
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      users,
      meta: { lastDoc, hasMore: snap.docs.length === ADMIN_PAGE_SIZE },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export function subscribeAdminPlatformBookings(
  onUpdate: (bookings: PatientBooking[], meta?: PaginationMeta) => void
): Unsubscribe {
  const q = query(
    collection(db, 'bookings'),
    orderBy('createdAt', 'desc'),
    limit(ADMIN_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const legacyIds: string[] = [];
      const list = snap.docs
        .filter((d) => {
          if (isLegacySeededBookingDocId(d.id)) {
            legacyIds.push(d.id);
            return false;
          }
          return true;
        })
        .map((d) => mapDocToBooking(d, true))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (legacyIds.length > 0) {
        cleanupLegacyDocsInBackground('bookings', legacyIds);
      }
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onUpdate(list, {
        lastDoc,
        hasMore: snap.docs.length === ADMIN_PAGE_SIZE,
      });
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
  );
}

export async function loadMoreAdminBookings(
  cursor: QueryDocumentSnapshot<DocumentData>
): Promise<{ bookings: PatientBooking[]; meta: PaginationMeta }> {
  try {
    const q = query(
      collection(db, 'bookings'),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(ADMIN_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const legacyIds: string[] = [];
    const bookings = snap.docs
      .filter((d) => {
        if (isLegacySeededBookingDocId(d.id)) {
          legacyIds.push(d.id);
          return false;
        }
        return true;
      })
      .map((d) => mapDocToBooking(d, true));
    if (legacyIds.length > 0) {
      cleanupLegacyDocsInBackground('bookings', legacyIds);
    }
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      bookings,
      meta: { lastDoc, hasMore: snap.docs.length === ADMIN_PAGE_SIZE },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function fetchPlatformAggregateCounts(): Promise<PlatformAggregateCounts> {
  try {
    const usersCol = collection(db, 'users');
    const bookingsCol = collection(db, 'bookings');
    const [
      totalUsersSnap,
      pendingUsersSnap,
      approvedUsersSnap,
      rejectedUsersSnap,
      totalBookingsSnap,
      cancelledBookingsSnap,
    ] = await Promise.all([
      getCountFromServer(usersCol),
      getCountFromServer(query(usersCol, where('approvalStatus', '==', 'pending'))),
      getCountFromServer(query(usersCol, where('approvalStatus', '==', 'approved'))),
      getCountFromServer(query(usersCol, where('approvalStatus', '==', 'rejected'))),
      getCountFromServer(bookingsCol),
      getCountFromServer(query(bookingsCol, where('status', '==', 'ملغي'))),
    ]);

    return {
      totalUsers: totalUsersSnap.data().count,
      pendingUsers: pendingUsersSnap.data().count,
      approvedUsers: approvedUsersSnap.data().count,
      rejectedUsers: rejectedUsersSnap.data().count,
      totalBookings: totalBookingsSnap.data().count,
      cancelledBookings: cancelledBookingsSnap.data().count,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'platform_aggregates');
  }
}

export async function updateFirestoreUserApproval(
  uid: string,
  action: 'approve' | 'reject',
  rejectionReason?: string
): Promise<void> {
  const userDocRef = doc(db, 'users', uid);
  const approvalStatus: AccountApprovalStatus = action === 'approve' ? 'approved' : 'rejected';
  const payload: Record<string, unknown> = {
    approvalStatus,
    updatedAt: serverTimestamp(),
  };
  if (action === 'reject' && rejectionReason?.trim()) {
    payload.rejectionReason = clip(rejectionReason, 300);
  }
  try {
    await updateDoc(userDocRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateFirestoreUserProfile(
  uid: string,
  updates: {
    role?: UserRole;
    displayName?: string;
    entityName?: string;
    phone?: string;
    clinicAddress?: string;
    consultationFee?: number;
    workingDays?: string;
    workingHours?: string;
    workingSchedule?: WeeklyWorkingSchedule;
    autoConfirmOnlineBookings?: boolean;
    clinicType?: ClinicType;
    specialty?: string;
    targetSpecialty?: string;
    companyType?: 'maintenance' | 'lab';
  },
  options?: {
    clinicOwnerId?: string;
  }
): Promise<{
  displayName?: string;
  entityName?: string;
  phone?: string;
  clinicAddress?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
  clinicType?: ClinicType;
  specialty?: string;
  targetSpecialty?: string;
  companyType?: 'maintenance' | 'lab';
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('يجب تسجيل الدخول بحساب Google المعتمد قبل حفظ بيانات العيادة.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('يجب توثيق البريد الإلكتروني للحساب قبل حفظ بيانات العيادة.');
  }
  if (currentUser.uid !== uid) {
    throw new Error(
      `معرف المستخدم المسجّل حالياً لا يطابق صاحب الحساب المستهدف (auth.uid mismatch). يرجى تسجيل الدخول بحساب مالك العيادة الصحيح.`
    );
  }
  if (options?.clinicOwnerId && currentUser.uid !== options.clinicOwnerId) {
    throw new Error(
      `تعديل إعدادات ومواعيد العيادة متاح لمالك العيادة المعتمد فقط (auth.uid لا يطابق معرف مالك العيادة).`
    );
  }

  const userDocRef = doc(db, 'users', uid);
  const privateDocRef = doc(db, 'users', uid, 'private', 'profile');
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const result: {
    displayName?: string;
    entityName?: string;
    phone?: string;
    clinicAddress?: string;
    consultationFee?: number;
    workingDays?: string;
    workingHours?: string;
    workingSchedule?: WeeklyWorkingSchedule;
    autoConfirmOnlineBookings?: boolean;
    clinicType?: ClinicType;
    specialty?: string;
    targetSpecialty?: string;
    companyType?: 'maintenance' | 'lab';
  } = {};

  if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
    const cleanName = clip(updates.displayName, 120);
    payload.displayName = cleanName;
    result.displayName = cleanName;
  }
  if (typeof updates.entityName === 'string' && updates.entityName.trim()) {
    const cleanEntity = clip(updates.entityName, 140);
    payload.entityName = cleanEntity;
    result.entityName = cleanEntity;
  }
  if (typeof updates.phone === 'string') {
    const cleanPhone = clip(updates.phone, 30, '');
    payload.phone = cleanPhone;
    result.phone = cleanPhone;
  }
  if ((!updates.role || updates.role === 'doctor') && typeof updates.clinicAddress === 'string') {
    const cleanAddress = clip(updates.clinicAddress, 200, '');
    payload.clinicAddress = cleanAddress;
    result.clinicAddress = cleanAddress;
  }
  if (
    (!updates.role || updates.role === 'doctor') &&
    typeof updates.consultationFee === 'number' &&
    Number.isFinite(updates.consultationFee)
  ) {
    const cleanFee = Math.max(0, Math.min(100000, Math.round(updates.consultationFee * 100) / 100));
    payload.consultationFee = cleanFee;
    result.consultationFee = cleanFee;
  }
  if ((!updates.role || updates.role === 'doctor') && typeof updates.workingDays === 'string') {
    const cleanDays = clip(updates.workingDays, 100, '');
    payload.workingDays = cleanDays;
    result.workingDays = cleanDays;
  }
  if ((!updates.role || updates.role === 'doctor') && typeof updates.workingHours === 'string') {
    const cleanHours = clip(updates.workingHours, 100, '');
    payload.workingHours = cleanHours;
    result.workingHours = cleanHours;
  }
  if ((!updates.role || updates.role === 'doctor') && updates.workingSchedule) {
    const cleanSchedule = normalizeWorkingSchedule(updates.workingSchedule);
    if (cleanSchedule) {
      payload.workingSchedule = cleanSchedule;
      result.workingSchedule = cleanSchedule;
    }
  }
  if (
    (!updates.role || updates.role === 'doctor') &&
    typeof updates.autoConfirmOnlineBookings === 'boolean'
  ) {
    payload.autoConfirmOnlineBookings = updates.autoConfirmOnlineBookings;
    result.autoConfirmOnlineBookings = updates.autoConfirmOnlineBookings;
  }
  if (
    (!updates.role || updates.role === 'doctor') &&
    (updates.clinicType === 'single' || updates.clinicType === 'polyclinic')
  ) {
    payload.clinicType = updates.clinicType;
    result.clinicType = updates.clinicType;
  }
  if (
    (!updates.role || updates.role === 'doctor') &&
    typeof updates.specialty === 'string' &&
    updates.specialty.trim()
  ) {
    const cleanSpecialty = clip(updates.specialty, 100);
    payload.specialty = cleanSpecialty;
    result.specialty = cleanSpecialty;
  }
  if (
    (!updates.role ||
      updates.role === 'supplier' ||
      updates.role === 'lab' ||
      updates.role === 'maintenance' ||
      updates.role === 'company') &&
    typeof updates.targetSpecialty === 'string' &&
    updates.targetSpecialty.trim()
  ) {
    const cleanTargetSpecialty = clip(updates.targetSpecialty, 100);
    payload.targetSpecialty = cleanTargetSpecialty;
    result.targetSpecialty = cleanTargetSpecialty;
  }
  if (
    (!updates.role || updates.role === 'company') &&
    (updates.companyType === 'maintenance' || updates.companyType === 'lab')
  ) {
    payload.companyType = updates.companyType;
    result.companyType = updates.companyType;
  }

  try {
    await updateDoc(userDocRef, payload);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isPermErr =
      errMsg.includes('Missing or insufficient permissions') || errMsg.includes('permission-denied');
    if (isPermErr) {
      const allowedKeys = new Set([
        'uid',
        'displayName',
        'entityName',
        'phone',
        'clinicAddress',
        'consultationFee',
        'workingDays',
        'workingHours',
        'workingSchedule',
        'autoConfirmOnlineBookings',
        'role',
        'clinicType',
        'specialty',
        'targetSpecialty',
        'companyType',
        'invitedClinicOwnerId',
        'invitedClinicName',
        'approvalStatus',
        'rejectionReason',
        'createdAt',
        'updatedAt',
      ]);
      const requiredKeys = [
        'uid',
        'displayName',
        'role',
        'approvalStatus',
        'createdAt',
        'updatedAt',
      ];
      const optionalCleanableKeys = new Set([
        'entityName',
        'phone',
        'clinicAddress',
        'consultationFee',
        'workingDays',
        'workingHours',
        'workingSchedule',
        'autoConfirmOnlineBookings',
        'clinicType',
        'specialty',
        'targetSpecialty',
        'companyType',
        'invitedClinicOwnerId',
        'invitedClinicName',
      ]);
      const isTimestampLike = (v: unknown) =>
        typeof v === 'object' &&
        v !== null &&
        typeof (v as { toMillis?: unknown }).toMillis === 'function';
      const isIdLike = (v: unknown) =>
        typeof v === 'string' && v.length >= 1 && v.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(v);

      let existingData: Record<string, unknown> | undefined;
      try {
        const snap = await getDocFromServer(userDocRef);
        if (snap.exists()) existingData = snap.data() as Record<string, unknown>;
      } catch {
        try {
          const snap = await getDoc(userDocRef);
          if (snap.exists()) existingData = snap.data() as Record<string, unknown>;
        } catch {
          // Ignore read failure; fall through to original error
        }
      }

      if (existingData) {
        const retryPayload: Record<string, unknown> = { ...payload };
        const extraKeys: string[] = [];
        const invalidFields: string[] = [];
        const missingKeys = requiredKeys.filter((k) => !(k in existingData!));
        const existingRole = existingData.role;
        const cleanupKeys: string[] = [];

        for (const key of Object.keys(existingData)) {
          if (!allowedKeys.has(key)) {
            extraKeys.push(key);
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
            continue;
          }
          if (key in payload) continue;
          const val = existingData[key];
          if (val === null || val === undefined) {
            invalidFields.push(`${key}:null`);
            if (optionalCleanableKeys.has(key)) {
              retryPayload[key] = deleteField();
              cleanupKeys.push(key);
            }
            continue;
          }
          if (existingRole === 'doctor' && (key === 'targetSpecialty' || key === 'companyType')) {
            invalidFields.push(`${key}:wrongRole`);
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (
            existingRole !== 'doctor' &&
            (key === 'clinicAddress' ||
              key === 'consultationFee' ||
              key === 'workingDays' ||
              key === 'workingHours' ||
              key === 'workingSchedule' ||
              key === 'clinicType' ||
              key === 'specialty' ||
              key === 'invitedClinicOwnerId' ||
              key === 'invitedClinicName')
          ) {
            invalidFields.push(`${key}:wrongRole`);
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (key === 'entityName' && (typeof val !== 'string' || val.length > 140)) {
            invalidFields.push('entityName');
            retryPayload[key] = typeof val === 'string' ? clip(val, 140, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'phone' && (typeof val !== 'string' || val.length > 30)) {
            invalidFields.push('phone');
            retryPayload[key] = typeof val === 'string' ? clip(val, 30, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'clinicAddress' && (typeof val !== 'string' || val.length > 200)) {
            invalidFields.push('clinicAddress');
            retryPayload[key] = typeof val === 'string' ? clip(val, 200, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'workingDays' && (typeof val !== 'string' || val.length > 100)) {
            invalidFields.push('workingDays');
            retryPayload[key] = typeof val === 'string' ? clip(val, 100, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'workingHours' && (typeof val !== 'string' || val.length > 100)) {
            invalidFields.push('workingHours');
            retryPayload[key] = typeof val === 'string' ? clip(val, 100, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'workingSchedule' && !normalizeWorkingSchedule(val)) {
            invalidFields.push('workingSchedule');
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (
            key === 'consultationFee' &&
            (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100000)
          ) {
            invalidFields.push('consultationFee');
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (
            key === 'specialty' &&
            (typeof val !== 'string' || val.length < 1 || val.length > 100)
          ) {
            invalidFields.push('specialty');
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (key === 'clinicType' && val !== 'single' && val !== 'polyclinic') {
            invalidFields.push('clinicType');
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (key === 'invitedClinicOwnerId' && !isIdLike(val)) {
            invalidFields.push('invitedClinicOwnerId');
            retryPayload[key] = deleteField();
            cleanupKeys.push(key);
          } else if (key === 'invitedClinicName' && (typeof val !== 'string' || val.length > 140)) {
            invalidFields.push('invitedClinicName');
            retryPayload[key] = typeof val === 'string' ? clip(val, 140, '') : deleteField();
            cleanupKeys.push(key);
          } else if (key === 'displayName' && (typeof val !== 'string' || val.length < 1 || val.length > 120)) {
            invalidFields.push('displayName');
          } else if (key === 'createdAt' && !isTimestampLike(val)) {
            invalidFields.push('createdAt:notTimestamp');
          } else if (key === 'uid' && val !== uid) {
            invalidFields.push('uid:mismatch');
          } else if (key === 'role' && !['doctor', 'supplier', 'lab', 'maintenance', 'company', 'admin'].includes(String(val))) {
            invalidFields.push(`role:${String(val)}`);
          } else if (key === 'approvalStatus' && !['pending', 'approved', 'rejected'].includes(String(val))) {
            invalidFields.push(`approvalStatus:${String(val)}`);
          } else if (key === 'rejectionReason' && (typeof val !== 'string' || val.length > 300)) {
            invalidFields.push('rejectionReason');
          }
        }

        if (cleanupKeys.length > 0) {
          let retrySucceeded = false;
          try {
            await updateDoc(userDocRef, retryPayload);
            retrySucceeded = true;
          } catch (retryErr) {
            const detail = [
              `role=${String(existingRole)}`,
              `status=${String(existingData.approvalStatus)}`,
              extraKeys.length ? `extra=[${extraKeys.join(',')}]` : '',
              missingKeys.length ? `missing=[${missingKeys.join(',')}]` : '',
              invalidFields.length ? `invalid=[${invalidFields.join(',')}]` : '',
              `cleaned=[${cleanupKeys.join(',')}]`,
              `sent=[${Object.keys(payload).join(',')}]`,
            ]
              .filter(Boolean)
              .join(' ');
            const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
            handleFirestoreError(
              new Error(`${retryMsg} | ${detail}`),
              OperationType.UPDATE,
              `users/${uid}`
            );
          }
          if (retrySucceeded) {
            existingData = undefined;
          }
        }

        if (existingData) {
          const currentAuth = auth.currentUser;
          const payloadIssues: string[] = [];
          const checkStr = (k: string, min: number, max: number) => {
            if (!(k in payload)) return;
            const v = payload[k];
            if (typeof v !== 'string') payloadIssues.push(`${k}:notStr`);
            else if (v.length < min || v.length > max) payloadIssues.push(`${k}:len=${v.length}`);
          };
          checkStr('displayName', 1, 120);
          checkStr('entityName', 0, 140);
          checkStr('phone', 0, 30);
          checkStr('clinicAddress', 0, 200);
          checkStr('workingDays', 0, 100);
          checkStr('workingHours', 0, 100);
          checkStr('specialty', 1, 100);
          if ('consultationFee' in payload) {
            const fee = payload.consultationFee;
            if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || fee > 100000) {
              payloadIssues.push(`consultationFee:${String(fee)}`);
            }
          }
          if ('clinicType' in payload && payload.clinicType !== 'single' && payload.clinicType !== 'polyclinic') {
            payloadIssues.push(`clinicType:${String(payload.clinicType)}`);
          }
          let schedDiag = '';
          if ('workingSchedule' in payload) {
            const ws = payload.workingSchedule as Record<string, Record<string, unknown>> | undefined;
            const expectedDays = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
            if (!ws || typeof ws !== 'object') {
              payloadIssues.push('workingSchedule:notObj');
            } else {
              const wsKeys = Object.keys(ws);
              if (wsKeys.length !== 7 || !expectedDays.every((d) => wsKeys.includes(d))) {
                payloadIssues.push(`workingSchedule:keys=[${wsKeys.join(',')}]`);
              }
              const parts: string[] = [];
              for (const d of expectedDays) {
                const day = ws[d];
                if (!day || typeof day !== 'object') {
                  payloadIssues.push(`ws.${d}:notObj`);
                  continue;
                }
                const dk = Object.keys(day);
                const s = day.start;
                const e = day.end;
                if (dk.length !== 3 || !dk.includes('enabled') || !dk.includes('start') || !dk.includes('end')) {
                  payloadIssues.push(`ws.${d}:keys=[${dk.join(',')}]`);
                }
                if (typeof day.enabled !== 'boolean') payloadIssues.push(`ws.${d}.enabled`);
                if (typeof s !== 'string' || !/^[0-2][0-9]:[0-5][0-9]$/.test(s)) {
                  payloadIssues.push(`ws.${d}.start=${String(s)}`);
                }
                if (typeof e !== 'string' || !/^[0-2][0-9]:[0-5][0-9]$/.test(e)) {
                  payloadIssues.push(`ws.${d}.end=${String(e)}`);
                }
                parts.push(`${d}:${day.enabled ? '1' : '0'}/${String(s)}-${String(e)}`);
              }
              schedDiag = `sched=[${parts.join(',')}]`;
            }
          }

          let minWrite = 'skip';
          let noWsWrite = 'skip';
          if (currentAuth?.uid === uid && currentAuth.emailVerified) {
            try {
              await updateDoc(userDocRef, { updatedAt: serverTimestamp() });
              minWrite = 'OK';
            } catch {
              minWrite = 'FAIL';
            }
            if (minWrite === 'OK' && 'workingSchedule' in payload) {
              const withoutSchedule: Record<string, unknown> = { ...payload };
              delete withoutSchedule.workingSchedule;
              try {
                await updateDoc(userDocRef, withoutSchedule);
                noWsWrite = 'OK';
              } catch {
                noWsWrite = 'FAIL';
              }
            }
          }

          if (noWsWrite === 'OK' && result.workingDays && result.workingHours) {
            const ws = result.workingSchedule;
            const enabledDays = ws
              ? Object.values(ws).filter((d) => d.enabled)
              : [];
            const isUniformSchedule =
              enabledDays.length === 0 ||
              enabledDays.every(
                (d) => d.start === enabledDays[0].start && d.end === enabledDays[0].end
              );
            if (isUniformSchedule) {
              console.warn(
                'workingSchedule rejected by Firestore rules; saved equivalent workingDays/workingHours cleanly.'
              );
              delete result.workingSchedule;
              existingData = undefined;
            }
          }

          if (existingData) {
            const lengths = [
              'displayName' in payload ? `dn=${String(payload.displayName).length}` : '',
              'entityName' in payload ? `en=${String(payload.entityName).length}` : '',
              'phone' in payload ? `ph=${String(payload.phone).length}` : '',
              'clinicAddress' in payload ? `ca=${String(payload.clinicAddress).length}` : '',
              'workingDays' in payload ? `wd=${String(payload.workingDays).length}` : '',
              'workingHours' in payload ? `wh=${String(payload.workingHours).length}` : '',
              'specialty' in payload ? `sp=${String(payload.specialty).length}` : '',
              'consultationFee' in payload ? `fee=${String(payload.consultationFee)}` : '',
              'clinicType' in payload ? `ct=${String(payload.clinicType)}` : '',
            ]
              .filter(Boolean)
              .join(',');

            const detail = [
              `role=${String(existingRole)}`,
              `status=${String(existingData.approvalStatus)}`,
              `authMatch=${currentAuth?.uid === uid}`,
              `verified=${Boolean(currentAuth?.emailVerified)}`,
              `docUidMatch=${existingData.uid === uid}`,
              `hasInv=${'invitedClinicOwnerId' in existingData}`,
              `minWrite=${minWrite}`,
              noWsWrite !== 'skip' ? `noWs=${noWsWrite}` : '',
              lengths ? `vals=[${lengths}]` : '',
              schedDiag,
              extraKeys.length ? `extra=[${extraKeys.join(',')}]` : '',
              missingKeys.length ? `missing=[${missingKeys.join(',')}]` : '',
              invalidFields.length ? `invalid=[${invalidFields.join(',')}]` : '',
              payloadIssues.length ? `pBad=[${payloadIssues.join(',')}]` : '',
            ]
              .filter(Boolean)
              .join(' ');
            handleFirestoreError(
              new Error(`${errMsg} | ${detail}`),
              OperationType.UPDATE,
              `users/${uid}`
            );
          }
        }
      } else {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    } else {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  if (result.displayName) {
    try {
      const privateSnap = await getDoc(privateDocRef);
      if (privateSnap.exists() && privateSnap.data()?.displayName !== result.displayName) {
        await updateDoc(privateDocRef, {
          displayName: result.displayName,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('users private profile displayName sync warning:', err);
    }
  }

  return result;
}

const LEGACY_SEEDED_BOOKING_ID_REGEX =
  /^[a-zA-Z0-9_-]{1,12}_bk-(?:10\d|week-\d+|prev-\d+|hist-\d+)$/;
const LEGACY_SEEDED_SUPPLIER_ID_REGEX = /^sup-(?:10|[1-9])$/;
const LEGACY_SEEDED_LAB_ID_REGEX = /^lab-(?:10|[1-9])$/;
const LEGACY_SEEDED_MAINTENANCE_ID_REGEX = /^mnt-(?:10|[1-9])$/;
const LEGACY_SEEDED_SUPPLY_ORDER_ID = 'ord-501';
const LEGACY_SEEDED_TICKET_ID = 'tkt-301';
const LEGACY_SEEDED_LAB_ORDER_ID = 'labo-801';

const cleanedLegacyDocKeys = new Set<string>();

function isLegacySeededBookingDocId(docId: string): boolean {
  return LEGACY_SEEDED_BOOKING_ID_REGEX.test(docId);
}

function isLegacySeededSupplierDocId(docId: string): boolean {
  return LEGACY_SEEDED_SUPPLIER_ID_REGEX.test(docId);
}

function isLegacySeededLabDocId(docId: string): boolean {
  return LEGACY_SEEDED_LAB_ID_REGEX.test(docId);
}

function isLegacySeededMaintenanceDocId(docId: string): boolean {
  return LEGACY_SEEDED_MAINTENANCE_ID_REGEX.test(docId);
}

function hasValidCompanyOwnerId(data: DocumentData): boolean {
  return typeof data.ownerId === 'string' && data.ownerId.trim().length > 0;
}

const REMOVED_LEGACY_COMPANY_NAMES = [
  'الافق الذهبي',
  'افق ذهبي',
  'ميديكال برو',
  'دلتا دنت',
  'gold horizon',
  'goldhorizon',
  'medical pro',
  'medicalpro',
  'delta dent',
  'deltadent',
];

function normalizeCompanyNameForMatch(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

function isRemovedLegacyCompanyName(value: unknown): boolean {
  const norm = normalizeCompanyNameForMatch(value);
  if (!norm) return false;
  return REMOVED_LEGACY_COMPANY_NAMES.some((target) => norm.includes(target));
}

function cleanupLegacyDocsInBackground(
  collectionName:
    | 'bookings'
    | 'supplyOrders'
    | 'maintenanceTickets'
    | 'labOrders'
    | 'suppliers'
    | 'labs'
    | 'maintenanceCompanies',
  docIds: string[]
): void {
  const pending = docIds.filter((id) => {
    const key = `${collectionName}/${id}`;
    if (cleanedLegacyDocKeys.has(key)) return false;
    cleanedLegacyDocKeys.add(key);
    return true;
  });
  if (pending.length === 0) return;

  void Promise.all(
    pending.map((id) =>
      deleteDoc(doc(db, collectionName, id)).catch(() => {
        cleanedLegacyDocKeys.delete(`${collectionName}/${id}`);
      })
    )
  );
}

export interface UnregisteredCompanyCleanupResult {
  deletedCount: number;
  suppliers: string[];
  labs: string[];
  maintenanceCompanies: string[];
}

export async function cleanupUnregisteredCompaniesForAdmin(): Promise<UnregisteredCompanyCleanupResult> {
  const result: UnregisteredCompanyCleanupResult = {
    deletedCount: 0,
    suppliers: [],
    labs: [],
    maintenanceCompanies: [],
  };

  const collections: Array<{
    name: 'suppliers' | 'labs' | 'maintenanceCompanies';
    isLegacyId: (id: string) => boolean;
  }> = [
    { name: 'suppliers', isLegacyId: isLegacySeededSupplierDocId },
    { name: 'labs', isLegacyId: isLegacySeededLabDocId },
    { name: 'maintenanceCompanies', isLegacyId: isLegacySeededMaintenanceDocId },
  ];

  // Cache ownerId -> true (registered with email & not rejected) | false (missing/no email/rejected) | null (transient error, skip deletion)
  const ownerValidityCache = new Map<string, boolean | null>();

  async function isRegisteredEmailOwner(ownerId: string): Promise<boolean | null> {
    if (ownerValidityCache.has(ownerId)) {
      return ownerValidityCache.get(ownerId) ?? null;
    }
    try {
      const userSnap = await getDoc(doc(db, 'users', ownerId));
      if (!userSnap.exists()) {
        ownerValidityCache.set(ownerId, false);
        return false;
      }
      const userData = userSnap.data();
      if (userData?.approvalStatus === 'rejected') {
        ownerValidityCache.set(ownerId, false);
        return false;
      }
      const privateSnap = await getDoc(doc(db, 'users', ownerId, 'private', 'profile'));
      if (!privateSnap.exists()) {
        ownerValidityCache.set(ownerId, false);
        return false;
      }
      const email = String(privateSnap.data()?.email || '').trim();
      const valid = email.length > 3 && email.includes('@');
      ownerValidityCache.set(ownerId, valid);
      return valid;
    } catch {
      ownerValidityCache.set(ownerId, null);
      return null;
    }
  }

  for (const col of collections) {
    try {
      const snap = await getDocs(query(collection(db, col.name), limit(200)));
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const ownerId = typeof data.ownerId === 'string' ? data.ownerId.trim() : '';
        let shouldDelete = false;

        if (
          col.isLegacyId(docSnap.id) ||
          isRemovedLegacyCompanyName(data.name) ||
          !ownerId
        ) {
          shouldDelete = true;
        } else {
          const valid = await isRegisteredEmailOwner(ownerId);
          if (valid === false) {
            shouldDelete = true;
          }
        }

        if (shouldDelete) {
          try {
            await deleteDoc(doc(db, col.name, docSnap.id));
            result[col.name].push(docSnap.id);
            result.deletedCount += 1;
          } catch {
            // Skip individual delete failures without aborting remaining docs
          }
        }
      }
    } catch {
      // Best-effort per collection
    }
  }

  return result;
}

export async function cleanupLegacySeededSuppliersForAdmin(): Promise<void> {
  await cleanupUnregisteredCompaniesForAdmin();
}

export async function deleteFirestoreCompanyDirectoryEntry(
  collectionName: 'suppliers' | 'labs' | 'maintenanceCompanies',
  docId: string
): Promise<void> {
  const safeId = sanitizeId(docId);
  const path = `${collectionName}/${safeId}`;
  try {
    await deleteDoc(doc(db, collectionName, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteFirestoreCompaniesByOwner(ownerId: string): Promise<{
  suppliers: string[];
  labs: string[];
  maintenanceCompanies: string[];
}> {
  const removed = {
    suppliers: [] as string[],
    labs: [] as string[],
    maintenanceCompanies: [] as string[],
  };
  const safeOwnerId = ownerId.trim();
  if (!safeOwnerId) return removed;

  const collections: Array<{
    name: 'suppliers' | 'labs' | 'maintenanceCompanies';
    prefixedId: string;
  }> = [
    { name: 'suppliers', prefixedId: sanitizeId(`sup_${safeOwnerId}`) },
    { name: 'labs', prefixedId: sanitizeId(`lab_${safeOwnerId}`) },
    { name: 'maintenanceCompanies', prefixedId: sanitizeId(`mnt_${safeOwnerId}`) },
  ];

  for (const col of collections) {
    const idsToDelete = new Set<string>();
    try {
      const snap = await getDocs(
        query(collection(db, col.name), where('ownerId', '==', safeOwnerId), limit(10))
      );
      for (const d of snap.docs) {
        idsToDelete.add(d.id);
      }
    } catch {
      // Fallback to deterministic id below
    }
    idsToDelete.add(col.prefixedId);
    for (const id of idsToDelete) {
      try {
        await deleteDoc(doc(db, col.name, id));
        removed[col.name].push(id);
      } catch {
        // Ignore missing/unauthorized ids
      }
    }
  }

  return removed;
}

export async function seedUserFirestoreIfEmpty(
  uid: string,
  alreadySeeded = false
): Promise<void> {
  if (alreadySeeded) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), {
      workspaceSeeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // sentinel update is best-effort
  }
}

function sanitizeProductImageUrl(url?: string): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  if (
    trimmed.startsWith('preset:') ||
    trimmed.startsWith('/uploads/products/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return trimmed.slice(0, 400);
  }
  return undefined;
}

function sanitizeSupplyCatalog(items: SupplyProduct[]): SupplyProduct[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 50).map((item, idx) => {
    const cleanImg = sanitizeProductImageUrl(item.imageUrl);
    const hasStockQty =
      typeof item.stockQty === 'number' && Number.isFinite(item.stockQty) && item.stockQty >= 0;
    const hasThreshold =
      typeof item.lowStockThreshold === 'number' &&
      Number.isFinite(item.lowStockThreshold) &&
      item.lowStockThreshold >= 0;
    const product: SupplyProduct = {
      id: sanitizeId(item.id || `prod-${Date.now()}-${idx}`),
      name: clip(item.name, 120, 'منتج خامات'),
      brand: clip(item.brand, 80, 'علامة تجارية'),
      category: clip(item.category, 80, 'خامات ومستهلكات'),
      unit: clip(item.unit, 60, 'عبوة'),
      price: Math.max(0, Math.min(10000000, Number(item.price) || 0)),
      inStock: Boolean(item.inStock),
    };
    if (hasStockQty) {
      product.stockQty = Math.floor(Math.min(1000000, item.stockQty as number));
    }
    if (hasThreshold) {
      product.lowStockThreshold = Math.floor(Math.min(10000, item.lowStockThreshold as number));
    }
    if (cleanImg) {
      product.imageUrl = cleanImg;
    }
    return product;
  });
}

function mapDocToSupplierCompany(d: QueryDocumentSnapshot<DocumentData>): SupplierCompany {
  const data = d.data();
  const rawCatalog = Array.isArray(data.catalog) ? (data.catalog as SupplyProduct[]) : [];
  const rawSpecialties = Array.isArray(data.specialties)
    ? data.specialties.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 10)
    : [];
  const targetSpecialty =
    typeof data.targetSpecialty === 'string' && data.targetSpecialty.trim()
      ? data.targetSpecialty.trim()
      : rawSpecialties[0];
  return {
    id: String(data.id || d.id),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    name: String(data.name || 'شركة توريد خامات'),
    city: String(data.city || 'القاهرة'),
    area: String(data.area || 'القاهرة'),
    specialties: rawSpecialties.length > 0 ? rawSpecialties : ['خامات ومستلزمات طبية'],
    targetSpecialty,
    deliverySpeed: String(data.deliverySpeed || 'خلال 24 ساعة'),
    rating: typeof data.rating === 'number' ? data.rating : 5,
    reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
    verified: Boolean(data.verified),
    minOrder: typeof data.minOrder === 'number' ? data.minOrder : 0,
    phone: String(data.phone || ''),
    description: String(data.description || ''),
    catalog: sanitizeSupplyCatalog(rawCatalog),
  };
}

function mapDocToDentalLab(d: QueryDocumentSnapshot<DocumentData>): DentalLab {
  const data = d.data();
  const rawSpecialties = Array.isArray(data.specialties)
    ? data.specialties.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 10)
    : [];
  const targetSpecialty =
    typeof data.targetSpecialty === 'string' && data.targetSpecialty.trim()
      ? data.targetSpecialty.trim()
      : rawSpecialties[0];
  const rawPricing = Array.isArray(data.pricing) ? data.pricing : [];
  const pricing = rawPricing.slice(0, 50).map((item, idx) => {
    const p = (item || {}) as Record<string, unknown>;
    return {
      id: sanitizeId(typeof p.id === 'string' && p.id ? p.id : `srv-${idx + 1}`),
      serviceName: clip(typeof p.serviceName === 'string' ? p.serviceName : '', 120, 'خدمة معملية'),
      material: clip(typeof p.material === 'string' ? p.material : '', 100, 'خامات معتمدة'),
      pricePerUnit: Math.max(0, Math.min(1000000, Number(p.pricePerUnit) || 0)),
      warrantyYears: Math.max(0, Math.min(25, Number(p.warrantyYears) || 1)),
    };
  });
  return {
    id: String(data.id || d.id),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    name: String(data.name || 'معمل طبي وفني'),
    city: String(data.city || 'القاهرة'),
    turnaroundDays: Math.max(1, Math.min(90, Number(data.turnaroundDays) || 4)),
    digitalScanSupport: Boolean(data.digitalScanSupport),
    rating: typeof data.rating === 'number' ? data.rating : 5,
    reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
    verified: Boolean(data.verified),
    phone: String(data.phone || ''),
    description: String(data.description || ''),
    specialties:
      rawSpecialties.length > 0
        ? rawSpecialties
        : targetSpecialty
          ? [targetSpecialty]
          : ['معمل تحاليل وتركيبات'],
    targetSpecialty,
    pricing:
      pricing.length > 0
        ? pricing
        : [
            {
              id: 'srv-standard',
              serviceName: 'خدمة وفحص معملي قياسي',
              material: 'خامات معتمدة',
              pricePerUnit: 500,
              warrantyYears: 2,
            },
          ],
  };
}

function mapDocToMaintenanceCompany(
  d: QueryDocumentSnapshot<DocumentData>
): MaintenanceCompany {
  const data = d.data();
  const rawSpecialties = Array.isArray(data.specialties)
    ? data.specialties.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 10)
    : [];
  const targetSpecialty =
    typeof data.targetSpecialty === 'string' && data.targetSpecialty.trim()
      ? data.targetSpecialty.trim()
      : rawSpecialties[0];
  const rawEquip = Array.isArray(data.supportedEquipment)
    ? data.supportedEquipment.filter((s): s is string => typeof s === 'string' && Boolean(s.trim())).slice(0, 20)
    : [];
  const rawPackages = Array.isArray(data.servicePackages) ? data.servicePackages : [];
  const servicePackages = rawPackages.slice(0, 30).map((item, idx) => {
    const pkg = (item || {}) as Record<string, unknown>;
    return {
      id: sanitizeId(typeof pkg.id === 'string' && pkg.id ? pkg.id : `pkg-${idx + 1}`),
      title: clip(typeof pkg.title === 'string' ? pkg.title : '', 120, 'باقة صيانة وفحص'),
      price: Math.max(0, Math.min(1000000, Number(pkg.price) || 0)),
      includes: clip(
        typeof pkg.includes === 'string' ? pkg.includes : '',
        240,
        'فحص ومعايرة للأجهزة الطبية'
      ),
    };
  });
  return {
    id: String(data.id || d.id),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    name: String(data.name || 'شركة صيانة وخدمات طبية'),
    city: String(data.city || 'القاهرة'),
    responseTime: String(data.responseTime || 'خلال 24 ساعة'),
    warrantyMonths: Math.max(0, Math.min(120, Number(data.warrantyMonths) || 6)),
    rating: typeof data.rating === 'number' ? data.rating : 5,
    reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
    verified: Boolean(data.verified),
    emergency24h: Boolean(data.emergency24h),
    phone: String(data.phone || ''),
    description: String(data.description || ''),
    specialties:
      rawSpecialties.length > 0
        ? rawSpecialties
        : targetSpecialty
          ? [targetSpecialty]
          : undefined,
    targetSpecialty,
    supportedEquipment: rawEquip.length > 0 ? rawEquip : ['أجهزة ومعدات العيادة'],
    servicePackages:
      servicePackages.length > 0
        ? servicePackages
        : [
            {
              id: 'pkg-standard',
              title: 'فحص وصيانة دورية شاملة',
              price: 450,
              includes: 'كشف الأعطال والمعايرة الدورية للأجهزة',
            },
          ],
  };
}

function mapDocToSupplyOrder(d: QueryDocumentSnapshot<DocumentData>): SupplyOrder {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    customerName:
      typeof data.customerName === 'string' && data.customerName.trim()
        ? data.customerName.trim()
        : undefined,
    customerPhone:
      typeof data.customerPhone === 'string' && data.customerPhone.trim()
        ? data.customerPhone.trim()
        : undefined,
    supplierId: String(data.supplierId || ''),
    supplierOwnerId:
      typeof data.supplierOwnerId === 'string' && data.supplierOwnerId.trim()
        ? data.supplierOwnerId.trim()
        : undefined,
    supplierName: String(data.supplierName || ''),
    items: Array.isArray(data.items) ? data.items : [],
    totalAmount: Number(data.totalAmount || 0),
    status: data.status as SupplyOrderStatus,
    deliveryAddress: String(data.deliveryAddress || ''),
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    confirmedAt: typeof data.confirmedAt === 'string' ? data.confirmedAt : undefined,
    stockDeducted: data.stockDeducted === true ? true : undefined,
    stockRestoredAt: typeof data.stockRestoredAt === 'string' ? data.stockRestoredAt : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
  };
}

function mergeById<T extends { id: string }>(
  initialItems: T[],
  verifiedItems: T[],
  ownItems: T[]
): T[] {
  const byId = new Map<string, T>();
  for (const item of initialItems) byId.set(item.id, item);
  for (const item of verifiedItems) byId.set(item.id, item);
  for (const item of ownItems) byId.set(item.id, item);
  return Array.from(byId.values());
}

export function subscribeUserWorkspace(
  uid: string,
  staticDirectories: {
    maintenanceCompanies: MaintenanceCompany[];
    labs: DentalLab[];
  },
  onUpdate: (updater: (prev: WorkspaceData | null) => WorkspaceData) => void,
  onBookingsPagination?: (meta: PaginationMeta) => void,
  role: UserRole = 'doctor'
): Unsubscribe {
  const prefix = uidPrefix(uid);
  const legacySupplyOrderId = sanitizeId(`${prefix}_${LEGACY_SEEDED_SUPPLY_ORDER_ID}`);
  const legacyTicketId = sanitizeId(`${prefix}_${LEGACY_SEEDED_TICKET_ID}`);
  const legacyLabOrderId = sanitizeId(`${prefix}_${LEGACY_SEEDED_LAB_ORDER_ID}`);

  const makeBase = (prev: WorkspaceData | null): WorkspaceData => ({
    suppliers: prev?.suppliers || INITIAL_WORKSPACE_DATA.suppliers,
    maintenanceCompanies: prev?.maintenanceCompanies || staticDirectories.maintenanceCompanies,
    labs: prev?.labs || staticDirectories.labs,
    bookings: prev?.bookings || [],
    supplyOrders: prev?.supplyOrders || [],
    maintenanceTickets: prev?.maintenanceTickets || [],
    labOrders: prev?.labOrders || [],
  });

  let verifiedSuppliers: SupplierCompany[] = [];
  let ownSuppliers: SupplierCompany[] = [];
  let verifiedLabs: DentalLab[] = [];
  let ownLabs: DentalLab[] = [];
  let verifiedMaintenance: MaintenanceCompany[] = [];
  let ownMaintenance: MaintenanceCompany[] = [];

  const unsubVerifiedSuppliers = onSnapshot(
    query(collection(db, 'suppliers'), where('verified', '==', true), limit(50)),
    (snap) => {
      verifiedSuppliers = snap.docs
        .filter((d) => {
          const data = d.data();
          return (
            !isLegacySeededSupplierDocId(d.id) &&
            hasValidCompanyOwnerId(data) &&
            !isRemovedLegacyCompanyName(data.name)
          );
        })
        .map(mapDocToSupplierCompany);
      const merged = mergeById(INITIAL_WORKSPACE_DATA.suppliers, verifiedSuppliers, ownSuppliers);
      onUpdate((prev) => ({ ...makeBase(prev), suppliers: merged }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
  );

  let unsubOwnSuppliers: Unsubscribe | undefined;
  if (role === 'supplier') {
    unsubOwnSuppliers = onSnapshot(
      query(collection(db, 'suppliers'), where('ownerId', '==', uid), limit(5)),
      (snap) => {
        ownSuppliers = snap.docs
          .filter((d) => {
            const data = d.data();
            return (
              !isLegacySeededSupplierDocId(d.id) &&
              hasValidCompanyOwnerId(data) &&
              !isRemovedLegacyCompanyName(data.name)
            );
          })
          .map(mapDocToSupplierCompany);
        const merged = mergeById(INITIAL_WORKSPACE_DATA.suppliers, verifiedSuppliers, ownSuppliers);
        onUpdate((prev) => ({ ...makeBase(prev), suppliers: merged }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
    );
  }

  const unsubVerifiedLabs = onSnapshot(
    query(collection(db, 'labs'), where('verified', '==', true), limit(50)),
    (snap) => {
      verifiedLabs = snap.docs
        .filter((d) => {
          const data = d.data();
          return (
            !isLegacySeededLabDocId(d.id) &&
            hasValidCompanyOwnerId(data) &&
            !isRemovedLegacyCompanyName(data.name)
          );
        })
        .map(mapDocToDentalLab);
      const merged = mergeById(staticDirectories.labs, verifiedLabs, ownLabs);
      onUpdate((prev) => ({ ...makeBase(prev), labs: merged }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'labs')
  );

  let unsubOwnLabs: Unsubscribe | undefined;
  if (role === 'lab') {
    unsubOwnLabs = onSnapshot(
      query(collection(db, 'labs'), where('ownerId', '==', uid), limit(5)),
      (snap) => {
        ownLabs = snap.docs
          .filter((d) => {
            const data = d.data();
            return (
              !isLegacySeededLabDocId(d.id) &&
              hasValidCompanyOwnerId(data) &&
              !isRemovedLegacyCompanyName(data.name)
            );
          })
          .map(mapDocToDentalLab);
        const merged = mergeById(staticDirectories.labs, verifiedLabs, ownLabs);
        onUpdate((prev) => ({ ...makeBase(prev), labs: merged }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'labs')
    );
  }

  const unsubVerifiedMaintenance = onSnapshot(
    query(collection(db, 'maintenanceCompanies'), where('verified', '==', true), limit(50)),
    (snap) => {
      verifiedMaintenance = snap.docs
        .filter((d) => {
          const data = d.data();
          return (
            !isLegacySeededMaintenanceDocId(d.id) &&
            hasValidCompanyOwnerId(data) &&
            !isRemovedLegacyCompanyName(data.name)
          );
        })
        .map(mapDocToMaintenanceCompany);
      const merged = mergeById(
        staticDirectories.maintenanceCompanies,
        verifiedMaintenance,
        ownMaintenance
      );
      onUpdate((prev) => ({ ...makeBase(prev), maintenanceCompanies: merged }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'maintenanceCompanies')
  );

  let unsubOwnMaintenance: Unsubscribe | undefined;
  if (role === 'maintenance' || role === 'company') {
    unsubOwnMaintenance = onSnapshot(
      query(collection(db, 'maintenanceCompanies'), where('ownerId', '==', uid), limit(5)),
      (snap) => {
        ownMaintenance = snap.docs
          .filter((d) => {
            const data = d.data();
            return (
              !isLegacySeededMaintenanceDocId(d.id) &&
              hasValidCompanyOwnerId(data) &&
              !isRemovedLegacyCompanyName(data.name)
            );
          })
          .map(mapDocToMaintenanceCompany);
        const merged = mergeById(
          staticDirectories.maintenanceCompanies,
          verifiedMaintenance,
          ownMaintenance
        );
        onUpdate((prev) => ({ ...makeBase(prev), maintenanceCompanies: merged }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'maintenanceCompanies')
    );
  }

  const unsubBookings = onSnapshot(
    query(collection(db, 'bookings'), where('ownerId', '==', uid), limit(USER_BOOKINGS_PAGE_SIZE)),
    (snap) => {
      const legacyIds: string[] = [];
      const bookings = snap.docs
        .filter((d) => {
          if (isLegacySeededBookingDocId(d.id)) {
            legacyIds.push(d.id);
            return false;
          }
          return true;
        })
        .map((d) => mapDocToBooking(d, false))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (legacyIds.length > 0) {
        cleanupLegacyDocsInBackground('bookings', legacyIds);
      }
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      onBookingsPagination?.({
        lastDoc,
        hasMore: snap.docs.length === USER_BOOKINGS_PAGE_SIZE,
      });

      onUpdate((prev) => ({ ...makeBase(prev), bookings }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
  );

  let buyerOrders: SupplyOrder[] = [];
  let supplierIncomingOrders: SupplyOrder[] = [];

  const publishMergedOrders = () => {
    const byId = new Map<string, SupplyOrder>();
    for (const o of buyerOrders) byId.set(o.id, o);
    for (const o of supplierIncomingOrders) byId.set(o.id, o);
    const merged = Array.from(byId.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    onUpdate((prev) => ({ ...makeBase(prev), supplyOrders: merged }));
  };

  const unsubSupplyOrders = onSnapshot(
    query(collection(db, 'supplyOrders'), where('ownerId', '==', uid), limit(USER_ORDERS_PAGE_SIZE)),
    (snap) => {
      const legacyIds: string[] = [];
      buyerOrders = snap.docs
        .filter((d) => {
          if (d.id === legacySupplyOrderId) {
            legacyIds.push(d.id);
            return false;
          }
          return true;
        })
        .map(mapDocToSupplyOrder);
      if (legacyIds.length > 0) {
        cleanupLegacyDocsInBackground('supplyOrders', legacyIds);
      }
      publishMergedOrders();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'supplyOrders')
  );

  let unsubIncomingSupplyOrders: Unsubscribe | undefined;
  if (role === 'supplier') {
    unsubIncomingSupplyOrders = onSnapshot(
      query(
        collection(db, 'supplyOrders'),
        where('supplierOwnerId', '==', uid),
        limit(USER_ORDERS_PAGE_SIZE)
      ),
      (snap) => {
        supplierIncomingOrders = snap.docs.map(mapDocToSupplyOrder);
        publishMergedOrders();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'supplyOrders')
    );
  }

  const unsubTickets = onSnapshot(
    query(
      collection(db, 'maintenanceTickets'),
      where('ownerId', '==', uid),
      limit(USER_ORDERS_PAGE_SIZE)
    ),
    (snap) => {
      const legacyIds: string[] = [];
      const maintenanceTickets: MaintenanceTicket[] = snap.docs
        .filter((d) => {
          if (d.id === legacyTicketId) {
            legacyIds.push(d.id);
            return false;
          }
          return true;
        })
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            companyId: String(data.companyId || ''),
            companyName: String(data.companyName || ''),
            equipmentType: String(data.equipmentType || ''),
            equipmentBrand: String(data.equipmentBrand || ''),
            urgency: data.urgency as MaintenanceUrgency,
            preferredDate: String(data.preferredDate || ''),
            description: String(data.description || ''),
            status: data.status as MaintenanceStatus,
            createdAt: toIsoTimestamp(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (legacyIds.length > 0) {
        cleanupLegacyDocsInBackground('maintenanceTickets', legacyIds);
      }

      onUpdate((prev) => ({ ...makeBase(prev), maintenanceTickets }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'maintenanceTickets')
  );

  const unsubLabs = onSnapshot(
    query(collection(db, 'labOrders'), where('ownerId', '==', uid), limit(USER_ORDERS_PAGE_SIZE)),
    (snap) => {
      const legacyIds: string[] = [];
      const labOrders: LabOrder[] = snap.docs
        .filter((d) => {
          if (d.id === legacyLabOrderId) {
            legacyIds.push(d.id);
            return false;
          }
          return true;
        })
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            labId: String(data.labId || ''),
            labName: String(data.labName || ''),
            patientName: String(data.patientName || ''),
            toothNumbers: String(data.toothNumbers || ''),
            material: String(data.material || ''),
            shade: String(data.shade || ''),
            digitalImpression: Boolean(data.digitalImpression),
            dueDate: String(data.dueDate || ''),
            unitCount: Number(data.unitCount || 1),
            estimatedCost: Number(data.estimatedCost || 0),
            notes: typeof data.notes === 'string' ? data.notes : undefined,
            status: data.status as LabOrderStatus,
            createdAt: toIsoTimestamp(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (legacyIds.length > 0) {
        cleanupLegacyDocsInBackground('labOrders', legacyIds);
      }

      onUpdate((prev) => ({ ...makeBase(prev), labOrders }));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'labOrders')
  );

  return () => {
    unsubVerifiedSuppliers();
    if (unsubOwnSuppliers) unsubOwnSuppliers();
    unsubVerifiedLabs();
    if (unsubOwnLabs) unsubOwnLabs();
    unsubVerifiedMaintenance();
    if (unsubOwnMaintenance) unsubOwnMaintenance();
    unsubBookings();
    unsubSupplyOrders();
    if (unsubIncomingSupplyOrders) unsubIncomingSupplyOrders();
    unsubTickets();
    unsubLabs();
  };
}

export async function loadMoreUserBookings(
  uid: string,
  cursor: QueryDocumentSnapshot<DocumentData>
): Promise<{ bookings: PatientBooking[]; meta: PaginationMeta }> {
  try {
    const q = query(
      collection(db, 'bookings'),
      where('ownerId', '==', uid),
      startAfter(cursor),
      limit(USER_BOOKINGS_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    const legacyIds: string[] = [];
    const bookings = snap.docs
      .filter((d) => {
        if (isLegacySeededBookingDocId(d.id)) {
          legacyIds.push(d.id);
          return false;
        }
        return true;
      })
      .map((d) => mapDocToBooking(d, false));
    if (legacyIds.length > 0) {
      cleanupLegacyDocsInBackground('bookings', legacyIds);
    }
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      bookings,
      meta: { lastDoc, hasMore: snap.docs.length === USER_BOOKINGS_PAGE_SIZE },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

const BOOKING_DATE_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const BOOKING_TIME_REGEX = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;

export async function createFirestoreBooking(
  uid: string,
  payload: {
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
    source: 'استقبال العيادة' | 'حجز إلكتروني';
    notes?: string;
    autoConfirmOnline?: boolean;
    clinicName?: string;
  }
): Promise<PatientBooking> {
  const id = sanitizeId(`bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const safeUid = sanitizeId(uid);
  const isOnline = payload.source === 'حجز إلكتروني';
  const cleanPhone = clip(payload.patientPhone, 30);
  if (cleanPhone.length < 5) {
    throw new Error('يرجى إدخال رقم هاتف صحيح مكوّن من 5 أرقام على الأقل.');
  }

  let autoConfirmed = !isOnline || payload.autoConfirmOnline !== false;
  let resolvedClinicName = payload.clinicName;
  let pubDocChecked = false;
  let pubDocExists = false;
  let pubDocVerified = false;
  let pubDocAutoConfirm: string = 'missing';

  if (isOnline) {
    const pubDocRef = doc(db, 'publicDoctors', sanitizeId(`doc_${safeUid}`));
    try {
      let pubSnap;
      try {
        pubSnap = await getDocFromServer(pubDocRef);
      } catch {
        pubSnap = await getDoc(pubDocRef);
      }
      pubDocChecked = true;
      pubDocExists = pubSnap.exists();
      if (!pubSnap.exists()) {
        throw new Error(
          'تعذر إتمام الحجز: هذه العيادة غير مفعّلة حالياً للحجز الإلكتروني المباشر. يرجى اختيار طبيب آخر أو الاتصال بالعيادة.'
        );
      }
      const pubData = pubSnap.data();
      pubDocVerified = pubData?.verified === true;
      if (!pubDocVerified) {
        throw new Error(
          'تعذر إتمام الحجز: هذه العيادة قيد المراجعة حالياً ولا تقبل الحجز الإلكتروني بعد.'
        );
      }
      if (typeof pubData?.autoConfirmOnlineBookings === 'boolean') {
        autoConfirmed = pubData.autoConfirmOnlineBookings;
        pubDocAutoConfirm = String(pubData.autoConfirmOnlineBookings);
      } else {
        autoConfirmed = true;
        pubDocAutoConfirm = 'unset';
      }
      if (!resolvedClinicName && typeof pubData?.clinicName === 'string' && pubData.clinicName.trim()) {
        resolvedClinicName = pubData.clinicName.trim();
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('تعذر إتمام الحجز:')) {
        throw err;
      }
      console.warn('Could not verify publicDoctors doc before booking:', err);
    }
  }

  const initialStatus: BookingStatus = autoConfirmed ? 'مؤكد' : 'في الانتظار';
  const trackingCode = isOnline ? generateTrackingCode() : undefined;
  const treatmentCost = Math.max(0, Math.min(1000000, payload.treatmentCost ?? 500));
  const paidAmount = isOnline
    ? 0
    : Math.max(0, Math.min(treatmentCost, payload.paidAmount ?? 0));
  const docData: Record<string, unknown> = {
    id,
    ownerId: safeUid,
    patientName: clip(payload.patientName, 120),
    patientPhone: cleanPhone,
    doctorName: clip(payload.doctorName, 140),
    chairNumber: clip(payload.chairNumber || 'عيادة 1', 60),
    date: clip(payload.date, 20),
    timeSlot: clip(payload.timeSlot, 10),
    procedure: clip(payload.procedure || payload.visitType || 'كشف جديد', 200),
    treatmentCost,
    paidAmount,
    status: initialStatus,
    source: payload.source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (trackingCode) {
    docData.trackingCode = trackingCode;
  }
  if (payload.patientNationalId?.trim()) {
    docData.patientNationalId = clip(payload.patientNationalId, 30);
  }
  if (typeof payload.patientAge === 'number' && !Number.isNaN(payload.patientAge)) {
    docData.patientAge = Math.max(0, Math.min(120, payload.patientAge));
  }
  if (payload.specialty?.trim()) docData.specialty = clip(payload.specialty, 100);
  if (payload.visitType) docData.visitType = payload.visitType;
  if (payload.treatmentSite?.trim()) docData.treatmentSite = clip(payload.treatmentSite, 120);
  if (payload.treatmentTeeth && payload.treatmentTeeth.length > 0) {
    docData.treatmentTeeth = sanitizeTeeth(payload.treatmentTeeth);
  }
  if (payload.treatmentColor?.trim()) docData.treatmentColor = clip(payload.treatmentColor, 20);
  if (payload.notes?.trim()) docData.notes = clip(payload.notes, 1000);

  try {
    await setDoc(doc(db, 'bookings', id), docData);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const diag = ` | online=${isOnline} owner=${safeUid.slice(0, 12)} pubChecked=${pubDocChecked} pubExists=${pubDocExists} pubVerified=${pubDocVerified} pubAuto=${pubDocAutoConfirm} status=${initialStatus} phoneLen=${cleanPhone.length} dateOk=${BOOKING_DATE_REGEX.test(String(docData.date))} timeOk=${BOOKING_TIME_REGEX.test(String(docData.timeSlot))} trackOk=${!trackingCode || /^[A-Z0-9-]{6,20}$/.test(trackingCode)}`;
    handleFirestoreError(new Error(`${rawMsg}${diag}`), OperationType.CREATE, `bookings/${id}`);
  }

  try {
    await setDoc(doc(db, 'bookedSlots', id), {
      id,
      ownerId: safeUid,
      doctorName: String(docData.doctorName),
      chairNumber: String(docData.chairNumber),
      date: String(docData.date),
      timeSlot: String(docData.timeSlot),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('bookedSlots mirror create warning:', err);
  }

  if (trackingCode) {
    try {
      const trackerPayload: Record<string, unknown> = {
        trackingCode,
        bookingId: id,
        ownerId: safeUid,
        clinicName: clip(resolvedClinicName || payload.doctorName, 140, 'عيادة مسجلة'),
        doctorName: String(docData.doctorName),
        chairNumber: String(docData.chairNumber),
        date: String(docData.date),
        timeSlot: String(docData.timeSlot),
        status: initialStatus,
        phoneLast4: extractPhoneLast4(String(docData.patientPhone)),
        autoConfirmed,
        updatedAt: serverTimestamp(),
      };
      if (typeof docData.specialty === 'string' && docData.specialty.trim()) {
        trackerPayload.specialty = docData.specialty;
      }
      await setDoc(doc(db, 'bookingTrackers', trackingCode), trackerPayload);
    } catch (err) {
      console.warn('bookingTrackers mirror create warning:', err);
    }
  }

  return {
    id,
    patientName: String(docData.patientName),
    patientPhone: String(docData.patientPhone),
    patientNationalId: docData.patientNationalId as string | undefined,
    patientAge: docData.patientAge as number | undefined,
    doctorName: String(docData.doctorName),
    specialty: docData.specialty as string | undefined,
    chairNumber: String(docData.chairNumber),
    date: String(docData.date),
    timeSlot: String(docData.timeSlot),
    visitType: payload.visitType,
    procedure: String(docData.procedure),
    treatmentSite: docData.treatmentSite as string | undefined,
    treatmentTeeth: docData.treatmentTeeth as number[] | undefined,
    treatmentColor: docData.treatmentColor as string | undefined,
    treatmentCost,
    paidAmount,
    status: initialStatus,
    source: payload.source,
    trackingCode,
    notes: docData.notes as string | undefined,
    createdAt: new Date().toISOString(),
  };
}

export async function updateFirestoreBooking(
  id: string,
  updates: Partial<{
    status: BookingStatus;
    date: string;
    timeSlot: string;
    patientNationalId: string;
    paidAmount: number;
    treatmentCost: number;
    treatmentSite: string;
    treatmentTeeth: number[];
    treatmentColor: string;
    specialty: string;
    procedure: string;
    doctorName: string;
    xrayImages: XrayImageItem[];
    whatsappReminderSent: boolean;
    whatsappReminderSentAt: string;
  }>
): Promise<void> {
  const path = `bookings/${id}`;
  const cleanUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status !== undefined) cleanUpdates.status = updates.status;
  if (typeof updates.date === 'string') {
    const cleanDate = updates.date.trim();
    if (!BOOKING_DATE_REGEX.test(cleanDate)) {
      throw new Error('صيغة التاريخ غير صالحة.');
    }
    cleanUpdates.date = cleanDate;
  }
  if (typeof updates.timeSlot === 'string') {
    const cleanTime = updates.timeSlot.trim();
    if (!BOOKING_TIME_REGEX.test(cleanTime)) {
      throw new Error('صيغة الوقت غير صالحة.');
    }
    cleanUpdates.timeSlot = cleanTime;
  }
  if (typeof updates.patientNationalId === 'string') {
    cleanUpdates.patientNationalId = clip(updates.patientNationalId, 30);
  }
  if (typeof updates.treatmentCost === 'number') {
    cleanUpdates.treatmentCost = Math.max(0, Math.min(1000000, updates.treatmentCost));
  }
  if (typeof updates.paidAmount === 'number') {
    cleanUpdates.paidAmount = Math.max(0, Math.min(1000000, updates.paidAmount));
  }
  if (typeof updates.treatmentSite === 'string') {
    cleanUpdates.treatmentSite = clip(updates.treatmentSite, 120);
  }
  if (Array.isArray(updates.treatmentTeeth)) {
    cleanUpdates.treatmentTeeth = sanitizeTeeth(updates.treatmentTeeth);
  }
  if (typeof updates.treatmentColor === 'string') {
    cleanUpdates.treatmentColor = clip(updates.treatmentColor, 20);
  }
  if (typeof updates.specialty === 'string') {
    const cleanSpec = clip(updates.specialty, 100);
    cleanUpdates.specialty = cleanSpec ? cleanSpec : deleteField();
  }
  if (typeof updates.procedure === 'string') {
    const cleanProc = clip(updates.procedure, 200);
    if (cleanProc) {
      cleanUpdates.procedure = cleanProc;
    }
  }
  if (typeof updates.doctorName === 'string') {
    const cleanDoc = clip(updates.doctorName, 140);
    if (cleanDoc) {
      cleanUpdates.doctorName = cleanDoc;
    }
  }
  if (updates.xrayImages !== undefined) {
    cleanUpdates.xrayImages = sanitizeXrayImages(updates.xrayImages);
  }
  if (typeof updates.whatsappReminderSent === 'boolean') {
    cleanUpdates.whatsappReminderSent = updates.whatsappReminderSent;
  }
  if (typeof updates.whatsappReminderSentAt === 'string') {
    cleanUpdates.whatsappReminderSentAt = clip(updates.whatsappReminderSentAt, 64);
  }

  try {
    await updateDoc(doc(db, 'bookings', id), cleanUpdates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  if (
    updates.date !== undefined ||
    updates.timeSlot !== undefined ||
    updates.status !== undefined
  ) {
    try {
      const bookingSnap = await getDoc(doc(db, 'bookings', id));
      if (bookingSnap.exists()) {
        const b = bookingSnap.data();
        if (b.status === 'ملغي') {
          try {
            await deleteDoc(doc(db, 'bookedSlots', id));
          } catch {
            // Non-fatal if slot mirror was absent
          }
        } else if (
          typeof b.ownerId === 'string' &&
          typeof b.doctorName === 'string' &&
          typeof b.chairNumber === 'string' &&
          typeof b.date === 'string' &&
          typeof b.timeSlot === 'string'
        ) {
          await setDoc(doc(db, 'bookedSlots', id), {
            id,
            ownerId: b.ownerId,
            doctorName: clip(b.doctorName, 140),
            chairNumber: clip(b.chairNumber, 60, 'عيادة 1'),
            date: clip(b.date, 20),
            timeSlot: clip(b.timeSlot, 10),
            updatedAt: serverTimestamp(),
          });
        }

        if (typeof b.trackingCode === 'string' && b.trackingCode.trim()) {
          const code = normalizeTrackingCode(b.trackingCode);
          const trackerRef = doc(db, 'bookingTrackers', code);
          try {
            const trackerSnap = await getDoc(trackerRef);
            if (trackerSnap.exists()) {
              const prevTracker = trackerSnap.data();
              const trackerUpdate: Record<string, unknown> = {
                trackingCode: code,
                bookingId: id,
                ownerId: String(prevTracker.ownerId || b.ownerId),
                clinicName: clip(
                  typeof prevTracker.clinicName === 'string'
                    ? prevTracker.clinicName
                    : String(b.doctorName || 'عيادة'),
                  140
                ),
                doctorName: clip(String(b.doctorName || prevTracker.doctorName || ''), 140),
                chairNumber: clip(String(b.chairNumber || prevTracker.chairNumber || 'عيادة 1'), 60),
                date: clip(String(b.date || prevTracker.date || ''), 20),
                timeSlot: clip(String(b.timeSlot || prevTracker.timeSlot || ''), 10),
                status: (b.status as BookingStatus) || 'مؤكد',
                phoneLast4:
                  typeof prevTracker.phoneLast4 === 'string' && /^\d{4}$/.test(prevTracker.phoneLast4)
                    ? prevTracker.phoneLast4
                    : extractPhoneLast4(String(b.patientPhone || '')),
                autoConfirmed: Boolean(prevTracker.autoConfirmed),
                updatedAt: serverTimestamp(),
              };
              const specVal =
                typeof b.specialty === 'string' && b.specialty.trim()
                  ? b.specialty.trim()
                  : typeof prevTracker.specialty === 'string' && prevTracker.specialty.trim()
                    ? prevTracker.specialty.trim()
                    : '';
              if (specVal) trackerUpdate.specialty = clip(specVal, 100);
              await setDoc(trackerRef, trackerUpdate);
            }
          } catch (trackerErr) {
            console.warn('bookingTrackers mirror update warning:', trackerErr);
          }
        }
      }
    } catch (err) {
      console.warn('bookedSlots/tracker mirror update warning:', err);
    }
  }
}

export async function deleteFirestoreBooking(id: string): Promise<void> {
  const path = `bookings/${id}`;
  let trackingCode = '';
  try {
    const snap = await getDoc(doc(db, 'bookings', id));
    if (snap.exists()) {
      const rawCode = snap.data().trackingCode;
      if (typeof rawCode === 'string' && rawCode.trim()) {
        trackingCode = normalizeTrackingCode(rawCode);
      }
    }
  } catch {
    // Non-fatal
  }

  try {
    await deleteDoc(doc(db, 'bookings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
  try {
    await deleteDoc(doc(db, 'bookedSlots', id));
  } catch {
    // Non-fatal if slot mirror was absent
  }
  if (trackingCode) {
    try {
      await deleteDoc(doc(db, 'bookingTrackers', trackingCode));
    } catch {
      // Non-fatal if tracker was absent
    }
  }
}

export async function lookupFirestoreBookingTracker(
  rawCode: string,
  rawPhoneLast4: string
): Promise<BookingTrackerRecord | null> {
  const code = normalizeTrackingCode(rawCode);
  const last4 = rawPhoneLast4.replace(/\D/g, '').slice(-4);
  if (!code || code.length < 6) {
    throw new Error('يرجى إدخال رمز المتابعة الصحيح (مثل SND-XXXXXX).');
  }
  if (last4.length !== 4) {
    throw new Error('يرجى إدخال آخر 4 أرقام من رقم الهاتف المسجّل في الحجز.');
  }
  const snap = await getDoc(doc(db, 'bookingTrackers', code));
  if (!snap.exists()) {
    return null;
  }
  const data = snap.data();
  if (String(data.phoneLast4 || '') !== last4) {
    throw new Error('آخر 4 أرقام من رقم الهاتف غير مطابقة لهذا الحجز.');
  }
  return {
    trackingCode: String(data.trackingCode || code),
    bookingId: String(data.bookingId || ''),
    ownerId: String(data.ownerId || ''),
    clinicName: String(data.clinicName || ''),
    doctorName: String(data.doctorName || ''),
    specialty:
      typeof data.specialty === 'string' && data.specialty.trim()
        ? data.specialty.trim()
        : undefined,
    chairNumber: String(data.chairNumber || 'عيادة 1'),
    date: String(data.date || ''),
    timeSlot: String(data.timeSlot || ''),
    status: data.status as BookingStatus,
    phoneLast4: String(data.phoneLast4 || last4),
    autoConfirmed: Boolean(data.autoConfirmed),
    updatedAt: toIsoTimestamp(data.updatedAt),
  };
}

export function subscribePublicBookedSlots(
  minDateIso: string,
  onUpdate: (slots: BookedSlotEntry[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'bookedSlots'),
    where('date', '>=', minDateIso),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const slots: BookedSlotEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || ''),
            doctorName: String(data.doctorName || ''),
            chairNumber: String(data.chairNumber || ''),
            date: String(data.date || ''),
            timeSlot: String(data.timeSlot || ''),
          };
        })
        .filter((s) => s.id && s.ownerId && s.doctorName && s.date && s.timeSlot);
      onUpdate(slots);
    },
    (err) => {
      console.warn('bookedSlots subscription error:', err);
    }
  );
}

export async function syncClinicBookedSlotsFromBookings(
  ownerId: string,
  bookings: PatientBooking[],
  minDateIso: string
): Promise<void> {
  if (!ownerId) return;
  const activeUpcoming = bookings.filter(
    (b) => b.status !== 'ملغي' && b.date >= minDateIso && b.id && b.doctorName && b.timeSlot
  );
  if (activeUpcoming.length === 0) return;

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'bookedSlots'), where('ownerId', '==', ownerId), limit(300))
    );
    const existingById = new Map<string, { date: string; timeSlot: string }>();
    for (const d of existingSnap.docs) {
      const data = d.data();
      existingById.set(d.id, {
        date: String(data.date || ''),
        timeSlot: String(data.timeSlot || ''),
      });
    }

    const toSync = activeUpcoming.filter((b) => {
      const prev = existingById.get(b.id);
      return !prev || prev.date !== b.date || prev.timeSlot !== b.timeSlot;
    });
    if (toSync.length === 0) return;

    await Promise.allSettled(
      toSync.map((b) =>
        setDoc(doc(db, 'bookedSlots', sanitizeId(b.id)), {
          id: sanitizeId(b.id),
          ownerId,
          doctorName: clip(b.doctorName, 140),
          chairNumber: clip(b.chairNumber || 'عيادة 1', 60),
          date: clip(b.date, 20),
          timeSlot: clip(b.timeSlot, 10),
          updatedAt: serverTimestamp(),
        })
      )
    );
  } catch (err) {
    console.warn('syncClinicBookedSlotsFromBookings warning:', err);
  }
}

export async function upsertFirestoreSupplierCompany(
  uid: string,
  payload: {
    id?: string;
    name: string;
    city: string;
    area: string;
    phone: string;
    deliverySpeed: string;
    minOrder: number;
    description: string;
    specialties?: string[];
    catalog: SupplyProduct[];
  }
): Promise<SupplierCompany> {
  const docId = sanitizeId(payload.id || `sup_${uid}`);
  const path = `suppliers/${docId}`;
  const docRef = doc(db, 'suppliers', docId);

  const cleanName = clip(payload.name, 140, 'شركة توريد خامات');
  const cleanCity = clip(payload.city, 80, 'القاهرة');
  const cleanArea = clip(payload.area, 80, 'مدينة نصر');
  const cleanPhone = clip(payload.phone, 30, '01000000000');
  const cleanSpeed = clip(payload.deliverySpeed, 100, 'خلال 24 ساعة');
  const cleanMinOrder = Math.max(0, Math.min(10000000, Number(payload.minOrder) || 0));
  const cleanDesc = clip(payload.description, 600, 'توريد خامات ومستلزمات طبية للعيادات');
  const cleanSpecialties =
    Array.isArray(payload.specialties) && payload.specialties.length > 0
      ? payload.specialties.slice(0, 10).map((s) => clip(s, 100, 'خامات طبية'))
      : ['خامات طبية', 'مستلزمات عيادات'];
  const cleanTargetSpecialty = clip(cleanSpecialties[0], 100, 'جميع التخصصات الطبية');
  const cleanCatalog = sanitizeSupplyCatalog(payload.catalog);

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        name: cleanName,
        city: cleanCity,
        area: cleanArea,
        phone: cleanPhone,
        deliverySpeed: cleanSpeed,
        minOrder: cleanMinOrder,
        description: cleanDesc,
        specialties: cleanSpecialties,
        targetSpecialty: cleanTargetSpecialty,
        catalog: cleanCatalog,
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data();
      return {
        id: docId,
        ownerId: uid,
        name: cleanName,
        city: cleanCity,
        area: cleanArea,
        specialties: cleanSpecialties,
        targetSpecialty: cleanTargetSpecialty,
        deliverySpeed: cleanSpeed,
        rating: typeof existingData.rating === 'number' ? existingData.rating : 5,
        reviewCount: typeof existingData.reviewCount === 'number' ? existingData.reviewCount : 0,
        verified: Boolean(existingData.verified),
        minOrder: cleanMinOrder,
        phone: cleanPhone,
        description: cleanDesc,
        catalog: cleanCatalog,
      };
    }

    await setDoc(docRef, {
      id: docId,
      ownerId: uid,
      name: cleanName,
      city: cleanCity,
      area: cleanArea,
      specialties: cleanSpecialties,
      targetSpecialty: cleanTargetSpecialty,
      deliverySpeed: cleanSpeed,
      rating: 5,
      reviewCount: 0,
      verified: true,
      minOrder: cleanMinOrder,
      phone: cleanPhone,
      description: cleanDesc,
      catalog: cleanCatalog,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }

  return {
    id: docId,
    ownerId: uid,
    name: cleanName,
    city: cleanCity,
    area: cleanArea,
    specialties: cleanSpecialties,
    targetSpecialty: cleanTargetSpecialty,
    deliverySpeed: cleanSpeed,
    rating: 5,
    reviewCount: 0,
    verified: true,
    minOrder: cleanMinOrder,
    phone: cleanPhone,
    description: cleanDesc,
    catalog: cleanCatalog,
  };
}

export async function ensureFirestoreCompanyDirectoryEntry(
  uid: string,
  options: {
    role: UserRole;
    companyType?: 'maintenance' | 'lab';
    entityName?: string;
    phone?: string;
    targetSpecialty?: string;
    syncExisting?: boolean;
  }
): Promise<void> {
  const normalizedRole = resolveNormalizedAccountRole(options.role, options.companyType);
  if (
    normalizedRole !== 'supplier' &&
    normalizedRole !== 'lab' &&
    normalizedRole !== 'maintenance'
  ) {
    return;
  }

  const cleanTarget = clip(options.targetSpecialty, 100, 'جميع التخصصات الطبية');
  const cleanPhone = clip(options.phone, 30, '');

  if (normalizedRole === 'supplier') {
    const docId = sanitizeId(`sup_${uid}`);
    const path = `suppliers/${docId}`;
    const docRef = doc(db, 'suppliers', docId);
    const cleanName = clip(options.entityName, 140, 'شركة توريد خامات');
    let existingSnap;
    try {
      existingSnap = await getDoc(docRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    try {
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          id: docId,
          ownerId: uid,
          name: cleanName,
          city: 'القاهرة',
          area: 'مدينة نصر',
          specialties: [cleanTarget],
          targetSpecialty: cleanTarget,
          deliverySpeed: 'خلال 24 ساعة',
          rating: 5,
          reviewCount: 0,
          verified: true,
          minOrder: 500,
          phone: cleanPhone,
          description: 'توريد خامات ومستلزمات طبية للعيادات والمراكز.',
          catalog: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (options.syncExisting) {
        const data = existingSnap.data();
        const prevSpecs = Array.isArray(data.specialties)
          ? data.specialties.filter((s): s is string => typeof s === 'string' && s.trim() !== cleanTarget)
          : [];
        await updateDoc(docRef, {
          name: cleanName,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          specialties: [cleanTarget, ...prevSpecs].slice(0, 10),
          targetSpecialty: cleanTarget,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
        path
      );
    }
    return;
  }

  if (normalizedRole === 'lab') {
    const docId = sanitizeId(`lab_${uid}`);
    const path = `labs/${docId}`;
    const docRef = doc(db, 'labs', docId);
    const cleanName = clip(options.entityName, 140, 'معمل فني وتركيبات');
    let existingSnap;
    try {
      existingSnap = await getDoc(docRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    try {
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          id: docId,
          ownerId: uid,
          name: cleanName,
          city: 'القاهرة',
          turnaroundDays: 4,
          digitalScanSupport: true,
          rating: 5,
          reviewCount: 0,
          verified: true,
          phone: cleanPhone,
          description: 'معمل تجهيزات وفحوصات وتركيبات طبية معتمد للعيادات.',
          specialties: [cleanTarget],
          targetSpecialty: cleanTarget,
          pricing: [
            {
              id: 'srv-standard',
              serviceName: 'خدمة وفحص معملي قياسي',
              material: 'خامات معتمدة',
              pricePerUnit: 500,
              warrantyYears: 2,
            },
          ],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (options.syncExisting) {
        const data = existingSnap.data();
        const prevSpecs = Array.isArray(data.specialties)
          ? data.specialties.filter((s): s is string => typeof s === 'string' && s.trim() !== cleanTarget)
          : [];
        await updateDoc(docRef, {
          name: cleanName,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          specialties: [cleanTarget, ...prevSpecs].slice(0, 10),
          targetSpecialty: cleanTarget,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
        path
      );
    }
    return;
  }

  const docId = sanitizeId(`mnt_${uid}`);
  const path = `maintenanceCompanies/${docId}`;
  const docRef = doc(db, 'maintenanceCompanies', docId);
  const cleanName = clip(options.entityName, 140, 'شركة صيانة وخدمات طبية');
  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  try {
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        id: docId,
        ownerId: uid,
        name: cleanName,
        city: 'القاهرة',
        responseTime: 'خلال 24 ساعة',
        warrantyMonths: 6,
        rating: 5,
        reviewCount: 0,
        verified: true,
        emergency24h: true,
        phone: cleanPhone,
        description: 'صيانة ومعايرة الأجهزة والمعدات الطبية للعيادات.',
        specialties: [cleanTarget],
        targetSpecialty: cleanTarget,
        supportedEquipment: ['أجهزة ومعدات العيادة'],
        servicePackages: [
          {
            id: 'pkg-standard',
            title: 'فحص وصيانة دورية شاملة',
            price: 450,
            includes: 'كشف الأعطال والمعايرة الدورية للأجهزة',
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (options.syncExisting) {
      const data = existingSnap.data();
      const prevSpecs = Array.isArray(data.specialties)
        ? data.specialties.filter((s): s is string => typeof s === 'string' && s.trim() !== cleanTarget)
        : [];
      await updateDoc(docRef, {
        name: cleanName,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        specialties: [cleanTarget, ...prevSpecs].slice(0, 10),
        targetSpecialty: cleanTarget,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function renameFirestoreSupplier(
  uid: string,
  supplierId: string,
  name: string
): Promise<void> {
  const docId = sanitizeId(supplierId || `sup_${uid}`);
  const path = `suppliers/${docId}`;
  const docRef = doc(db, 'suppliers', docId);
  const cleanName = clip(name, 140);

  try {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      await updateDoc(docRef, {
        name: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createFirestoreSupplyOrder(
  uid: string,
  payload: {
    supplierId: string;
    supplierOwnerId?: string;
    supplierName: string;
    customerName?: string;
    customerPhone?: string;
    items: SupplyOrderItem[];
    deliveryAddress: string;
    notes?: string;
  }
): Promise<void> {
  const id = sanitizeId(`ord-${Date.now()}`);
  const items = payload.items.slice(0, 25);
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const docData: Record<string, unknown> = {
    id,
    ownerId: uid,
    supplierId: sanitizeId(payload.supplierId),
    supplierName: clip(payload.supplierName, 140),
    items,
    totalAmount,
    status: 'جديد',
    deliveryAddress: clip(payload.deliveryAddress, 240),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.supplierOwnerId?.trim()) {
    docData.supplierOwnerId = sanitizeId(payload.supplierOwnerId);
  }
  if (payload.customerName?.trim()) {
    docData.customerName = clip(payload.customerName, 120);
  }
  if (payload.customerPhone?.trim()) {
    docData.customerPhone = clip(payload.customerPhone, 30);
  }
  if (payload.notes?.trim()) docData.notes = clip(payload.notes, 800);

  try {
    await setDoc(doc(db, 'supplyOrders', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supplyOrders/${id}`);
  }
}

const INSUFFICIENT_STOCK_ERROR_CODE = 'INSUFFICIENT_STOCK';

export async function updateFirestoreSupplyStatus(
  id: string,
  status: SupplyOrderStatus
): Promise<void> {
  const orderRef = doc(db, 'supplyOrders', id);
  const isFulfillmentStatus =
    status === 'مؤكد' ||
    status === 'قيد التجهيز' ||
    status === 'في الطريق' ||
    status === 'تم التسليم';

  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        const notFound = new Error('الطلب غير موجود.') as Error & { code?: string };
        notFound.code = INSUFFICIENT_STOCK_ERROR_CODE;
        throw notFound;
      }

      const orderData = orderSnap.data();
      const supplierId = typeof orderData.supplierId === 'string' ? orderData.supplierId : '';
      const orderItems = Array.isArray(orderData.items)
        ? (orderData.items as SupplyOrderItem[])
        : [];
      const alreadyDeducted = orderData.stockDeducted === true;
      const alreadyRestored = typeof orderData.stockRestoredAt === 'string' && Boolean(orderData.stockRestoredAt);

      const needSupplierForDeduct = isFulfillmentStatus && !alreadyDeducted && Boolean(supplierId);
      const needSupplierForRestore =
        status === 'ملغي' && alreadyDeducted && !alreadyRestored && Boolean(supplierId);

      let supplierRef = null;
      let nextCatalog: SupplyProduct[] | null = null;
      let touchedTrackedItem = false;

      if (needSupplierForDeduct || needSupplierForRestore) {
        supplierRef = doc(db, 'suppliers', supplierId);
        const supplierSnap = await tx.get(supplierRef);
        if (supplierSnap.exists()) {
          const supplierData = supplierSnap.data();
          const currentCatalog = sanitizeSupplyCatalog(
            Array.isArray(supplierData.catalog) ? (supplierData.catalog as SupplyProduct[]) : []
          );
          const qtyByProductId = new Map<string, number>();
          const nameByProductId = new Map<string, string>();
          for (const item of orderItems) {
            if (!item || !item.productId) continue;
            qtyByProductId.set(item.productId, (qtyByProductId.get(item.productId) || 0) + Math.max(0, Number(item.qty) || 0));
            if (item.name) nameByProductId.set(item.productId, item.name);
          }

          if (needSupplierForDeduct) {
            nextCatalog = currentCatalog.map((prod) => {
              const reqQty = qtyByProductId.get(prod.id);
              if (!reqQty || typeof prod.stockQty !== 'number') return prod;
              if (prod.stockQty < reqQty) {
                const err = new Error(
                  `المخزون غير كافٍ للصنف «${nameByProductId.get(prod.id) || prod.name}» (المتاح: ${prod.stockQty}، المطلوب: ${reqQty}).`
                ) as Error & { code?: string };
                err.code = INSUFFICIENT_STOCK_ERROR_CODE;
                throw err;
              }
              touchedTrackedItem = true;
              const updatedQty = prod.stockQty - reqQty;
              return {
                ...prod,
                stockQty: updatedQty,
                inStock: updatedQty > 0,
              };
            });
          } else if (needSupplierForRestore) {
            nextCatalog = currentCatalog.map((prod) => {
              const reqQty = qtyByProductId.get(prod.id);
              if (!reqQty || typeof prod.stockQty !== 'number') return prod;
              touchedTrackedItem = true;
              const updatedQty = Math.min(1000000, prod.stockQty + reqQty);
              return {
                ...prod,
                stockQty: updatedQty,
                inStock: updatedQty > 0,
              };
            });
          }
        }
      }

      const orderPayload: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'مؤكد' && !orderData.confirmedAt) {
        orderPayload.confirmedAt = new Date().toISOString();
      }
      if (touchedTrackedItem && supplierRef && nextCatalog) {
        tx.update(supplierRef, {
          catalog: sanitizeSupplyCatalog(nextCatalog),
          updatedAt: serverTimestamp(),
        });
        if (needSupplierForDeduct) {
          orderPayload.stockDeducted = true;
        } else if (needSupplierForRestore) {
          orderPayload.stockRestoredAt = new Date().toISOString();
        }
      }

      tx.update(orderRef, orderPayload);
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === INSUFFICIENT_STOCK_ERROR_CODE) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `supplyOrders/${id}`);
  }
}

export async function createFirestoreMaintenanceTicket(
  uid: string,
  payload: {
    companyId: string;
    companyName: string;
    equipmentType: string;
    equipmentBrand: string;
    urgency: MaintenanceUrgency;
    preferredDate: string;
    description: string;
  }
): Promise<void> {
  const id = sanitizeId(`tkt-${Date.now()}`);
  try {
    await setDoc(doc(db, 'maintenanceTickets', id), {
      id,
      ownerId: uid,
      companyId: sanitizeId(payload.companyId),
      companyName: clip(payload.companyName, 140),
      equipmentType: clip(payload.equipmentType, 120),
      equipmentBrand: clip(payload.equipmentBrand, 120),
      urgency: payload.urgency,
      preferredDate: clip(payload.preferredDate, 20),
      description: clip(payload.description, 1000),
      status: 'مفتوح',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `maintenanceTickets/${id}`);
  }
}

export async function updateFirestoreMaintenanceStatus(
  id: string,
  status: MaintenanceStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'maintenanceTickets', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `maintenanceTickets/${id}`);
  }
}

export async function createFirestoreLabOrder(
  uid: string,
  payload: {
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
  }
): Promise<void> {
  const id = sanitizeId(`labo-${Date.now()}`);
  const docData: Record<string, unknown> = {
    id,
    ownerId: uid,
    labId: sanitizeId(payload.labId),
    labName: clip(payload.labName, 140),
    patientName: clip(payload.patientName, 120),
    toothNumbers: clip(payload.toothNumbers, 80),
    material: clip(payload.material, 100),
    shade: clip(payload.shade, 40),
    digitalImpression: Boolean(payload.digitalImpression),
    dueDate: clip(payload.dueDate, 20),
    unitCount: Math.max(1, Math.min(32, payload.unitCount)),
    estimatedCost: Math.max(0, Math.min(1000000, payload.estimatedCost)),
    status: 'مرسل للمعمل',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.notes?.trim()) docData.notes = clip(payload.notes, 1000);

  try {
    await setDoc(doc(db, 'labOrders', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `labOrders/${id}`);
  }
}

export async function updateFirestoreLabStatus(
  id: string,
  status: LabOrderStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'labOrders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `labOrders/${id}`);
  }
}

export async function fetchClinicExpenses(uid: string): Promise<ClinicExpense[]> {
  try {
    const q = query(
      collection(db, 'clinicExpenses'),
      where('ownerId', '==', uid),
      limit(CLINIC_EXPENSES_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : uid,
          title: String(data.title || ''),
          category: data.category as ClinicExpenseCategory,
          amount: Number(data.amount || 0),
          date: String(data.date || ''),
          createdAt: toIsoTimestamp(data.createdAt),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'clinicExpenses');
  }
}

export async function createFirestoreClinicExpense(
  uid: string,
  payload: {
    title: string;
    category: ClinicExpenseCategory;
    amount: number;
    date: string;
  }
): Promise<ClinicExpense> {
  const id = sanitizeId(`exp-${Date.now()}`);
  const cleanDate = payload.date.trim();
  if (!BOOKING_DATE_REGEX.test(cleanDate)) {
    throw new Error('صيغة تاريخ المصروف غير صالحة.');
  }
  const cleanTitle = clip(payload.title, 160, 'مصروف عيادة');
  const cleanAmount = Math.max(0.01, Math.min(10000000, Number(payload.amount)));

  try {
    await setDoc(doc(db, 'clinicExpenses', id), {
      id,
      ownerId: uid,
      title: cleanTitle,
      category: payload.category,
      amount: cleanAmount,
      date: cleanDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clinicExpenses/${id}`);
  }

  return {
    id,
    ownerId: uid,
    title: cleanTitle,
    category: payload.category,
    amount: cleanAmount,
    date: cleanDate,
    createdAt: new Date().toISOString(),
  };
}

export async function deleteFirestoreClinicExpense(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'clinicExpenses', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `clinicExpenses/${safeId}`);
  }
}

export async function fetchServiceReviews(): Promise<ServiceReview[]> {
  try {
    const q = query(
      collection(db, 'serviceReviews'),
      where('rating', '>=', 1),
      where('rating', '<=', 5),
      orderBy('rating', 'desc'),
      limit(REVIEWS_PAGE_SIZE)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map(mapDocToServiceReview)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'serviceReviews');
  }
}

export function subscribeServiceReviews(
  onUpdate: (reviews: ServiceReview[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'serviceReviews'),
    where('rating', '>=', 1),
    where('rating', '<=', 5),
    orderBy('rating', 'desc'),
    limit(REVIEWS_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const reviews = snap.docs
        .map(mapDocToServiceReview)
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      onUpdate(reviews);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'serviceReviews')
  );
}

export async function upsertFirestoreServiceReview(
  uid: string,
  payload: {
    authorName: string;
    authorEntity?: string;
    entityType: ServiceEntityType;
    entityId: string;
    entityName: string;
    rating: number;
    comment: string;
  }
): Promise<void> {
  const safeEntityId = sanitizeId(payload.entityId);
  const id = sanitizeId(`${uidPrefix(uid)}_${payload.entityType}_${safeEntityId}`);
  const rating = Math.max(1, Math.min(5, Math.round(payload.rating)));
  const docRef = doc(db, 'serviceReviews', id);
  const existingSnap = await getDoc(docRef);

  const cleanAuthorName = clip(payload.authorName, 120, 'طبيب العيادة');
  const cleanAuthorEntity = payload.authorEntity?.trim()
    ? clip(payload.authorEntity, 140)
    : undefined;
  const cleanEntityName = clip(payload.entityName, 140);
  const cleanComment = clip(payload.comment, 600);

  try {
    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        rating,
        comment: cleanComment,
        authorName: cleanAuthorName,
        entityName: cleanEntityName,
        updatedAt: serverTimestamp(),
      };
      if (cleanAuthorEntity) {
        updatePayload.authorEntity = cleanAuthorEntity;
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id,
        ownerId: uid,
        authorName: cleanAuthorName,
        entityType: payload.entityType,
        entityId: safeEntityId,
        entityName: cleanEntityName,
        rating,
        comment: cleanComment,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanAuthorEntity) {
        createPayload.authorEntity = cleanAuthorEntity;
      }
      await setDoc(docRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      `serviceReviews/${id}`
    );
  }
}

export async function deleteFirestoreServiceReview(reviewId: string): Promise<void> {
  const safeId = sanitizeId(reviewId);
  try {
    await deleteDoc(doc(db, 'serviceReviews', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `serviceReviews/${safeId}`);
  }
}

const SCHEDULE_TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function normalizeScheduleTime(value?: string): string {
  const candidate = (value ?? '').trim();
  return SCHEDULE_TIME_REGEX.test(candidate) ? candidate : '08:30';
}

export function subscribeDailySummarySettings(
  uid: string,
  onUpdate: (settings: DailySummaryNotificationSettings | null) => void
): Unsubscribe {
  const path = `users/${uid}/notificationSettings/dailySummary`;
  const docRef = doc(db, 'users', uid, 'notificationSettings', 'dailySummary');
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data();
      onUpdate({
        id: 'dailySummary',
        ownerId: String(data.ownerId || uid),
        enabled: Boolean(data.enabled),
        scheduleTime: normalizeScheduleTime(
          typeof data.scheduleTime === 'string' ? data.scheduleTime : undefined
        ),
        includeFinancials:
          typeof data.includeFinancials === 'boolean' ? data.includeFinancials : true,
        lastSentDate:
          typeof data.lastSentDate === 'string' && data.lastSentDate.trim()
            ? clip(data.lastSentDate, 20)
            : undefined,
        lastSentAt:
          typeof data.lastSentAt === 'string' && data.lastSentAt.trim()
            ? clip(data.lastSentAt, 64)
            : undefined,
        lastSummaryTitle:
          typeof data.lastSummaryTitle === 'string' && data.lastSummaryTitle.trim()
            ? clip(data.lastSummaryTitle, 140)
            : undefined,
        lastSummaryBody:
          typeof data.lastSummaryBody === 'string' && data.lastSummaryBody.trim()
            ? clip(data.lastSummaryBody, 600)
            : undefined,
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export async function saveDailySummarySettings(
  uid: string,
  settings: {
    enabled: boolean;
    scheduleTime: string;
    includeFinancials: boolean;
    lastSentDate?: string;
    lastSentAt?: string;
    lastSummaryTitle?: string;
    lastSummaryBody?: string;
  }
): Promise<void> {
  const path = `users/${uid}/notificationSettings/dailySummary`;
  const docRef = doc(db, 'users', uid, 'notificationSettings', 'dailySummary');
  const scheduleTime = normalizeScheduleTime(settings.scheduleTime);

  const optionalFields: Record<string, string> = {};
  if (settings.lastSentDate?.trim()) {
    optionalFields.lastSentDate = clip(settings.lastSentDate, 20);
  }
  if (settings.lastSentAt?.trim()) {
    optionalFields.lastSentAt = clip(settings.lastSentAt, 64);
  }
  if (settings.lastSummaryTitle?.trim()) {
    optionalFields.lastSummaryTitle = clip(settings.lastSummaryTitle, 140);
  }
  if (settings.lastSummaryBody?.trim()) {
    optionalFields.lastSummaryBody = clip(settings.lastSummaryBody, 600);
  }

  let existsInDb = false;
  try {
    const existingSnap = await getDoc(docRef);
    existsInDb = existingSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (!existsInDb) {
      await setDoc(docRef, {
        id: 'dailySummary',
        ownerId: uid,
        enabled: Boolean(settings.enabled),
        scheduleTime,
        includeFinancials: Boolean(settings.includeFinancials),
        ...optionalFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        enabled: Boolean(settings.enabled),
        scheduleTime,
        includeFinancials: Boolean(settings.includeFinancials),
        ...optionalFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsInDb ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapDocToClinicDoctorMember(
  d: QueryDocumentSnapshot<DocumentData>
): ClinicDoctorMember {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    clinicOwnerId: String(data.clinicOwnerId || ''),
    clinicName: String(data.clinicName || ''),
    name: String(data.name || ''),
    email: String(data.email || ''),
    specialty: String(data.specialty || 'أسنان'),
    staffRole: normalizeInvitedClinicStaffRole(data.staffRole),
    approvalStatus: normalizeClinicStaffApprovalStatus(data.approvalStatus),
    customPermissions: normalizeClinicCustomPermissions(data.customPermissions),
    phone:
      typeof data.phone === 'string' && data.phone.trim() ? data.phone.trim() : undefined,
    chairNumber:
      typeof data.chairNumber === 'string' && data.chairNumber.trim()
        ? data.chairNumber.trim()
        : undefined,
    memberUid:
      typeof data.memberUid === 'string' && data.memberUid.trim()
        ? data.memberUid.trim()
        : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: data.updatedAt ? toIsoTimestamp(data.updatedAt) : undefined,
  };
}

export function subscribeClinicDoctors(
  clinicOwnerId: string,
  onUpdate: (doctors: ClinicDoctorMember[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'clinicDoctors'),
    where('clinicOwnerId', '==', clinicOwnerId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const doctors = snap.docs
        .map(mapDocToClinicDoctorMember)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onUpdate(doctors);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'clinicDoctors')
  );
}

const PREFERRED_CLINIC_STORAGE_PREFIX = 'sanad_active_clinic_';

export function readPreferredClinicId(uid: string): string | null {
  try {
    return localStorage.getItem(`${PREFERRED_CLINIC_STORAGE_PREFIX}${uid}`);
  } catch {
    return null;
  }
}

export function writePreferredClinicId(uid: string, value: string | null): void {
  try {
    const key = `${PREFERRED_CLINIC_STORAGE_PREFIX}${uid}`;
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function switchActiveClinicMembership(
  uid: string,
  target:
    | { type: 'own' }
    | { type: 'invited'; membership: ClinicMembershipSummary }
): Promise<void> {
  const userDocRef = doc(db, 'users', uid);
  if (target.type === 'own') {
    await updateDoc(userDocRef, {
      invitedClinicOwnerId: deleteField(),
      invitedClinicName: deleteField(),
      clinicRole: 'manager',
      updatedAt: serverTimestamp(),
    });
    writePreferredClinicId(uid, 'own');
    return;
  }
  const m = target.membership;
  if (m.approvalStatus !== 'approved') {
    throw new Error('لا يمكن الدخول لهذه العيادة قبل موافقة مدير العيادة.');
  }
  await updateDoc(userDocRef, {
    invitedClinicOwnerId: m.clinicOwnerId,
    invitedClinicName: clip(m.clinicName, 140, 'عيادة طبية'),
    clinicRole: normalizeInvitedClinicStaffRole(m.staffRole),
    updatedAt: serverTimestamp(),
  });
  writePreferredClinicId(uid, m.clinicOwnerId);
}

export function subscribeMyAllClinicMemberships(
  memberUid: string,
  email: string,
  onUpdate: (memberships: ClinicMembershipSummary[]) => void
): Unsubscribe {
  const normalizedEmail = email.trim().toLowerCase();
  let membershipDocsByOwner = new Map<string, ClinicMembershipSummary>();
  let inviteDocsByOwner = new Map<string, ClinicMembershipSummary>();
  let cancelled = false;

  const emit = () => {
    if (cancelled) return;
    const merged = new Map<string, ClinicMembershipSummary>();
    for (const [ownerId, inv] of inviteDocsByOwner.entries()) {
      merged.set(ownerId, inv);
    }
    for (const [ownerId, mem] of membershipDocsByOwner.entries()) {
      merged.set(ownerId, mem);
    }
    onUpdate(Array.from(merged.values()));
  };

  if (normalizedEmail) {
    void getDocs(
      query(
        collection(db, 'clinicDoctors'),
        where('email', '==', normalizedEmail),
        limit(25)
      )
    )
      .then((snap) => {
        if (cancelled) return;
        const nextInvites = new Map<string, ClinicMembershipSummary>();
        for (const d of snap.docs) {
          const data = d.data();
          const ownerId = String(data.clinicOwnerId || '').trim();
          if (!ownerId || ownerId === memberUid) continue;
          nextInvites.set(ownerId, {
            clinicOwnerId: ownerId,
            clinicName: clip(
              typeof data.clinicName === 'string' ? data.clinicName : undefined,
              140,
              'عيادة طبية'
            ),
            doctorName: clip(
              typeof data.name === 'string' ? data.name : undefined,
              120,
              'طبيب بالعيادة'
            ),
            specialty: clip(
              typeof data.specialty === 'string' ? data.specialty : undefined,
              100,
              'أسنان'
            ),
            staffRole: normalizeInvitedClinicStaffRole(data.staffRole),
            approvalStatus: normalizeClinicStaffApprovalStatus(data.approvalStatus),
            customPermissions: normalizeClinicCustomPermissions(data.customPermissions),
            clinicDoctorId: d.id,
          });
        }
        inviteDocsByOwner = nextInvites;
        emit();
      })
      .catch(() => undefined);
  }

  const q = query(
    collection(db, 'clinicMemberships'),
    where('memberUid', '==', memberUid),
    limit(25)
  );
  const unsub = onSnapshot(
    q,
    (snap) => {
      const nextMap = new Map<string, ClinicMembershipSummary>();
      for (const d of snap.docs) {
        const data = d.data();
        const ownerId = String(data.clinicOwnerId || '').trim();
        if (!ownerId || ownerId === memberUid) continue;
        nextMap.set(ownerId, {
          clinicOwnerId: ownerId,
          clinicName: clip(
            typeof data.clinicName === 'string' ? data.clinicName : undefined,
            140,
            'عيادة طبية'
          ),
          doctorName: clip(
            typeof data.doctorName === 'string' ? data.doctorName : undefined,
            120,
            'طبيب بالعيادة'
          ),
          specialty: clip(
            typeof data.specialty === 'string' ? data.specialty : undefined,
            100,
            'أسنان'
          ),
          staffRole: normalizeInvitedClinicStaffRole(data.staffRole),
          approvalStatus: normalizeClinicStaffApprovalStatus(data.approvalStatus),
          customPermissions: normalizeClinicCustomPermissions(data.customPermissions),
          clinicDoctorId: String(data.clinicDoctorId || ''),
        });
      }
      membershipDocsByOwner = nextMap;
      emit();
    },
    () => undefined
  );

  return () => {
    cancelled = true;
    unsub();
  };
}

export function subscribeMyClinicMembership(
  clinicOwnerId: string,
  memberUid: string,
  onUpdate: (state: {
    exists: boolean;
    approvalStatus: ClinicStaffApprovalStatus;
    staffRole: InvitedClinicStaffRole;
    customPermissions?: Partial<ClinicMemberCustomPermissions>;
  }) => void
): Unsubscribe {
  const membershipId = sanitizeId(`${clinicOwnerId}_${memberUid}`);
  const membershipRef = doc(db, 'clinicMemberships', membershipId);
  return onSnapshot(
    membershipRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({
          exists: false,
          approvalStatus: 'suspended',
          staffRole: 'doctor',
        });
        return;
      }
      const data = snap.data();
      onUpdate({
        exists: true,
        approvalStatus: normalizeClinicStaffApprovalStatus(data.approvalStatus),
        staffRole: normalizeInvitedClinicStaffRole(data.staffRole),
        customPermissions: normalizeClinicCustomPermissions(data.customPermissions),
      });
    },
    () => {
      onUpdate({
        exists: false,
        approvalStatus: 'suspended',
        staffRole: 'doctor',
      });
    }
  );
}

export async function upsertFirestoreClinicDoctor(
  clinicOwnerId: string,
  clinicName: string,
  payload: {
    id?: string;
    name: string;
    email: string;
    specialty: string;
    staffRole?: InvitedClinicStaffRole;
    approvalStatus?: ClinicStaffApprovalStatus;
    customPermissions?: Partial<ClinicMemberCustomPermissions>;
    phone?: string;
    chairNumber?: string;
    memberUid?: string;
  }
): Promise<ClinicDoctorMember> {
  const cleanName = clip(payload.name, 120);
  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanStaffRole: InvitedClinicStaffRole = normalizeInvitedClinicStaffRole(
    payload.staffRole
  );
  const cleanApprovalStatus: ClinicStaffApprovalStatus =
    normalizeClinicStaffApprovalStatus(payload.approvalStatus);
  const cleanCustomPermissions = normalizeClinicCustomPermissions(payload.customPermissions);
  const defaultSpecialtyByRole =
    cleanStaffRole === 'nursing'
      ? 'تمريض'
      : cleanStaffRole === 'reception'
        ? 'ريسبشن واستقبال'
        : '';
  const cleanSpecialty = clip(payload.specialty || defaultSpecialtyByRole, 100);
  const cleanClinicName = clip(clinicName, 140, 'العيادة');
  const cleanPhone = clip(payload.phone, 30, '');
  const cleanChair = clip(payload.chairNumber, 60, '');

  if (!cleanName) {
    throw new Error('يُرجى إدخال اسم عضو الفريق.');
  }
  if (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 160) {
    throw new Error('صيغة البريد الإلكتروني غير صحيحة.');
  }
  if (!cleanSpecialty) {
    throw new Error('يُرجى تحديد التخصص أو القسم الوظيفي.');
  }

  const isUpdate = Boolean(payload.id?.trim());
  const id = isUpdate
    ? sanitizeId(payload.id!)
    : sanitizeId(
        `cdoc_${uidPrefix(clinicOwnerId)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      );
  const docRef = doc(db, 'clinicDoctors', id);

  try {
    if (isUpdate) {
      await updateDoc(docRef, {
        clinicName: cleanClinicName,
        name: cleanName,
        email: cleanEmail,
        specialty: cleanSpecialty,
        staffRole: cleanStaffRole,
        approvalStatus: cleanApprovalStatus,
        customPermissions: cleanCustomPermissions ?? deleteField(),
        phone: cleanPhone,
        chairNumber: cleanChair,
        updatedAt: serverTimestamp(),
      });
    } else {
      const createPayload: Record<string, unknown> = {
        id,
        clinicOwnerId,
        clinicName: cleanClinicName,
        name: cleanName,
        email: cleanEmail,
        specialty: cleanSpecialty,
        staffRole: cleanStaffRole,
        approvalStatus: cleanApprovalStatus,
        phone: cleanPhone,
        chairNumber: cleanChair,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanCustomPermissions) {
        createPayload.customPermissions = cleanCustomPermissions;
      }
      await setDoc(docRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `clinicDoctors/${id}`
    );
  }

  // Sync updated staff role/approval/permissions/name/specialty into active membership if already claimed
  let resolvedMemberUid = payload.memberUid?.trim() || undefined;
  if (isUpdate && !resolvedMemberUid) {
    try {
      const existingSnap = await getDoc(docRef);
      const existingMemberUid = existingSnap.data()?.memberUid;
      if (typeof existingMemberUid === 'string' && existingMemberUid.trim()) {
        resolvedMemberUid = existingMemberUid.trim();
      }
    } catch {
      // Non-fatal
    }
  }
  if (isUpdate && resolvedMemberUid) {
    try {
      const membershipId = sanitizeId(`${clinicOwnerId}_${resolvedMemberUid}`);
      const membershipRef = doc(db, 'clinicMemberships', membershipId);
      await updateDoc(membershipRef, {
        staffRole: cleanStaffRole,
        approvalStatus: cleanApprovalStatus,
        customPermissions: cleanCustomPermissions ?? deleteField(),
        clinicName: cleanClinicName,
        doctorName: cleanName,
        specialty: cleanSpecialty,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if membership was removed or not yet claimed
    }
  }

  const nowIso = new Date().toISOString();
  const savedMember: ClinicDoctorMember = {
    id,
    clinicOwnerId,
    clinicName: cleanClinicName,
    name: cleanName,
    email: cleanEmail,
    specialty: cleanSpecialty,
    staffRole: cleanStaffRole,
    approvalStatus: cleanApprovalStatus,
    customPermissions: cleanCustomPermissions,
    phone: cleanPhone || undefined,
    chairNumber: cleanChair || undefined,
    memberUid: resolvedMemberUid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (cleanStaffRole === 'doctor' && cleanApprovalStatus === 'approved') {
    void syncClinicDoctorToPublicDirectory(savedMember).catch(() => undefined);
  } else {
    void unpublishFirestorePublicDoctor(sanitizeId(`cd_${id}`)).catch(() => undefined);
  }

  return savedMember;
}

export async function updateFirestoreClinicDoctorApproval(
  member: ClinicDoctorMember,
  nextStatus: ClinicStaffApprovalStatus
): Promise<void> {
  const safeId = sanitizeId(member.id);
  const docRef = doc(db, 'clinicDoctors', safeId);
  try {
    await updateDoc(docRef, {
      approvalStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `clinicDoctors/${safeId}`);
  }

  let resolvedMemberUid = member.memberUid?.trim() || undefined;
  if (!resolvedMemberUid) {
    try {
      const snap = await getDoc(docRef);
      const uidVal = snap.data()?.memberUid;
      if (typeof uidVal === 'string' && uidVal.trim()) {
        resolvedMemberUid = uidVal.trim();
      }
    } catch {
      // Non-fatal
    }
  }
  if (resolvedMemberUid) {
    const membershipId = sanitizeId(`${member.clinicOwnerId}_${resolvedMemberUid}`);
    try {
      await updateDoc(doc(db, 'clinicMemberships', membershipId), {
        approvalStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if staff member has not claimed membership yet
    }
  }

  if (
    normalizeInvitedClinicStaffRole(member.staffRole) === 'doctor' &&
    nextStatus === 'approved'
  ) {
    void syncClinicDoctorToPublicDirectory(member).catch(() => undefined);
  } else {
    void unpublishFirestorePublicDoctor(sanitizeId(`cd_${safeId}`)).catch(() => undefined);
  }
}

export async function deleteFirestoreClinicDoctor(
  member: Pick<ClinicDoctorMember, 'id' | 'clinicOwnerId' | 'memberUid'>
): Promise<void> {
  const safeId = sanitizeId(member.id);
  const docRef = doc(db, 'clinicDoctors', safeId);

  let resolvedMemberUid = member.memberUid?.trim() || undefined;
  if (!resolvedMemberUid) {
    try {
      const snap = await getDoc(docRef);
      const uidVal = snap.data()?.memberUid;
      if (typeof uidVal === 'string' && uidVal.trim()) {
        resolvedMemberUid = uidVal.trim();
      }
    } catch {
      // Non-fatal
    }
  }

  try {
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `clinicDoctors/${safeId}`);
  }

  await unpublishFirestorePublicDoctor(sanitizeId(`cd_${safeId}`)).catch(() => undefined);

  if (resolvedMemberUid) {
    const membershipId = sanitizeId(`${member.clinicOwnerId}_${resolvedMemberUid}`);
    try {
      await deleteDoc(doc(db, 'clinicMemberships', membershipId));
    } catch {
      // Non-fatal if membership was already absent
    }
  }
}

function buildPublicDoctorFields(options: {
  name?: string;
  specialty?: string;
  clinicName?: string;
  chairNumber?: string;
}): {
  fullLabel: string;
  name: string;
  title: string;
  specialty: string;
  clinicName: string;
  chairNumber: string;
  qualifications: string;
  bio: string;
} {
  const rawName = (options.name || '').trim();
  const baseName = rawName.includes('—') ? rawName.split('—')[0].trim() : rawName;
  const cleanName = clip(baseName || rawName, 120, 'طبيب العيادة');
  const rawSpec = (options.specialty || '').trim() || (rawName.includes('—') ? rawName.split('—')[1]?.trim() : '');
  const cleanSpecialty = clip(rawSpec, 100, 'أسنان');
  const cleanClinicName = clip(options.clinicName, 140, `عيادة ${cleanName}`);
  const fullLabel = clip(`${cleanName} — ${cleanSpecialty}`, 200);
  const title = clip(`طبيب ${cleanSpecialty}`, 140);
  const chairNumber = clip(options.chairNumber, 60, 'عيادة 1');
  const qualifications = clip(`${cleanSpecialty} · ${cleanClinicName}`, 240);
  const bio = clip(
    `رعاية طبية تشخيصية وعلاجية في تخصص ${cleanSpecialty} ضمن ${cleanClinicName}.`,
    600
  );

  return {
    fullLabel,
    name: cleanName,
    title,
    specialty: cleanSpecialty,
    clinicName: cleanClinicName,
    chairNumber,
    qualifications,
    bio,
  };
}

function mapDocToPublicDoctor(d: QueryDocumentSnapshot<DocumentData>): DoctorProfile {
  const data = d.data();
  const name = String(data.name || 'طبيب العيادة');
  const specialty = String(data.specialty || 'أسنان');
  const clinicName =
    typeof data.clinicName === 'string' && data.clinicName.trim() ? data.clinicName.trim() : undefined;
  const clinicAddress =
    typeof data.clinicAddress === 'string' && data.clinicAddress.trim()
      ? data.clinicAddress.trim()
      : undefined;
  const clinicPhone =
    typeof data.clinicPhone === 'string' ? data.clinicPhone.trim() : '';
  const workingSchedule = normalizeWorkingSchedule(data.workingSchedule);
  const autoConfirmOnlineBookings =
    typeof data.autoConfirmOnlineBookings === 'boolean'
      ? data.autoConfirmOnlineBookings
      : true;
  const inferredLocation = clinicAddress
    ? resolveLocationFromAddress(clinicAddress, clinicName)
    : null;
  const rawCity = typeof data.city === 'string' && data.city.trim() ? data.city.trim() : '';
  const rawArea = typeof data.area === 'string' && data.area.trim() ? data.area.trim() : '';
  const resolvedCity = inferredLocation
    ? inferredLocation.city
    : rawCity || 'القاهرة';
  const resolvedArea = inferredLocation
    ? inferredLocation.area
    : rawArea || clinicName || 'العيادة الرئيسية';
  return {
    id: String(data.id || d.id),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    fullLabel: String(data.fullLabel || `${name} — ${specialty}`),
    name,
    title: String(data.title || `طبيب ${specialty}`),
    specialty,
    clinicName,
    city: resolvedCity,
    area: resolvedArea,
    clinicAddress,
    chairNumber: String(data.chairNumber || 'عيادة 1'),
    experienceYears: typeof data.experienceYears === 'number' ? data.experienceYears : 5,
    consultationFee: typeof data.consultationFee === 'number' ? data.consultationFee : 350,
    rating: typeof data.rating === 'number' ? data.rating : 5,
    reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
    workingDays: String(data.workingDays || 'السبت — الخميس'),
    workingHours: String(data.workingHours || '10:00 ص — 08:00 م'),
    workingSchedule,
    autoConfirmOnlineBookings,
    languages: ['العربية', 'الإنجليزية'],
    qualifications: String(data.qualifications || 'بكالوريوس الطب والجراحة'),
    bio: String(data.bio || 'رعاية طبية تشخيصية وعلاجية وفق أحدث المعايير المعتمدة.'),
    phone: clinicPhone,
  };
}

export function subscribePublicDoctors(
  onUpdate: (doctors: DoctorProfile[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'publicDoctors'),
    where('verified', '==', true),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map(mapDocToPublicDoctor)
        .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      onUpdate(list);
    },
    (err) => {
      console.warn('publicDoctors subscription error:', err);
    }
  );
}

export interface ClinicPublicDefaults {
  clinicAddress?: string;
  clinicPhone?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
}

function normalizeClinicPublicDefaults(input?: ClinicPublicDefaults): {
  clinicAddress?: string;
  clinicPhone?: string;
  consultationFee?: number;
  workingDays?: string;
  workingHours?: string;
  workingSchedule?: WeeklyWorkingSchedule;
  autoConfirmOnlineBookings?: boolean;
} {
  if (!input) return {};
  return {
    clinicAddress:
      input.clinicAddress !== undefined ? clip(input.clinicAddress, 200, '') : undefined,
    clinicPhone:
      input.clinicPhone !== undefined ? clip(input.clinicPhone, 30, '') : undefined,
    consultationFee:
      typeof input.consultationFee === 'number' && Number.isFinite(input.consultationFee)
        ? Math.max(0, Math.min(100000, Math.round(input.consultationFee * 100) / 100))
        : undefined,
    workingDays:
      input.workingDays !== undefined && input.workingDays.trim()
        ? clip(input.workingDays, 100)
        : undefined,
    workingHours:
      input.workingHours !== undefined && input.workingHours.trim()
        ? clip(input.workingHours, 100)
        : undefined,
    workingSchedule: input.workingSchedule
      ? normalizeWorkingSchedule(input.workingSchedule)
      : undefined,
    autoConfirmOnlineBookings:
      typeof input.autoConfirmOnlineBookings === 'boolean'
        ? input.autoConfirmOnlineBookings
        : undefined,
  };
}

export async function ensureFirestorePublicDoctorEntry(
  uid: string,
  options: {
    fullName?: string;
    entityName?: string;
    specialty?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    consultationFee?: number;
    workingDays?: string;
    workingHours?: string;
    workingSchedule?: WeeklyWorkingSchedule;
    autoConfirmOnlineBookings?: boolean;
    syncExisting?: boolean;
    throwOnError?: boolean;
  }
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const docId = sanitizeId(`doc_${safeUid}`);
  const docRef = doc(db, 'publicDoctors', docId);
  if (options.throwOnError) {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.emailVerified || currentUser.uid !== safeUid) {
      throw new Error(
        'معرف المستخدم المسجّل حالياً (auth.uid) لا يطابق معرف مالك العيادة لتحديث دليل الحجز العام.'
      );
    }
  }
  const fields = buildPublicDoctorFields({
    name: options.fullName,
    specialty: options.specialty,
    clinicName: options.entityName,
  });
  const clinicMeta = normalizeClinicPublicDefaults(options);

  let existingSnap;
  try {
    if (options.syncExisting || options.throwOnError) {
      try {
        existingSnap = await getDocFromServer(docRef);
      } catch {
        existingSnap = await getDoc(docRef);
      }
    } else {
      existingSnap = await getDoc(docRef);
    }
  } catch (err) {
    if (options.throwOnError) {
      handleFirestoreError(err, OperationType.GET, `publicDoctors/${docId}`);
    }
    return;
  }

  try {
    if (!existingSnap.exists()) {
      const resolvedLoc = resolveLocationFromAddress(
        clinicMeta.clinicAddress,
        fields.clinicName
      );
      const payload: Record<string, unknown> = {
        id: docId,
        ownerId: safeUid,
        ...fields,
        city: clip(resolvedLoc.city, 80, 'القاهرة'),
        area: clip(resolvedLoc.area, 80, 'العيادة الرئيسية'),
        experienceYears: 5,
        consultationFee: clinicMeta.consultationFee ?? 350,
        rating: 5,
        reviewCount: 0,
        workingDays: clinicMeta.workingDays ?? 'السبت — الخميس',
        workingHours: clinicMeta.workingHours ?? '10:00 ص — 08:00 م',
        verified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clinicMeta.clinicAddress !== undefined) {
        payload.clinicAddress = clinicMeta.clinicAddress;
      }
      if (clinicMeta.clinicPhone !== undefined) {
        payload.clinicPhone = clinicMeta.clinicPhone;
      }
      if (clinicMeta.workingSchedule) {
        payload.workingSchedule = clinicMeta.workingSchedule;
      }
      if (clinicMeta.autoConfirmOnlineBookings !== undefined) {
        payload.autoConfirmOnlineBookings = clinicMeta.autoConfirmOnlineBookings;
      }
      await setDoc(docRef, payload);
    } else {
      const prev = existingSnap.data();
      if (prev?.ownerId && String(prev.ownerId) !== safeUid) {
        const mismatchErr = new Error(
          `Missing or insufficient permissions. Public doctor entry belongs to a different owner (${String(prev.ownerId)}).`
        );
        if (options.throwOnError) {
          handleFirestoreError(mismatchErr, OperationType.UPDATE, `publicDoctors/${docId}`);
        }
        console.warn('ensureFirestorePublicDoctorEntry owner mismatch:', docId, prev.ownerId, safeUid);
        return;
      }
      const prevSchedule = normalizeWorkingSchedule(prev?.workingSchedule);
      const effectiveAddress =
        clinicMeta.clinicAddress !== undefined
          ? clinicMeta.clinicAddress
          : typeof prev?.clinicAddress === 'string'
            ? prev.clinicAddress
            : undefined;
      const resolvedLoc = resolveLocationFromAddress(effectiveAddress, fields.clinicName);
      const nextCity = clip(
        effectiveAddress ? resolvedLoc.city : String(prev?.city || resolvedLoc.city),
        80,
        'القاهرة'
      );
      const nextArea = clip(
        effectiveAddress ? resolvedLoc.area : String(prev?.area || resolvedLoc.area),
        80,
        String(prev?.area || 'العيادة الرئيسية')
      );
      const needsClinicMetaSync =
        (clinicMeta.clinicAddress !== undefined &&
          (prev?.clinicAddress || '') !== clinicMeta.clinicAddress) ||
        (clinicMeta.clinicPhone !== undefined &&
          (prev?.clinicPhone || '') !== clinicMeta.clinicPhone) ||
        (clinicMeta.consultationFee !== undefined &&
          prev?.consultationFee !== clinicMeta.consultationFee) ||
        (clinicMeta.workingDays !== undefined && prev?.workingDays !== clinicMeta.workingDays) ||
        (clinicMeta.workingHours !== undefined && prev?.workingHours !== clinicMeta.workingHours) ||
        (clinicMeta.workingSchedule !== undefined &&
          !areWorkingSchedulesEqual(prevSchedule, clinicMeta.workingSchedule)) ||
        (clinicMeta.autoConfirmOnlineBookings !== undefined &&
          prev?.autoConfirmOnlineBookings !== clinicMeta.autoConfirmOnlineBookings);
      const needsSync =
        options.syncExisting ||
        prev?.verified !== true ||
        prev?.name !== fields.name ||
        prev?.specialty !== fields.specialty ||
        prev?.clinicName !== fields.clinicName ||
        prev?.city !== nextCity ||
        prev?.area !== nextArea ||
        needsClinicMetaSync;
      if (needsSync) {
        const updatePayload: Record<string, unknown> = {
          fullLabel: fields.fullLabel,
          name: fields.name,
          title: fields.title,
          specialty: fields.specialty,
          clinicName: fields.clinicName,
          city: nextCity,
          area: nextArea,
          qualifications: fields.qualifications,
          bio: fields.bio,
          verified: true,
          updatedAt: serverTimestamp(),
        };
        if (clinicMeta.clinicAddress !== undefined) {
          updatePayload.clinicAddress = clinicMeta.clinicAddress;
        }
        if (clinicMeta.clinicPhone !== undefined) {
          updatePayload.clinicPhone = clinicMeta.clinicPhone;
        }
        if (clinicMeta.consultationFee !== undefined) {
          updatePayload.consultationFee = clinicMeta.consultationFee;
        }
        if (clinicMeta.workingDays !== undefined) {
          updatePayload.workingDays = clinicMeta.workingDays;
        }
        if (clinicMeta.workingHours !== undefined) {
          updatePayload.workingHours = clinicMeta.workingHours;
        }
        if (clinicMeta.workingSchedule) {
          updatePayload.workingSchedule = clinicMeta.workingSchedule;
        }
        if (clinicMeta.autoConfirmOnlineBookings !== undefined) {
          updatePayload.autoConfirmOnlineBookings = clinicMeta.autoConfirmOnlineBookings;
        }
        await updateDoc(docRef, updatePayload);
      }
    }
  } catch (err) {
    if (options.throwOnError) {
      handleFirestoreError(
        err,
        existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
        `publicDoctors/${docId}`
      );
    }
    console.warn('ensureFirestorePublicDoctorEntry error:', err);
  }
}

export async function syncClinicDoctorToPublicDirectory(
  member: Pick<ClinicDoctorMember, 'id' | 'clinicOwnerId' | 'clinicName' | 'name' | 'specialty' | 'chairNumber'>,
  clinicDefaults?: ClinicPublicDefaults,
  options?: { throwOnError?: boolean }
): Promise<void> {
  const safeMemberId = sanitizeId(member.id);
  const safeOwnerId = sanitizeId(member.clinicOwnerId);
  const docId = sanitizeId(`cd_${safeMemberId}`);
  const docRef = doc(db, 'publicDoctors', docId);
  if (options?.throwOnError) {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.emailVerified || currentUser.uid !== safeOwnerId) {
      throw new Error(
        'معرف المستخدم المسجّل حالياً (auth.uid) لا يطابق معرف مالك العيادة لتحديث سجل الطبيب الفرعي.'
      );
    }
  }
  const fields = buildPublicDoctorFields({
    name: member.name,
    specialty: member.specialty,
    clinicName: member.clinicName,
    chairNumber: member.chairNumber,
  });
  const clinicMeta = normalizeClinicPublicDefaults(clinicDefaults);

  let existingSnap;
  try {
    if (options?.throwOnError) {
      try {
        existingSnap = await getDocFromServer(docRef);
      } catch {
        existingSnap = await getDoc(docRef);
      }
    } else {
      existingSnap = await getDoc(docRef);
    }
  } catch (err) {
    if (options?.throwOnError) {
      handleFirestoreError(err, OperationType.GET, `publicDoctors/${docId}`);
    }
    return;
  }

  try {
    if (!existingSnap.exists()) {
      const resolvedLoc = resolveLocationFromAddress(
        clinicMeta.clinicAddress,
        fields.clinicName
      );
      const payload: Record<string, unknown> = {
        id: docId,
        ownerId: safeOwnerId,
        clinicDoctorId: safeMemberId,
        ...fields,
        city: clip(resolvedLoc.city, 80, 'القاهرة'),
        area: clip(resolvedLoc.area, 80, 'العيادة الرئيسية'),
        experienceYears: 5,
        consultationFee: clinicMeta.consultationFee ?? 350,
        rating: 5,
        reviewCount: 0,
        workingDays: clinicMeta.workingDays ?? 'السبت — الخميس',
        workingHours: clinicMeta.workingHours ?? '10:00 ص — 08:00 م',
        verified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clinicMeta.clinicAddress !== undefined) {
        payload.clinicAddress = clinicMeta.clinicAddress;
      }
      if (clinicMeta.clinicPhone !== undefined) {
        payload.clinicPhone = clinicMeta.clinicPhone;
      }
      if (clinicMeta.workingSchedule) {
        payload.workingSchedule = clinicMeta.workingSchedule;
      }
      if (clinicMeta.autoConfirmOnlineBookings !== undefined) {
        payload.autoConfirmOnlineBookings = clinicMeta.autoConfirmOnlineBookings;
      }
      await setDoc(docRef, payload);
    } else {
      const prev = existingSnap.data();
      if (prev?.ownerId && String(prev.ownerId) !== safeOwnerId) {
        const mismatchErr = new Error(
          `Missing or insufficient permissions. Public doctor entry belongs to a different owner (${String(prev.ownerId)}).`
        );
        if (options?.throwOnError) {
          handleFirestoreError(mismatchErr, OperationType.UPDATE, `publicDoctors/${docId}`);
        }
        console.warn('syncClinicDoctorToPublicDirectory owner mismatch:', docId, prev.ownerId, safeOwnerId);
        return;
      }
      const prevSchedule = normalizeWorkingSchedule(prev?.workingSchedule);
      const effectiveAddress =
        clinicMeta.clinicAddress !== undefined
          ? clinicMeta.clinicAddress
          : typeof prev?.clinicAddress === 'string'
            ? prev.clinicAddress
            : undefined;
      const resolvedLoc = resolveLocationFromAddress(effectiveAddress, fields.clinicName);
      const nextCity = clip(
        effectiveAddress ? resolvedLoc.city : String(prev?.city || resolvedLoc.city),
        80,
        'القاهرة'
      );
      const nextArea = clip(
        effectiveAddress ? resolvedLoc.area : String(prev?.area || resolvedLoc.area),
        80,
        String(prev?.area || 'العيادة الرئيسية')
      );
      const needsClinicMetaSync =
        (clinicMeta.clinicAddress !== undefined &&
          (prev?.clinicAddress || '') !== clinicMeta.clinicAddress) ||
        (clinicMeta.clinicPhone !== undefined &&
          (prev?.clinicPhone || '') !== clinicMeta.clinicPhone) ||
        (clinicMeta.consultationFee !== undefined &&
          prev?.consultationFee !== clinicMeta.consultationFee) ||
        (clinicMeta.workingDays !== undefined && prev?.workingDays !== clinicMeta.workingDays) ||
        (clinicMeta.workingHours !== undefined && prev?.workingHours !== clinicMeta.workingHours) ||
        (clinicMeta.workingSchedule !== undefined &&
          !areWorkingSchedulesEqual(prevSchedule, clinicMeta.workingSchedule)) ||
        (clinicMeta.autoConfirmOnlineBookings !== undefined &&
          prev?.autoConfirmOnlineBookings !== clinicMeta.autoConfirmOnlineBookings);
      const needsSync =
        prev?.verified !== true ||
        prev?.name !== fields.name ||
        prev?.specialty !== fields.specialty ||
        prev?.clinicName !== fields.clinicName ||
        prev?.chairNumber !== fields.chairNumber ||
        prev?.city !== nextCity ||
        prev?.area !== nextArea ||
        needsClinicMetaSync;
      if (needsSync) {
        const updatePayload: Record<string, unknown> = {
          fullLabel: fields.fullLabel,
          name: fields.name,
          title: fields.title,
          specialty: fields.specialty,
          clinicName: fields.clinicName,
          city: nextCity,
          area: nextArea,
          chairNumber: fields.chairNumber,
          qualifications: fields.qualifications,
          bio: fields.bio,
          verified: true,
          updatedAt: serverTimestamp(),
        };
        if (clinicMeta.clinicAddress !== undefined) {
          updatePayload.clinicAddress = clinicMeta.clinicAddress;
        }
        if (clinicMeta.clinicPhone !== undefined) {
          updatePayload.clinicPhone = clinicMeta.clinicPhone;
        }
        if (clinicMeta.consultationFee !== undefined) {
          updatePayload.consultationFee = clinicMeta.consultationFee;
        }
        if (clinicMeta.workingDays !== undefined) {
          updatePayload.workingDays = clinicMeta.workingDays;
        }
        if (clinicMeta.workingHours !== undefined) {
          updatePayload.workingHours = clinicMeta.workingHours;
        }
        if (clinicMeta.workingSchedule) {
          updatePayload.workingSchedule = clinicMeta.workingSchedule;
        }
        if (clinicMeta.autoConfirmOnlineBookings !== undefined) {
          updatePayload.autoConfirmOnlineBookings = clinicMeta.autoConfirmOnlineBookings;
        }
        await updateDoc(docRef, updatePayload);
      }
    }
  } catch (err) {
    if (options?.throwOnError) {
      handleFirestoreError(
        err,
        existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
        `publicDoctors/${docId}`
      );
    }
    console.warn('syncClinicDoctorToPublicDirectory error:', err);
  }
}

export async function unpublishFirestorePublicDoctor(docId: string): Promise<boolean> {
  const safeId = sanitizeId(docId);
  try {
    const docRef = doc(db, 'publicDoctors', safeId);
    let snap;
    try {
      snap = await getDocFromServer(docRef);
    } catch {
      snap = await getDoc(docRef);
    }
    if (snap.exists()) {
      await deleteDoc(docRef);
      return true;
    }
    return false;
  } catch (err) {
    console.warn(`unpublishFirestorePublicDoctor failed for ${safeId}:`, err);
    return false;
  }
}

export async function unpublishFirestorePublicDoctorsByOwner(ownerId: string): Promise<string[]> {
  const safeOwnerId = sanitizeId(ownerId);
  const deletedIds = new Set<string>();
  const mainDocId = sanitizeId(`doc_${safeOwnerId}`);

  if (await unpublishFirestorePublicDoctor(mainDocId)) {
    deletedIds.add(mainDocId);
  }

  try {
    const q = query(
      collection(db, 'publicDoctors'),
      where('ownerId', '==', safeOwnerId),
      limit(80)
    );
    const snap = await getDocs(q);
    const results = await Promise.allSettled(
      snap.docs.map(async (d) => {
        await deleteDoc(d.ref);
        return d.id;
      })
    );
    for (const res of results) {
      if (res.status === 'fulfilled') {
        deletedIds.add(res.value);
      } else {
        console.warn('unpublishFirestorePublicDoctorsByOwner delete failed:', res.reason);
      }
    }
  } catch (err) {
    console.warn(`unpublishFirestorePublicDoctorsByOwner query failed for ${safeOwnerId}:`, err);
  }

  return Array.from(deletedIds);
}

export interface RejectedDoctorRef {
  id: string;
  fullName: string;
  specialty?: string;
}

export async function cleanupRejectedPublicDoctorsForAdmin(): Promise<RejectedDoctorRef[]> {
  const rejectedDoctors: RejectedDoctorRef[] = [];
  try {
    const q = query(
      collection(db, 'users'),
      where('approvalStatus', '==', 'rejected'),
      limit(100)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const data = d.data();
      if (data.role !== 'doctor') continue;
      const uid = String(data.uid || d.id);
      rejectedDoctors.push({
        id: uid,
        fullName: String(data.displayName || '').trim(),
        specialty: typeof data.specialty === 'string' ? data.specialty.trim() : undefined,
      });
    }
    if (rejectedDoctors.length > 0) {
      await Promise.allSettled(
        rejectedDoctors.map((docInfo) => unpublishFirestorePublicDoctorsByOwner(docInfo.id))
      );
    }
  } catch (err) {
    console.warn('cleanupRejectedPublicDoctorsForAdmin warning:', err);
  }
  return rejectedDoctors;
}

function mapDocToArchivedDoctor(
  d: QueryDocumentSnapshot<DocumentData>
): ArchivedDoctorRecord {
  const data = d.data();
  const rawPrevStatus = String(data.previousStatus || 'rejected');
  const previousStatus: AccountApprovalStatus =
    rawPrevStatus === 'approved' || rawPrevStatus === 'pending' || rawPrevStatus === 'rejected'
      ? rawPrevStatus
      : 'rejected';
  const rawClinicType = data.clinicType;
  const clinicType: ClinicType | undefined =
    rawClinicType === 'single' || rawClinicType === 'polyclinic' ? rawClinicType : undefined;
  const archivedAtRaw = data.archivedAt as { toDate?: () => Date } | string | undefined;
  const archivedAt =
    typeof archivedAtRaw === 'object' && archivedAtRaw?.toDate
      ? archivedAtRaw.toDate().toISOString()
      : typeof archivedAtRaw === 'string' && archivedAtRaw
        ? archivedAtRaw
        : new Date().toISOString();

  return {
    id: String(data.id || d.id),
    originalUid: String(data.originalUid || d.id),
    fullName: String(data.fullName || 'طبيب'),
    entityName: String(data.entityName || ''),
    email: typeof data.email === 'string' && data.email ? data.email : undefined,
    phone: typeof data.phone === 'string' && data.phone ? data.phone : undefined,
    specialty: typeof data.specialty === 'string' && data.specialty ? data.specialty : undefined,
    clinicType,
    clinicAddress:
      typeof data.clinicAddress === 'string' && data.clinicAddress
        ? data.clinicAddress
        : undefined,
    consultationFee:
      typeof data.consultationFee === 'number' && Number.isFinite(data.consultationFee)
        ? data.consultationFee
        : undefined,
    workingDays:
      typeof data.workingDays === 'string' && data.workingDays ? data.workingDays : undefined,
    workingHours:
      typeof data.workingHours === 'string' && data.workingHours ? data.workingHours : undefined,
    workingSchedule: normalizeWorkingSchedule(data.workingSchedule),
    previousStatus,
    archiveReason:
      typeof data.archiveReason === 'string' && data.archiveReason
        ? data.archiveReason
        : undefined,
    rejectionReason:
      typeof data.rejectionReason === 'string' && data.rejectionReason
        ? data.rejectionReason
        : undefined,
    archivedBy: String(data.archivedBy || ''),
    archivedAt,
    originalCreatedAt:
      typeof data.originalCreatedAt === 'string' && data.originalCreatedAt
        ? data.originalCreatedAt
        : undefined,
  };
}

export function subscribeArchivedDoctors(
  onUpdate: (items: ArchivedDoctorRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'archivedDoctors'),
    orderBy('archivedAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map(mapDocToArchivedDoctor));
    },
    (err) => {
      console.warn('archivedDoctors subscription error:', err);
      onError?.(err);
    }
  );
}

export async function archiveAndDeleteFirestoreDoctor(
  doctor: AuthUser,
  archiveReason?: string
): Promise<ArchivedDoctorRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('يرجى تسجيل الدخول بحساب الإدارة الموثق لإتمام الحذف والأرشفة.');
  }

  const safeUid = sanitizeId(doctor.id);
  const archiveRef = doc(db, 'archivedDoctors', safeUid);
  const userRef = doc(db, 'users', safeUid);
  const privateRef = doc(db, 'users', safeUid, 'private', 'profile');

  let email = doctor.email?.trim() || '';
  if (!email) {
    try {
      const privateSnap = await getDoc(privateRef);
      if (privateSnap.exists() && typeof privateSnap.data()?.email === 'string') {
        email = String(privateSnap.data().email).trim();
      }
    } catch {
      // Optional PII read fallback
    }
  }

  const cleanFullName = clip(doctor.fullName, 120, 'طبيب');
  const cleanEntityName = clip(doctor.entityName, 140, '');
  const cleanReason = archiveReason?.trim() ? clip(archiveReason.trim(), 300) : undefined;
  const cleanRejectionReason = doctor.rejectionReason?.trim()
    ? clip(doctor.rejectionReason.trim(), 300)
    : undefined;
  const cleanSchedule = normalizeWorkingSchedule(doctor.workingSchedule);
  const previousStatus: AccountApprovalStatus = doctor.approvalStatus || 'approved';

  const archivePayload: Record<string, unknown> = {
    id: safeUid,
    originalUid: safeUid,
    fullName: cleanFullName,
    entityName: cleanEntityName,
    previousStatus,
    archivedBy: currentUser.uid,
    archivedAt: serverTimestamp(),
  };

  if (email) archivePayload.email = clip(email, 160);
  if (doctor.phone?.trim()) archivePayload.phone = clip(doctor.phone, 30);
  if (doctor.specialty?.trim()) archivePayload.specialty = clip(doctor.specialty, 100);
  if (doctor.clinicType === 'single' || doctor.clinicType === 'polyclinic') {
    archivePayload.clinicType = doctor.clinicType;
  }
  if (doctor.clinicAddress?.trim()) {
    archivePayload.clinicAddress = clip(doctor.clinicAddress, 200);
  }
  if (
    typeof doctor.consultationFee === 'number' &&
    Number.isFinite(doctor.consultationFee) &&
    doctor.consultationFee >= 0 &&
    doctor.consultationFee <= 100000
  ) {
    archivePayload.consultationFee = Math.round(doctor.consultationFee * 100) / 100;
  }
  if (doctor.workingDays?.trim()) {
    archivePayload.workingDays = clip(doctor.workingDays, 100);
  }
  if (doctor.workingHours?.trim()) {
    archivePayload.workingHours = clip(doctor.workingHours, 100);
  }
  if (cleanSchedule) {
    archivePayload.workingSchedule = cleanSchedule;
  }
  if (cleanReason) {
    archivePayload.archiveReason = cleanReason;
  }
  if (cleanRejectionReason) {
    archivePayload.rejectionReason = cleanRejectionReason;
  }
  if (doctor.createdAt?.trim()) {
    archivePayload.originalCreatedAt = clip(doctor.createdAt, 40);
  }

  try {
    const existingArchive = await getDoc(archiveRef);
    if (!existingArchive.exists()) {
      await setDoc(archiveRef, archivePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `archivedDoctors/${safeUid}`);
  }

  await unpublishFirestorePublicDoctorsByOwner(safeUid);

  try {
    await deleteDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${safeUid}`);
  }

  return {
    id: safeUid,
    originalUid: safeUid,
    fullName: cleanFullName,
    entityName: cleanEntityName,
    email: email || undefined,
    phone: doctor.phone?.trim() || undefined,
    specialty: doctor.specialty?.trim() || undefined,
    clinicType: doctor.clinicType,
    clinicAddress: doctor.clinicAddress?.trim() || undefined,
    consultationFee:
      typeof archivePayload.consultationFee === 'number'
        ? (archivePayload.consultationFee as number)
        : undefined,
    workingDays: doctor.workingDays?.trim() || undefined,
    workingHours: doctor.workingHours?.trim() || undefined,
    workingSchedule: cleanSchedule,
    previousStatus,
    archiveReason: cleanReason,
    rejectionReason: cleanRejectionReason,
    archivedBy: currentUser.uid,
    archivedAt: new Date().toISOString(),
    originalCreatedAt: doctor.createdAt || undefined,
  };
}

export async function restoreFirestoreArchivedDoctor(
  record: ArchivedDoctorRecord
): Promise<void> {
  const safeUid = sanitizeId(record.originalUid || record.id);
  const userRef = doc(db, 'users', safeUid);
  const archiveRef = doc(db, 'archivedDoctors', sanitizeId(record.id));

  const userPayload: Record<string, unknown> = {
    uid: safeUid,
    displayName: clip(record.fullName, 120, 'طبيب'),
    entityName: clip(record.entityName, 140, ''),
    role: 'doctor',
    approvalStatus: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.phone?.trim()) userPayload.phone = clip(record.phone, 30);
  if (record.clinicAddress?.trim()) userPayload.clinicAddress = clip(record.clinicAddress, 200);
  if (
    typeof record.consultationFee === 'number' &&
    Number.isFinite(record.consultationFee) &&
    record.consultationFee >= 0 &&
    record.consultationFee <= 100000
  ) {
    userPayload.consultationFee = Math.round(record.consultationFee * 100) / 100;
  }
  if (record.workingDays?.trim()) userPayload.workingDays = clip(record.workingDays, 100);
  if (record.workingHours?.trim()) userPayload.workingHours = clip(record.workingHours, 100);
  const cleanSchedule = normalizeWorkingSchedule(record.workingSchedule);
  if (cleanSchedule) userPayload.workingSchedule = cleanSchedule;
  if (record.clinicType === 'single' || record.clinicType === 'polyclinic') {
    userPayload.clinicType = record.clinicType;
  }
  if (record.specialty?.trim()) userPayload.specialty = clip(record.specialty, 100);

  try {
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, userPayload);
    } else {
      await updateDoc(userRef, {
        approvalStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${safeUid}`);
  }

  try {
    await deleteDoc(archiveRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `archivedDoctors/${record.id}`);
  }
}

export async function deleteFirestoreArchivedDoctorRecord(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'archivedDoctors', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `archivedDoctors/${safeId}`);
  }
}

const VALID_BLOOD_TYPES: ReadonlySet<string> = new Set([
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
  'غير محدد',
]);

function mapDocToPatientProfile(
  d: QueryDocumentSnapshot<DocumentData>
): PatientGeneralProfile {
  const data = d.data();
  return {
    id: String(data.id || d.id),
    ownerId: String(data.ownerId || ''),
    patientKey: String(data.patientKey || ''),
    patientName: String(data.patientName || ''),
    patientPhone: String(data.patientPhone || ''),
    patientNationalId:
      typeof data.patientNationalId === 'string' && data.patientNationalId.trim()
        ? data.patientNationalId.trim()
        : undefined,
    patientAge: typeof data.patientAge === 'number' ? data.patientAge : undefined,
    gender:
      data.gender === 'ذكر' || data.gender === 'أنثى'
        ? (data.gender as PatientGender)
        : undefined,
    bloodType:
      typeof data.bloodType === 'string' && VALID_BLOOD_TYPES.has(data.bloodType)
        ? (data.bloodType as BloodType)
        : undefined,
    allergies:
      typeof data.allergies === 'string' && data.allergies.trim() ? data.allergies : undefined,
    chronicDiseases:
      typeof data.chronicDiseases === 'string' && data.chronicDiseases.trim()
        ? data.chronicDiseases
        : undefined,
    currentMedications:
      typeof data.currentMedications === 'string' && data.currentMedications.trim()
        ? data.currentMedications
        : undefined,
    emergencyContact:
      typeof data.emergencyContact === 'string' && data.emergencyContact.trim()
        ? data.emergencyContact
        : undefined,
    generalNotes:
      typeof data.generalNotes === 'string' && data.generalNotes.trim()
        ? data.generalNotes
        : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: data.updatedAt ? toIsoTimestamp(data.updatedAt) : undefined,
  };
}

export function subscribePatientProfiles(
  clinicOwnerId: string,
  onUpdate: (profiles: PatientGeneralProfile[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'patientProfiles'),
    where('ownerId', '==', clinicOwnerId),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map(mapDocToPatientProfile));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'patientProfiles')
  );
}

export async function upsertFirestorePatientProfile(
  clinicOwnerId: string,
  payload: {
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
  }
): Promise<PatientGeneralProfile> {
  const cleanKey = clip(payload.patientKey, 140);
  const cleanName = clip(payload.patientName, 120);
  const cleanPhone = clip(payload.patientPhone, 30);
  if (!cleanKey || !cleanName || !cleanPhone) {
    throw new Error('يُرجى إدخال اسم المريض ورقم الهاتف.');
  }

  const id = sanitizeId(`pat_${uidPrefix(clinicOwnerId)}_${stableAsciiHash(cleanKey)}`);
  const docRef = doc(db, 'patientProfiles', id);

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(docRef);
    existsAlready = existingSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `patientProfiles/${id}`);
  }

  const cleanNationalId = clip(payload.patientNationalId, 30);
  const cleanAllergies = clip(payload.allergies, 400);
  const cleanChronic = clip(payload.chronicDiseases, 400);
  const cleanMeds = clip(payload.currentMedications, 400);
  const cleanEmergency = clip(payload.emergencyContact, 120);
  const cleanNotes = clip(payload.generalNotes, 1000);
  const hasAge =
    typeof payload.patientAge === 'number' &&
    !Number.isNaN(payload.patientAge) &&
    payload.patientAge >= 0 &&
    payload.patientAge <= 120;
  const cleanGender =
    payload.gender === 'ذكر' || payload.gender === 'أنثى' ? payload.gender : undefined;
  const cleanBlood =
    payload.bloodType && VALID_BLOOD_TYPES.has(payload.bloodType)
      ? payload.bloodType
      : undefined;

  try {
    if (existsAlready) {
      const updatePayload: Record<string, unknown> = {
        patientName: cleanName,
        patientPhone: cleanPhone,
        patientNationalId: cleanNationalId,
        allergies: cleanAllergies,
        chronicDiseases: cleanChronic,
        currentMedications: cleanMeds,
        emergencyContact: cleanEmergency,
        generalNotes: cleanNotes,
        updatedAt: serverTimestamp(),
      };
      updatePayload.patientAge = hasAge ? Math.round(payload.patientAge!) : deleteField();
      updatePayload.gender = cleanGender ? cleanGender : deleteField();
      updatePayload.bloodType = cleanBlood ? cleanBlood : deleteField();
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id,
        ownerId: clinicOwnerId,
        patientKey: cleanKey,
        patientName: cleanName,
        patientPhone: cleanPhone,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNationalId) createPayload.patientNationalId = cleanNationalId;
      if (hasAge) createPayload.patientAge = Math.round(payload.patientAge!);
      if (cleanGender) createPayload.gender = cleanGender;
      if (cleanBlood) createPayload.bloodType = cleanBlood;
      if (cleanAllergies) createPayload.allergies = cleanAllergies;
      if (cleanChronic) createPayload.chronicDiseases = cleanChronic;
      if (cleanMeds) createPayload.currentMedications = cleanMeds;
      if (cleanEmergency) createPayload.emergencyContact = cleanEmergency;
      if (cleanNotes) createPayload.generalNotes = cleanNotes;
      await setDoc(docRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      `patientProfiles/${id}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id,
    ownerId: clinicOwnerId,
    patientKey: cleanKey,
    patientName: cleanName,
    patientPhone: cleanPhone,
    patientNationalId: cleanNationalId || undefined,
    patientAge: hasAge ? Math.round(payload.patientAge!) : undefined,
    gender: cleanGender,
    bloodType: cleanBlood,
    allergies: cleanAllergies || undefined,
    chronicDiseases: cleanChronic || undefined,
    currentMedications: cleanMeds || undefined,
    emergencyContact: cleanEmergency || undefined,
    generalNotes: cleanNotes || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function mapDocToPatientSpecialtyFile(
  d: QueryDocumentSnapshot<DocumentData>
): PatientSpecialtyFile {
  const data = d.data();
  const status: SpecialtyFileStatus =
    data.status === 'متابعة' || data.status === 'مكتمل' ? data.status : 'نشط';
  return {
    id: String(data.id || d.id),
    ownerId: String(data.ownerId || ''),
    patientKey: String(data.patientKey || ''),
    patientName: String(data.patientName || ''),
    patientPhone: String(data.patientPhone || ''),
    specialty: String(data.specialty || 'أسنان'),
    fileCode: typeof data.fileCode === 'string' && data.fileCode.trim() ? data.fileCode : undefined,
    attendingDoctor:
      typeof data.attendingDoctor === 'string' && data.attendingDoctor.trim()
        ? data.attendingDoctor
        : undefined,
    chiefComplaint:
      typeof data.chiefComplaint === 'string' && data.chiefComplaint.trim()
        ? data.chiefComplaint
        : undefined,
    diagnosis:
      typeof data.diagnosis === 'string' && data.diagnosis.trim() ? data.diagnosis : undefined,
    treatmentPlan:
      typeof data.treatmentPlan === 'string' && data.treatmentPlan.trim()
        ? data.treatmentPlan
        : undefined,
    prescriptions:
      typeof data.prescriptions === 'string' && data.prescriptions.trim()
        ? data.prescriptions
        : undefined,
    specialtyMetrics:
      typeof data.specialtyMetrics === 'string' && data.specialtyMetrics.trim()
        ? data.specialtyMetrics
        : undefined,
    clinicalNotes:
      typeof data.clinicalNotes === 'string' && data.clinicalNotes.trim()
        ? data.clinicalNotes
        : undefined,
    treatmentSite:
      typeof data.treatmentSite === 'string' && data.treatmentSite.trim()
        ? data.treatmentSite
        : undefined,
    treatmentTeeth: Array.isArray(data.treatmentTeeth)
      ? sanitizeTeeth(data.treatmentTeeth as number[])
      : undefined,
    treatmentColor:
      typeof data.treatmentColor === 'string' && data.treatmentColor.trim()
        ? data.treatmentColor
        : undefined,
    toothTreatments: Array.isArray(data.toothTreatments)
      ? sanitizeToothTreatments(data.toothTreatments)
      : undefined,
    lastVisitDate:
      typeof data.lastVisitDate === 'string' && data.lastVisitDate.trim()
        ? data.lastVisitDate
        : undefined,
    status,
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: data.updatedAt ? toIsoTimestamp(data.updatedAt) : undefined,
  };
}

export function subscribePatientSpecialtyFiles(
  clinicOwnerId: string,
  onUpdate: (files: PatientSpecialtyFile[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'patientSpecialtyFiles'),
    where('ownerId', '==', clinicOwnerId),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const files = snap.docs
        .map(mapDocToPatientSpecialtyFile)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onUpdate(files);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'patientSpecialtyFiles')
  );
}

export async function upsertFirestorePatientSpecialtyFile(
  clinicOwnerId: string,
  payload: {
    id?: string;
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
  }
): Promise<PatientSpecialtyFile> {
  const cleanKey = clip(payload.patientKey, 140);
  const cleanName = clip(payload.patientName, 120);
  const cleanPhone = clip(payload.patientPhone, 30);
  const cleanSpecialty = clip(payload.specialty, 100);
  if (!cleanKey || !cleanName || !cleanPhone || !cleanSpecialty) {
    throw new Error('يُرجى تحديد بيانات المريض والتخصص الطبي.');
  }

  const normalizedSpecKey = cleanSpecialty.toLowerCase().replace(/\s+/g, ' ').trim();
  const id = payload.id?.trim()
    ? sanitizeId(payload.id)
    : sanitizeId(
        `psf_${uidPrefix(clinicOwnerId)}_${stableAsciiHash(`${cleanKey}::${normalizedSpecKey}`)}`
      );
  const docRef = doc(db, 'patientSpecialtyFiles', id);

  let existsAlready = false;
  let existingToothTreatments: ToothTreatmentRecord[] | undefined;
  try {
    const existingSnap = await getDoc(docRef);
    existsAlready = existingSnap.exists();
    if (existsAlready) {
      const existingData = existingSnap.data();
      if (existingData && Array.isArray(existingData.toothTreatments)) {
        existingToothTreatments = sanitizeToothTreatments(existingData.toothTreatments);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `patientSpecialtyFiles/${id}`);
  }

  const cleanFileCode = clip(
    payload.fileCode || `SP-${stableAsciiHash(`${cleanKey}:${cleanSpecialty}`).slice(0, 6).toUpperCase()}`,
    40
  );
  const cleanDoctor = clip(payload.attendingDoctor, 140);
  const cleanComplaint = clip(payload.chiefComplaint, 500);
  const cleanDiagnosis = clip(payload.diagnosis, 600);
  const cleanPlan = clip(payload.treatmentPlan, 1000);
  const cleanPrescriptions = clip(payload.prescriptions, 800);
  const cleanMetrics = clip(payload.specialtyMetrics, 600);
  const cleanNotes = clip(payload.clinicalNotes, 1000);
  const cleanTreatmentSite = clip(payload.treatmentSite, 120);
  const cleanTreatmentTeeth = sanitizeTeeth(payload.treatmentTeeth);
  const cleanTreatmentColor = clip(payload.treatmentColor, 20);
  const hasToothTreatmentsPayload = payload.toothTreatments !== undefined;
  const cleanToothTreatments = hasToothTreatmentsPayload
    ? sanitizeToothTreatments(payload.toothTreatments)
    : existingToothTreatments;
  const cleanLastVisit = clip(payload.lastVisitDate, 20);
  const status: SpecialtyFileStatus =
    payload.status === 'متابعة' || payload.status === 'مكتمل' ? payload.status : 'نشط';

  try {
    if (existsAlready) {
      const updatePayload: Record<string, unknown> = {
        patientName: cleanName,
        patientPhone: cleanPhone,
        specialty: cleanSpecialty,
        fileCode: cleanFileCode,
        attendingDoctor: cleanDoctor,
        chiefComplaint: cleanComplaint,
        diagnosis: cleanDiagnosis,
        treatmentPlan: cleanPlan,
        prescriptions: cleanPrescriptions,
        specialtyMetrics: cleanMetrics,
        clinicalNotes: cleanNotes,
        treatmentSite: cleanTreatmentSite,
        treatmentTeeth: cleanTreatmentTeeth,
        treatmentColor: cleanTreatmentColor,
        lastVisitDate: cleanLastVisit,
        status,
        updatedAt: serverTimestamp(),
      };
      if (hasToothTreatmentsPayload) {
        updatePayload.toothTreatments = cleanToothTreatments ?? [];
      }
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id,
        ownerId: clinicOwnerId,
        patientKey: cleanKey,
        patientName: cleanName,
        patientPhone: cleanPhone,
        specialty: cleanSpecialty,
        fileCode: cleanFileCode,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanDoctor) createPayload.attendingDoctor = cleanDoctor;
      if (cleanComplaint) createPayload.chiefComplaint = cleanComplaint;
      if (cleanDiagnosis) createPayload.diagnosis = cleanDiagnosis;
      if (cleanPlan) createPayload.treatmentPlan = cleanPlan;
      if (cleanPrescriptions) createPayload.prescriptions = cleanPrescriptions;
      if (cleanMetrics) createPayload.specialtyMetrics = cleanMetrics;
      if (cleanNotes) createPayload.clinicalNotes = cleanNotes;
      if (cleanTreatmentSite) createPayload.treatmentSite = cleanTreatmentSite;
      if (cleanTreatmentTeeth.length > 0) createPayload.treatmentTeeth = cleanTreatmentTeeth;
      if (cleanTreatmentColor) createPayload.treatmentColor = cleanTreatmentColor;
      if (cleanToothTreatments && cleanToothTreatments.length > 0) {
        createPayload.toothTreatments = cleanToothTreatments;
      }
      if (cleanLastVisit) createPayload.lastVisitDate = cleanLastVisit;
      await setDoc(docRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      `patientSpecialtyFiles/${id}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id,
    ownerId: clinicOwnerId,
    patientKey: cleanKey,
    patientName: cleanName,
    patientPhone: cleanPhone,
    specialty: cleanSpecialty,
    fileCode: cleanFileCode || undefined,
    attendingDoctor: cleanDoctor || undefined,
    chiefComplaint: cleanComplaint || undefined,
    diagnosis: cleanDiagnosis || undefined,
    treatmentPlan: cleanPlan || undefined,
    prescriptions: cleanPrescriptions || undefined,
    specialtyMetrics: cleanMetrics || undefined,
    clinicalNotes: cleanNotes || undefined,
    treatmentSite: cleanTreatmentSite || undefined,
    treatmentTeeth: cleanTreatmentTeeth.length > 0 ? cleanTreatmentTeeth : undefined,
    treatmentColor: cleanTreatmentColor || undefined,
    toothTreatments:
      cleanToothTreatments && cleanToothTreatments.length > 0 ? cleanToothTreatments : undefined,
    lastVisitDate: cleanLastVisit || undefined,
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteFirestorePatientSpecialtyFile(fileId: string): Promise<void> {
  const safeId = sanitizeId(fileId);
  try {
    await deleteDoc(doc(db, 'patientSpecialtyFiles', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `patientSpecialtyFiles/${safeId}`);
  }
}

function mapDocToArchivedPatientSpecialtyFile(
  docSnap: QueryDocumentSnapshot<DocumentData>
): ArchivedPatientSpecialtyFile {
  const data = docSnap.data();
  const rawStatus = typeof data.status === 'string' ? data.status.trim() : 'نشط';
  const status: SpecialtyFileStatus =
    rawStatus === 'متابعة' || rawStatus === 'مكتمل' ? rawStatus : 'نشط';
  return {
    id: docSnap.id,
    originalFileId:
      typeof data.originalFileId === 'string' && data.originalFileId.trim()
        ? data.originalFileId
        : docSnap.id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    patientKey: typeof data.patientKey === 'string' ? data.patientKey : '',
    patientName: typeof data.patientName === 'string' ? data.patientName : '',
    patientPhone: typeof data.patientPhone === 'string' ? data.patientPhone : '',
    specialty: typeof data.specialty === 'string' ? data.specialty : '',
    fileCode:
      typeof data.fileCode === 'string' && data.fileCode.trim() ? data.fileCode : undefined,
    attendingDoctor:
      typeof data.attendingDoctor === 'string' && data.attendingDoctor.trim()
        ? data.attendingDoctor
        : undefined,
    chiefComplaint:
      typeof data.chiefComplaint === 'string' && data.chiefComplaint.trim()
        ? data.chiefComplaint
        : undefined,
    diagnosis:
      typeof data.diagnosis === 'string' && data.diagnosis.trim() ? data.diagnosis : undefined,
    treatmentPlan:
      typeof data.treatmentPlan === 'string' && data.treatmentPlan.trim()
        ? data.treatmentPlan
        : undefined,
    prescriptions:
      typeof data.prescriptions === 'string' && data.prescriptions.trim()
        ? data.prescriptions
        : undefined,
    specialtyMetrics:
      typeof data.specialtyMetrics === 'string' && data.specialtyMetrics.trim()
        ? data.specialtyMetrics
        : undefined,
    clinicalNotes:
      typeof data.clinicalNotes === 'string' && data.clinicalNotes.trim()
        ? data.clinicalNotes
        : undefined,
    treatmentSite:
      typeof data.treatmentSite === 'string' && data.treatmentSite.trim()
        ? data.treatmentSite
        : undefined,
    treatmentTeeth: Array.isArray(data.treatmentTeeth)
      ? sanitizeTeeth(data.treatmentTeeth as number[])
      : undefined,
    treatmentColor:
      typeof data.treatmentColor === 'string' && data.treatmentColor.trim()
        ? data.treatmentColor
        : undefined,
    toothTreatments: Array.isArray(data.toothTreatments)
      ? sanitizeToothTreatments(data.toothTreatments)
      : undefined,
    lastVisitDate:
      typeof data.lastVisitDate === 'string' && data.lastVisitDate.trim()
        ? data.lastVisitDate
        : undefined,
    status,
    archiveReason:
      typeof data.archiveReason === 'string' && data.archiveReason.trim()
        ? data.archiveReason
        : undefined,
    archivedBy: typeof data.archivedBy === 'string' ? data.archivedBy : '',
    archivedByName:
      typeof data.archivedByName === 'string' && data.archivedByName.trim()
        ? data.archivedByName
        : undefined,
    archivedAt: toIsoTimestamp(data.archivedAt),
    originalCreatedAt:
      typeof data.originalCreatedAt === 'string' && data.originalCreatedAt.trim()
        ? data.originalCreatedAt
        : undefined,
  };
}

export function subscribeArchivedPatientFiles(
  clinicOwnerId: string,
  onUpdate: (files: ArchivedPatientSpecialtyFile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'archivedPatientFiles'),
    where('ownerId', '==', clinicOwnerId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const files = snap.docs
        .map(mapDocToArchivedPatientSpecialtyFile)
        .sort((a, b) => b.archivedAt.localeCompare(a.archivedAt));
      onUpdate(files);
    },
    (err) => {
      console.warn('archivedPatientFiles subscription error:', err);
      onError?.(err);
    }
  );
}

export async function archiveAndDeleteFirestorePatientSpecialtyFile(
  file: PatientSpecialtyFile,
  options?: { archivedByName?: string; archiveReason?: string }
): Promise<ArchivedPatientSpecialtyFile> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('يرجى تسجيل الدخول بحساب مدير العيادة الموثق لأرشفة الملف.');
  }
  const safeFileId = sanitizeId(file.id);
  const safeOwnerId = sanitizeId(file.ownerId);
  const suffix = `_${Date.now()}`;
  const archiveId = sanitizeId(`apf_${safeFileId}`.slice(0, 128 - suffix.length) + suffix);

  const cleanReason = options?.archiveReason?.trim()
    ? clip(options.archiveReason.trim(), 300)
    : undefined;
  const cleanArchivedByName = options?.archivedByName?.trim()
    ? clip(options.archivedByName.trim(), 120)
    : undefined;
  const cleanTeeth = Array.isArray(file.treatmentTeeth)
    ? sanitizeTeeth(file.treatmentTeeth)
    : undefined;
  const cleanToothTreatments = Array.isArray(file.toothTreatments)
    ? sanitizeToothTreatments(file.toothTreatments)
    : undefined;

  const archivePayload: Record<string, unknown> = {
    id: archiveId,
    originalFileId: safeFileId,
    ownerId: safeOwnerId,
    patientKey: clip(file.patientKey, 140),
    patientName: clip(file.patientName, 120),
    patientPhone: clip(file.patientPhone, 30),
    specialty: clip(file.specialty, 100),
    status: file.status === 'متابعة' || file.status === 'مكتمل' ? file.status : 'نشط',
    archivedBy: currentUser.uid,
    archivedAt: serverTimestamp(),
  };

  if (file.fileCode?.trim()) archivePayload.fileCode = clip(file.fileCode.trim(), 40);
  if (file.attendingDoctor?.trim()) {
    archivePayload.attendingDoctor = clip(file.attendingDoctor.trim(), 140);
  }
  if (file.chiefComplaint?.trim()) {
    archivePayload.chiefComplaint = clip(file.chiefComplaint.trim(), 500);
  }
  if (file.diagnosis?.trim()) archivePayload.diagnosis = clip(file.diagnosis.trim(), 600);
  if (file.treatmentPlan?.trim()) {
    archivePayload.treatmentPlan = clip(file.treatmentPlan.trim(), 1000);
  }
  if (file.prescriptions?.trim()) {
    archivePayload.prescriptions = clip(file.prescriptions.trim(), 800);
  }
  if (file.specialtyMetrics?.trim()) {
    archivePayload.specialtyMetrics = clip(file.specialtyMetrics.trim(), 600);
  }
  if (file.clinicalNotes?.trim()) {
    archivePayload.clinicalNotes = clip(file.clinicalNotes.trim(), 1000);
  }
  if (file.treatmentSite?.trim()) {
    archivePayload.treatmentSite = clip(file.treatmentSite.trim(), 120);
  }
  if (cleanTeeth && cleanTeeth.length > 0) archivePayload.treatmentTeeth = cleanTeeth;
  if (file.treatmentColor?.trim()) {
    archivePayload.treatmentColor = clip(file.treatmentColor.trim(), 20);
  }
  if (cleanToothTreatments && cleanToothTreatments.length > 0) {
    archivePayload.toothTreatments = cleanToothTreatments;
  }
  if (file.lastVisitDate?.trim()) {
    archivePayload.lastVisitDate = clip(file.lastVisitDate.trim(), 20);
  }
  if (cleanReason) archivePayload.archiveReason = cleanReason;
  if (cleanArchivedByName) archivePayload.archivedByName = cleanArchivedByName;
  if (file.createdAt?.trim()) {
    archivePayload.originalCreatedAt = clip(file.createdAt.trim(), 40);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'archivedPatientFiles', archiveId), archivePayload);
  batch.delete(doc(db, 'patientSpecialtyFiles', safeFileId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `archivedPatientFiles/${archiveId}`);
  }

  return {
    id: archiveId,
    originalFileId: safeFileId,
    ownerId: safeOwnerId,
    patientKey: file.patientKey,
    patientName: file.patientName,
    patientPhone: file.patientPhone,
    specialty: file.specialty,
    fileCode: file.fileCode,
    attendingDoctor: file.attendingDoctor,
    chiefComplaint: file.chiefComplaint,
    diagnosis: file.diagnosis,
    treatmentPlan: file.treatmentPlan,
    prescriptions: file.prescriptions,
    specialtyMetrics: file.specialtyMetrics,
    clinicalNotes: file.clinicalNotes,
    treatmentSite: file.treatmentSite,
    treatmentTeeth: cleanTeeth,
    treatmentColor: file.treatmentColor,
    toothTreatments: cleanToothTreatments,
    lastVisitDate: file.lastVisitDate,
    status: file.status,
    archiveReason: cleanReason,
    archivedBy: currentUser.uid,
    archivedByName: cleanArchivedByName,
    archivedAt: new Date().toISOString(),
    originalCreatedAt: file.createdAt,
  };
}

export async function restoreFirestoreArchivedPatientFile(
  record: ArchivedPatientSpecialtyFile
): Promise<PatientSpecialtyFile> {
  const safeOwnerId = sanitizeId(record.ownerId);
  const safeArchiveId = sanitizeId(record.id);
  let targetFileId = sanitizeId(record.originalFileId || `psf_${uidPrefix(safeOwnerId)}_${Date.now()}`);
  try {
    const existingSnap = await getDoc(doc(db, 'patientSpecialtyFiles', targetFileId));
    if (existingSnap.exists()) {
      targetFileId = sanitizeId(`psf_${uidPrefix(safeOwnerId)}_${Date.now()}`);
    }
  } catch {
    targetFileId = sanitizeId(`psf_${uidPrefix(safeOwnerId)}_${Date.now()}`);
  }

  const cleanTeeth = Array.isArray(record.treatmentTeeth)
    ? sanitizeTeeth(record.treatmentTeeth)
    : undefined;
  const cleanToothTreatments = Array.isArray(record.toothTreatments)
    ? sanitizeToothTreatments(record.toothTreatments)
    : undefined;
  const status: SpecialtyFileStatus =
    record.status === 'متابعة' || record.status === 'مكتمل' ? record.status : 'نشط';

  const restorePayload: Record<string, unknown> = {
    id: targetFileId,
    ownerId: safeOwnerId,
    patientKey: clip(record.patientKey, 140),
    patientName: clip(record.patientName, 120),
    patientPhone: clip(record.patientPhone, 30),
    specialty: clip(record.specialty, 100),
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.fileCode?.trim()) restorePayload.fileCode = clip(record.fileCode.trim(), 40);
  if (record.attendingDoctor?.trim()) {
    restorePayload.attendingDoctor = clip(record.attendingDoctor.trim(), 140);
  }
  if (record.chiefComplaint?.trim()) {
    restorePayload.chiefComplaint = clip(record.chiefComplaint.trim(), 500);
  }
  if (record.diagnosis?.trim()) restorePayload.diagnosis = clip(record.diagnosis.trim(), 600);
  if (record.treatmentPlan?.trim()) {
    restorePayload.treatmentPlan = clip(record.treatmentPlan.trim(), 1000);
  }
  if (record.prescriptions?.trim()) {
    restorePayload.prescriptions = clip(record.prescriptions.trim(), 800);
  }
  if (record.specialtyMetrics?.trim()) {
    restorePayload.specialtyMetrics = clip(record.specialtyMetrics.trim(), 600);
  }
  if (record.clinicalNotes?.trim()) {
    restorePayload.clinicalNotes = clip(record.clinicalNotes.trim(), 1000);
  }
  if (record.treatmentSite?.trim()) {
    restorePayload.treatmentSite = clip(record.treatmentSite.trim(), 120);
  }
  if (cleanTeeth && cleanTeeth.length > 0) restorePayload.treatmentTeeth = cleanTeeth;
  if (record.treatmentColor?.trim()) {
    restorePayload.treatmentColor = clip(record.treatmentColor.trim(), 20);
  }
  if (cleanToothTreatments && cleanToothTreatments.length > 0) {
    restorePayload.toothTreatments = cleanToothTreatments;
  }
  if (record.lastVisitDate?.trim()) {
    restorePayload.lastVisitDate = clip(record.lastVisitDate.trim(), 20);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'patientSpecialtyFiles', targetFileId), restorePayload);
  batch.delete(doc(db, 'archivedPatientFiles', safeArchiveId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patientSpecialtyFiles/${targetFileId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: targetFileId,
    ownerId: safeOwnerId,
    patientKey: record.patientKey,
    patientName: record.patientName,
    patientPhone: record.patientPhone,
    specialty: record.specialty,
    fileCode: record.fileCode,
    attendingDoctor: record.attendingDoctor,
    chiefComplaint: record.chiefComplaint,
    diagnosis: record.diagnosis,
    treatmentPlan: record.treatmentPlan,
    prescriptions: record.prescriptions,
    specialtyMetrics: record.specialtyMetrics,
    clinicalNotes: record.clinicalNotes,
    treatmentSite: record.treatmentSite,
    treatmentTeeth: cleanTeeth,
    treatmentColor: record.treatmentColor,
    toothTreatments: cleanToothTreatments,
    lastVisitDate: record.lastVisitDate,
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteFirestoreArchivedPatientFile(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'archivedPatientFiles', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `archivedPatientFiles/${safeId}`);
  }
}

export const XRAY_ASSET_PREFIX = 'firestore-xray:';
const xrayAssetCache = new Map<string, string>();
const xrayAssetInFlight = new Map<string, Promise<string | null>>();

export function primeXrayAssetCache(xrayId: string, dataUrl: string): void {
  const safeId = sanitizeId(xrayId);
  if (safeId && dataUrl) {
    xrayAssetCache.set(safeId, dataUrl);
  }
}

export function getCachedXrayAssetDataUrl(xrayId: string): string | undefined {
  const safeId = sanitizeId(xrayId);
  return xrayAssetCache.get(safeId);
}

export async function saveFirestoreXrayAsset(payload: {
  id: string;
  ownerId: string;
  bookingId: string;
  title: string;
  dataUrl: string;
}): Promise<string> {
  const safeId = sanitizeId(payload.id);
  const safeOwnerId = sanitizeId(payload.ownerId);
  const safeBookingId = sanitizeId(payload.bookingId);
  const safeTitle = clip(payload.title, 120, 'صورة أشعة');
  const cleanDataUrl = payload.dataUrl.trim();
  if (!safeId || !safeOwnerId || !safeBookingId) {
    throw new Error('تعذر حفظ صورة الأشعة بسبب نقص بيانات الزيارة.');
  }
  if (cleanDataUrl.length < 30 || cleanDataUrl.length > 750000) {
    throw new Error('حجم صورة الأشعة بعد الضغط يتجاوز الحد المسموح به للحفظ الدائم.');
  }
  try {
    await setDoc(doc(db, 'xrayAssets', safeId), {
      id: safeId,
      ownerId: safeOwnerId,
      bookingId: safeBookingId,
      title: safeTitle,
      dataUrl: cleanDataUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    xrayAssetCache.set(safeId, cleanDataUrl);
    return `${XRAY_ASSET_PREFIX}${safeId}`;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `xrayAssets/${safeId}`);
  }
}

export async function getFirestoreXrayAssetDataUrl(xrayId: string): Promise<string | null> {
  const safeId = sanitizeId(xrayId);
  if (!safeId) return null;
  const cached = xrayAssetCache.get(safeId);
  if (cached) return cached;

  const existingPromise = xrayAssetInFlight.get(safeId);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'xrayAssets', safeId));
      if (!snap.exists()) return null;
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        xrayAssetCache.set(safeId, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      xrayAssetInFlight.delete(safeId);
    }
  })();

  xrayAssetInFlight.set(safeId, promise);
  return promise;
}

export async function deleteFirestoreXrayAsset(xrayId: string): Promise<void> {
  const safeId = sanitizeId(xrayId);
  if (!safeId) return;
  xrayAssetCache.delete(safeId);
  try {
    await deleteDoc(doc(db, 'xrayAssets', safeId));
  } catch {
    // Ignore cleanup errors if the asset was already removed
  }
}

export const MERGER_OFFERS_PAGE_SIZE = 100;

const VALID_MERGER_TYPES: MergerType[] = [
  'اندماج مع عيادات تخصصية',
  'انضمام لشبكة بولي كلينيك',
  'شراكة تشغيل وإدارة',
];

function mapDocToMergerOffer(d: QueryDocumentSnapshot<DocumentData>): MergerOffer {
  const data = d.data();
  const rawType = String(data.mergerType || '');
  const mergerType: MergerType = VALID_MERGER_TYPES.includes(rawType as MergerType)
    ? (rawType as MergerType)
    : 'اندماج مع عيادات تخصصية';
  const scope: MergerVisibilityScope =
    data.scope === 'same-governorate' ? 'same-governorate' : 'all-governorates';
  const status: MergerOfferStatus = data.status === 'مغلق' ? 'مغلق' : 'نشط';

  return {
    id: String(data.id || d.id),
    ownerId: String(data.ownerId || ''),
    doctorName: String(data.doctorName || 'طبيب'),
    clinicName: String(data.clinicName || 'عيادة طبية'),
    specialty: typeof data.specialty === 'string' && data.specialty.trim() ? data.specialty : undefined,
    mergerType,
    city: String(data.city || 'القاهرة'),
    area: typeof data.area === 'string' && data.area.trim() ? data.area : undefined,
    scope,
    chairsCount:
      typeof data.chairsCount === 'number' && Number.isFinite(data.chairsCount)
        ? Math.max(1, Math.min(50, Math.round(data.chairsCount)))
        : undefined,
    notes: typeof data.notes === 'string' && data.notes.trim() ? data.notes : undefined,
    contactPhone:
      typeof data.contactPhone === 'string' && data.contactPhone.trim()
        ? data.contactPhone
        : undefined,
    status,
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: toIsoTimestamp(data.updatedAt),
  };
}

export function subscribeActiveMergerOffers(
  onUpdate: (offers: MergerOffer[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'mergerOffers'),
    where('status', '==', 'نشط'),
    limit(MERGER_OFFERS_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const offers = snap.docs
        .map(mapDocToMergerOffer)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(offers);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'mergerOffers');
    }
  );
}

export function subscribeMyMergerOffers(
  ownerUid: string,
  onUpdate: (offers: MergerOffer[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(ownerUid);
  const q = query(
    collection(db, 'mergerOffers'),
    where('ownerId', '==', safeUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const offers = snap.docs
        .map(mapDocToMergerOffer)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(offers);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'mergerOffers');
    }
  );
}

export async function createFirestoreMergerOffer(
  uid: string,
  payload: {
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
  }
): Promise<string> {
  const randomPart = Math.random().toString(36).slice(2, 7);
  const id = sanitizeId(`mrg-${Date.now()}-${randomPart}`);
  const safeUid = sanitizeId(uid);

  const docPayload: Record<string, unknown> = {
    id,
    ownerId: safeUid,
    doctorName: clip(payload.doctorName, 120, 'طبيب العيادة'),
    clinicName: clip(payload.clinicName, 140, 'عيادة طبية'),
    mergerType: VALID_MERGER_TYPES.includes(payload.mergerType)
      ? payload.mergerType
      : 'اندماج مع عيادات تخصصية',
    city: clip(payload.city, 80, 'القاهرة'),
    scope: payload.scope === 'same-governorate' ? 'same-governorate' : 'all-governorates',
    status: 'نشط',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.specialty?.trim()) docPayload.specialty = clip(payload.specialty, 100);
  if (payload.area?.trim()) docPayload.area = clip(payload.area, 80);
  if (
    typeof payload.chairsCount === 'number' &&
    Number.isFinite(payload.chairsCount) &&
    payload.chairsCount >= 1
  ) {
    docPayload.chairsCount = Math.min(50, Math.round(payload.chairsCount));
  }
  if (payload.notes?.trim()) docPayload.notes = clip(payload.notes, 1000);
  if (payload.contactPhone?.trim()) docPayload.contactPhone = clip(payload.contactPhone, 30);

  try {
    await setDoc(doc(db, 'mergerOffers', id), docPayload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `mergerOffers/${id}`);
  }
}

export async function updateFirestoreMergerOfferStatus(
  offerId: string,
  status: MergerOfferStatus
): Promise<void> {
  const safeId = sanitizeId(offerId);
  try {
    await updateDoc(doc(db, 'mergerOffers', safeId), {
      status: status === 'مغلق' ? 'مغلق' : 'نشط',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `mergerOffers/${safeId}`);
  }
}

export async function deleteFirestoreMergerOffer(offerId: string): Promise<void> {
  const safeId = sanitizeId(offerId);
  try {
    await deleteDoc(doc(db, 'mergerOffers', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `mergerOffers/${safeId}`);
  }
}
