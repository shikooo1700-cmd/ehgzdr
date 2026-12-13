import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronDown, ChevronUp, ShieldCheck, Star, Wrench, X } from 'lucide-react';
import { MEDIA_ASSETS } from '../assets/media.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import type {
  MaintenanceCompany,
  MaintenanceUrgency,
  ServiceEntityType,
  ServiceReview,
} from '../types/dental.ts';
import {
  computeEntityRatingSummary,
  InlineStarSummary,
  ServiceReviewsModal,
  type ReviewModalTarget,
} from './ServiceReviewsModal.tsx';

interface MaintenanceDirectoryProps {
  companies: MaintenanceCompany[];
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
  onCreateTicket: (payload: {
    companyId: string;
    companyName: string;
    equipmentType: string;
    equipmentBrand: string;
    urgency: MaintenanceUrgency;
    preferredDate: string;
    description: string;
  }) => Promise<void>;
}

const EQUIPMENT_FILTERS = [
  'الكل',
  'كراسي الأسنان',
  'أجهزة الأشعة الرقمية',
  'أجهزة الأوتوكلاف',
  'التوربينات والهاندبيس',
];

export function MaintenanceDirectory({
  companies,
  searchQuery,
  reviews = [],
  currentUserId,
  canReview = false,
  onSaveReview,
  onDeleteReview,
  onCreateTicket,
}: MaintenanceDirectoryProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [equipmentFilter, setEquipmentFilter] = useState('الكل');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewModalTarget | null>(null);

  const { todayIso } = useCurrentDateIso();
  const [selectedCompany, setSelectedCompany] = useState<MaintenanceCompany | null>(null);
  const [equipmentType, setEquipmentType] = useState('كراسي الأسنان');
  const [equipmentBrand, setEquipmentBrand] = useState('');
  const [urgency, setUrgency] = useState<MaintenanceUrgency>('عاجل');
  const [preferredDate, setPreferredDate] = useState(todayIso);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (emergencyOnly && !c.emergency24h) return false;
      if (equipmentFilter !== 'الكل') {
        const matchEquip = c.supportedEquipment.some((eq) =>
          eq.includes(equipmentFilter.replace('أجهزة ', ''))
        );
        if (!matchEquip) return false;
      }
      if (effectiveSearch) {
        const hay = `${c.name} ${c.city} ${c.supportedEquipment.join(' ')} ${c.description}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [companies, equipmentFilter, emergencyOnly, effectiveSearch]);

  async function handleSubmitTicket(e: FormEvent) {
    e.preventDefault();
    if (!selectedCompany || !description.trim()) return;
    setSubmitting(true);
    try {
      await onCreateTicket({
        companyId: selectedCompany.id,
        companyName: selectedCompany.name,
        equipmentType,
        equipmentBrand: equipmentBrand.trim() || 'غير محدد',
        urgency,
        preferredDate,
        description: description.trim(),
      });
      setSuccessMsg(`تم إرسال بلاغ الصيانة إلى ${selectedCompany.name}.`);
      setSelectedCompany(null);
      setEquipmentBrand('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {EQUIPMENT_FILTERS.map((eq) => (
          <button
            key={eq}
            type="button"
            onClick={() => setEquipmentFilter(eq)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              equipmentFilter === eq
                ? 'bg-teal-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {eq}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setEmergencyOnly((v) => !v)}
          className={`rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            emergencyOnly
              ? 'border-rose-600 bg-rose-50 text-rose-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          طوارئ ٢٤ ساعة
        </button>
      </div>

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <Check className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Maintenance Companies List */}
      <div className="clinical-surface overflow-hidden rounded-2xl">
        {filteredCompanies.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {companies.length === 0 ? 'لا توجد شركات صيانة مسجلة حالياً.' : 'لا توجد شركات صيانة مطابقة'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredCompanies.map((company) => {
              const isExpanded = expandedId === company.id;
              const summary = computeEntityRatingSummary(
                company.rating,
                company.reviewCount,
                reviews,
                'maintenance',
                company.id,
                currentUserId
              );
              return (
                <div key={company.id} className="transition-colors hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs">
                        {!imgFailed ? (
                          <img
                            src={MEDIA_ASSETS.equipmentTech}
                            alt={company.name}
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Wrench className="h-4 w-4 text-teal-700" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{company.name}</h3>
                          <InlineStarSummary
                            summary={summary}
                            canReview={canReview}
                            onOpenReviews={() =>
                              setReviewTarget({
                                entityType: 'maintenance',
                                entityId: company.id,
                                entityName: company.name,
                                baseRating: company.rating,
                                baseReviewCount: company.reviewCount,
                              })
                            }
                          />
                          {company.emergency24h && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                              <ShieldCheck className="h-3 w-3" />
                              طوارئ ٢٤ ساعة
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {company.city} · {company.responseTime} ·{' '}
                          <span className="font-mono tabular-nums">{company.phone}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setReviewTarget({
                            entityType: 'maintenance',
                            entityId: company.id,
                            entityName: company.name,
                            baseRating: company.rating,
                            baseReviewCount: company.reviewCount,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-900 whitespace-nowrap"
                      >
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                        <span>{canReview ? 'قيّم' : 'التقييمات'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : company.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <span>الباقات</span>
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
                          setSelectedCompany(company);
                          setEquipmentType(company.supportedEquipment[0] || 'كراسي الأسنان');
                          setPreferredDate(todayIso);
                        }}
                        className="rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 whitespace-nowrap"
                      >
                        طلب صيانة
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
                      <div className="divide-y divide-slate-200/70">
                        {company.servicePackages.map((pkg) => (
                          <div
                            key={pkg.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900">{pkg.title}</span>
                              <span className="mr-2 text-slate-500">· {pkg.includes}</span>
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-teal-700 whitespace-nowrap">
                              {pkg.price.toLocaleString('en-US')} ج.م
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

      {/* Maintenance Ticket Modal */}
      {selectedCompany && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">فتح بلاغ صيانة</h3>
                <p className="text-xs text-slate-500">{selectedCompany.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCompany(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTicket} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">نوع الجهاز</label>
                  <select
                    value={equipmentType}
                    onChange={(e) => setEquipmentType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                  >
                    {selectedCompany.supportedEquipment.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">الموديل</label>
                  <input
                    type="text"
                    value={equipmentBrand}
                    onChange={(e) => setEquipmentBrand(e.target.value)}
                    placeholder="مثال: Sirona C8+"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">الأولوية</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as MaintenanceUrgency)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                  >
                    <option value="طارئ">طارئ</option>
                    <option value="عاجل">عاجل</option>
                    <option value="صيانة دورية">صيانة دورية</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">التاريخ المفضل</label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">وصف العطل</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اشرح العطل المطلوب صيانته..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedCompany(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {submitting ? 'جاري الإرسال...' : 'إرسال البلاغ'}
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
