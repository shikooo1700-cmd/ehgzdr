import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronDown, ShieldCheck, Star, Wrench, X } from 'lucide-react';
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
  type ReviewModalTarget,
} from './ServiceReviewsModal.tsx';

interface MaintenanceDropdownListProps {
  companies: MaintenanceCompany[];
  searchQuery: string;
  reviews: ServiceReview[];
  currentUserId?: string;
  canReview: boolean;
  focusEntityId?: string | null;
  onOpenReviews: (target: ReviewModalTarget) => void;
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

export function MaintenanceDropdownList({
  companies,
  searchQuery,
  reviews,
  currentUserId,
  canReview,
  focusEntityId,
  onOpenReviews,
  onCreateTicket,
}: MaintenanceDropdownListProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedDropdownId, setSelectedDropdownId] = useState<string>('all');
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    focusEntityId ? [focusEntityId] : companies[0]?.id ? [companies[0].id] : []
  );

  useEffect(() => {
    if (!focusEntityId) return;
    setSelectedCity('all');
    setSelectedDropdownId('all');
    setExpandedIds((prev) => (prev.includes(focusEntityId) ? prev : [...prev, focusEntityId]));
  }, [focusEntityId]);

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

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const c of companies) {
      if (c.city.trim()) set.add(c.city.trim());
    }
    return Array.from(set);
  }, [companies]);

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (selectedCity !== 'all' && c.city.trim() !== selectedCity) return false;
      if (selectedDropdownId !== 'all' && c.id !== selectedDropdownId) return false;
      if (effectiveSearch) {
        const hay = `${c.name} ${c.city} ${c.supportedEquipment.join(' ')} ${c.description}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [companies, selectedCity, selectedDropdownId, effectiveSearch]);

  function toggleDropdown(id: string) {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleDropdownSelect(nextId: string) {
    setSelectedDropdownId(nextId);
    if (nextId !== 'all') {
      setExpandedIds((prev) => (prev.includes(nextId) ? prev : [...prev, nextId]));
    }
  }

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
    <div className="space-y-4">
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800">
          <Check className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <section
        aria-label="قوائم شركات الصيانة"
        className="clinical-surface overflow-hidden rounded-2xl"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              شركات صيانة الأجهزة الطبية
            </h2>
            <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
              ({filteredCompanies.length})
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
            <div className="relative">
              <select
                aria-label="اختر شركة صيانة من القائمة المنسدلة"
                value={selectedDropdownId}
                onChange={(e) => handleDropdownSelect(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-blue-500/60 focus:border-blue-600 focus:bg-white sm:w-56"
              >
                <option value="all">كل شركات الصيانة ({companies.length})</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.city}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>

            <div className="relative">
              <select
                aria-label="تصفية شركات الصيانة حسب المدينة"
                value={selectedCity}
                onChange={(e) => {
                  setSelectedCity(e.target.value);
                  setSelectedDropdownId('all');
                }}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-blue-500/60 focus:border-blue-600 focus:bg-white sm:w-40"
              >
                <option value="all">كل المدن</option>
                {cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          </div>
        </div>

        {filteredCompanies.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {companies.length === 0 ? 'لا توجد شركات صيانة مسجلة حالياً.' : 'لا توجد شركات صيانة مطابقة'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80">
            {filteredCompanies.map((company, idx) => {
              const isExpanded =
                expandedIds.includes(company.id) || selectedDropdownId === company.id;
              const summary = computeEntityRatingSummary(
                company.rating,
                company.reviewCount,
                reviews,
                'maintenance' as ServiceEntityType,
                company.id,
                currentUserId
              );

              return (
                <div key={company.id} className="bg-white">
                  <button
                    type="button"
                    onClick={() => toggleDropdown(company.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`maintenance-dropdown-${company.id}`}
                    className={`group flex w-full items-center gap-3 px-4 py-3.5 text-right transition-colors sm:px-5 ${
                      isExpanded ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs">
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
                          <Wrench className="h-4 w-4 text-blue-700" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-slate-900">
                            {company.name}
                          </h3>
                          {company.emergency24h && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700">
                              <ShieldCheck className="h-3 w-3" />
                              طوارئ ٢٤ ساعة
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-amber-700">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                            {summary.averageRating.toFixed(1)}
                          </span>
                          <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
                            {company.servicePackages.length} باقات
                          </span>
                        </div>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {company.targetSpecialty ? `التخصص: ${company.targetSpecialty} · ` : ''}
                        {company.city} · استجابة {company.responseTime}
                        {company.supportedEquipment.length > 0
                          ? ` · ${company.supportedEquipment.join(' / ')}`
                          : ''}
                      </p>
                    </div>

                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                        isExpanded ? 'rotate-180 text-blue-700' : 'group-hover:text-slate-700'
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div
                      id={`maintenance-dropdown-${company.id}`}
                      className="border-t border-slate-200/75 bg-slate-50/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-white/80 px-4 py-2.5 sm:px-5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                          <span className="font-mono tabular-nums text-slate-700">
                            {company.phone}
                          </span>
                          <span aria-hidden="true">·</span>
                          <InlineStarSummary
                            summary={summary}
                            canReview={canReview}
                            onOpenReviews={() =>
                              onOpenReviews({
                                entityType: 'maintenance',
                                entityId: company.id,
                                entityName: company.name,
                                baseRating: company.rating,
                                baseReviewCount: company.reviewCount,
                              })
                            }
                          />
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenReviews({
                                entityType: 'maintenance',
                                entityId: company.id,
                                entityName: company.name,
                                baseRating: company.rating,
                                baseReviewCount: company.reviewCount,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-900 whitespace-nowrap"
                          >
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            <span>{canReview ? 'قيّم تجربتك' : 'التقييمات'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSuccessMsg('');
                              setSelectedCompany(company);
                              setEquipmentType(company.supportedEquipment[0] || 'كراسي الأسنان');
                              setPreferredDate(todayIso);
                            }}
                            className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                          >
                            طلب صيانة
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-200/60">
                        {company.servicePackages.map((pkg) => (
                          <div
                            key={pkg.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs transition-colors hover:bg-white/90 sm:px-5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {pkg.title}
                              </p>
                              <p className="truncate text-xs text-slate-500">{pkg.includes}</p>
                            </div>
                            <span className="font-mono text-sm font-semibold tabular-nums text-blue-700 whitespace-nowrap">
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
      </section>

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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">الأولوية</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as MaintenanceUrgency)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 outline-none focus:border-blue-600"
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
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
                  className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? 'جاري الإرسال...' : 'إرسال البلاغ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
