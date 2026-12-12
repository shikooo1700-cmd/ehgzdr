import { useEffect, useState, type FormEvent } from 'react';
import { Check, MessageSquareText, Star, Trash2, X } from 'lucide-react';
import type { ServiceEntityType, ServiceReview } from '../types/dental.ts';

const RATING_LABELS: Record<number, string> = {
  1: 'ضعيف',
  2: 'مقبول',
  3: 'جيد',
  4: 'جيد جداً',
  5: 'ممتاز',
};

const ENTITY_TYPE_LABELS: Record<ServiceEntityType, string> = {
  supplier: 'شركة توريد خامات',
  lab: 'معمل أسنان',
  maintenance: 'شركة صيانة أجهزة طبية',
};

export interface EntityRatingSummary {
  averageRating: number;
  totalReviews: number;
  doctorReviewsCount: number;
  entityReviews: ServiceReview[];
  myReview: ServiceReview | null;
}

export function computeEntityRatingSummary(
  baseRating: number,
  baseReviewCount: number,
  reviews: ServiceReview[],
  entityType: ServiceEntityType,
  entityId: string,
  currentUserId?: string
): EntityRatingSummary {
  const entityReviews = reviews.filter(
    (r) => r.entityType === entityType && r.entityId === entityId
  );
  const safeBaseCount = Math.max(0, baseReviewCount || 0);
  const safeBaseRating = Math.max(0, Math.min(5, baseRating || 0));
  const extraSum = entityReviews.reduce((acc, r) => acc + r.rating, 0);
  const totalReviews = safeBaseCount + entityReviews.length;
  const averageRating =
    totalReviews > 0
      ? Number(((safeBaseRating * safeBaseCount + extraSum) / totalReviews).toFixed(1))
      : safeBaseRating;
  const myReview = currentUserId
    ? entityReviews.find((r) => r.ownerId === currentUserId) || null
    : null;

  return {
    averageRating,
    totalReviews,
    doctorReviewsCount: entityReviews.length,
    entityReviews,
    myReview,
  };
}

interface InlineStarSummaryProps {
  summary: EntityRatingSummary;
  onOpenReviews: () => void;
  canReview: boolean;
  compact?: boolean;
}

export function InlineStarSummary({
  summary,
  onOpenReviews,
  canReview,
  compact = false,
}: InlineStarSummaryProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpenReviews();
      }}
      className="group/rate inline-flex items-center gap-1.5 text-xs text-slate-700 transition-colors duration-150 hover:text-teal-800 whitespace-nowrap shrink-0"
      title={canReview ? 'عرض التجارب وإضافة تقييم' : 'عرض تقييمات الأطباء'}
    >
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500 shrink-0" />
      <span className="font-mono font-bold tabular-nums text-slate-900">
        {summary.averageRating.toFixed(1)}
      </span>
      <span className="font-mono text-[11px] tabular-nums text-slate-500">
        ({summary.totalReviews})
      </span>
      {!compact && (
        <>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-medium text-teal-700 underline-offset-2 group-hover/rate:underline">
            {summary.myReview
              ? `تقييمك ${summary.myReview.rating}/5`
              : canReview
                ? 'قيّم تجربتك'
                : 'تجارب الأطباء'}
          </span>
        </>
      )}
    </button>
  );
}

export interface ReviewModalTarget {
  entityType: ServiceEntityType;
  entityId: string;
  entityName: string;
  baseRating: number;
  baseReviewCount: number;
}

interface ServiceReviewsModalProps {
  target: ReviewModalTarget | null;
  reviews: ServiceReview[];
  currentUserId?: string;
  canReview: boolean;
  onClose: () => void;
  onSaveReview: (payload: {
    entityType: ServiceEntityType;
    entityId: string;
    entityName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
}

export function ServiceReviewsModal({
  target,
  reviews,
  currentUserId,
  canReview,
  onClose,
  onSaveReview,
  onDeleteReview,
}: ServiceReviewsModalProps) {
  const summary = target
    ? computeEntityRatingSummary(
        target.baseRating,
        target.baseReviewCount,
        reviews,
        target.entityType,
        target.entityId,
        currentUserId
      )
    : null;

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!target || !summary) return;
    setRating(summary.myReview?.rating ?? 5);
    setComment(summary.myReview?.comment ?? '');
    setHoverRating(null);
    setConfirmDelete(false);
    setErrorMsg('');
    setSuccessMsg('');
  }, [target?.entityType, target?.entityId, summary?.myReview?.id]);

  if (!target || !summary) return null;

  const displayedStars = hoverRating ?? rating;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target || !canReview) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSaving(true);
    try {
      await onSaveReview({
        entityType: target.entityType,
        entityId: target.entityId,
        entityName: target.entityName,
        rating,
        comment: comment.trim(),
      });
      setSuccessMsg(
        summary?.myReview ? 'تم تحديث تقييمك بنجاح.' : 'شكراً لمشاركتك! تم نشر تقييمك بنجاح.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التقييم حالياً.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!summary?.myReview) return;
    setErrorMsg('');
    setSuccessMsg('');
    setDeleting(true);
    try {
      await onDeleteReview(summary.myReview.id);
      setRating(5);
      setComment('');
      setConfirmDelete(false);
      setSuccessMsg('تم حذف تقييمك.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف التقييم.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-reviews-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-teal-700">
              {ENTITY_TYPE_LABELS[target.entityType]}
            </p>
            <h3
              id="service-reviews-modal-title"
              className="mt-0.5 truncate font-display text-lg font-bold text-slate-900"
            >
              {target.entityName}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-slate-900">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                {summary.averageRating.toFixed(1)} / 5
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {summary.totalReviews} تقييم إجمالي
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-teal-800">
                {summary.doctorReviewsCount} تجربة مضافة من الأطباء
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Doctor Review Form */}
          {canReview ? (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    {summary.myReview ? 'تحديث تقييمك وتجربتك' : 'شارك تجربتك وقيّم الخدمة'}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    تقييمك يساعد الأطباء الآخرين على اختيار الجهات الأعلى التزاماً وجودة.
                  </p>
                </div>

                <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 whitespace-nowrap">
                  {RATING_LABELS[displayedStars]} ({displayedStars}/5)
                </span>
              </div>

              {/* Interactive Stars */}
              <div
                className="flex items-center gap-1.5"
                role="radiogroup"
                aria-label="اختر التقييم من 1 إلى 5 نجوم"
                onMouseLeave={() => setHoverRating(null)}
              >
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const isFilled = starValue <= displayedStars;
                  return (
                    <button
                      key={starValue}
                      type="button"
                      role="radio"
                      aria-checked={rating === starValue}
                      aria-label={`${starValue} من 5 نجوم - ${RATING_LABELS[starValue]}`}
                      onMouseEnter={() => setHoverRating(starValue)}
                      onClick={() => setRating(starValue)}
                      className="rounded-lg p-1.5 transition-transform duration-150 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    >
                      <Star
                        className={`h-7 w-7 transition-colors duration-150 ${
                          isFilled
                            ? 'fill-amber-400 text-amber-500'
                            : 'fill-slate-100 text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="service-review-comment" className="font-medium text-slate-700">
                    ملاحظاتك حول التجربة (اختياري)
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400">
                    {comment.length}/600
                  </span>
                </div>
                <textarea
                  id="service-review-comment"
                  rows={3}
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="اكتب رأيك في سرعة التوريد أو دقة التركيبات أو استجابة فريق الصيانة..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-700">{errorMsg}</p>
              )}

              {successMsg && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>{successMsg}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div>
                  {summary.myReview && !confirmDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف تقييمي</span>
                    </button>
                  )}
                  {summary.myReview && confirmDelete && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={handleDelete}
                        className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {deleting ? 'جاري الحذف...' : 'تأكيد الحذف'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <span>
                    {saving
                      ? 'جاري الحفظ...'
                      : summary.myReview
                        ? 'تحديث التقييم'
                        : 'نشر التقييم'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              إضافة التقييمات متاحة لحسابات الأطباء المعتمدة لمشاركة تجاربهم العملية.
            </div>
          )}

          {/* Published Doctor Experiences */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900">
                <MessageSquareText className="h-4 w-4 text-teal-700" />
                <span>تجارب الأطباء</span>
              </h4>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {summary.entityReviews.length} مراجعة
              </span>
            </div>

            {summary.entityReviews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                لا توجد مراجعات مضافة من الأطباء حتى الآن — شارك تجربتك الأولى أعلاه.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.entityReviews.map((review) => {
                  const isMine = currentUserId && review.ownerId === currentUserId;
                  const formattedDate = (review.updatedAt || review.createdAt).slice(0, 10);
                  return (
                    <div key={review.id} className="py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900">{review.authorName}</span>
                            {review.authorEntity && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-slate-500">{review.authorEntity}</span>
                              </>
                            )}
                            {isMine && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="font-semibold text-teal-700">تقييمك</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-0.5" aria-label={`${review.rating} من 5`}>
                            {[1, 2, 3, 4, 5].map((idx) => (
                              <Star
                                key={idx}
                                className={`h-3.5 w-3.5 ${
                                  idx <= review.rating
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'fill-slate-100 text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            {formattedDate}
                          </span>
                        </div>
                      </div>

                      {review.comment ? (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          {review.comment}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          تقييم بالنجوم بدون تعليق نصي ({RATING_LABELS[review.rating]})
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
