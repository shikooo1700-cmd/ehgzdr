import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Lock,
  Phone,
  Stethoscope,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import { ACCOUNT_REAUTH_PASSWORD_REQUIRED } from '../services/firestoreSync.ts';
import type { AuthUser, ClinicType } from '../types/dental.ts';

export type ProfileOrUpgradeMode = 'profile' | 'upgrade';

const CUSTOM_SPECIALTY_VALUE = '__custom__';

function isKnownMedicalSpecialty(value?: string): boolean {
  return Boolean(value && (MEDICAL_SPECIALTIES as readonly string[]).includes(value));
}

interface DoctorProfileAndUpgradeModalProps {
  isOpen: boolean;
  initialMode: ProfileOrUpgradeMode;
  currentUser: AuthUser;
  usesPasswordAuth?: boolean;
  onClose: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicType?: ClinicType;
    specialty?: string;
  }) => Promise<void>;
  onDeleteAccount?: (password?: string) => Promise<void>;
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
  usesPasswordAuth = false,
  onClose,
  onSaveProfile,
  onDeleteAccount,
}: DoctorProfileAndUpgradeModalProps) {
  const [mode, setMode] = useState<ProfileOrUpgradeMode>(initialMode);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [entityName, setEntityName] = useState(currentUser.entityName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [clinicType, setClinicType] = useState<ClinicType>(
    currentUser.clinicType || 'single'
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
  const [savedMessage, setSavedMessage] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [needsPasswordPrompt, setNeedsPasswordPrompt] = useState(usesPasswordAuth);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setFullName(currentUser.fullName);
      setEntityName(currentUser.entityName);
      setPhone(currentUser.phone);
      setClinicType(currentUser.clinicType || 'single');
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
      setConfirmDeleteOpen(false);
      setDeletePassword('');
      setNeedsPasswordPrompt(usesPasswordAuth);
    }
  }, [isOpen, initialMode, currentUser, usesPasswordAuth]);

  if (!isOpen) return null;

  const resolvedSpecialty =
    specialtyChoice === CUSTOM_SPECIALTY_VALUE ? customSpecialty.trim() : specialtyChoice;

  async function handleSubmitProfile(e: FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (!entityName.trim()) {
      setError('يرجى إدخال اسم العيادة أو المركز.');
      return;
    }
    if (!resolvedSpecialty) {
      setError('يرجى تحديد التخصص الطبي أو كتابته.');
      return;
    }
    setError('');
    setSavedMessage('');
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: fullName.trim(),
        entityName: entityName.trim(),
        phone: phone.trim(),
        clinicType,
        specialty: resolvedSpecialty,
      });
      setSavedMessage('تم حفظ بيانات الملف الشخصي والتخصص ونوع العيادة بنجاح.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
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
          ? 'تمت ترقية الحساب إلى مجموعة عيادات (بولي كلينيك) بنجاح.'
          : 'تم تحديث نوع العيادة إلى عيادة شخصية (طبيب واحد).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ الترقية.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDeleteAccount() {
    if (!onDeleteAccount) return;
    setError('');
    setSavedMessage('');
    if (needsPasswordPrompt && !deletePassword.trim()) {
      setError('يُرجى إدخال كلمة المرور الحالية لتأكيد حذف الحساب.');
      return;
    }
    setDeleting(true);
    try {
      await onDeleteAccount(deletePassword.trim() || undefined);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === ACCOUNT_REAUTH_PASSWORD_REQUIRED) {
        setNeedsPasswordPrompt(true);
        setError('يُرجى إدخال كلمة المرور الحالية لإتمام حذف الحساب.');
      } else {
        setError(msg || 'تعذر حذف الحساب. يُرجى المحاولة مرة أخرى.');
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-upgrade-title"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              {mode === 'profile' ? (
                <UserCheck className="h-4.5 w-4.5" />
              ) : (
                <TrendingUp className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h2
                id="profile-upgrade-title"
                className="font-display text-base font-bold text-slate-900"
              >
                {mode === 'profile' ? 'الملف الشخصي للطبيب' : 'متابعة وتطوير'}
              </h2>
              <p className="text-xs text-slate-500">
                {mode === 'profile'
                  ? 'تحديث بيانات الطبيب والتخصص ونوع العيادة أو إدارة الحساب'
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
        <div className="border-b border-slate-200/80 bg-slate-50/70 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('profile');
                setError('');
                setSavedMessage('');
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'profile'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              الملف الشخصي
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('upgrade');
                setError('');
                setSavedMessage('');
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'upgrade'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              متابعة وتطوير
            </button>
          </div>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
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
            <div className="space-y-5">
              <form onSubmit={handleSubmitProfile} className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>البريد الإلكتروني الموثّق</span>
                    <span className="font-mono font-semibold text-slate-800" dir="ltr">
                      {currentUser.email || '—'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                    <span>نوع العيادة الحالي</span>
                    <span className="font-semibold text-blue-800">
                      {currentUser.clinicType === 'polyclinic'
                        ? 'مجموعة عيادات (بولي كلينيك)'
                        : 'عيادة شخصية (طبيب واحد)'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                    <span>التخصص الطبي الحالي</span>
                    <span className="font-semibold text-blue-800">
                      {currentUser.specialty || 'غير محدد بعد'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                    تعديل نوع العيادة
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
                        <p className="text-[11px] text-slate-500">بولي كلينيك متعدد التخصصات</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-specialty"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    التخصص الطبي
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
                    اسم الطبيب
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

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    رقم الهاتف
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

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    إغلاق
                  </button>
                  <button
                    type="submit"
                    disabled={saving || deleting}
                    className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                  </button>
                </div>
              </form>

              {onDeleteAccount && (
                <div className="border-t border-slate-200 pt-4">
                  {!confirmDeleteOpen ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200/80 bg-red-50/45 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-red-900">حذف الحساب نهائياً</p>
                        <p className="mt-0.5 text-[11px] text-red-700/90">
                          مسح الحساب وجميع بيانات العيادة المرتبطة به من المنصة.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteOpen(true);
                          setError('');
                          setSavedMessage('');
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>مسح الحساب</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-red-300 bg-red-50/70 p-4">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                        <div className="text-xs text-red-900">
                          <p className="font-bold">تأكيد حذف الحساب نهائياً</p>
                          <p className="mt-1 leading-relaxed text-red-800">
                            سيؤدي هذا الإجراء إلى مسح حسابك وجميع الحجوزات والمصروفات والطلبات المرتبطة به نهائياً دون إمكانية استرجاعها.
                          </p>
                        </div>
                      </div>

                      {needsPasswordPrompt && (
                        <div>
                          <label
                            htmlFor="modal-delete-password"
                            className="mb-1 block text-[11px] font-semibold text-red-900"
                          >
                            أدخل كلمة المرور الحالية للتأكيد
                          </label>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-red-400" />
                            <input
                              id="modal-delete-password"
                              type="password"
                              dir="ltr"
                              value={deletePassword}
                              onChange={(e) => setDeletePassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-red-300 bg-white py-2 pr-9 pl-3 text-left text-xs text-slate-900 outline-none focus:border-red-600"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => {
                            setConfirmDeleteOpen(false);
                            setDeletePassword('');
                            setError('');
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          تراجع
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleConfirmDeleteAccount()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{deleting ? 'جاري المسح...' : 'تأكيد مسح الحساب نهائياً'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving
                    ? 'جاري التحديث...'
                    : clinicType === 'polyclinic'
                      ? 'تأكيد الترقية إلى بولي كلينيك'
                      : 'حفظ نظام العيادة'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
