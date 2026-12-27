import type {
  AuthUser,
  ClinicStaffApprovalStatus,
  ClinicStaffRole,
  InvitedClinicStaffRole,
  NavSection,
} from '../types/dental.ts';

export const CLINIC_STAFF_ROLES: ClinicStaffRole[] = [
  'manager',
  'doctor',
  'nursing',
  'reception',
];

export const INVITED_CLINIC_STAFF_ROLES: InvitedClinicStaffRole[] = [
  'doctor',
  'nursing',
  'reception',
];

export const CLINIC_STAFF_ROLE_LABELS: Record<ClinicStaffRole, string> = {
  manager: 'مدير العيادة',
  doctor: 'طبيب بالعيادة',
  nursing: 'تمريض',
  reception: 'ريسبشن',
};

export const CLINIC_STAFF_ROLE_SHORT_LABELS: Record<ClinicStaffRole, string> = {
  manager: 'مدير',
  doctor: 'طبيب',
  nursing: 'تمريض',
  reception: 'ريسبشن',
};

export const CLINIC_STAFF_ROLE_DESCRIPTIONS: Record<ClinicStaffRole, string> = {
  manager:
    'صلاحية كاملة لإدارة العيادة والحجوزات وملفات المرضى والإحصائيات والمصروفات وطلبات الخامات والمعامل والصيانة وإدارة فريق العمل والصلاحيات والتطوير.',
  doctor:
    'إدارة الحجوزات وملفات المرضى والخطط العلاجية والروشتات والأشعة، وطلب الخامات والمعامل والصيانة. بدون الوصول للإحصائيات المالية أو المصروفات أو إدارة الفريق أو التطوير.',
  nursing:
    'متابعة وتحديث حالات الحجوزات، الاطلاع على ملفات المرضى، وإدارة طلبات الخامات والمعامل والصيانة للعيادة. بدون حذف الحجوزات أو تعديل التشخيصات/الروشتات/المدفوعات أو الإحصائيات المالية.',
  reception:
    'إدارة مكتب الاستقبال بالكامل: إضافة وتأكيد وتعديل وإلغاء وحذف الحجوزات، التواصل عبر واتساب، وتسجيل بيانات المرضى والمدفوعات الأساسية. بدون تعديل التشخيص الطبي أو الروشتات أو طلبات الخامات أو الإحصائيات.',
};

export const CLINIC_STAFF_SECTIONS: Record<ClinicStaffRole, NavSection[]> = {
  manager: [
    'bookings',
    'patients',
    'stats',
    'suppliers',
    'maintenance',
    'labs',
    'requests',
    'development',
  ],
  doctor: ['bookings', 'patients', 'suppliers', 'maintenance', 'labs', 'requests'],
  nursing: ['bookings', 'patients', 'suppliers', 'maintenance', 'labs', 'requests'],
  reception: ['bookings', 'patients'],
};

export interface ClinicPermissions {
  staffRole: ClinicStaffRole;
  roleLabel: string;
  shortLabel: string;
  description: string;
  isManager: boolean;
  allowedSections: NavSection[];
  canManageTeam: boolean;
  canEditClinicSettings: boolean;
  canViewFinancialStats: boolean;
  canManageExpenses: boolean;
  canManageBookings: boolean;
  canDeleteBookings: boolean;
  canEditPayments: boolean;
  canViewPatients: boolean;
  canEditClinicalRecords: boolean;
  canDeletePatientRecords: boolean;
  canManageSuppliesAndOrders: boolean;
  canAccessDevelopment: boolean;
  canManageMergerOffers: boolean;
  canPublishToPublicDirectory: boolean;
}

export const CLINIC_STAFF_APPROVAL_LABELS: Record<ClinicStaffApprovalStatus, string> = {
  pending: 'بانتظار موافقة المدير',
  approved: 'معتمد ومفعّل',
  suspended: 'موقوف مؤقتاً',
};

export function normalizeClinicStaffApprovalStatus(
  value: unknown
): ClinicStaffApprovalStatus {
  if (value === 'pending' || value === 'suspended' || value === 'approved') {
    return value;
  }
  return 'approved';
}

export function normalizeInvitedClinicStaffRole(
  value: unknown
): InvitedClinicStaffRole {
  if (value === 'nursing' || value === 'reception' || value === 'doctor') {
    return value;
  }
  return 'doctor';
}

export function normalizeClinicStaffRole(value: unknown): ClinicStaffRole | undefined {
  if (
    value === 'manager' ||
    value === 'doctor' ||
    value === 'nursing' ||
    value === 'reception'
  ) {
    return value;
  }
  return undefined;
}

export function resolveEffectiveClinicRole(user: AuthUser | null): ClinicStaffRole {
  if (!user) return 'manager';
  if (user.role === 'admin') return 'manager';
  if (user.invitedClinicOwnerId) {
    return normalizeInvitedClinicStaffRole(user.clinicRole);
  }
  return 'manager';
}

export function getClinicPermissions(user: AuthUser | null): ClinicPermissions {
  const staffRole = resolveEffectiveClinicRole(user);
  const isManager = staffRole === 'manager';
  const isDoctor = staffRole === 'doctor';
  const isNursing = staffRole === 'nursing';
  const isReception = staffRole === 'reception';

  return {
    staffRole,
    roleLabel: CLINIC_STAFF_ROLE_LABELS[staffRole],
    shortLabel: CLINIC_STAFF_ROLE_SHORT_LABELS[staffRole],
    description: CLINIC_STAFF_ROLE_DESCRIPTIONS[staffRole],
    isManager,
    allowedSections: CLINIC_STAFF_SECTIONS[staffRole],
    canManageTeam: isManager,
    canEditClinicSettings: isManager,
    canViewFinancialStats: isManager,
    canManageExpenses: isManager,
    canManageBookings: true,
    canDeleteBookings: isManager || isDoctor || isReception,
    canEditPayments: isManager || isDoctor || isReception,
    canViewPatients: true,
    canEditClinicalRecords: isManager || isDoctor,
    canDeletePatientRecords: isManager,
    canManageSuppliesAndOrders: isManager || isDoctor || isNursing,
    canAccessDevelopment: isManager,
    canManageMergerOffers: isManager,
    canPublishToPublicDirectory: isManager || isDoctor,
  };
}

export interface ClinicRoleMatrixRow {
  role: ClinicStaffRole;
  label: string;
  bookings: string;
  patients: string;
  suppliesLabs: string;
  financialsAndAdmin: string;
}

export const CLINIC_ROLE_MATRIX: ClinicRoleMatrixRow[] = [
  {
    role: 'manager',
    label: 'مدير العيادة',
    bookings: 'تحكم كامل + حذف',
    patients: 'ملفات كاملة + تشخيص + حذف',
    suppliesLabs: 'خامات ومعامل وصيانة كاملة',
    financialsAndAdmin: 'إحصائيات، مصروفات، فريق، تطوير',
  },
  {
    role: 'doctor',
    label: 'طبيب بالعيادة',
    bookings: 'إدارة كاملة + حذف',
    patients: 'ملفات وتشخيص وروشتات وأشعة',
    suppliesLabs: 'طلب ومتابعة الخامات والمعامل',
    financialsAndAdmin: 'بدون مصروفات أو إدارة فريق أو تطوير',
  },
  {
    role: 'nursing',
    label: 'تمريض',
    bookings: 'متابعة وتعديل حالة (بدون حذف)',
    patients: 'عرض الملفات فقط (بدون تعديل طبي/دفع)',
    suppliesLabs: 'طلب ومتابعة الخامات والمعامل',
    financialsAndAdmin: 'بدون إحصائيات أو مصروفات أو إدارة فريق',
  },
  {
    role: 'reception',
    label: 'ريسبشن',
    bookings: 'إضافة وتعديل وتأكيد وحذف + واتساب',
    patients: 'بيانات المريض الأساسية والمدفوعات',
    suppliesLabs: 'غير متاح',
    financialsAndAdmin: 'بدون إحصائيات أو مصروفات أو إدارة فريق',
  },
];
