import type {
  AuthUser,
  ClinicMemberCustomPermissions,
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

export interface ClinicCustomPermissionField {
  key: keyof ClinicMemberCustomPermissions;
  label: string;
  description: string;
}

export const CLINIC_CUSTOM_PERMISSION_FIELDS: ClinicCustomPermissionField[] = [
  {
    key: 'canEditClinicalRecords',
    label: 'تعديل السجلات الطبية ومخطط الأسنان',
    description: 'تعديل ملفات التخصصات، التشخيصات، مخطط الأسنان، الروشتات، ورفع الأشعة.',
  },
  {
    key: 'canEditPayments',
    label: 'تعديل المدفوعات وأسعار الزيارات',
    description: 'تسجيل وتعديل مبالغ الكشف والمدفوعات وبيانات المريض الأساسية.',
  },
  {
    key: 'canDeleteBookings',
    label: 'حذف الحجوزات',
    description: 'إمكانية حذف حجوزات المرضى نهائياً من جدول المواعيد.',
  },
  {
    key: 'canDeletePatientRecords',
    label: 'حذف ملفات المرضى والتخصصات',
    description: 'إمكانية حذف ملفات المرضى أو ملفات التخصصات المسجلة.',
  },
  {
    key: 'canManageSuppliesAndOrders',
    label: 'طلبات الخامات والمعامل والصيانة',
    description: 'فتح أقسام الخامات والمعامل والصيانة وإنشاء ومتابعة الطلبات.',
  },
  {
    key: 'canViewFinancialStats',
    label: 'عرض الإحصائيات المالية',
    description: 'الاطلاع على تقارير الإيرادات والمصروفات والأداء المالي للعيادة.',
  },
  {
    key: 'canManageExpenses',
    label: 'إدارة المصروفات اليومية',
    description: 'إضافة وتعديل وحذف بنود المصروفات التشغيلية للعيادة.',
  },
  {
    key: 'canAccessDevelopment',
    label: 'قسم التطوير والدمج',
    description: 'الوصول إلى قسم فرص التطوير والتوسّع الخاص بالعيادة.',
  },
];

export const CLINIC_CUSTOM_PERMISSION_KEYS: Array<keyof ClinicMemberCustomPermissions> =
  CLINIC_CUSTOM_PERMISSION_FIELDS.map((field) => field.key);

export function getDefaultCustomPermissionsForRole(
  role: ClinicStaffRole
): ClinicMemberCustomPermissions {
  const isManager = role === 'manager';
  const isDoctor = role === 'doctor';
  const isNursing = role === 'nursing';
  const isReception = role === 'reception';
  return {
    canViewFinancialStats: isManager,
    canManageExpenses: isManager,
    canDeleteBookings: isManager || isDoctor || isReception,
    canEditPayments: isManager || isDoctor || isReception,
    canEditClinicalRecords: isManager || isDoctor,
    canDeletePatientRecords: isManager,
    canManageSuppliesAndOrders: isManager || isDoctor || isNursing,
    canAccessDevelopment: isManager,
  };
}

export function normalizeClinicCustomPermissions(
  value: unknown
): Partial<ClinicMemberCustomPermissions> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const cleaned: Partial<ClinicMemberCustomPermissions> = {};
  let hasAny = false;
  for (const key of CLINIC_CUSTOM_PERMISSION_KEYS) {
    if (typeof raw[key] === 'boolean') {
      cleaned[key] = raw[key] as boolean;
      hasAny = true;
    }
  }
  return hasAny ? cleaned : undefined;
}

export function buildCustomPermissionOverrides(
  role: InvitedClinicStaffRole,
  effective: ClinicMemberCustomPermissions
): Partial<ClinicMemberCustomPermissions> | undefined {
  const defaults = getDefaultCustomPermissionsForRole(role);
  const diff: Partial<ClinicMemberCustomPermissions> = {};
  let count = 0;
  for (const key of CLINIC_CUSTOM_PERMISSION_KEYS) {
    if (effective[key] !== defaults[key]) {
      diff[key] = effective[key];
      count += 1;
    }
  }
  return count > 0 ? diff : undefined;
}

export function resolveMemberEffectivePermissions(
  role: ClinicStaffRole,
  custom?: Partial<ClinicMemberCustomPermissions>
): ClinicMemberCustomPermissions {
  const defaults = getDefaultCustomPermissionsForRole(role);
  if (!custom) return defaults;
  return {
    canViewFinancialStats:
      typeof custom.canViewFinancialStats === 'boolean'
        ? custom.canViewFinancialStats
        : defaults.canViewFinancialStats,
    canManageExpenses:
      typeof custom.canManageExpenses === 'boolean'
        ? custom.canManageExpenses
        : defaults.canManageExpenses,
    canDeleteBookings:
      typeof custom.canDeleteBookings === 'boolean'
        ? custom.canDeleteBookings
        : defaults.canDeleteBookings,
    canEditPayments:
      typeof custom.canEditPayments === 'boolean'
        ? custom.canEditPayments
        : defaults.canEditPayments,
    canEditClinicalRecords:
      typeof custom.canEditClinicalRecords === 'boolean'
        ? custom.canEditClinicalRecords
        : defaults.canEditClinicalRecords,
    canDeletePatientRecords:
      typeof custom.canDeletePatientRecords === 'boolean'
        ? custom.canDeletePatientRecords
        : defaults.canDeletePatientRecords,
    canManageSuppliesAndOrders:
      typeof custom.canManageSuppliesAndOrders === 'boolean'
        ? custom.canManageSuppliesAndOrders
        : defaults.canManageSuppliesAndOrders,
    canAccessDevelopment:
      typeof custom.canAccessDevelopment === 'boolean'
        ? custom.canAccessDevelopment
        : defaults.canAccessDevelopment,
  };
}

export function countCustomPermissionOverrides(
  role: InvitedClinicStaffRole,
  custom?: Partial<ClinicMemberCustomPermissions>
): number {
  if (!custom) return 0;
  const defaults = getDefaultCustomPermissionsForRole(role);
  return CLINIC_CUSTOM_PERMISSION_KEYS.reduce(
    (sum, key) =>
      sum + (typeof custom[key] === 'boolean' && custom[key] !== defaults[key] ? 1 : 0),
    0
  );
}

export function getClinicPermissions(user: AuthUser | null): ClinicPermissions {
  const staffRole = resolveEffectiveClinicRole(user);
  const isManager = staffRole === 'manager';
  const isDoctor = staffRole === 'doctor';
  const effective = isManager
    ? getDefaultCustomPermissionsForRole('manager')
    : resolveMemberEffectivePermissions(staffRole, user?.clinicCustomPermissions);

  const canViewFinancialStats =
    effective.canViewFinancialStats || effective.canManageExpenses;
  const allowedSections: NavSection[] = ['bookings', 'patients'];
  if (canViewFinancialStats) {
    allowedSections.push('stats');
  }
  if (effective.canManageSuppliesAndOrders) {
    allowedSections.push('suppliers', 'maintenance', 'labs', 'requests');
  }
  if (effective.canAccessDevelopment) {
    allowedSections.push('development');
  }

  return {
    staffRole,
    roleLabel: CLINIC_STAFF_ROLE_LABELS[staffRole],
    shortLabel: CLINIC_STAFF_ROLE_SHORT_LABELS[staffRole],
    description: CLINIC_STAFF_ROLE_DESCRIPTIONS[staffRole],
    isManager,
    allowedSections,
    canManageTeam: isManager,
    canEditClinicSettings: isManager,
    canViewFinancialStats,
    canManageExpenses: effective.canManageExpenses,
    canManageBookings: true,
    canDeleteBookings: effective.canDeleteBookings,
    canEditPayments: effective.canEditPayments,
    canViewPatients: true,
    canEditClinicalRecords: effective.canEditClinicalRecords,
    canDeletePatientRecords: effective.canDeletePatientRecords,
    canManageSuppliesAndOrders: effective.canManageSuppliesAndOrders,
    canAccessDevelopment: effective.canAccessDevelopment,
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
