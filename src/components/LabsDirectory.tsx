import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronDown, ChevronUp, FlaskConical, Star, X } from 'lucide-react';
import { MEDIA_ASSETS } from '../assets/media.ts';
import { shiftIsoDate, useCurrentDateIso } from '../utils/dateSync.ts';
import { parseNumericValue, sanitizeIntegerInput } from '../utils/numericInput.ts';
import type { DentalLab, ServiceEntityType, ServiceReview } from '../types/dental.ts';
import {
  computeEntityRatingSummary,
  InlineStarSummary,
  ServiceReviewsModal,
  type ReviewModalTarget,
} from './ServiceReviewsModal.tsx';

interface LabsDirectoryProps {
  labs: DentalLab[];
  searchQuery: string;
  reviews?: ServiceReview[];
  currentUserId?: string;
  canReview?: boolean;
  onSaveReview?: (payload: {
    entityType: ServiceEntityType;
    entityId: string;
    entityName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onCreateLabOrder: (payload: {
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
  }) => Promise<void>;
}

const SHADES = ['A1', 'A2', 'A3', 'A3.5', 'B1', 'B2', 'C1', 'BL1', 'BL2', 'BL3'];

export function LabsDirectory({
  labs,
  searchQuery,
  reviews = [],
  currentUserId,
  canReview = false,
  onSaveReview,
  onDeleteReview,
  onCreateLabOrder,
}: LabsDirectoryProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [digitalOnly, setDigitalOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewModalTarget | null>(null);

  const { todayIso } = useCurrentDateIso();
  const [selectedLab, setSelectedLab] = useState<DentalLab | null>(null);
  const [patientName, setPatientName] = useState('');
  const [toothNumbers, setToothNumbers] = useState('11, 21');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [shade, setShade] = useState('A2');
  const [unitCount, setUnitCount] = useState(2);
  const [unitCountInput, setUnitCountInput] = useState('2');
  const [digitalImpression, setDigitalImpression] = useState(true);
  const [dueDate, setDueDate] = useState(() => shiftIsoDate(todayIso, 4));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const filteredLabs = useMemo(() => {
    return labs.filter((lab) => {
      if (digitalOnly && !lab.digitalScanSupport) return false;
      if (effectiveSearch) {
        const hay = `${lab.name} ${lab.city} ${lab.specialties.join(' ')} ${lab.description}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [labs, digitalOnly, effectiveSearch]);

  const activeService =
    selectedLab?.pricing.find((p) => p.id === selectedServiceId) ||
    selectedLab?.pricing[0] ||
    null;
  const estimatedCost = activeService ? activeService.pricePerUnit * Math.max(1, unitCount) : 0;

  async function handleSubmitOrder(e: FormEvent) {
    e.preventDefault();
    if (!selectedLab || !activeService || !patientName.trim() || !toothNumbers.trim()) return;
    setSubmitting(true);
    try {
      await onCreateLabOrder({
        labId: selectedLab.id,
        labName: selectedLab.name,
        patientName: patientName.trim(),
        toothNumbers: toothNumbers.trim(),
        material: activeService.material,
        shade,
        digitalImpression,
        dueDate,
        unitCount: Math.max(1, unitCount),
        estimatedCost,
        notes: notes.trim(),
      });
      setSuccessMsg(`تم إرسال حالة ${patientName.trim()} إلى ${selectedLab.name}.`);
      setSelectedLab(null);
      setPatientName('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setDigitalOnly(false)}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            !digitalOnly
              ? 'bg-blue-700 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          كافة المعامل
        </button>
        <button
          type="button"
          onClick={() => setDigitalOnly(true)}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            digitalOnly
              ? 'bg-blue-700 text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          يدعم المسح الرقمي STL
        </button>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800">
          <Check className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Labs List */}
      <div className="clinical-surface overflow-hidden rounded-2xl">
        {filteredLabs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {labs.length === 0 ? 'لا توجد معامل فنية مسجلة حالياً.' : 'لا توجد معامل فنية مطابقة'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLabs.map((lab) => {
              const isExpanded = expandedId === lab.id;
              const summary = computeEntityRatingSummary(
                lab.rating,
                lab.reviewCount,
                reviews,
                'lab',
                lab.id,
                currentUserId
              );
              return (
                <div key={lab.id} className="transition-colors hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs">
                        {!imgFailed ? (
                          <img
                            src={MEDIA_ASSETS.labCadcam}
                            alt={lab.name}
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <FlaskConical className="h-4 w-4 text-blue-700" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{lab.name}</h3>
                          <InlineStarSummary
                            summary={summary}
                            canReview={canReview}
                            onOpenReviews={() =>
                              setReviewTarget({
                                entityType: 'lab',
                                entityId: lab.id,
                                entityName: lab.name,
                                baseRating: lab.rating,
                                baseReviewCount: lab.reviewCount,
                              })
                            }
                          />
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {lab.city} · التسليم خلال {lab.turnaroundDays} أيام ·{' '}
                          <span className="font-mono tabular-nums">{lab.phone}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setReviewTarget({
                            entityType: 'lab',
                            entityId: lab.id,
                            entityName: lab.name,
                            baseRating: lab.rating,
                            baseReviewCount: lab.reviewCount,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-900 whitespace-nowrap"
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                        <span>{canReview ? 'قيّم' : 'التقييمات'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : lab.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <span>الأسعار</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSuccessMsg('');
                          setSelectedLab(lab);
                          setSelectedServiceId(lab.pricing[0]?.id || '');
                          setDigitalImpression(lab.digitalScanSupport);
                          setDueDate(shiftIsoDate(todayIso, Math.max(1, lab.turnaroundDays || 4)));
                        }}
                        className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                      >
                        إرسال حالة
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                      <div className="divide-y divide-slate-200/70">
                        {lab.pricing.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900">{item.serviceName}</span>
                              <span className="mr-2 text-slate-500">
                                · {item.material} · ضمان {item.warrantyYears} سنوات
                              </span>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                              {item.pricePerUnit.toLocaleString('en-US')} ج.م
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lab Case Order Modal */}
      {selectedLab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  إرسال حالة للمعمل
                </h3>
                <p className="text-xs text-slate-500">{selectedLab.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLab(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">اسم المريض</label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="اسم المريض"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">أرقام الأسنان</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={toothNumbers}
                    onChange={(e) => setToothNumbers(e.target.value)}
                    placeholder="11, 21"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">التركيبة</label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
                  >
                    {selectedLab.pricing.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.serviceName} ({p.pricePerUnit.toLocaleString('en-US')} ج.م)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">الوحدات</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    autoComplete="off"
                    value={unitCountInput}
                    onChange={(e) => {
                      const cleaned = sanitizeIntegerInput(e.target.value);
                      setUnitCountInput(cleaned);
                      const parsed = parseNumericValue(cleaned);
                      if (parsed !== undefined) {
                        setUnitCount(Math.min(28, Math.max(1, Math.round(parsed))));
                      }
                    }}
                    onBlur={() => setUnitCountInput(String(unitCount))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">اللون</label>
                  <select
                    value={shade}
                    onChange={(e) => setShade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-blue-600"
                  >
                    {SHADES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">تاريخ التسليم</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={digitalImpression}
                      onChange={(e) => setDigitalImpression(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>مسح STL</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                <span className="text-slate-700">التكلفة التقديرية</span>
                <span className="font-mono font-bold tabular-nums text-blue-700">
                  {estimatedCost.toLocaleString('en-US')} ج.م
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedLab(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'جاري الإرسال...' : 'إرسال الحالة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ServiceReviewsModal
        target={reviewTarget}
        reviews={reviews}
        currentUserId={currentUserId}
        canReview={canReview}
        onClose={() => setReviewTarget(null)}
        onSaveReview={async (payload) => {
          if (onSaveReview) await onSaveReview(payload);
        }}
        onDeleteReview={async (reviewId) => {
          if (onDeleteReview) await onDeleteReview(reviewId);
        }}
      />
    </div>
  );
}
