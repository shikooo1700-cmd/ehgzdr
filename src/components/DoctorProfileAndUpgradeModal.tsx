import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  PauseCircle,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CHAIRS_LIST, MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import type {
  AuthUser,
  ClinicDoctorMember,
  ClinicMemberCustomPermissions,
  ClinicStaffApprovalStatus,
  ClinicType,
  InvitedClinicStaffRole,
} from '../types/dental.ts';
import {
  buildCustomPermissionOverrides,
  CLINIC_CUSTOM_PERMISSION_FIELDS,
  CLINIC_ROLE_MATRIX,
  CLINIC_STAFF_APPROVAL_LABELS,
  CLINIC_STAFF_ROLE_DESCRIPTIONS,
  CLINIC_STAFF_ROLE_LABELS,
  countCustomPermissionOverrides,
  getClinicPermissions,
  getDefaultCustomPermissionsForRole,
  INVITED_CLINIC_STAFF_ROLES,
  normalizeClinicStaffApprovalStatus,
  normalizeInvitedClinicStaffRole,
  resolveMemberEffectivePermissions,
} from '../utils/clinicPermissions.ts';
import { parseNumericValue, sanitizeDecimalInput } from '../utils/numericInput.ts';
import {
  areWorkingSchedulesEqual,
  cloneSchedule,
  deriveScheduleFromWorkingText,
  generateSlotsForRange,
  HALF_HOUR_TIME_OPTIONS,
  resolveEffectiveWorkingSchedule,
  summarizeWorkingDays,
  summarizeWorkingHours,
  timeToMinutes,
  WEEKDAY_KEYS,
  WEEKDAYS_META,
  type DaySchedule,
  type WeeklyWorkingSchedule,
} from '../utils/workingSchedule.ts';

export type ProfileOrUpgradeMode = 'profile' | 'upgrade';

const CUSTOM_SPECIALTY_VALUE = '__custom__';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isKnownMedicalSpecialty(value?: string): boolean {
  return Boolean(value && (MEDICAL_SPECIALTIES as readonly string[]).includes(value));
}

interface DoctorProfileAndUpgradeModalProps {
  isOpen: boolean;
  initialMode: ProfileOrUpgradeMode;
  currentUser: AuthUser;
  clinicDoctors?: ClinicDoctorMember[];
  onClose: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicAddress?: string;
    consultationFee?: number;
    workingDays?: string;
    workingHours?: string;
    workingSchedule?: WeeklyWorkingSchedule;
    autoConfirmOnlineBookings?: boolean;
    clinicType?: ClinicType;
    specialty?: string;
  }) => Promise<void>;
  onSaveClinicDoctor?: (payload: {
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
  }) => Promise<void>;
  onUpdateClinicDoctorApproval?: (
    member: ClinicDoctorMember,
    nextStatus: ClinicStaffApprovalStatus
  ) => Promise<void>;
  onDeleteClinicDoctor?: (member: ClinicDoctorMember) => Promise<void>;
}

const CLINIC_PLANS: Array<{
  id: ClinicType;
  title: string;
  subtitle: string;
  features: string[];
  icon: typeof Stethoscope;
}> = [
  {
    id: 'single',
    title: 'عيادة شخصية (طبيب واحد)',
    subtitle: 'مناسبة للعيادات الفردية وإدارة طبيب واحد',
    features: [
      'إدارة حجوزات اليوم والجدول الأسبوعي',
      'ملفات المرضى والأشعة والمخطط العلاجي',
      'طلبات الخامات والمعامل وصيانة الأجهزة',
    ],
    icon: Stethoscope,
  },
  {
    id: 'polyclinic',
    title: 'مجموعة عيادات (بولي كلينيك)',
    subtitle: 'مخصصة للمراكز الطبية متعددة الأطباء والغرف',
    features: [
      'إدارة عدة أطباء وكراسي علاجية في مركز واحد',
      'منع تعارض المواعيد على مستوى الطبيب والكرسي',
      'لوحة وإحصائيات موحدة باسم المركز أو البولي كلينيك',
    ],
    icon: Building2,
  },
];

export function DoctorProfileAndUpgradeModal({
  isOpen,
  initialMode,
  currentUser,
  clinicDoctors = [],
  onClose,
  onSaveProfile,
  onSaveClinicDoctor,
  onUpdateClinicDoctorApproval,
  onDeleteClinicDoctor,
}: DoctorProfileAndUpgradeModalProps) {
  const clinicPermissions = getClinicPermissions(currentUser);
  const isInvitedMember = Boolean(currentUser.invitedClinicOwnerId);

  const [mode, setMode] = useState<ProfileOrUpgradeMode>(
    clinicPermissions.canAccessDevelopment ? initialMode : 'profile'
  );
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [entityName, setEntityName] = useState(currentUser.entityName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [clinicAddress, setClinicAddress] = useState(currentUser.clinicAddress || '');
  const [consultationFee, setConsultationFee] = useState(
    currentUser.consultationFee !== undefined ? String(currentUser.consultationFee) : ''
  );
  const [workingSchedule, setWorkingSchedule] = useState<WeeklyWorkingSchedule>(() =>
    cloneSchedule(
      resolveEffectiveWorkingSchedule(
        currentUser.workingSchedule,
        currentUser.workingDays,
        currentUser.workingHours
      )
    )
  );
  const [clinicType, setClinicType] = useState<ClinicType>(
    currentUser.clinicType || 'single'
  );
  const [autoConfirmOnlineBookings, setAutoConfirmOnlineBookings] = useState<boolean>(
    currentUser.autoConfirmOnlineBookings !== false
  );
  const [specialtyChoice, setSpecialtyChoice] = useState<string>(() => {
    if (!currentUser.specialty) return MEDICAL_SPECIALTIES[0];
    return isKnownMedicalSpecialty(currentUser.specialty)
      ? currentUser.specialty
      : CUSTOM_SPECIALTY_VALUE;
  });
  const [customSpecialty, setCustomSpecialty] = useState<string>(() =>
    currentUser.specialty && !isKnownMedicalSpecialty(currentUser.specialty)
      ? currentUser.specialty
      : ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedError, setCopiedError] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');

  // Clinic doctors roster form states
  const [doctorFormOpen, setDoctorFormOpen] = useState(false);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [editingDoctorMemberUid, setEditingDoctorMemberUid] = useState<string | undefined>(
    undefined
  );
  const [doctorName, setDoctorName] = useState('');
  const [doctorEmail, setDoctorEmail] = useState('');
  const [doctorRole, setDoctorRole] = useState<InvitedClinicStaffRole>('doctor');
  const [doctorApprovalStatus, setDoctorApprovalStatus] =
    useState<ClinicStaffApprovalStatus>('approved');
  const [doctorCustomPerms, setDoctorCustomPerms] = useState<ClinicMemberCustomPermissions>(() =>
    getDefaultCustomPermissionsForRole('doctor')
  );
  const [doctorSpecialtyChoice, setDoctorSpecialtyChoice] = useState<string>(
    MEDICAL_SPECIALTIES[0]
  );
  const [doctorCustomSpecialty, setDoctorCustomSpecialty] = useState('');
  const [doctorPhone, setDoctorPhone] = useState('');
  const [doctorChair, setDoctorChair] = useState('');
  const [doctorSaving, setDoctorSaving] = useState(false);
  const [doctorStatusUpdatingId, setDoctorStatusUpdatingId] = useState<string | null>(null);
  const [doctorDeletingId, setDoctorDeletingId] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const lastInitKeyRef = useRef('');
  const permissionsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const initKey = `${currentUser.id}:${initialMode}`;
    if (isOpen && (!wasOpenRef.current || lastInitKeyRef.current !== initKey)) {
      setMode(clinicPermissions.canAccessDevelopment ? initialMode : 'profile');
      setFullName(currentUser.fullName);
      setEntityName(currentUser.entityName);
      setPhone(currentUser.phone);
      setClinicAddress(currentUser.clinicAddress || '');
      setConsultationFee(
        currentUser.consultationFee !== undefined ? String(currentUser.consultationFee) : ''
      );
      setWorkingSchedule(
        cloneSchedule(
          resolveEffectiveWorkingSchedule(
            currentUser.workingSchedule,
            currentUser.workingDays,
            currentUser.workingHours
          )
        )
      );
      setClinicType(currentUser.clinicType || 'single');
      setAutoConfirmOnlineBookings(currentUser.autoConfirmOnlineBookings !== false);
      if (!currentUser.specialty) {
        setSpecialtyChoice(MEDICAL_SPECIALTIES[0]);
        setCustomSpecialty('');
      } else if (isKnownMedicalSpecialty(currentUser.specialty)) {
        setSpecialtyChoice(currentUser.specialty);
        setCustomSpecialty('');
      } else {
        setSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
        setCustomSpecialty(currentUser.specialty);
      }
      setError('');
      setSavedMessage('');
      setDoctorFormOpen(false);
      setEditingDoctorId(null);
      setEditingDoctorMemberUid(undefined);
      setDoctorName('');
      setDoctorEmail('');
      setDoctorRole('doctor');
      setDoctorApprovalStatus('approved');
      setDoctorSpecialtyChoice(currentUser.specialty && isKnownMedicalSpecialty(currentUser.specialty) ? currentUser.specialty : MEDICAL_SPECIALTIES[0]);
      setDoctorCustomSpecialty('');
      setDoctorPhone('');
      setDoctorChair('');
      lastInitKeyRef.current = initKey;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialMode, currentUser]);

  if (!isOpen) return null;

  const resolvedSpecialty =
    specialtyChoice === CUSTOM_SPECIALTY_VALUE ? customSpecialty.trim() : specialtyChoice;

  const resolvedDoctorSpecialty =
    doctorRole === 'nursing'
      ? doctorCustomSpecialty.trim() || 'تمريض'
      : doctorRole === 'reception'
        ? doctorCustomSpecialty.trim() || 'ريسبشن واستقبال'
        : doctorSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
          ? doctorCustomSpecialty.trim()
          : doctorSpecialtyChoice;

  function openAddDoctorForm() {
    setEditingDoctorId(null);
    setEditingDoctorMemberUid(undefined);
    setDoctorName('');
    setDoctorEmail('');
    setDoctorRole('doctor');
    setDoctorApprovalStatus('approved');
    setDoctorCustomPerms(getDefaultCustomPermissionsForRole('doctor'));
    setDoctorSpecialtyChoice(
      resolvedSpecialty && isKnownMedicalSpecialty(resolvedSpecialty)
        ? resolvedSpecialty
        : MEDICAL_SPECIALTIES[0]
    );
    setDoctorCustomSpecialty(
      resolvedSpecialty && !isKnownMedicalSpecialty(resolvedSpecialty)
        ? resolvedSpecialty
        : ''
    );
    setDoctorPhone('');
    setDoctorChair('');
    setError('');
    setSavedMessage('');
    setDoctorFormOpen(true);
  }

  function openEditDoctorForm(member: ClinicDoctorMember, focusPermissions = false) {
    const memberRole = normalizeInvitedClinicStaffRole(member.staffRole);
    setEditingDoctorId(member.id);
    setEditingDoctorMemberUid(member.memberUid);
    setDoctorName(member.name);
    setDoctorEmail(member.email);
    setDoctorRole(memberRole);
    setDoctorApprovalStatus(normalizeClinicStaffApprovalStatus(member.approvalStatus));
    setDoctorCustomPerms(resolveMemberEffectivePermissions(memberRole, member.customPermissions));
    if (memberRole === 'doctor') {
      if (isKnownMedicalSpecialty(member.specialty)) {
        setDoctorSpecialtyChoice(member.specialty);
        setDoctorCustomSpecialty('');
      } else {
        setDoctorSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
        setDoctorCustomSpecialty(member.specialty);
      }
    } else {
      setDoctorCustomSpecialty(member.specialty || '');
    }
    setDoctorPhone(member.phone || '');
    setDoctorChair(member.chairNumber || '');
    setError('');
    setSavedMessage('');
    setDoctorFormOpen(true);
    if (focusPermissions) {
      window.setTimeout(() => {
        permissionsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }

  async function handleSaveDoctorEntry(e: FormEvent) {
    e.preventDefault();
    if (!onSaveClinicDoctor) return;
    const cleanName = doctorName.trim();
    const cleanEmail = doctorEmail.trim().toLowerCase();

    if (!cleanName) {
      setError('يُرجى إدخال اسم عضو الفريق المراد إضافته للعيادة.');
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('يُرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (!resolvedDoctorSpecialty) {
      setError('يُرجى تحديد التخصص أو القسم الوظيفي.');
      return;
    }
    if (currentUser.email && cleanEmail === currentUser.email.trim().toLowerCase()) {
      setError('هذا البريد يخص حسابك الأساسي كمدير للعيادة بالفعل.');
      return;
    }
    const duplicate = clinicDoctors.find(
      (d) => d.email.trim().toLowerCase() === cleanEmail && d.id !== editingDoctorId
    );
    if (duplicate) {
      setError(`البريد الإلكتروني (${cleanEmail}) مسجّل بالفعل لـ ${duplicate.name}.`);
      return;
    }

    setError('');
    setSavedMessage('');
    setDoctorSaving(true);
    try {
      const customOverrides = buildCustomPermissionOverrides(doctorRole, doctorCustomPerms);
      await onSaveClinicDoctor({
        id: editingDoctorId || undefined,
        name: cleanName,
        email: cleanEmail,
        specialty: resolvedDoctorSpecialty,
        staffRole: doctorRole,
        approvalStatus: doctorApprovalStatus,
        customPermissions: customOverrides,
        phone: doctorPhone.trim() || undefined,
        chairNumber: doctorRole === 'doctor' ? doctorChair.trim() || undefined : undefined,
        memberUid: editingDoctorMemberUid,
      });
      setDoctorFormOpen(false);
      setEditingDoctorId(null);
      setEditingDoctorMemberUid(undefined);
      setDoctorName('');
      setDoctorEmail('');
      setDoctorRole('doctor');
      setDoctorApprovalStatus('approved');
      setDoctorCustomPerms(getDefaultCustomPermissionsForRole('doctor'));
      setDoctorPhone('');
      setDoctorChair('');
      const roleLabel = CLINIC_STAFF_ROLE_LABELS[doctorRole];
      const overrideCount = countCustomPermissionOverrides(doctorRole, customOverrides);
      const customSuffix =
        overrideCount > 0 ? ` · ${overrideCount} صلاحيات مخصّصة` : '';
      const approvalSuffix =
        doctorApprovalStatus === 'pending'
          ? ' (بانتظار موافقتك قبل تفعيل الدخول)'
          : doctorApprovalStatus === 'suspended'
            ? ' (الدخول موقوف مؤقتاً)'
            : ' (معتمد للدخول ببريده الإلكتروني)';
      setSavedMessage(
        editingDoctorId
          ? `تم تحديث بيانات وصلاحيات ${cleanName} (${roleLabel}${customSuffix})${approvalSuffix}.`
          : `تمت إضافة ${cleanName} بصلاحية «${roleLabel}${customSuffix}»${approvalSuffix}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات عضو الفريق.');
    } finally {
      setDoctorSaving(false);
    }
  }

  async function handleToggleDoctorApproval(
    member: ClinicDoctorMember,
    nextStatus: ClinicStaffApprovalStatus
  ) {
    if (!onUpdateClinicDoctorApproval) return;
    setError('');
    setSavedMessage('');
    setDoctorStatusUpdatingId(member.id);
    try {
      await onUpdateClinicDoctorApproval(member, nextStatus);
      setSavedMessage(
        nextStatus === 'approved'
          ? `تمت الموافقة وتفعيل دخول ${member.name} عبر بريده الإلكتروني (${member.email}).`
          : `تم إيقاف صلاحية دخول ${member.name} مؤقتاً.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث حالة موافقة عضو الفريق.');
    } finally {
      setDoctorStatusUpdatingId(null);
    }
  }

  async function handleRemoveDoctorEntry(member: ClinicDoctorMember) {
    if (!onDeleteClinicDoctor) return;
    setError('');
    setSavedMessage('');
    setDoctorDeletingId(member.id);
    try {
      await onDeleteClinicDoctor(member);
      if (editingDoctorId === member.id) {
        setDoctorFormOpen(false);
        setEditingDoctorId(null);
      }
      setSavedMessage(`تمت إزالة ${member.name} من أطباء العيادة.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الطبيب من العيادة.');
    } finally {
      setDoctorDeletingId(null);
    }
  }

  async function handleSubmitProfile(e: FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('يرجى إدخال اسم الطبيب المسؤول.');
      return;
    }
    if (!isInvitedMember && !entityName.trim()) {
      setError('يرجى إدخال اسم العيادة أو المركز.');
      return;
    }
    if (!resolvedSpecialty) {
      setError('يرجى تحديد التخصص الطبي أو كتابته.');
      return;
    }
    let parsedFee: number | undefined;
    if (!isInvitedMember && consultationFee.trim() !== '') {
      const candidate = parseNumericValue(consultationFee);
      if (candidate === undefined || candidate < 0 || candidate > 100000) {
        setError('يرجى إدخال سعر كشف صحيح بين 0 و 100,000 ج.م.');
        return;
      }
      parsedFee = Math.round(candidate * 100) / 100;
    }
    if (!isInvitedMember) {
      for (const meta of WEEKDAYS_META) {
        const day = workingSchedule[meta.key];
        if (!day.enabled) continue;
        if (timeToMinutes(day.end) <= timeToMinutes(day.start)) {
          setError(`في يوم ${meta.label}: يجب أن يكون وقت الانتهاء بعد وقت البداية.`);
          return;
        }
      }
    }
    const cleanSchedule = cloneSchedule(workingSchedule);
    const derivedWorkingDays = summarizeWorkingDays(cleanSchedule);
    const derivedWorkingHours = summarizeWorkingHours(cleanSchedule);
    setError('');
    setSavedMessage('');
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: fullName.trim(),
        entityName: isInvitedMember ? currentUser.entityName : entityName.trim(),
        phone: phone.trim(),
        ...(isInvitedMember
          ? {}
          : {
              clinicType,
              clinicAddress: clinicAddress.trim(),
              ...(parsedFee !== undefined ? { consultationFee: parsedFee } : {}),
              workingDays: derivedWorkingDays,
              workingHours: derivedWorkingHours,
              workingSchedule: cleanSchedule,
              autoConfirmOnlineBookings,
            }),
        specialty: resolvedSpecialty,
      });
      setSavedMessage('تم حفظ بيانات ملف العيادة وجدول مواعيد العمل بشكل دائم.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('{')) {
        try {
          const parsed = JSON.parse(msg) as {
            error?: string;
            operationType?: string;
            path?: string | null;
          };
          const failPath = parsed.path || 'غير معروف';
          const failOp = parsed.operationType || 'غير معروف';
          if (failPath.startsWith('publicDoctors/')) {
            setError(
              `تم حفظ مواعيد العمل في حساب العيادة، لكن تعذر تحديث دليل الحجز العام للمرضى بسبب الصلاحيات (المسار: ${failPath} · العملية: ${failOp}).`
            );
          } else if ((parsed.error || '').includes('Missing or insufficient permissions')) {
            const rawErr = parsed.error || '';
            const pipeIdx = rawErr.indexOf(' | ');
            const diagSuffix = pipeIdx >= 0 ? ` · ${rawErr.slice(pipeIdx + 3)}` : '';
            setError(
              `تعذر حفظ مواعيد العمل بسبب نقص الصلاحيات في قاعدة البيانات (المسار: ${failPath} · العملية: ${failOp}${diagSuffix}). تأكد من تسجيل الدخول بحساب مالك العيادة المعتمد.`
            );
          } else {
            setError(
              `${parsed.error || 'تعذر حفظ التعديلات.'} (المسار: ${failPath} · العملية: ${failOp})`
            );
          }
        } catch {
          setError(msg || 'تعذر حفظ التعديلات.');
        }
      } else {
        setError(msg || 'تعذر حفظ التعديلات.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitUpgrade(e: FormEvent) {
    e.preventDefault();
    if (!entityName.trim()) {
      setError('يرجى إدخال اسم العيادة أو المركز.');
      return;
    }
    setError('');
    setSavedMessage('');
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: fullName.trim() || currentUser.fullName,
        entityName: entityName.trim(),
        phone: phone.trim(),
        clinicType,
        ...(resolvedSpecialty || currentUser.specialty
          ? { specialty: resolvedSpecialty || currentUser.specialty }
          : {}),
      });
      setSavedMessage(
        clinicType === 'polyclinic'
          ? 'تمت ترقية العيادة إلى مجموعة عيادات (بولي كلينيك) بنجاح.'
          : 'تم تحديث نظام العيادة إلى عيادة شخصية (طبيب واحد).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الترقية.');
    } finally {
      setSaving(false);
    }
  }

  const totalDoctorsCount = clinicDoctors.length + 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-upgrade-title"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              {mode === 'profile' ? (
                <Building2 className="h-4.5 w-4.5" />
              ) : (
                <TrendingUp className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h2
                id="profile-upgrade-title"
                className="font-display text-base font-bold text-slate-900"
              >
                {mode === 'profile' ? 'ملف العيادة' : 'متابعة وتطوير العيادة'}
              </h2>
              <p className="text-xs text-slate-500">
                {mode === 'profile'
                  ? 'بيانات العيادة وإدارة الأطباء المشاركين بالبريد الإلكتروني'
                  : 'متابعة وتطوير نظام التشغيل المناسب لحجم عيادتك أو مركزك الطبي'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        {clinicPermissions.canAccessDevelopment && (
          <div className="border-b border-slate-200/80 bg-slate-50/70 px-5 py-2.5">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('profile');
                  setError('');
                  setSavedMessage('');
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'profile'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ملف العيادة
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('upgrade');
                  setError('');
                  setSavedMessage('');
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'upgrade'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                متابعة وتطوير
              </button>
            </div>
          </div>
        )}

        <div className="max-h-[76vh] overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium leading-relaxed text-rose-800 break-words [overflow-wrap:anywhere] select-text">
              {error}
            </div>
          )}
          {savedMessage && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-sky-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMessage}</span>
            </div>
          )}

          {mode === 'profile' ? (
            <div className="space-y-6">
              {isInvitedMember && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950">
                  <p className="font-bold">
                    أنت منضم حالياً بصلاحية «{clinicPermissions.roleLabel}» في:{' '}
                    {currentUser.invitedClinicName || currentUser.entityName}
                  </p>
                  <p className="mt-1 leading-relaxed text-blue-900/85">
                    {clinicPermissions.description}
                  </p>
                </div>
              )}

              {/* Clinic Summary Block */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>البريد الإلكتروني للحساب</span>
                  <span className="font-mono font-semibold text-slate-800" dir="ltr">
                    {currentUser.email || '—'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>نظام العيادة الحالي</span>
                  <span className="font-semibold text-blue-800">
                    {currentUser.clinicType === 'polyclinic'
                      ? 'مجموعة عيادات (بولي كلينيك)'
                      : 'عيادة شخصية (طبيب واحد)'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>الأطباء المسجّلون في العيادة</span>
                  <span className="font-semibold tabular-nums text-blue-800">
                    {clinicDoctors.length > 0
                      ? `${totalDoctorsCount} أطباء (مدير العيادة + ${clinicDoctors.length} مضافين)`
                      : 'طبيب واحد حتى الآن'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>عنوان العيادة</span>
                  <span className="font-medium text-slate-800">
                    {currentUser.clinicAddress || 'غير محدد'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>رقم هاتف العيادة</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-800" dir="ltr">
                    {currentUser.phone || '—'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>سعر الكشف</span>
                  <span className="font-mono font-semibold tabular-nums text-blue-800">
                    {currentUser.consultationFee !== undefined
                      ? `${currentUser.consultationFee} ج.م`
                      : 'غير محدد'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <span>مواعيد العمل</span>
                  <span className="font-medium text-slate-800">
                    {currentUser.workingSchedule
                      ? `${summarizeWorkingDays(currentUser.workingSchedule)} · ${summarizeWorkingHours(currentUser.workingSchedule)}`
                      : currentUser.workingDays || currentUser.workingHours
                        ? [currentUser.workingDays, currentUser.workingHours].filter(Boolean).join(' · ')
                        : 'غير محددة'}
                  </span>
                </div>
              </div>

              {/* Clinic Team & Permissions Roster Section */}
              <section className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 sm:text-sm">
                        فريق العمل والصلاحيات (إضافة بالبريد الإلكتروني)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        يجب على التمريض والريسبشن والأطباء تسجيل الدخول ببريدهم الإلكتروني الخاص بعد موافقة مدير العيادة، ويمكن استخدام نفس البريد في أكثر من عيادة.
                      </p>
                    </div>
                  </div>
                  {!isInvitedMember && onSaveClinicDoctor && !doctorFormOpen && (
                    <button
                      type="button"
                      onClick={openAddDoctorForm}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>إضافة عضو فريق</span>
                    </button>
                  )}
                </div>

                {/* Add / Edit Team Member Inline Form */}
                {!isInvitedMember && doctorFormOpen && onSaveClinicDoctor && (
                  <form
                    onSubmit={handleSaveDoctorEntry}
                    className="space-y-3 border-b border-slate-200 bg-blue-50/35 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-900">
                        {editingDoctorId
                          ? 'تعديل بيانات وصلاحية عضو الفريق'
                          : 'إضافة عضو جديد لفريق العيادة'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorFormOpen(false);
                          setEditingDoctorId(null);
                          setEditingDoctorMemberUid(undefined);
                        }}
                        className="text-xs font-medium text-slate-500 hover:text-slate-900"
                      >
                        إلغاء
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="clinic-member-role"
                          className="mb-1 block text-[11px] font-semibold text-slate-700"
                        >
                          الدور الوظيفي / الصلاحية عند الدخول
                        </label>
                        <select
                          id="clinic-member-role"
                          value={doctorRole}
                          onChange={(e) => {
                            const nextRole = normalizeInvitedClinicStaffRole(e.target.value);
                            setDoctorRole(nextRole);
                            setDoctorCustomPerms(getDefaultCustomPermissionsForRole(nextRole));
                            if (nextRole === 'nursing') {
                              setDoctorCustomSpecialty('تمريض');
                            } else if (nextRole === 'reception') {
                              setDoctorCustomSpecialty('ريسبشن واستقبال');
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600"
                        >
                          {INVITED_CLINIC_STAFF_ROLES.map((roleKey) => (
                            <option key={roleKey} value={roleKey}>
                              {CLINIC_STAFF_ROLE_LABELS[roleKey]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="clinic-doctor-name"
                          className="mb-1 block text-[11px] font-semibold text-slate-700"
                        >
                          الاسم الكامل
                        </label>
                        <input
                          id="clinic-doctor-name"
                          type="text"
                          required
                          maxLength={120}
                          value={doctorName}
                          onChange={(e) => setDoctorName(e.target.value)}
                          placeholder={
                            doctorRole === 'doctor'
                              ? 'مثال: د. أحمد محمود'
                              : doctorRole === 'nursing'
                                ? 'مثال: أ. سارة علي'
                                : 'مثال: أ. منى حسن'
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>

                      <div className="sm:col-span-2 rounded-lg border border-blue-200/80 bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                        <span className="font-bold text-blue-800">
                          صلاحيات «{CLINIC_STAFF_ROLE_LABELS[doctorRole]}»:
                        </span>{' '}
                        {CLINIC_STAFF_ROLE_DESCRIPTIONS[doctorRole]}
                      </div>

                      <div>
                        <label
                          htmlFor="clinic-doctor-email"
                          className="mb-1 block text-[11px] font-semibold text-slate-700"
                        >
                          البريد الإلكتروني (لتسجيل الدخول)
                        </label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            id="clinic-doctor-email"
                            type="email"
                            dir="ltr"
                            required
                            maxLength={160}
                            value={doctorEmail}
                            onChange={(e) => setDoctorEmail(e.target.value)}
                            placeholder="staff@clinic.com"
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-8 pl-3 text-left font-mono text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="clinic-doctor-specialty"
                          className="mb-1 block text-[11px] font-semibold text-slate-700"
                        >
                          {doctorRole === 'doctor' ? 'التخصص الطبي' : 'القسم / المسمى'}
                        </label>
                        {doctorRole === 'doctor' ? (
                          <>
                            <select
                              id="clinic-doctor-specialty"
                              value={doctorSpecialtyChoice}
                              onChange={(e) => setDoctorSpecialtyChoice(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                            >
                              {MEDICAL_SPECIALTIES.map((spec) => (
                                <option key={spec} value={spec}>
                                  {spec}
                                </option>
                              ))}
                              <option value={CUSTOM_SPECIALTY_VALUE}>
                                تخصص آخر (كتابة يدوية)...
                              </option>
                            </select>
                            {doctorSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                              <input
                                type="text"
                                maxLength={100}
                                value={doctorCustomSpecialty}
                                onChange={(e) => setDoctorCustomSpecialty(e.target.value)}
                                placeholder="اكتب التخصص..."
                                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                              />
                            )}
                          </>
                        ) : (
                          <input
                            id="clinic-doctor-specialty"
                            type="text"
                            maxLength={100}
                            value={doctorCustomSpecialty}
                            onChange={(e) => setDoctorCustomSpecialty(e.target.value)}
                            placeholder={
                              doctorRole === 'nursing' ? 'تمريض' : 'ريسبشن واستقبال'
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        )}
                      </div>

                      <div className={doctorRole === 'doctor' ? 'grid grid-cols-2 gap-2 sm:col-span-2' : 'sm:col-span-2'}>
                        {doctorRole === 'doctor' && (
                          <div>
                            <label
                              htmlFor="clinic-doctor-chair"
                              className="mb-1 block text-[11px] font-semibold text-slate-700"
                            >
                              العيادة / الكرسي (اختياري)
                            </label>
                            <select
                              id="clinic-doctor-chair"
                              value={doctorChair}
                              onChange={(e) => setDoctorChair(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                            >
                              <option value="">غير محدد</option>
                              {CHAIRS_LIST.map((chair) => (
                                <option key={chair} value={chair}>
                                  {chair}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="clinic-doctor-phone"
                            className="mb-1 block text-[11px] font-semibold text-slate-700"
                          >
                            الهاتف (اختياري)
                          </label>
                          <input
                            id="clinic-doctor-phone"
                            type="tel"
                            dir="ltr"
                            maxLength={30}
                            value={doctorPhone}
                            onChange={(e) => setDoctorPhone(e.target.value)}
                            placeholder="010XXXXXXXX"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="clinic-member-approval"
                          className="mb-1 block text-[11px] font-semibold text-slate-700"
                        >
                          حالة اعتماد دخول هذا البريد الإلكتروني
                        </label>
                        <select
                          id="clinic-member-approval"
                          value={doctorApprovalStatus}
                          onChange={(e) =>
                            setDoctorApprovalStatus(
                              normalizeClinicStaffApprovalStatus(e.target.value)
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600"
                        >
                          <option value="approved">
                            موافقة وتفعيل الدخول فوراً بهذا البريد
                          </option>
                          <option value="pending">
                            إضافة كطلب معلق (بانتظار موافقة مدير العيادة)
                          </option>
                          {editingDoctorId && (
                            <option value="suspended">
                              إيقاف الدخول مؤقتاً
                            </option>
                          )}
                        </select>
                      </div>

                      <div
                        ref={permissionsSectionRef}
                        className="sm:col-span-2 rounded-xl border border-blue-200/80 bg-white p-3.5"
                      >
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700" />
                            <p className="text-xs font-bold text-slate-900">
                              تخصيص صلاحيات هذا العضو
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDoctorCustomPerms(getDefaultCustomPermissionsForRole(doctorRole))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>استعادة افتراضيات «{CLINIC_STAFF_ROLE_LABELS[doctorRole]}»</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {CLINIC_CUSTOM_PERMISSION_FIELDS.map((field) => {
                            const checked = doctorCustomPerms[field.key];
                            const roleDefault =
                              getDefaultCustomPermissionsForRole(doctorRole)[field.key];
                            const isOverridden = checked !== roleDefault;
                            return (
                              <label
                                key={field.key}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-[11px] transition-colors ${
                                  checked
                                    ? 'border-blue-200 bg-blue-50/45'
                                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const nextVal = e.target.checked;
                                    setDoctorCustomPerms((prev) => ({
                                      ...prev,
                                      [field.key]: nextVal,
                                      ...(field.key === 'canManageExpenses' && nextVal
                                        ? { canViewFinancialStats: true }
                                        : {}),
                                      ...(field.key === 'canViewFinancialStats' && !nextVal
                                        ? { canManageExpenses: false }
                                        : {}),
                                    }));
                                  }}
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-blue-700 accent-blue-700"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                                    <span>{field.label}</span>
                                    {isOverridden && (
                                      <span className="text-[10px] font-semibold text-blue-700">
                                        (معدّلة)
                                      </span>
                                    )}
                                  </span>
                                  <span className="mt-0.5 block leading-relaxed text-slate-500">
                                    {field.description}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorFormOpen(false);
                          setEditingDoctorId(null);
                          setEditingDoctorMemberUid(undefined);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        إلغاء
                      </button>
                      <button
                        type="submit"
                        disabled={doctorSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {doctorSaving
                            ? 'جاري الحفظ...'
                            : editingDoctorId
                              ? 'حفظ تعديل الصلاحية'
                              : 'إضافة عضو الفريق'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Pending Staff Join Requests Banner */}
                {!isInvitedMember && (() => {
                  const pendingMembers = clinicDoctors.filter(
                    (m) => normalizeClinicStaffApprovalStatus(m.approvalStatus) === 'pending'
                  );
                  if (pendingMembers.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/85 px-4 py-2.5 text-xs text-amber-950">
                      <div className="flex items-center gap-2 font-bold">
                        <Clock className="h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          لديك {pendingMembers.length} {pendingMembers.length === 1 ? 'طلب انضمام' : 'طلبات انضمام'} بانتظار موافقتك (لا يشترط موافقة الأدمن)
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-amber-900/90">
                        اضغط «موافقة وتفعيل» لتفعيل الدخول فوراً
                      </span>
                    </div>
                  );
                })()}

                {/* Roster List */}
                <div className="divide-y divide-slate-100">
                  {/* Primary Owner Row (when owner is viewing) */}
                  {!isInvitedMember && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50/40">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">
                          {currentUser.fullName}{' '}
                          <span className="font-medium text-blue-700">· الحساب الرئيسي للعيادة</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          <span>{currentUser.specialty || 'تخصص عام'}</span>
                          {currentUser.email && (
                            <>
                              {' · '}
                              <span dir="ltr" className="font-mono text-slate-700">
                                {currentUser.email}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold text-blue-800 whitespace-nowrap shrink-0">
                        مدير العيادة
                      </span>
                    </div>
                  )}

                  {clinicDoctors.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500">
                      لم تتم إضافة أعضاء آخرين لفريق العيادة (أطباء، تمريض، ريسبشن) بعد.
                    </div>
                  ) : (
                    [...clinicDoctors]
                      .sort((a, b) => {
                        const aPending = normalizeClinicStaffApprovalStatus(a.approvalStatus) === 'pending' ? 0 : 1;
                        const bPending = normalizeClinicStaffApprovalStatus(b.approvalStatus) === 'pending' ? 0 : 1;
                        return aPending - bPending;
                      })
                      .map((member) => {
                      const memberRole = normalizeInvitedClinicStaffRole(member.staffRole);
                      const memberRoleLabel = CLINIC_STAFF_ROLE_LABELS[memberRole];
                      const memberCustomCount = countCustomPermissionOverrides(
                        memberRole,
                        member.customPermissions
                      );
                      const memberApproval = normalizeClinicStaffApprovalStatus(
                        member.approvalStatus
                      );
                      const statusBusy = doctorStatusUpdatingId === member.id;
                      const isSelfJoinRequest = member.id.startsWith('join_');
                      const statusLabel =
                        memberApproval === 'approved'
                          ? member.memberUid
                            ? 'معتمد ومفعّل'
                            : 'معتمد · بانتظار الدخول بالإيميل'
                          : memberApproval === 'pending'
                            ? isSelfJoinRequest
                              ? 'طلب انضمام مباشر · بانتظار موافقتك'
                              : member.memberUid
                                ? 'تحقق من الإيميل · بانتظار موافقتك'
                                : CLINIC_STAFF_APPROVAL_LABELS.pending
                            : CLINIC_STAFF_APPROVAL_LABELS.suspended;
                      return (
                      <div
                        key={member.id}
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                          memberApproval === 'pending'
                            ? 'bg-amber-50/40'
                            : memberApproval === 'suspended'
                              ? 'bg-rose-50/30'
                              : undefined
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {member.name}
                            </p>
                            <span
                              className={`text-[10px] font-bold whitespace-nowrap ${
                                memberRole === 'doctor'
                                  ? 'text-blue-700'
                                  : memberRole === 'nursing'
                                    ? 'text-teal-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              · {memberRoleLabel}
                            </span>
                            {memberCustomCount > 0 && (
                              <span className="text-[10px] font-semibold text-indigo-700 whitespace-nowrap">
                                · صلاحيات مخصّصة ({memberCustomCount})
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600">
                            <span dir="ltr" className="font-mono font-medium text-slate-800">
                              {member.email}
                            </span>
                            <span>·</span>
                            <span>{member.specialty}</span>
                            {member.chairNumber && (
                              <>
                                <span>·</span>
                                <span>{member.chairNumber}</span>
                              </>
                            )}
                            {member.phone && (
                              <>
                                <span>·</span>
                                <span dir="ltr" className="font-mono tabular-nums">
                                  {member.phone}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                memberApproval === 'approved'
                                  ? member.memberUid
                                    ? 'text-emerald-700'
                                    : 'text-blue-700'
                                  : memberApproval === 'pending'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {memberApproval === 'approved' ? (
                                <ShieldCheck className="h-3 w-3 shrink-0" />
                              ) : memberApproval === 'pending' ? (
                                <Clock className="h-3 w-3 shrink-0" />
                              ) : (
                                <PauseCircle className="h-3 w-3 shrink-0" />
                              )}
                              <span>{statusLabel}</span>
                            </span>
                          </p>
                        </div>

                        {!isInvitedMember &&
                          (onUpdateClinicDoctorApproval ||
                            onSaveClinicDoctor ||
                            onDeleteClinicDoctor) && (
                          <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                            {onUpdateClinicDoctorApproval &&
                              (memberApproval === 'approved' ? (
                                <button
                                  type="button"
                                  disabled={statusBusy}
                                  onClick={() =>
                                    void handleToggleDoctorApproval(member, 'suspended')
                                  }
                                  aria-label={`إيقاف ${member.name}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-50 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <PauseCircle className="h-3 w-3" />
                                  <span>{statusBusy ? 'جاري التحديث...' : 'إيقاف'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={statusBusy}
                                  onClick={() =>
                                    void handleToggleDoctorApproval(member, 'approved')
                                  }
                                  aria-label={`موافقة وتفعيل ${member.name}`}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <ShieldCheck className="h-3 w-3" />
                                  <span>
                                    {statusBusy
                                      ? 'جاري التفعيل...'
                                      : memberApproval === 'pending'
                                        ? 'موافقة وتفعيل'
                                        : 'إعادة التفعيل'}
                                  </span>
                                </button>
                              ))}
                            {onSaveClinicDoctor && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditDoctorForm(member, true)}
                                  aria-label={`تعديل صلاحيات ${member.name}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 transition-colors hover:bg-blue-100/70 whitespace-nowrap"
                                >
                                  <SlidersHorizontal className="h-3 w-3" />
                                  <span>الصلاحيات</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditDoctorForm(member)}
                                  aria-label={`تعديل ${member.name}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>تعديل</span>
                                </button>
                              </>
                            )}
                            {onDeleteClinicDoctor && (
                              <button
                                type="button"
                                disabled={doctorDeletingId === member.id}
                                onClick={() => void handleRemoveDoctorEntry(member)}
                                aria-label={`${memberApproval === 'pending' && isSelfJoinRequest ? 'رفض' : 'حذف'} ${member.name}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>
                                  {doctorDeletingId === member.id
                                    ? 'جاري التنفيذ...'
                                    : memberApproval === 'pending' && isSelfJoinRequest
                                      ? 'رفض الطلب'
                                      : 'إزالة'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      );
                    })
                  )}
                </div>

                {/* 4-Role Permissions Overview Matrix */}
                <div className="border-t border-slate-200 bg-slate-50/70 p-4">
                  <p className="mb-2.5 text-xs font-bold text-slate-900">
                    جدول الصلاحيات المطبقة تلقائياً عند تسجيل الدخول
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full min-w-[540px] border-collapse text-right text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                          <th className="px-3 py-2 font-bold">الدور</th>
                          <th className="px-3 py-2 font-bold">الحجوزات</th>
                          <th className="px-3 py-2 font-bold">ملفات المرضى</th>
                          <th className="px-3 py-2 font-bold">الخامات والمعامل</th>
                          <th className="px-3 py-2 font-bold">المالية والإدارة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {CLINIC_ROLE_MATRIX.map((row) => (
                          <tr
                            key={row.role}
                            className={
                              clinicPermissions.staffRole === row.role
                                ? 'bg-blue-50/50'
                                : undefined
                            }
                          >
                            <td className="px-3 py-2 font-bold text-slate-900 whitespace-nowrap">
                              {row.label}
                              {clinicPermissions.staffRole === row.role && (
                                <span className="mr-1.5 text-[10px] font-semibold text-blue-700">
                                  (حسابك)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2">{row.bookings}</td>
                            <td className="px-3 py-2">{row.patients}</td>
                            <td className="px-3 py-2">{row.suppliesLabs}</td>
                            <td className="px-3 py-2">{row.financialsAndAdmin}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {/* Clinic Core Details Form */}
              <form onSubmit={handleSubmitProfile} className="space-y-4">
                {!isInvitedMember && (
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                      نظام تشغيل العيادة
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setClinicType('single')}
                        aria-pressed={clinicType === 'single'}
                        className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-right transition-colors ${
                          clinicType === 'single'
                            ? 'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600/20'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Stethoscope className="h-4 w-4 shrink-0 text-blue-700" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold">عيادة شخصية</p>
                          <p className="text-[11px] text-slate-500">طبيب واحد</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setClinicType('polyclinic')}
                        aria-pressed={clinicType === 'polyclinic'}
                        className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-right transition-colors ${
                          clinicType === 'polyclinic'
                            ? 'border-blue-600 bg-blue-50/70 text-blue-950 ring-1 ring-blue-600/20'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Building2 className="h-4 w-4 shrink-0 text-blue-700" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold">مجموعة عيادات</p>
                          <p className="text-[11px] text-slate-500">بولي كلينيك متعدد الأطباء والتخصصات</p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="profile-specialty"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {isInvitedMember ? 'تخصصك الطبي' : 'التخصص الرئيسي للعيادة'}
                  </label>
                  <select
                    id="profile-specialty"
                    value={specialtyChoice}
                    onChange={(e) => setSpecialtyChoice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                  >
                    {MEDICAL_SPECIALTIES.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                    <option value={CUSTOM_SPECIALTY_VALUE}>تخصص آخر (كتابة يدوية)...</option>
                  </select>
                  {specialtyChoice === CUSTOM_SPECIALTY_VALUE && (
                    <input
                      id="profile-specialty-custom"
                      type="text"
                      value={customSpecialty}
                      onChange={(e) => setCustomSpecialty(e.target.value)}
                      maxLength={100}
                      placeholder="اكتب التخصص الطبي (مثال: جراحة تجميل، تخدير، علاج طبيعي...)"
                      className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-fullname"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {isInvitedMember ? 'اسمك كطبيب في العيادة' : 'اسم الطبيب المسؤول / مدير العيادة'}
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    maxLength={120}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>

                {!isInvitedMember && (
                  <div>
                    <label
                      htmlFor="profile-entity"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      {clinicType === 'polyclinic'
                        ? 'اسم مجموعة العيادات / المركز'
                        : 'اسم العيادة'}
                    </label>
                    <input
                      id="profile-entity"
                      type="text"
                      value={entityName}
                      onChange={(e) => setEntityName(e.target.value)}
                      maxLength={140}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    {isInvitedMember ? 'رقم هاتفك' : 'رقم هاتف العيادة'}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="profile-phone"
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={30}
                      placeholder="010XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-right font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {!isInvitedMember && (
                  <>
                    <div>
                      <label
                        htmlFor="profile-clinic-address"
                        className="mb-1.5 block text-xs font-semibold text-slate-700"
                      >
                        عنوان العيادة
                      </label>
                      <div className="relative">
                        <MapPin className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="profile-clinic-address"
                          type="text"
                          value={clinicAddress}
                          onChange={(e) => setClinicAddress(e.target.value)}
                          maxLength={200}
                          placeholder="مثال: 15 شارع التحرير، الدور الثالث، وسط البلد، القاهرة"
                          className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="profile-consultation-fee"
                          className="mb-1.5 block text-xs font-semibold text-slate-700"
                        >
                          سعر الكشف (ج.م)
                        </label>
                        <div className="relative">
                          <Banknote className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            id="profile-consultation-fee"
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            autoComplete="off"
                            value={consultationFee}
                            onChange={(e) => setConsultationFee(sanitizeDecimalInput(e.target.value))}
                            placeholder="مثال: 350"
                            className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-right font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div className="flex items-end">
                        <div className="w-full rounded-xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-blue-900">
                          <span className="font-semibold">ملخص المواعيد الحالية: </span>
                          <span>{summarizeWorkingDays(workingSchedule)}</span>
                          <span className="mx-1">·</span>
                          <span className="font-mono tabular-nums">
                            {summarizeWorkingHours(workingSchedule)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Weekly Working Schedule Table */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-blue-700" />
                          <h4 className="text-xs font-bold text-slate-900">
                            جدول أيام وساعات العمل الأسبوعي
                          </h4>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {(currentUser.workingDays || currentUser.workingHours) && (
                            <button
                              type="button"
                              onClick={() => {
                                setWorkingSchedule(
                                  deriveScheduleFromWorkingText(
                                    currentUser.workingDays,
                                    currentUser.workingHours
                                  )
                                );
                                if (error) setError('');
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                            >
                              مطابقة مع مواعيد العيادة
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const sourceDay =
                                WEEKDAY_KEYS.map((k) => workingSchedule[k]).find((d) => d.enabled) ??
                                workingSchedule.sat;
                              setWorkingSchedule((prev) => {
                                const next = cloneSchedule(prev);
                                for (const key of WEEKDAY_KEYS) {
                                  if (next[key].enabled) {
                                    next[key] = {
                                      ...next[key],
                                      start: sourceDay.start,
                                      end: sourceDay.end,
                                    };
                                  }
                                }
                                return next;
                              });
                            }}
                            className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap"
                          >
                            توحيد ساعات كل أيام العمل
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs">
                          <thead className="border-b border-slate-200/70 bg-slate-50/40 text-[11px] font-semibold text-slate-500">
                            <tr>
                              <th className="px-3 py-2">اليوم والحالة</th>
                              <th className="px-2 py-2">من الساعة</th>
                              <th className="px-2 py-2">إلى الساعة</th>
                              <th className="px-3 py-2 text-center">المواعيد المتاحة</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {WEEKDAYS_META.map((meta) => {
                              const day = workingSchedule[meta.key];
                              const daySlots = day.enabled
                                ? generateSlotsForRange(day.start, day.end, 30)
                                : [];
                              const isInvalidRange =
                                day.enabled && timeToMinutes(day.end) <= timeToMinutes(day.start);
                              const updateDay = (patch: Partial<DaySchedule>) => {
                                setWorkingSchedule((prev) => ({
                                  ...prev,
                                  [meta.key]: { ...prev[meta.key], ...patch },
                                }));
                                if (error) setError('');
                              };

                              return (
                                <tr
                                  key={meta.key}
                                  className={
                                    day.enabled ? 'bg-white' : 'bg-slate-50/60 text-slate-400'
                                  }
                                >
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <label className="inline-flex cursor-pointer items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={day.enabled}
                                        onChange={(e) => updateDay({ enabled: e.target.checked })}
                                        className="h-4 w-4 rounded border-slate-300 text-blue-700 accent-blue-700"
                                      />
                                      <span
                                        className={`font-semibold ${
                                          day.enabled ? 'text-slate-900' : 'text-slate-400'
                                        }`}
                                      >
                                        {meta.label}
                                      </span>
                                      <span
                                        className={`text-[10px] font-semibold ${
                                          day.enabled ? 'text-blue-700' : 'text-slate-400'
                                        }`}
                                      >
                                        {day.enabled ? 'مفتوح' : 'إجازة'}
                                      </span>
                                    </label>
                                  </td>
                                  <td className="px-2 py-2">
                                    <select
                                      aria-label={`بداية العمل يوم ${meta.label}`}
                                      disabled={!day.enabled}
                                      value={day.start}
                                      onChange={(e) => updateDay({ start: e.target.value })}
                                      className="w-full min-w-[96px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                                    >
                                      {HALF_HOUR_TIME_OPTIONS.slice(0, 47).map((opt) => (
                                        <option key={`${meta.key}-s-${opt.value}`} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="px-2 py-2">
                                    <select
                                      aria-label={`نهاية العمل يوم ${meta.label}`}
                                      disabled={!day.enabled}
                                      value={day.end}
                                      onChange={(e) => updateDay({ end: e.target.value })}
                                      className={`w-full min-w-[96px] rounded-lg border bg-white px-2 py-1.5 font-mono text-[11px] tabular-nums outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400 ${
                                        isInvalidRange
                                          ? 'border-rose-400 text-rose-700'
                                          : 'border-slate-300 text-slate-900'
                                      }`}
                                    >
                                      {HALF_HOUR_TIME_OPTIONS.slice(1).map((opt) => (
                                        <option key={`${meta.key}-e-${opt.value}`} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="px-3 py-2 text-center whitespace-nowrap">
                                    {!day.enabled ? (
                                      <span className="text-[11px] text-slate-400">إجازة</span>
                                    ) : isInvalidRange ? (
                                      <span className="text-[11px] font-semibold text-rose-600">
                                        نطاق غير صحيح
                                      </span>
                                    ) : (
                                      <span className="font-mono text-[11px] font-semibold tabular-nums text-blue-800">
                                        {daySlots.length} موعد
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="border-t border-slate-100 bg-slate-50/50 px-3.5 py-2 text-[11px] text-slate-500">
                        يظهر للمريض الأيام والساعات المتاحة للحجز ضمن هذا الجدول فقط (فواصل كل 30 دقيقة).
                      </p>
                    </div>

                    {/* Online Booking Entry Mode Setting */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-slate-900">
                            آلية قبول الحجوزات الإلكترونية من الموقع
                          </h4>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            اختر كيف يدخل الحجز الجديد من الزوار إلى جدول مواعيد العيادة
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setAutoConfirmOnlineBookings(true)}
                          aria-pressed={autoConfirmOnlineBookings}
                          className={`rounded-xl border p-3 text-right transition-all ${
                            autoConfirmOnlineBookings
                              ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                              : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              تأكيد تلقائي فوري
                            </span>
                            <span
                              className={`h-3.5 w-3.5 rounded-full border-2 ${
                                autoConfirmOnlineBookings
                                  ? 'border-blue-700 bg-blue-700 ring-2 ring-white ring-inset'
                                  : 'border-slate-300 bg-white'
                              }`}
                            />
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                            يُضاف الحجز مباشرةً بحالة «مؤكد» داخل حجوزات اليوم مع رمز متابعة للمريض.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setAutoConfirmOnlineBookings(false)}
                          aria-pressed={!autoConfirmOnlineBookings}
                          className={`rounded-xl border p-3 text-right transition-all ${
                            !autoConfirmOnlineBookings
                              ? 'border-amber-600 bg-amber-50/70 ring-1 ring-amber-600/20'
                              : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              مراجعة وموافقة يدوية
                            </span>
                            <span
                              className={`h-3.5 w-3.5 rounded-full border-2 ${
                                !autoConfirmOnlineBookings
                                  ? 'border-amber-600 bg-amber-600 ring-2 ring-white ring-inset'
                                  : 'border-slate-300 bg-white'
                              }`}
                            />
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                            يصل الحجز بحالة «في الانتظار» ويظهر تنبيه للاستقبال للموافقة عليه أو تعديله.
                          </p>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {error && (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-rose-800 break-words [overflow-wrap:anywhere] select-text">
                    <p>{error}</p>
                    {error.length > 90 && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(error).then(() => {
                            setCopiedError(true);
                            window.setTimeout(() => setCopiedError(false), 2000);
                          });
                        }}
                        className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                      >
                        {copiedError ? 'تم نسخ الرسالة' : 'نسخ نص الخطأ'}
                      </button>
                    )}
                  </div>
                )}
                {savedMessage && (
                  <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{savedMessage}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                  <div className="text-[11px] font-medium text-slate-500">
                    {!isInvitedMember &&
                      !areWorkingSchedulesEqual(
                        workingSchedule,
                        resolveEffectiveWorkingSchedule(
                          currentUser.workingSchedule,
                          currentUser.workingDays,
                          currentUser.workingHours
                        )
                      ) && (
                        <span className="font-semibold text-amber-700">
                          توجد تعديلات غير محفوظة على جدول مواعيد العمل
                        </span>
                      )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      إغلاق
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {saving ? 'جاري الحفظ...' : 'حفظ بيانات العيادة'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmitUpgrade} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {CLINIC_PLANS.map((plan) => {
                  const Icon = plan.icon;
                  const selected = clinicType === plan.id;
                  const isCurrent = (currentUser.clinicType || 'single') === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setClinicType(plan.id)}
                      aria-pressed={selected}
                      className={`flex flex-col items-start rounded-xl border p-4 text-right transition-all ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-blue-700">
                          <Icon className="h-4 w-4" />
                        </div>
                        {isCurrent && (
                          <span className="text-[11px] font-semibold text-blue-800">
                            الحالي
                          </span>
                        )}
                      </div>
                      <p className="mt-3 text-sm font-bold text-slate-900">{plan.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {plan.subtitle}
                      </p>
                      <ul className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 text-[11px] text-slate-700">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="upgrade-entity"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  {clinicType === 'polyclinic'
                    ? 'اسم المركز / البولي كلينيك'
                    : 'اسم العيادة'}
                </label>
                <input
                  id="upgrade-entity"
                  type="text"
                  value={entityName}
                  onChange={(e) => setEntityName(e.target.value)}
                  maxLength={140}
                  disabled={isInvitedMember}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 disabled:bg-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  إلغاء
                </button>
                {!isInvitedMember && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    {saving
                      ? 'جاري التحديث...'
                      : clinicType === 'polyclinic'
                        ? 'تأكيد الترقية إلى بولي كلينيك'
                        : 'حفظ نظام العيادة'}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
