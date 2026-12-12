import { useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Phone,
  Stethoscope,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type { AuthUser, ClinicType } from '../types/dental.ts';

export type ProfileOrUpgradeMode = 'profile' | 'upgrade';

interface DoctorProfileAndUpgradeModalProps {
  isOpen: boolean;
  initialMode: ProfileOrUpgradeMode;
  currentUser: AuthUser;
  onClose: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicType?: ClinicType;
  }) => Promise<void>;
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
  onClose,
  onSaveProfile,
}: DoctorProfileAndUpgradeModalProps) {
  const [mode, setMode] = useState<ProfileOrUpgradeMode>(initialMode);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [entityName, setEntityName] = useState(currentUser.entityName);
  const [phone, setPhone] = useState(currentUser.phone);
  const [clinicType, setClinicType] = useState<ClinicType>(
    currentUser.clinicType || 'single'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setFullName(currentUser.fullName);
      setEntityName(currentUser.entityName);
      setPhone(currentUser.phone);
      setClinicType(currentUser.clinicType || 'single');
      setError('');
      setSavedMessage('');
    }
  }, [isOpen, initialMode, currentUser]);

  if (!isOpen) return null;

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
    setError('');
    setSavedMessage('');
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: fullName.trim(),
        entityName: entityName.trim(),
        phone: phone.trim(),
        clinicType,
      });
      setSavedMessage('تم حفظ بيانات الملف الشخصي بنجاح.');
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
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
                  ? 'تحديث بيانات الطبيب والعيادة المرتبطة بحسابك'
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
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMessage}</span>
            </div>
          )}

          {mode === 'profile' ? (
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
                  <span className="font-semibold text-teal-800">
                    {currentUser.clinicType === 'polyclinic'
                      ? 'مجموعة عيادات (بولي كلينيك)'
                      : 'عيادة شخصية (طبيب واحد)'}
                  </span>
                </div>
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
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
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-10 pl-3.5 text-right font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-teal-600"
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
                  disabled={saving}
                  className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </button>
              </div>
            </form>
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
                          ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-teal-700 border border-slate-200/80">
                          <Icon className="h-4 w-4" />
                        </div>
                        {isCurrent && (
                          <span className="text-[11px] font-semibold text-teal-800">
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
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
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
                  className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60"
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
