import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  Search,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import {
  lookupFirestoreBookingTracker,
  normalizeTrackingCode,
} from '../services/firestoreSync.ts';
import type { BookingStatus, BookingTrackerRecord } from '../types/dental.ts';

export interface SavedTrackingHint {
  trackingCode: string;
  phoneLast4: string;
  clinicName: string;
  date: string;
  timeSlot: string;
}

const RECENT_CODES_KEY = 'sanad_recent_booking_trackers';

export function loadRecentTrackingHints(): SavedTrackingHint[] {
  try {
    const raw = localStorage.getItem(RECENT_CODES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedTrackingHint[];
    return Array.isArray(parsed)
      ? parsed.filter((x) => x && typeof x.trackingCode === 'string' && typeof x.phoneLast4 === 'string').slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentTrackingHint(hint: SavedTrackingHint): void {
  try {
    const prev = loadRecentTrackingHints();
    const next = [
      hint,
      ...prev.filter((item) => item.trackingCode !== hint.trackingCode),
    ].slice(0, 5);
    localStorage.setItem(RECENT_CODES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function getTrackerStatusMeta(status: BookingStatus): {
  title: string;
  description: string;
  badgeClass: string;
  stepIndex: number;
} {
  switch (status) {
    case 'في الانتظار':
      return {
        title: 'بانتظار موافقة العيادة',
        description: 'تم استلام طلب حجزك بنجاح وهو الآن قيد مراجعة وتأكيد استقبال العيادة.',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
        stepIndex: 0,
      };
    case 'مؤكد':
      return {
        title: 'الحجز مؤكد',
        description: 'تم تأكيد موعدك في جدول العيادة، يرجى الحضور قبل الموعد بـ 10 دقائق.',
        badgeClass: 'border-blue-200 bg-blue-50 text-blue-900',
        stepIndex: 1,
      };
    case 'قيد الكشف':
      return {
        title: 'قيد الكشف الآن',
        description: 'أنت الآن في مرحلة الكشف أو الإجراء داخل العيادة.',
        badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
        stepIndex: 2,
      };
    case 'مكتمل':
      return {
        title: 'تمت الزيارة بنجاح',
        description: 'تم إكمال موعدك بنجاح، نتمنى لك دوام الصحة والعافية.',
        badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-900',
        stepIndex: 3,
      };
    case 'ملغي':
    default:
      return {
        title: 'تم إلغاء الموعد',
        description: 'هذا الحجز ملغي حالياً. يمكنك حجز موعد جديد في أي وقت من صفحة البحث.',
        badgeClass: 'border-rose-200 bg-rose-50 text-rose-900',
        stepIndex: -1,
      };
  }
}

const PROGRESS_STEPS = [
  { label: 'تم الإرسال' },
  { label: 'مؤكد' },
  { label: 'قيد الكشف' },
  { label: 'مكتمل' },
];

interface BookingTrackerModalProps {
  isOpen: boolean;
  initialCode?: string;
  initialPhoneLast4?: string;
  onClose: () => void;
}

export function BookingTrackerModal({
  isOpen,
  initialCode = '',
  initialPhoneLast4 = '',
  onClose,
}: BookingTrackerModalProps) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [phoneLast4Input, setPhoneLast4Input] = useState(initialPhoneLast4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BookingTrackerRecord | null>(null);
  const [recentHints, setRecentHints] = useState<SavedTrackingHint[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  async function runLookup(rawCode: string, rawLast4: string) {
    setError('');
    setLoading(true);
    try {
      const found = await lookupFirestoreBookingTracker(rawCode, rawLast4);
      if (!found) {
        setResult(null);
        setError('لم يتم العثور على حجز بهذا الرمز. تأكد من الرمز أو أن العيادة لم تقم بحذف الحجز.');
        return;
      }
      setResult(found);
      saveRecentTrackingHint({
        trackingCode: found.trackingCode,
        phoneLast4: found.phoneLast4,
        clinicName: found.clinicName,
        date: found.date,
        timeSlot: found.timeSlot,
      });
      setRecentHints(loadRecentTrackingHints());
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'تعذر البحث عن الحجز حالياً، يرجى المحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setRecentHints(loadRecentTrackingHints());
    setError('');
    setCopiedCode(false);
    if (initialCode && initialPhoneLast4) {
      setCodeInput(initialCode);
      setPhoneLast4Input(initialPhoneLast4);
      void runLookup(initialCode, initialPhoneLast4);
    } else if (initialCode) {
      setCodeInput(initialCode);
      setResult(null);
    } else {
      setResult(null);
    }
  }, [isOpen, initialCode, initialPhoneLast4]);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runLookup(codeInput, phoneLast4Input);
  }

  const statusMeta = result ? getTrackerStatusMeta(result.status) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-tracker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-l from-blue-50/75 via-white to-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
              <Search className="h-5 w-5" />
            </div>
            <div>
              <h2 id="booking-tracker-title" className="font-display text-base font-bold text-slate-900">
                متابعة حالة الحجز
              </h2>
              <p className="text-xs text-slate-500">
                أدخل رمز المتابعة وآخر 4 أرقام من الهاتف لمعرفة أحدث حالة وموعد
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة متابعة الحجز"
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  رمز المتابعة
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={codeInput}
                  onChange={(e) => setCodeInput(normalizeTrackingCode(e.target.value))}
                  placeholder="SND-XXXXXX"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2.5 text-center font-mono text-sm font-bold tracking-wider uppercase text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  آخر 4 أرقام للهاتف
                </label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={4}
                  value={phoneLast4Input}
                  onChange={(e) => setPhoneLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2.5 text-center font-mono text-sm font-bold tracking-widest text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>جاري التحقق...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>عرض حالة الحجز</span>
                </>
              )}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {result && statusMeta && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                  >
                    {result.status === 'ملغي' ? (
                      <XCircle className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>{statusMeta.title}</span>
                  </span>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {statusMeta.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(result.trackingCode).then(() => {
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold text-slate-800 hover:border-blue-300 hover:text-blue-700"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-sky-600" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
                  <span>{result.trackingCode}</span>
                </button>
              </div>

              {statusMeta.stepIndex >= 0 && (
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {PROGRESS_STEPS.map((step, idx) => {
                    const reached = idx <= statusMeta.stepIndex;
                    return (
                      <div key={step.label} className="text-center">
                        <div
                          className={`mx-auto mb-1.5 h-1.5 rounded-full transition-colors ${
                            reached ? 'bg-blue-700' : 'bg-slate-200'
                          }`}
                        />
                        <span
                          className={`block text-[10px] font-semibold ${
                            reached ? 'text-blue-900' : 'text-slate-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-medium text-slate-400">العيادة والطبيب</span>
                    <span className="block truncate font-bold text-slate-900">{result.clinicName}</span>
                    <span className="block truncate text-[11px] text-slate-600">
                      {result.doctorName.split('—')[0].trim()}
                      {result.specialty ? ` · ${result.specialty}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-medium text-slate-400">الموعد المعتمد</span>
                    <span className="block font-mono font-bold tabular-nums text-slate-900">
                      {result.date}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-sky-800">
                      <Clock className="h-3 w-3" />
                      <span>{result.timeSlot}</span>
                      <span className="font-sans font-normal text-slate-500">· {result.chairNumber}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => void runLookup(result.trackingCode, result.phoneLast4)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-800"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                  <span>تحديث الحالة الآن</span>
                </button>
              </div>
            </div>
          )}

          {recentHints.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-[11px] font-bold text-slate-500">
                حجوزاتك الأخيرة على هذا الجهاز:
              </p>
              <div className="space-y-1.5">
                {recentHints.map((hint) => (
                  <button
                    key={hint.trackingCode}
                    type="button"
                    onClick={() => {
                      setCodeInput(hint.trackingCode);
                      setPhoneLast4Input(hint.phoneLast4);
                      void runLookup(hint.trackingCode, hint.phoneLast4);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-right transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-bold text-slate-900">
                        {hint.clinicName}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-slate-500">
                        {hint.date} · {hint.timeSlot}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-blue-800">
                      {hint.trackingCode}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
