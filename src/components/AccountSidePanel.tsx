import { useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  FlaskConical,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Package,
  Pencil,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { COMPANY_TARGET_SPECIALTIES, MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import type {
  AuthUser,
  AvailableClinicOption,
  ClinicMembershipSummary,
  ClinicType,
  NavSection,
  UserRole,
} from '../types/dental.ts';
import {
  CLINIC_STAFF_APPROVAL_LABELS,
  CLINIC_STAFF_ROLE_LABELS,
  getClinicPermissions,
} from '../utils/clinicPermissions.ts';
import type { RequestsTab } from './RequestsTracker.tsx';

export type AuthPortalMode = 'login' | 'register';

const CUSTOM_SPECIALTY_VALUE = '__custom__';

function isKnownMedicalSpecialty(value?: string): boolean {
  return Boolean(value && (MEDICAL_SPECIALTIES as readonly string[]).includes(value));
}

function isKnownCompanyTargetSpecialty(value?: string): boolean {
  return Boolean(value && (COMPANY_TARGET_SPECIALTIES as readonly string[]).includes(value));
}

export interface GoogleSignInOptions {
  role: UserRole;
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

export interface EmailRegisterOptions {
  role: UserRole;
  fullName: string;
  clinicType?: ClinicType;
  specialty?: string;
  targetSpecialty?: string;
  companyType?: 'maintenance' | 'lab';
  entityName: string;
  phone: string;
  email: string;
  password: string;
  isClinicStaffSignup?: boolean;
  requestedStaffRole?: 'nursing' | 'reception';
  requestedClinicOwnerId?: string;
  requestedClinicName?: string;
}

interface AccountSidePanelProps {
  isOpen: boolean;
  initialRole: UserRole;
  currentUser: AuthUser | null;
  authNotice?: string;
  onClose: () => void;
  onLogout: () => Promise<void>;
  onGoogleSignIn: (options: GoogleSignInOptions) => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (options: EmailRegisterOptions) => Promise<void>;
  onUpdateProfile?: (updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicType?: ClinicType;
    specialty?: string;
    targetSpecialty?: string;
    companyType?: 'maintenance' | 'lab';
  }) => Promise<void>;
  isCloudSynced?: boolean;
  clinicDoctorsCount?: number;
  pendingStaffRequestsCount?: number;
  availableClinics?: AvailableClinicOption[];
  ownClinicApproved?: boolean;
  ownClinicName?: string;
  clinicMemberships?: ClinicMembershipSummary[];
  switchingClinicOwnerId?: string | null;
  onSwitchClinic?: (
    target: { type: 'own' } | { type: 'invited'; membership: ClinicMembershipSummary }
  ) => Promise<void>;
  onOpenClinicProfile?: () => void;
  onNavigateWorkspace: (section: NavSection, reqTab?: RequestsTab) => void;
}

type RegistrationAccountKind =
  | 'doctor'
  | 'supplier'
  | 'lab'
  | 'maintenance'
  | 'nursing'
  | 'reception';

const ROLE_OPTIONS: Array<{
  id: RegistrationAccountKind;
  label: string;
  badge?: string;
  nameLabel: string;
  namePlaceholder: string;
  entityLabel: string;
  entityPlaceholder: string;
  icon: typeof Stethoscope;
}> = [
  {
    id: 'doctor',
    label: 'مدير عيادة',
    badge: 'موافقة الأدمن',
    nameLabel: 'اسم مدير العيادة / الطبيب',
    namePlaceholder: 'أدخل اسم الطبيب الكامل',
    entityLabel: 'اسم العيادة / المركز',
    entityPlaceholder: 'أدخل اسم العيادة أو المركز',
    icon: Stethoscope,
  },
  {
    id: 'supplier',
    label: 'شركة خامات',
    badge: 'موافقة الأدمن',
    nameLabel: 'اسم المسؤول الكامل',
    namePlaceholder: 'أدخل اسم المسؤول الكامل',
    entityLabel: 'اسم شركة الخامات',
    entityPlaceholder: 'أدخل اسم شركة الخامات',
    icon: Package,
  },
  {
    id: 'lab',
    label: 'معمل فني',
    badge: 'موافقة الأدمن',
    nameLabel: 'اسم المسؤول الكامل',
    namePlaceholder: 'أدخل اسم المسؤول الكامل',
    entityLabel: 'اسم المعمل الفني',
    entityPlaceholder: 'أدخل اسم المعمل الفني',
    icon: FlaskConical,
  },
  {
    id: 'maintenance',
    label: 'شركة صيانة',
    badge: 'موافقة الأدمن',
    nameLabel: 'اسم المسؤول الكامل',
    namePlaceholder: 'أدخل اسم المسؤول الكامل',
    entityLabel: 'اسم شركة الصيانة',
    entityPlaceholder: 'أدخل اسم شركة الصيانة',
    icon: Wrench,
  },
  {
    id: 'nursing',
    label: 'تمريض',
    badge: 'موافقة العيادة فقط',
    nameLabel: 'الاسم الكامل للتمريض',
    namePlaceholder: 'أدخل الاسم الكامل',
    entityLabel: 'العيادة المطلوب الانضمام إليها',
    entityPlaceholder: 'اختر العيادة',
    icon: Users,
  },
  {
    id: 'reception',
    label: 'ريسبشن',
    badge: 'موافقة العيادة فقط',
    nameLabel: 'الاسم الكامل لموظف الاستقبال',
    namePlaceholder: 'أدخل الاسم الكامل',
    entityLabel: 'العيادة المطلوب الانضمام إليها',
    entityPlaceholder: 'اختر العيادة',
    icon: UserCheck,
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  doctor: 'طبيب',
  supplier: 'شركة خامات',
  lab: 'معمل فني',
  maintenance: 'شركة صيانة',
  company: 'شركة صيانة / معمل',
  admin: 'أدمن المنصة',
};

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#ffffff"
        d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.24-.93 2.29-1.98 2.99v2.48h3.2c1.87-1.72 2.95-4.26 2.95-7.25 0-.41-.04-.81-.11-1.2z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.9"
        d="M12.18 22c2.68 0 4.93-.89 6.57-2.41l-3.2-2.48c-.89.6-2.02.95-3.37.95-2.59 0-4.79-1.75-5.57-4.1H3.3v2.56C4.93 19.77 8.29 22 12.18 22z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.8"
        d="M6.61 13.96a5.96 5.96 0 0 1 0-3.92V7.48H3.3a9.98 9.98 0 0 0 0 9.04l3.31-2.56z"
      />
      <path
        fill="#ffffff"
        fillOpacity="0.95"
        d="M12.18 5.94c1.46 0 2.77.5 3.8 1.49l2.85-2.85C17.1 2.97 14.86 2 12.18 2 8.29 2 4.93 4.23 3.3 7.48l3.31 2.56c.78-2.35 2.98-4.1 5.57-4.1z"
      />
    </svg>
  );
}

export function AccountSidePanel({
  isOpen,
  initialRole,
  currentUser,
  authNotice = '',
  onClose,
  onLogout,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onUpdateProfile,
  isCloudSynced = false,
  clinicDoctorsCount = 0,
  pendingStaffRequestsCount = 0,
  availableClinics = [],
  ownClinicApproved = false,
  ownClinicName,
  clinicMemberships = [],
  switchingClinicOwnerId = null,
  onSwitchClinic,
  onOpenClinicProfile,
  onNavigateWorkspace,
}: AccountSidePanelProps) {
  const [authMode, setAuthMode] = useState<AuthPortalMode>('login');
  const [selectedRole, setSelectedRole] = useState<RegistrationAccountKind>(
    initialRole === 'admin' || initialRole === 'company' ? 'doctor' : initialRole
  );
  const [regClinicType, setRegClinicType] = useState<ClinicType>('single');
  const [selectedClinicOwnerId, setSelectedClinicOwnerId] = useState('');
  const [regSpecialtyChoice, setRegSpecialtyChoice] = useState<string>(MEDICAL_SPECIALTIES[0]);
  const [regCustomSpecialty, setRegCustomSpecialty] = useState('');
  const [regTargetSpecialtyChoice, setRegTargetSpecialtyChoice] = useState<string>(
    COMPANY_TARGET_SPECIALTIES[0]
  );
  const [regCustomTargetSpecialty, setRegCustomTargetSpecialty] = useState('');
  const [fullName, setFullName] = useState('');
  const [entityName, setEntityName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Logged-in account management state
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEntityName, setEditEntityName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editClinicType, setEditClinicType] = useState<ClinicType>('single');
  const [editSpecialtyChoice, setEditSpecialtyChoice] = useState<string>(MEDICAL_SPECIALTIES[0]);
  const [editCustomSpecialty, setEditCustomSpecialty] = useState('');
  const [editTargetSpecialtyChoice, setEditTargetSpecialtyChoice] = useState<string>(
    COMPANY_TARGET_SPECIALTIES[0]
  );
  const [editCustomTargetSpecialty, setEditCustomTargetSpecialty] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelectedRole(
        initialRole === 'admin' || initialRole === 'company' ? 'doctor' : initialRole
      );
      setError('');
      setProfileError('');
      setProfileSuccess('');
      if (currentUser) {
        setEditFullName(currentUser.fullName);
        setEditEntityName(currentUser.entityName);
        setEditPhone(currentUser.phone || '');
        setEditClinicType(currentUser.clinicType || 'single');
        if (!currentUser.specialty) {
          setEditSpecialtyChoice(MEDICAL_SPECIALTIES[0]);
          setEditCustomSpecialty('');
        } else if (isKnownMedicalSpecialty(currentUser.specialty)) {
          setEditSpecialtyChoice(currentUser.specialty);
          setEditCustomSpecialty('');
        } else {
          setEditSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
          setEditCustomSpecialty(currentUser.specialty);
        }
        if (!currentUser.targetSpecialty) {
          setEditTargetSpecialtyChoice(COMPANY_TARGET_SPECIALTIES[0]);
          setEditCustomTargetSpecialty('');
        } else if (isKnownCompanyTargetSpecialty(currentUser.targetSpecialty)) {
          setEditTargetSpecialtyChoice(currentUser.targetSpecialty);
          setEditCustomTargetSpecialty('');
        } else {
          setEditTargetSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
          setEditCustomTargetSpecialty(currentUser.targetSpecialty);
        }
        setEditProfileOpen(false);
      }
    }
  }, [isOpen, initialRole, currentUser]);

  if (!isOpen) return null;

  const activeRoleMeta =
    ROLE_OPTIONS.find((r) => r.id === selectedRole) || ROLE_OPTIONS[0];
  const resolvedRegSpecialty =
    regSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
      ? regCustomSpecialty.trim()
      : regSpecialtyChoice;
  const resolvedRegTargetSpecialty =
    regTargetSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
      ? regCustomTargetSpecialty.trim()
      : regTargetSpecialtyChoice;
  const resolvedEditSpecialty =
    editSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
      ? editCustomSpecialty.trim()
      : editSpecialtyChoice;
  const resolvedEditTargetSpecialty =
    editTargetSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
      ? editCustomTargetSpecialty.trim()
      : editTargetSpecialtyChoice;

  function switchMode(nextMode: AuthPortalMode) {
    setAuthMode(nextMode);
    setError('');
  }

  const isClinicStaffKind = selectedRole === 'nursing' || selectedRole === 'reception';
  const selectedTargetClinic = isClinicStaffKind
    ? availableClinics.find((c) => c.ownerId === selectedClinicOwnerId) || null
    : null;

  function validateRegistrationBasics(): string | null {
    if (!fullName.trim()) {
      return 'يُرجى إدخال الاسم الكامل أولاً.';
    }
    if (isClinicStaffKind) {
      if (!selectedTargetClinic) {
        return 'يُرجى اختيار العيادة المطلوب إرسال طلب الانضمام إليها.';
      }
      if (!phone.trim() || phone.trim().length < 7) {
        return 'يُرجى إدخال رقم هاتف صحيح للتواصل.';
      }
      return null;
    }
    if (!entityName.trim()) {
      return `يُرجى إدخال ${activeRoleMeta.entityLabel}.`;
    }
    if (selectedRole === 'doctor' && !resolvedRegSpecialty) {
      return 'يُرجى تحديد التخصص الطبي أو كتابته.';
    }
    if (selectedRole !== 'doctor' && !resolvedRegTargetSpecialty) {
      return 'يُرجى تحديد التخصص المستهدف للشركة أو كتابته.';
    }
    if (!phone.trim() || phone.trim().length < 7) {
      return 'يُرجى إدخال رقم هاتف صحيح للتواصل.';
    }
    return null;
  }

  async function handleGoogleLoginClick() {
    setError('');
    setSubmitting(true);
    try {
      await onGoogleSignIn({ role: 'doctor' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر حساب Google.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleRegisterClick() {
    setError('');
    const validationError = validateRegistrationBasics();
    if (validationError) {
      setError(validationError);
      return;
    }
    setSubmitting(true);
    try {
      if (isClinicStaffKind && selectedTargetClinic) {
        await onGoogleSignIn({
          role: 'doctor',
          fullName: fullName.trim(),
          entityName: selectedTargetClinic.clinicName,
          phone: phone.trim(),
          clinicType: 'polyclinic',
          specialty: selectedRole === 'nursing' ? 'تمريض' : 'ريسبشن واستقبال',
          isClinicStaffSignup: true,
          requestedStaffRole: selectedRole,
          requestedClinicOwnerId: selectedTargetClinic.ownerId,
          requestedClinicName: selectedTargetClinic.clinicName,
        });
      } else {
        const backendRole: UserRole = selectedRole === 'nursing' || selectedRole === 'reception' ? 'doctor' : selectedRole;
        await onGoogleSignIn({
          role: backendRole,
          fullName: fullName.trim(),
          entityName: entityName.trim(),
          phone: phone.trim(),
          ...(backendRole === 'doctor'
            ? {
                clinicType: regClinicType,
                specialty: resolvedRegSpecialty,
                isClinicStaffSignup: false,
              }
            : { targetSpecialty: resolvedRegTargetSpecialty }),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إتمام التسجيل عبر حساب Google.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmailLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('يُرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }
    setSubmitting(true);
    try {
      await onEmailSignIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول بالبريد الإلكتروني.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmailRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const validationError = validateRegistrationBasics();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!email.trim()) {
      setError('يُرجى إدخال البريد الإلكتروني.');
      return;
    }
    if (password.length < 6) {
      setError('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
      return;
    }
    setSubmitting(true);
    try {
      if (isClinicStaffKind && selectedTargetClinic) {
        await onEmailRegister({
          role: 'doctor',
          fullName: fullName.trim(),
          entityName: selectedTargetClinic.clinicName,
          phone: phone.trim(),
          email: email.trim(),
          password,
          clinicType: 'polyclinic',
          specialty: selectedRole === 'nursing' ? 'تمريض' : 'ريسبشن واستقبال',
          isClinicStaffSignup: true,
          requestedStaffRole: selectedRole,
          requestedClinicOwnerId: selectedTargetClinic.ownerId,
          requestedClinicName: selectedTargetClinic.clinicName,
        });
      } else {
        const backendRole: UserRole = selectedRole === 'nursing' || selectedRole === 'reception' ? 'doctor' : selectedRole;
        await onEmailRegister({
          role: backendRole,
          fullName: fullName.trim(),
          entityName: entityName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
          ...(backendRole === 'doctor'
            ? {
                clinicType: regClinicType,
                specialty: resolvedRegSpecialty,
                isClinicStaffSignup: false,
              }
            : { targetSpecialty: resolvedRegTargetSpecialty }),
        });
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب الجديد.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveAccountSettings(e: FormEvent) {
    e.preventDefault();
    if (!currentUser || !onUpdateProfile) return;
    if (!editFullName.trim()) {
      setProfileError('يُرجى إدخال الاسم الكامل.');
      return;
    }
    if (!editEntityName.trim()) {
      setProfileError('يُرجى إدخال اسم العيادة أو الشركة.');
      return;
    }
    if (currentUser.role === 'doctor' && !resolvedEditSpecialty) {
      setProfileError('يُرجى تحديد التخصص الطبي أو كتابته.');
      return;
    }
    if (
      currentUser.role !== 'doctor' &&
      currentUser.role !== 'admin' &&
      !resolvedEditTargetSpecialty
    ) {
      setProfileError('يُرجى تحديد التخصص المستهدف للشركة أو كتابته.');
      return;
    }
    setProfileError('');
    setProfileSuccess('');
    setProfileSaving(true);
    try {
      await onUpdateProfile({
        displayName: editFullName.trim(),
        entityName: editEntityName.trim(),
        phone: editPhone.trim(),
        ...(currentUser.role === 'doctor'
          ? { clinicType: editClinicType, specialty: resolvedEditSpecialty }
          : currentUser.role !== 'admin'
            ? { targetSpecialty: resolvedEditTargetSpecialty }
            : {}),
      });
      setProfileSuccess('تم حفظ تعديلات الحساب بنجاح.');
      setEditProfileOpen(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
    } finally {
      setProfileSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="side-auth-title"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <aside className="relative z-10 flex h-dvh max-h-dvh w-full max-w-[min(24rem,94vw)] flex-col border-r border-slate-200 bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            {currentUser ? (
              <UserCheck className="h-4 w-4 text-blue-700" />
            ) : authMode === 'register' ? (
              <UserPlus className="h-4 w-4 text-blue-700" />
            ) : (
              <LogIn className="h-4 w-4 text-blue-700" />
            )}
            <h2 id="side-auth-title" className="font-display text-base font-bold text-slate-900">
              {currentUser
                ? 'حسابي'
                : authMode === 'register'
                  ? 'تسجيل مستخدم جديد'
                  : 'تسجيل الدخول'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="إغلاق القائمة الجانبية"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {currentUser ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
                  <UserCheck className="h-4 w-4" />
                  <span>مسجل الدخول كـ {ROLE_LABELS[currentUser.role]}</span>
                </div>
                <p className="mt-2 text-base font-bold text-slate-900">{currentUser.fullName}</p>
                <p className="mt-0.5 text-xs font-medium text-slate-700">
                  {currentUser.entityName}
                </p>
                {currentUser.role === 'doctor' ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-200/70 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                      {currentUser.clinicType === 'polyclinic'
                        ? 'مجموعة عيادات (بولي كلينيك)'
                        : 'عيادة شخصية (طبيب واحد)'}
                    </span>
                    {currentUser.specialty && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-200/80 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                        تخصص: {currentUser.specialty}
                      </span>
                    )}
                  </div>
                ) : (
                  currentUser.role !== 'admin' &&
                  currentUser.targetSpecialty && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-200/80 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                        التخصص المستهدف: {currentUser.targetSpecialty}
                      </span>
                    </div>
                  )
                )}
                <p className="mt-1 font-mono text-xs text-slate-500">{currentUser.email}</p>
                {isCloudSynced && (
                  <p className="mt-2 text-[11px] font-semibold text-sky-700">
                    حساب موثّق ومتصل بقاعدة البيانات السحابية
                  </p>
                )}
              </div>

              {profileSuccess && (
                <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              {/* Multi-Clinic Switcher (Same Email Across Multiple Clinics) */}
              {currentUser.role === 'doctor' &&
                onSwitchClinic &&
                ((ownClinicApproved ? 1 : 0) + clinicMemberships.length >= 2) && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Building2 className="h-3.5 w-3.5 text-blue-700" />
                        <span>العيادات المرتبطة بنفس البريد</span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                        {(ownClinicApproved ? 1 : 0) + clinicMemberships.length}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {ownClinicApproved && (
                        <button
                          type="button"
                          disabled={
                            !currentUser.invitedClinicOwnerId ||
                            switchingClinicOwnerId !== null
                          }
                          onClick={() => void onSwitchClinic({ type: 'own' })}
                          className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-right transition-colors ${
                            !currentUser.invitedClinicOwnerId
                              ? 'bg-blue-50/60'
                              : 'hover:bg-slate-50'
                          } disabled:cursor-default`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {ownClinicName || currentUser.entityName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              عيادتك الخاصة · مدير العيادة
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-[11px] font-bold whitespace-nowrap ${
                              !currentUser.invitedClinicOwnerId
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {switchingClinicOwnerId === 'own'
                              ? 'جاري التبديل...'
                              : !currentUser.invitedClinicOwnerId
                                ? 'نشطة الآن'
                                : 'تبديل'}
                          </span>
                        </button>
                      )}
                      {clinicMemberships.map((m) => {
                        const isActive =
                          currentUser.invitedClinicOwnerId === m.clinicOwnerId;
                        const isApproved = m.approvalStatus === 'approved';
                        const isBusy = switchingClinicOwnerId === m.clinicOwnerId;
                        return (
                          <button
                            key={m.clinicOwnerId}
                            type="button"
                            disabled={
                              !isApproved || isActive || switchingClinicOwnerId !== null
                            }
                            onClick={() =>
                              void onSwitchClinic({ type: 'invited', membership: m })
                            }
                            className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-right transition-colors ${
                              isActive
                                ? 'bg-blue-50/60'
                                : isApproved
                                  ? 'hover:bg-slate-50'
                                  : 'opacity-75'
                            } disabled:cursor-default`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">
                                {m.clinicName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {CLINIC_STAFF_ROLE_LABELS[m.staffRole]} ·{' '}
                                {isApproved
                                  ? m.specialty
                                  : CLINIC_STAFF_APPROVAL_LABELS[m.approvalStatus]}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-[11px] font-bold whitespace-nowrap ${
                                !isApproved
                                  ? m.approvalStatus === 'pending'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                                  : isActive
                                    ? 'text-emerald-700'
                                    : 'text-blue-700'
                              }`}
                            >
                              {isBusy
                                ? 'جاري التبديل...'
                                : !isApproved
                                  ? m.approvalStatus === 'pending'
                                    ? 'معلق'
                                    : 'موقوف'
                                  : isActive
                                    ? 'نشطة الآن'
                                    : 'تبديل'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Clinic Profile Shortcut for Clinic Staff */}
              {currentUser.role === 'doctor' && onOpenClinicProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenClinicProfile();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-3 text-right transition-colors hover:bg-blue-50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-950">
                      {currentUser.invitedClinicOwnerId
                        ? 'ملف العيادة وصلاحياتك'
                        : 'ملف العيادة وفريق العمل والصلاحيات'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-blue-800/85 tabular-nums">
                      {currentUser.invitedClinicOwnerId
                        ? `صلاحيتك: ${
                            currentUser.clinicRole === 'nursing'
                              ? 'تمريض'
                              : currentUser.clinicRole === 'reception'
                                ? 'ريسبشن'
                                : 'طبيب بالعيادة'
                          }`
                        : pendingStaffRequestsCount > 0
                          ? `لديك ${pendingStaffRequestsCount} طلب انضمام (تمريض / ريسبشن) بانتظار موافقتك`
                          : clinicDoctorsCount > 0
                            ? `${clinicDoctorsCount + 1} أعضاء مسجلين · إدارة الصلاحيات بالبريد`
                            : 'إضافة أطباء وتمريض وريسبشن وتحديد الصلاحيات'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold whitespace-nowrap ${
                      !currentUser.invitedClinicOwnerId && pendingStaffRequestsCount > 0
                        ? 'text-amber-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {!currentUser.invitedClinicOwnerId && pendingStaffRequestsCount > 0
                      ? 'مراجعة'
                      : 'عرض'}
                  </span>
                </button>
              )}

              {/* Edit Clinic Type / Account Profile for Doctors, Suppliers, Labs & Maintenance */}
              {currentUser.role !== 'admin' && onUpdateProfile && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => {
                      setEditProfileOpen((prev) => !prev);
                      setProfileError('');
                      setProfileSuccess('');
                    }}
                    className="flex w-full items-center justify-between px-4 py-3 text-right text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2">
                      <Pencil className="h-3.5 w-3.5 text-blue-700" />
                      <span>
                        {currentUser.role === 'doctor'
                          ? 'تعديل ملف العيادة والبيانات'
                          : currentUser.role === 'lab'
                            ? 'تعديل بيانات المعمل'
                            : currentUser.role === 'maintenance'
                              ? 'تعديل بيانات شركة الصيانة'
                              : 'تعديل بيانات شركة الخامات'}
                      </span>
                    </span>
                    <span className="text-blue-700">{editProfileOpen ? 'إغلاق' : 'تعديل'}</span>
                  </button>

                  {editProfileOpen && (
                    <form
                      onSubmit={handleSaveAccountSettings}
                      className="space-y-3 border-t border-slate-200 bg-slate-50/55 p-4"
                    >
                      {profileError && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800">
                          {profileError}
                        </div>
                      )}

                      {currentUser.role === 'doctor' && (
                        <>
                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold text-slate-700">
                              نوع العيادة
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditClinicType('single')}
                                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                                  editClinicType === 'single'
                                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <Stethoscope className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                                <span>عيادة شخصية</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditClinicType('polyclinic')}
                                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                                  editClinicType === 'polyclinic'
                                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <Building2 className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                                <span>بولي كلينيك</span>
                              </button>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="side-edit-specialty"
                              className="mb-1 block text-[11px] font-semibold text-slate-700"
                            >
                              التخصص الطبي
                            </label>
                            <select
                              id="side-edit-specialty"
                              value={editSpecialtyChoice}
                              onChange={(e) => setEditSpecialtyChoice(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                            >
                              {MEDICAL_SPECIALTIES.map((spec) => (
                                <option key={spec} value={spec}>
                                  {spec}
                                </option>
                              ))}
                              <option value={CUSTOM_SPECIALTY_VALUE}>تخصص آخر (كتابة يدوية)...</option>
                            </select>
                            {editSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                              <input
                                type="text"
                                value={editCustomSpecialty}
                                onChange={(e) => setEditCustomSpecialty(e.target.value)}
                                maxLength={100}
                                placeholder="اكتب التخصص الطبي..."
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                              />
                            )}
                          </div>
                        </>
                      )}

                      {currentUser.role !== 'doctor' && (
                        <div>
                          <label
                            htmlFor="side-edit-target-specialty"
                            className="mb-1 block text-[11px] font-semibold text-slate-700"
                          >
                            التخصص المستهدف
                          </label>
                          <select
                            id="side-edit-target-specialty"
                            value={editTargetSpecialtyChoice}
                            onChange={(e) => setEditTargetSpecialtyChoice(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          >
                            {COMPANY_TARGET_SPECIALTIES.map((spec) => (
                              <option key={spec} value={spec}>
                                {spec}
                              </option>
                            ))}
                            <option value={CUSTOM_SPECIALTY_VALUE}>تخصص مستهدف آخر (كتابة يدوية)...</option>
                          </select>
                          {editTargetSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                            <input
                              type="text"
                              value={editCustomTargetSpecialty}
                              onChange={(e) => setEditCustomTargetSpecialty(e.target.value)}
                              maxLength={100}
                              placeholder="اكتب التخصص المستهدف (مثال: أسنان، رمد، مراكز الأشعة...)"
                              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                            />
                          )}
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          {currentUser.role === 'doctor' ? 'اسم الطبيب المسؤول' : 'اسم المسؤول'}
                        </label>
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          maxLength={120}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          {currentUser.role === 'doctor'
                            ? editClinicType === 'polyclinic'
                              ? 'اسم مجموعة العيادات / المركز'
                              : 'اسم العيادة'
                            : currentUser.role === 'lab'
                              ? 'اسم المعمل الفني'
                              : currentUser.role === 'maintenance'
                                ? 'اسم شركة الصيانة'
                                : 'اسم شركة الخامات'}
                        </label>
                        <input
                          type="text"
                          value={editEntityName}
                          onChange={(e) => setEditEntityName(e.target.value)}
                          maxLength={140}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          رقم الهاتف
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          maxLength={30}
                          placeholder="010XXXXXXXX"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditProfileOpen(false)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={profileSaving}
                          className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                        >
                          {profileSaving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-900">
                  الانتقال السريع حسب الصلاحية
                </div>
                <div className="divide-y divide-slate-100">
                  {currentUser.role === 'doctor' && (() => {
                    const clinicPerms = getClinicPermissions(currentUser);
                    return (
                      <>
                        {clinicPerms.canViewFinancialStats && (
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateWorkspace('stats');
                              onClose();
                            }}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <span>
                              {currentUser.clinicType === 'polyclinic'
                                ? 'إحصائيات المركز'
                                : 'إحصائيات العيادة'}
                            </span>
                            <span className="text-blue-700">فتح</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateWorkspace('bookings');
                            onClose();
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <span>جدول حجوزات المرضى</span>
                          <span className="text-blue-700">فتح</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateWorkspace('patients');
                            onClose();
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <span>ملفات المرضى</span>
                          <span className="text-blue-700">فتح</span>
                        </button>
                        {clinicPerms.canManageSuppliesAndOrders && (
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateWorkspace('suppliers');
                              onClose();
                            }}
                            className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <span>طلب خامات طبية</span>
                            <span className="text-blue-700">فتح</span>
                          </button>
                        )}
                      </>
                    );
                  })()}
                  {(currentUser.role === 'maintenance' ||
                    (currentUser.role === 'company' && currentUser.companyType !== 'lab')) && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('maintenance');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>دليل شركات الصيانة والباقات</span>
                        <span className="text-blue-700">عرض</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('requests', 'maintenance');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>بلاغات الصيانة الواردة</span>
                        <span className="text-blue-700">متابعة</span>
                      </button>
                    </>
                  )}
                  {(currentUser.role === 'lab' ||
                    (currentUser.role === 'company' && currentUser.companyType === 'lab')) && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('labs');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>دليل المعامل الفنية والأسعار</span>
                        <span className="text-blue-700">عرض</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('requests', 'labs');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>حالات المعامل الواردة</span>
                        <span className="text-blue-700">متابعة</span>
                      </button>
                    </>
                  )}
                  {currentUser.role === 'supplier' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('suppliers');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>جدول الخامات والمنتجات</span>
                        <span className="text-blue-700">عرض</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateWorkspace('requests', 'supplies');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <span>طلبات التوريد الواردة</span>
                        <span className="text-blue-700">متابعة</span>
                      </button>
                    </>
                  )}
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateWorkspace('approvals');
                        onClose();
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-right text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <span>طلبات الموافقة على الحسابات</span>
                      <span className="text-blue-700">مراجعة</span>
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mode Switcher: Sign In vs Register New User */}
              <div
                role="tablist"
                aria-label="بوابة الحساب"
                className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    authMode === 'login'
                      ? 'bg-white text-blue-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" />
                  <span>تسجيل الدخول</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                    authMode === 'register'
                      ? 'bg-white text-blue-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>تسجيل مستخدم جديد</span>
                </button>
              </div>

              {authNotice && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs font-medium leading-relaxed text-amber-900">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <span>{authNotice}</span>
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}

              {authMode === 'login' ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>الدخول السريع لحسابك المسجّل</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-blue-900/80">
                      إذا كان لديك حساب معتمد مسبقاً يمكنك تسجيل الدخول مباشرة عبر Google أو البريد الإلكتروني.
                    </p>
                    <p className="mt-2 border-t border-blue-200/70 pt-2 text-[11px] leading-relaxed text-blue-950/90">
                      <span className="font-bold">فريق العمل (التمريض والريسبشن والأطباء):</span>{' '}
                      يجب تسجيل الدخول ببريدك الإلكتروني الخاص بعد إضافة الإيميل وموافقة مدير العيادة. ويمكن تسجيل نفس البريد لأكثر من عيادة والتبديل بينها من هنا.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleLoginClick}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <GoogleMark />
                    <span>
                      {submitting ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول بحساب Google'}
                    </span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-[11px] font-medium text-slate-400">
                      أو بالبريد الإلكتروني
                    </span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  <form onSubmit={handleEmailLoginSubmit} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        البريد الإلكتروني
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="email"
                          dir="ltr"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="doctor@clinic.com"
                          className="w-full rounded-lg border border-slate-300 py-2 pr-9 pl-3 text-left font-mono text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        كلمة المرور
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="password"
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 py-2 pr-9 pl-3 text-left text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                    >
                      <LogIn className="h-3.5 w-3.5 text-blue-700" />
                      <span>{submitting ? 'جاري التحقق...' : 'تسجيل الدخول'}</span>
                    </button>
                  </form>

                  <div className="border-t border-slate-200 pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 transition-colors hover:text-blue-900"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>مستخدم جديد؟ تسجيل مستخدم جديد</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Role Selector */}
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-700">نوع الحساب</p>
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                      {ROLE_OPTIONS.map((role) => {
                        const Icon = role.icon;
                        const active = selectedRole === role.id;
                        const isStaffRole = role.id === 'nursing' || role.id === 'reception';
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => {
                              setSelectedRole(role.id);
                              setError('');
                            }}
                            className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? isStaffRole
                                  ? 'bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200'
                                  : 'bg-white text-blue-800 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isStaffRole ? 'text-emerald-700' : 'text-blue-700'
                                }`}
                              />
                              <span>{role.label}</span>
                            </span>
                            {role.badge && (
                              <span
                                className={`text-[9.5px] font-medium ${
                                  isStaffRole ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {role.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isClinicStaffKind ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-950">
                        <span className="font-bold">لا يشترط موافقة الأدمن:</span>{' '}
                        سيُرسل طلب انضمامك كـ «{selectedRole === 'nursing' ? 'تمريض' : 'ريسبشن'}» مباشرة إلى العيادة المختارة، وتُفعّل صلاحية الدخول فور موافقة مدير العيادة.
                      </div>

                      <div>
                        <label
                          htmlFor="reg-target-clinic"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          اختر العيادة المطلوب الانضمام إليها
                        </label>
                        {availableClinics.length === 0 ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                            لا توجد عيادات معتمدة متاحة حالياً للاختيار. تواصل مع مدير العيادة لإضافة بريدك الإلكتروني مباشرة أو حاول بعد قليل.
                          </div>
                        ) : (
                          <select
                            id="reg-target-clinic"
                            value={selectedClinicOwnerId}
                            onChange={(e) => {
                              setSelectedClinicOwnerId(e.target.value);
                              setError('');
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-emerald-600"
                          >
                            <option value="">-- اختر العيادة --</option>
                            {availableClinics.map((clinic) => (
                              <option key={clinic.ownerId} value={clinic.ownerId}>
                                {clinic.clinicName}
                                {clinic.city ? ` — ${clinic.city}` : ''}
                                {clinic.specialty ? ` (${clinic.specialty})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  ) : selectedRole === 'doctor' ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                        <span className="font-bold">يشترط موافقة الأدمن:</span>{' '}
                        تُراجع طلبات فتح العيادات الجديدة بواسطة أدمن المنصة قبل التفعيل.
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-slate-700">نوع العيادة</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRegClinicType('single')}
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                              regClinicType === 'single'
                                ? 'border-blue-600 bg-blue-50 text-blue-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Stethoscope className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                            <span>عيادة شخصية</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegClinicType('polyclinic')}
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
                              regClinicType === 'polyclinic'
                                ? 'border-blue-600 bg-blue-50 text-blue-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                            <span>بولي كلينيك</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-doctor-specialty"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          التخصص الطبي
                        </label>
                        <select
                          id="reg-doctor-specialty"
                          value={regSpecialtyChoice}
                          onChange={(e) => setRegSpecialtyChoice(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        >
                          {MEDICAL_SPECIALTIES.map((spec) => (
                            <option key={spec} value={spec}>
                              {spec}
                            </option>
                          ))}
                          <option value={CUSTOM_SPECIALTY_VALUE}>تخصص آخر (كتابة يدوية)...</option>
                        </select>
                        {regSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                          <input
                            type="text"
                            value={regCustomSpecialty}
                            onChange={(e) => setRegCustomSpecialty(e.target.value)}
                            maxLength={100}
                            placeholder="اكتب التخصص الطبي..."
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                        <span className="font-bold">يشترط موافقة الأدمن:</span>{' '}
                        تُراجع طلبات الشركات والمعامل بواسطة أدمن المنصة قبل التفعيل.
                      </div>

                      <div>
                        <label
                          htmlFor="reg-company-target-specialty"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          التخصص المستهدف
                        </label>
                        <select
                          id="reg-company-target-specialty"
                          value={regTargetSpecialtyChoice}
                          onChange={(e) => setRegTargetSpecialtyChoice(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        >
                          {COMPANY_TARGET_SPECIALTIES.map((spec) => (
                            <option key={spec} value={spec}>
                              {spec}
                            </option>
                          ))}
                          <option value={CUSTOM_SPECIALTY_VALUE}>تخصص مستهدف آخر (كتابة يدوية)...</option>
                        </select>
                        {regTargetSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                          <input
                            type="text"
                            value={regCustomTargetSpecialty}
                            onChange={(e) => setRegCustomTargetSpecialty(e.target.value)}
                            maxLength={100}
                            placeholder="اكتب التخصص المستهدف..."
                            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Registration Identity Fields */}
                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        {activeRoleMeta.nameLabel}
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={activeRoleMeta.namePlaceholder}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>

                    {!isClinicStaffKind && (
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          {activeRoleMeta.entityLabel}
                        </label>
                        <input
                          type="text"
                          value={entityName}
                          onChange={(e) => setEntityName(e.target.value)}
                          placeholder={activeRoleMeta.entityPlaceholder}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        رقم الهاتف
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="010XXXXXXXX"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {/* Primary: Register via Google */}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleRegisterClick}
                    className={`flex w-full items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap ${
                      isClinicStaffKind
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-blue-700 hover:bg-blue-800'
                    }`}
                  >
                    <GoogleMark />
                    <span>
                      {submitting
                        ? 'جاري إرسال الطلب...'
                        : isClinicStaffKind
                          ? 'إرسال طلب الانضمام بحساب Google'
                          : 'تسجيل مستخدم جديد بحساب Google'}
                    </span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-[11px] font-medium text-slate-400">
                      أو بالبريد الإلكتروني
                    </span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  {/* Secondary: Email/Password Registration */}
                  <form onSubmit={handleEmailRegisterSubmit} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        البريد الإلكتروني
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="email"
                          dir="ltr"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={isClinicStaffKind ? 'staff@clinic.com' : 'doctor@clinic.com'}
                          className="w-full rounded-lg border border-slate-300 py-2 pr-9 pl-3 text-left font-mono text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        كلمة المرور (6 أحرف على الأقل)
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-2.5 right-3 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="password"
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-lg border border-slate-300 py-2 pr-9 pl-3 text-left text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                        isClinicStaffKind
                          ? 'border-emerald-700/30 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/70'
                          : 'border-blue-700/30 bg-blue-50/70 text-blue-900 hover:bg-blue-100/70'
                      }`}
                    >
                      <UserPlus
                        className={`h-3.5 w-3.5 ${
                          isClinicStaffKind ? 'text-emerald-700' : 'text-blue-700'
                        }`}
                      />
                      <span>
                        {submitting
                          ? 'جاري إرسال الطلب...'
                          : isClinicStaffKind
                            ? 'إرسال طلب الانضمام بالبريد الإلكتروني'
                            : 'إنشاء حساب بالبريد الإلكتروني'}
                      </span>
                    </button>
                  </form>

                  <p className="text-[11px] leading-relaxed text-slate-500">
                    {isClinicStaffKind
                      ? 'لا يشترط موافقة الأدمن للتمريض أو الريسبشن — يُرسل الطلب مباشرة لمدير العيادة المختارة لقبوله.'
                      : 'تُرسل طلبات تسجيل مدير العيادة أو الشركة أو المعمل لمراجعة الأدمن وتُفعّل فور الاعتماد.'}
                  </p>

                  <div className="border-t border-slate-200 pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-xs font-bold text-blue-700 transition-colors hover:text-blue-900"
                    >
                      لديك حساب بالفعل؟ تسجيل الدخول
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
