import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Compass,
  GitMerge,
  Globe,
  GraduationCap,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Presentation,
  Stethoscope,
  Tag,
  Trash2,
} from 'lucide-react';
import { auth } from '../firebase.ts';
import { EGYPT_LOCATIONS, inferGovernorateFromAddress } from '../data/egyptLocations.ts';
import {
  createFirestoreMergerOffer,
  deleteFirestoreMergerOffer,
  subscribeActiveMergerOffers,
  subscribeMyMergerOffers,
  updateFirestoreMergerOfferStatus,
} from '../services/firestoreSync.ts';
import type {
  AuthUser,
  ClinicType,
  MergerOffer,
  MergerType,
  MergerVisibilityScope,
  NavSection,
} from '../types/dental.ts';
import { buildWhatsAppUrl } from '../utils/whatsapp.ts';

type DevelopmentMenuSection =
  | 'menu'
  | 'clinic-upgrade'
  | 'conferences'
  | 'courses'
  | 'merger'
  | 'used-market'
  | 'trips';

interface ClinicDevelopmentHubProps {
  currentUser: AuthUser;
  onNavigate: (section: NavSection) => void;
  onSaveProfile: (updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicType?: ClinicType;
  }) => Promise<void>;
}

const CONFERENCES = [
  {
    id: 'conf-cairo',
    title: 'مؤتمر القاهرة الدولي لطب الأسنان',
    date: '١٨ – ٢٠ يناير ٢٠٢٧',
    location: 'مركز المنارة للمؤتمرات · القاهرة',
    credits: '٢٤ ساعة معتمدة',
  },
  {
    id: 'conf-implant',
    title: 'ملتقى زراعة الأسنان والتركيبات الرقمية',
    date: '١١ – ١٢ فبراير ٢٠٢٧',
    location: 'مكتبة الإسكندرية · الإسكندرية',
    credits: '١٦ ساعة معتمدة',
  },
  {
    id: 'conf-aesthetic',
    title: 'الندوة السنوية لتجميل الأسنان والعدسات',
    date: '٥ مارس ٢٠٢٧',
    location: 'فندق سانت ريجيس · القاهرة',
    credits: '٨ ساعات معتمدة',
  },
];

const COURSES = [
  {
    id: 'course-endo',
    title: 'إتقان علاج الجذور بالميكروسكوب الإكلينيكي',
    duration: '٤ أيام · تدريب عملي',
    instructor: 'د. شريف العوضي',
    fee: '٦,٥٠٠ ج.م',
  },
  {
    id: 'course-implant',
    title: 'الدبلومة التطبيقية في زراعة الأسنان الفورية',
    duration: '٦ أسابيع · حالات حية',
    instructor: 'د. حاتم المنشاوي',
    fee: '١٤,٠٠٠ ج.م',
  },
  {
    id: 'course-dsd',
    title: 'تصميم الابتسامة الرقمي والتركيبات CAD/CAM',
    duration: '٣ أيام · ورشة عمل',
    instructor: 'د. ندى السعيد',
    fee: '٥,٢٠٠ ج.م',
  },
];

const TRIPS = [
  {
    id: 'trip-sharm',
    title: 'رحلة شرم الشيخ للأطباء والعائلات',
    date: '٢٢ – ٢٦ يناير ٢٠٢٧',
    details: '٤ ليالٍ · إقامة شاملة فندق ٥ نجوم + برنامج بحري',
    price: '٩,٨٠٠ ج.م / للفرد',
  },
  {
    id: 'trip-dahab',
    title: 'معسكر دهب والاستجمام البحري',
    date: '١٩ – ٢٢ فبراير ٢٠٢٧',
    details: '٣ ليالٍ · رحلات سنوركلينج وجلسات تعارف للأطباء',
    price: '٦,٤٠٠ ج.م / للفرد',
  },
  {
    id: 'trip-luxor',
    title: 'رحلة نايل كروز الأقصر وأسوان',
    date: '١٢ – ١٧ مارس ٢٠٢٧',
    details: '٥ ليالٍ · باخرة سياحية شاملة المزارات الأثرية',
    price: '١٣,٥٠٠ ج.م / للفرد',
  },
];

interface UsedMarketItem {
  id: string;
  title: string;
  condition: string;
  city: string;
  seller: string;
  price: string;
}

const INITIAL_USED_MARKET_ITEMS: UsedMarketItem[] = [];

export function ClinicDevelopmentHub({
  currentUser,
  onNavigate,
  onSaveProfile,
}: ClinicDevelopmentHubProps) {
  const inferredCity = useMemo(
    () => inferGovernorateFromAddress(currentUser.clinicAddress),
    [currentUser.clinicAddress]
  );

  const [activeView, setActiveView] = useState<DevelopmentMenuSection>('menu');
  const [entityNameDraft, setEntityNameDraft] = useState(currentUser.entityName);
  const [clinicTypeDraft, setClinicTypeDraft] = useState<ClinicType>(
    currentUser.clinicType || 'single'
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [registeredItems, setRegisteredItems] = useState<Record<string, boolean>>({});

  // Shared merger offers state
  const [activeMergerOffers, setActiveMergerOffers] = useState<MergerOffer[]>([]);
  const [myMergerOffers, setMyMergerOffers] = useState<MergerOffer[]>([]);
  const [mergerLoading, setMergerLoading] = useState(false);
  const [showMergerForm, setShowMergerForm] = useState(false);
  const [mergerCity, setMergerCity] = useState(inferredCity);
  const [mergerArea, setMergerArea] = useState('');
  const [mergerType, setMergerType] = useState<MergerType>('اندماج مع عيادات تخصصية');
  const [mergerScope, setMergerScope] = useState<MergerVisibilityScope>('all-governorates');
  const [mergerChairs, setMergerChairs] = useState('');
  const [mergerPhone, setMergerPhone] = useState(currentUser.phone || '');
  const [mergerNotes, setMergerNotes] = useState('');
  const [submittingMerger, setSubmittingMerger] = useState(false);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [confirmDeleteOfferId, setConfirmDeleteOfferId] = useState<string | null>(null);

  // Merger discovery filters
  const [mergerViewFilter, setMergerViewFilter] = useState<'all' | 'same-gov' | 'mine'>('all');
  const [selectedGovernorateFilter, setSelectedGovernorateFilter] = useState('الكل');
  const [selectedMergerTypeFilter, setSelectedMergerTypeFilter] = useState('الكل');

  const [usedItems, setUsedItems] = useState<UsedMarketItem[]>(INITIAL_USED_MARKET_ITEMS);
  const [showAddUsedForm, setShowAddUsedForm] = useState(false);
  const [usedTitle, setUsedTitle] = useState('');
  const [usedCondition, setUsedCondition] = useState('ممتازة');
  const [usedCity, setUsedCity] = useState(inferredCity);
  const [usedPrice, setUsedPrice] = useState('');

  const isPolyclinic = currentUser.clinicType === 'polyclinic';

  useEffect(() => {
    setMergerCity(inferredCity);
    setUsedCity(inferredCity);
  }, [inferredCity]);

  useEffect(() => {
    setMergerPhone(currentUser.phone || '');
  }, [currentUser.phone]);

  useEffect(() => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser || !currentUser.id) return;
    if (
      currentUser.role !== 'admin' &&
      currentUser.approvalStatus !== 'approved' &&
      !currentUser.invitedClinicOwnerId
    ) {
      return;
    }

    setMergerLoading(true);
    let activeResolved = false;
    let mineResolved = false;
    const markDone = () => {
      if (activeResolved && mineResolved) setMergerLoading(false);
    };

    const unsubActive = subscribeActiveMergerOffers(
      (offers) => {
        activeResolved = true;
        setActiveMergerOffers(offers);
        markDone();
      },
      () => {
        activeResolved = true;
        setErrorMessage('تعذر تحميل عروض الاندماج حالياً. يرجى التحقق من الاتصال.');
        markDone();
      }
    );

    const unsubMine = subscribeMyMergerOffers(
      currentUser.id,
      (offers) => {
        mineResolved = true;
        setMyMergerOffers(offers);
        markDone();
      },
      () => {
        mineResolved = true;
        markDone();
      }
    );

    return () => {
      unsubActive();
      unsubMine();
    };
  }, [currentUser.id, currentUser.role, currentUser.approvalStatus, currentUser.invitedClinicOwnerId]);

  const allMergedOffers = useMemo(() => {
    const map = new Map<string, MergerOffer>();
    for (const offer of myMergerOffers) map.set(offer.id, offer);
    for (const offer of activeMergerOffers) map.set(offer.id, offer);
    return Array.from(map.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }, [activeMergerOffers, myMergerOffers]);

  const sameGovOffersCount = useMemo(
    () => activeMergerOffers.filter((offer) => offer.city === inferredCity).length,
    [activeMergerOffers, inferredCity]
  );

  const filteredMergerOffers = useMemo(() => {
    const base =
      mergerViewFilter === 'mine'
        ? myMergerOffers
        : mergerViewFilter === 'same-gov'
          ? activeMergerOffers.filter((offer) => offer.city === inferredCity)
          : activeMergerOffers;

    return base.filter((offer) => {
      if (
        mergerViewFilter === 'all' &&
        selectedGovernorateFilter !== 'الكل' &&
        offer.city !== selectedGovernorateFilter
      ) {
        return false;
      }
      if (selectedMergerTypeFilter !== 'الكل' && offer.mergerType !== selectedMergerTypeFilter) {
        return false;
      }
      return true;
    });
  }, [
    activeMergerOffers,
    myMergerOffers,
    mergerViewFilter,
    inferredCity,
    selectedGovernorateFilter,
    selectedMergerTypeFilter,
  ]);

  const menuItems = [
    {
      id: 'stats',
      title: 'إحصائيات العيادة',
      icon: BarChart3,
      onClick: () => onNavigate('stats'),
    },
    {
      id: 'clinic-upgrade',
      title: 'ترقية العيادة',
      icon: ArrowUpCircle,
      onClick: () => {
        setStatusMessage('');
        setEntityNameDraft(currentUser.entityName);
        setClinicTypeDraft(currentUser.clinicType || 'single');
        setActiveView('clinic-upgrade');
      },
    },
    {
      id: 'conferences',
      title: 'مؤتمرات',
      icon: Presentation,
      onClick: () => {
        setStatusMessage('');
        setActiveView('conferences');
      },
    },
    {
      id: 'courses',
      title: 'كورسات',
      icon: GraduationCap,
      onClick: () => {
        setStatusMessage('');
        setActiveView('courses');
      },
    },
    {
      id: 'merger',
      title: 'اندماج',
      icon: GitMerge,
      onClick: () => {
        setStatusMessage('');
        setActiveView('merger');
      },
    },
    {
      id: 'used-market',
      title: 'used market',
      icon: Tag,
      onClick: () => {
        setStatusMessage('');
        setActiveView('used-market');
      },
    },
    {
      id: 'trips',
      title: 'week end',
      icon: Compass,
      onClick: () => {
        setStatusMessage('');
        setActiveView('trips');
      },
    },
  ];

  async function handleSaveClinicPlan(e: FormEvent, targetType: ClinicType) {
    e.preventDefault();
    if (!entityNameDraft.trim()) return;
    setSaving(true);
    setStatusMessage('');
    try {
      await onSaveProfile({
        displayName: currentUser.fullName,
        entityName: entityNameDraft.trim(),
        phone: currentUser.phone,
        clinicType: targetType,
      });
      setStatusMessage(
        targetType === 'polyclinic'
          ? 'تمت الترقية إلى مجموعة عيادات (بولي كلينيك) بنجاح.'
          : 'تم تحديث إعدادات العيادة بنجاح.'
      );
    } finally {
      setSaving(false);
    }
  }

  function toggleRegistration(id: string) {
    setRegisteredItems((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleMergerSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    if (!auth.currentUser) {
      setErrorMessage('يرجى تسجيل الدخول بحساب طبيب مفعّل لنشر عرض الاندماج.');
      return;
    }
    const parsedChairs = mergerChairs.trim() ? Number(mergerChairs.trim()) : undefined;
    setSubmittingMerger(true);
    try {
      await createFirestoreMergerOffer(currentUser.id, {
        doctorName: currentUser.fullName || 'طبيب',
        clinicName: currentUser.entityName || currentUser.fullName || 'عيادة طبية',
        specialty: currentUser.specialty,
        mergerType,
        city: mergerCity,
        area: mergerArea.trim() || undefined,
        scope: mergerScope,
        chairsCount:
          parsedChairs && Number.isFinite(parsedChairs) && parsedChairs >= 1
            ? parsedChairs
            : undefined,
        notes: mergerNotes.trim() || undefined,
        contactPhone: mergerPhone.trim() || undefined,
      });
      setStatusMessage(
        mergerScope === 'same-governorate'
          ? `تم نشر عرض الاندماج لمحافظة ${mergerCity} وإظهاره لجميع الأطباء.`
          : 'تم نشر عرض الاندماج وإظهاره لجميع الأطباء في كل المحافظات.'
      );
      setMergerNotes('');
      setMergerArea('');
      setMergerChairs('');
      setShowMergerForm(false);
      setMergerViewFilter('all');
      setSelectedGovernorateFilter('الكل');
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر نشر عرض الاندماج حالياً. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setSubmittingMerger(false);
    }
  }

  async function handleToggleOfferStatus(offer: MergerOffer) {
    setBusyOfferId(offer.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const nextStatus = offer.status === 'نشط' ? 'مغلق' : 'نشط';
      await updateFirestoreMergerOfferStatus(offer.id, nextStatus);
      setStatusMessage(
        nextStatus === 'مغلق' ? 'تم إغلاق عرض الاندماج.' : 'تمت إعادة فتح عرض الاندماج.'
      );
    } catch {
      setErrorMessage('تعذر تحديث حالة عرض الاندماج.');
    } finally {
      setBusyOfferId(null);
    }
  }

  async function handleDeleteOffer(offerId: string) {
    setBusyOfferId(offerId);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await deleteFirestoreMergerOffer(offerId);
      setConfirmDeleteOfferId(null);
      setStatusMessage('تم حذف عرض الاندماج بنجاح.');
    } catch {
      setErrorMessage('تعذر حذف عرض الاندماج.');
    } finally {
      setBusyOfferId(null);
    }
  }

  function handleAddUsedItem(e: FormEvent) {
    e.preventDefault();
    const cleanTitle = usedTitle.trim();
    const cleanPrice = usedPrice.trim();
    if (!cleanTitle || !cleanPrice) return;
    const newItem: UsedMarketItem = {
      id: `used-${Date.now()}`,
      title: cleanTitle,
      condition: usedCondition,
      city: usedCity.trim() || 'القاهرة',
      seller: currentUser.entityName || currentUser.fullName,
      price: cleanPrice,
    };
    setUsedItems((prev) => [newItem, ...prev]);
    setUsedTitle('');
    setUsedPrice('');
    setShowAddUsedForm(false);
    setStatusMessage('تمت إضافة الجهاز إلى قائمة used market بنجاح.');
  }

  if (activeView === 'menu') {
    return (
      <section aria-label="قائمة متابعة وتطوير" className="clinical-surface overflow-hidden rounded-2xl">
        <div className="border-b border-slate-200/80 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">متابعة وتطوير</h2>
        </div>

        <div className="divide-y divide-slate-100">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="group flex w-full items-center justify-between gap-3 px-5 py-4 text-right transition-colors hover:bg-blue-50/55"
              >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-blue-700 transition-colors group-hover:border-blue-300 group-hover:bg-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.title}</span>
                      {item.id === 'merger' && activeMergerOffers.length > 0 && (
                        <span className="rounded-lg bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800 tabular-nums">
                          {activeMergerOffers.length}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-blue-700" />
                </button>
              );
            })}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => {
          setStatusMessage('');
          setActiveView('menu');
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
      >
        <ArrowRight className="h-4 w-4 text-blue-700" />
        <span>العودة إلى قائمة متابعة وتطوير</span>
      </button>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
        >
          <span>{errorMessage}</span>
        </div>
      )}

      {activeView === 'clinic-upgrade' && (
        <form
          onSubmit={(e) => handleSaveClinicPlan(e, clinicTypeDraft)}
          className="clinical-surface space-y-4 rounded-2xl p-5 sm:p-6"
        >
          <div className="flex items-center gap-3 border-b border-slate-200/80 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">ترقية العيادة</h3>
              <p className="text-xs text-slate-500">اختيار وترقية نظام تشغيل العيادة المناسب</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setClinicTypeDraft('single')}
              className={`flex items-start gap-3 rounded-xl border p-4 text-right transition-colors ${
                clinicTypeDraft === 'single'
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <Stethoscope className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
              <div>
                <p className="text-sm font-bold text-slate-900">عيادة شخصية (طبيب واحد)</p>
                <p className="mt-0.5 text-xs text-slate-500">مناسبة للعيادات الفردية</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setClinicTypeDraft('polyclinic')}
              className={`flex items-start gap-3 rounded-xl border p-4 text-right transition-colors ${
                clinicTypeDraft === 'polyclinic'
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
              <div>
                <p className="text-sm font-bold text-slate-900">مجموعة عيادات (بولي كلينيك)</p>
                <p className="mt-0.5 text-xs text-slate-500">مركز يضم عدة أطباء وتخصصات</p>
              </div>
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              {clinicTypeDraft === 'polyclinic' ? 'اسم البولي كلينيك / المركز الطبي' : 'اسم العيادة'}
            </label>
            <input
              type="text"
              required
              value={entityNameDraft}
              onChange={(e) => setEntityNameDraft(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500">
              الحالة الحالية:{' '}
              <strong className="text-slate-800">
                {isPolyclinic ? 'بولي كلينيك مفعّل' : 'عيادة شخصية'}
              </strong>
            </span>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'جاري التحديث...' : 'حفظ الترقية'}
            </button>
          </div>
        </form>
      )}

      {activeView === 'conferences' && (
        <section className="clinical-surface overflow-hidden rounded-2xl">
          <div className="border-b border-slate-200/80 px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-slate-900">المؤتمرات الطبية</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {CONFERENCES.map((conf) => {
              const registered = Boolean(registeredItems[conf.id]);
              return (
                <div
                  key={conf.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="text-sm font-bold text-slate-900">{conf.title}</h4>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5 text-blue-700" />
                        {conf.date}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {conf.location}
                      </span>
                      <span>· {conf.credits}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRegistration(conf.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      registered
                        ? 'border border-sky-300 bg-sky-50 text-sky-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    {registered ? 'تم تسجيل الاهتمام' : 'تسجيل حضور'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeView === 'courses' && (
        <section className="clinical-surface overflow-hidden rounded-2xl">
          <div className="border-b border-slate-200/80 px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-slate-900">
              الكورسات التدريبية والورش العملية
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {COURSES.map((course) => {
              const registered = Boolean(registeredItems[course.id]);
              return (
                <div
                  key={course.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="text-sm font-bold text-slate-900">{course.title}</h4>
                    <p className="text-xs text-slate-500">
                      {course.instructor} · {course.duration} ·{' '}
                      <span className="font-mono font-semibold text-slate-700">{course.fee}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRegistration(course.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      registered
                        ? 'border border-sky-300 bg-sky-50 text-sky-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    {registered ? 'تم إرسال طلب الالتحاق' : 'حجز الكورس'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeView === 'merger' && (
        <section className="clinical-surface overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                عروض الاندماج والشراكات الطبية
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                تظهر عروض الاندماج لجميع الأطباء المعتمدين مع إمكانية التصفية لنفس المحافظة أو كل المحافظات
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMessage('');
                setStatusMessage('');
                setShowMergerForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showMergerForm ? 'إلغاء النشر' : 'نشر عرض اندماج'}</span>
            </button>
          </div>

          {showMergerForm && (
            <form
              onSubmit={handleMergerSubmit}
              className="space-y-4 border-b border-slate-200/80 bg-slate-50/70 p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    نوع الاندماج
                  </label>
                  <select
                    value={mergerType}
                    onChange={(e) => setMergerType(e.target.value as MergerType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="اندماج مع عيادات تخصصية">اندماج مع عيادات تخصصية</option>
                    <option value="انضمام لشبكة بولي كلينيك">انضمام لشبكة بولي كلينيك</option>
                    <option value="شراكة تشغيل وإدارة">شراكة تشغيل وإدارة</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    المحافظة
                  </label>
                  <select
                    value={mergerCity}
                    onChange={(e) => setMergerCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    {EGYPT_LOCATIONS.map((loc) => (
                      <option key={loc.city} value={loc.city}>
                        {loc.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    نطاق العرض المستهدف
                  </label>
                  <select
                    value={mergerScope}
                    onChange={(e) => setMergerScope(e.target.value as MergerVisibilityScope)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="all-governorates">كل المحافظات</option>
                    <option value="same-governorate">نفس المحافظة فقط</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    المنطقة / الحي (اختياري)
                  </label>
                  <input
                    type="text"
                    value={mergerArea}
                    maxLength={80}
                    onChange={(e) => setMergerArea(e.target.value)}
                    placeholder="مثال: مصر الجديدة / سموحة"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    عدد الكراسي (اختياري)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={mergerChairs}
                    onChange={(e) => setMergerChairs(e.target.value)}
                    placeholder="مثال: 3"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    رقم التواصل (واتساب / اتصال)
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={mergerPhone}
                    onChange={(e) => setMergerPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    dir="ltr"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  تفاصيل العرض (التخصصات المطلوبة وأهداف الشراكة)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={mergerNotes}
                  onChange={(e) => setMergerNotes(e.target.value)}
                  placeholder="اكتب نبذة عن حجم العيادة والتخصصات المطلوبة ونمط الاندماج..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingMerger}
                  className="rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                >
                  {submittingMerger ? 'جاري النشر...' : 'نشر عرض الاندماج'}
                </button>
              </div>
            </form>
          )}

          {/* Filter Strip: Same Governorate vs All Governorates vs My Offers */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white px-5 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMergerViewFilter('all');
                  setSelectedGovernorateFilter('الكل');
                }}
                aria-pressed={mergerViewFilter === 'all' && selectedGovernorateFilter === 'الكل'}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mergerViewFilter === 'all' && selectedGovernorateFilter === 'الكل'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>كل المحافظات</span>
                <span className="tabular-nums opacity-85">({activeMergerOffers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setMergerViewFilter('same-gov')}
                aria-pressed={mergerViewFilter === 'same-gov'}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mergerViewFilter === 'same-gov'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>نفس محافظتي ({inferredCity})</span>
                <span className="tabular-nums opacity-85">({sameGovOffersCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setMergerViewFilter('mine')}
                aria-pressed={mergerViewFilter === 'mine'}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mergerViewFilter === 'mine'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                }`}
              >
                <span>عروضي</span>
                <span className="tabular-nums opacity-85">({myMergerOffers.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mergerViewFilter === 'all' && (
                <select
                  aria-label="تصفية حسب المحافظة"
                  value={selectedGovernorateFilter}
                  onChange={(e) => setSelectedGovernorateFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600"
                >
                  <option value="الكل">تصفية محافظة: الكل</option>
                  {EGYPT_LOCATIONS.map((loc) => (
                    <option key={loc.city} value={loc.city}>
                      {loc.city}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="تصفية حسب نوع الاندماج"
                value={selectedMergerTypeFilter}
                onChange={(e) => setSelectedMergerTypeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600"
              >
                <option value="الكل">كل الأنواع</option>
                <option value="اندماج مع عيادات تخصصية">اندماج مع عيادات تخصصية</option>
                <option value="انضمام لشبكة بولي كلينيك">انضمام لشبكة بولي كلينيك</option>
                <option value="شراكة تشغيل وإدارة">شراكة تشغيل وإدارة</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {mergerLoading && allMergedOffers.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs font-medium text-slate-500">
                جاري تحميل عروض الاندماج...
              </div>
            ) : filteredMergerOffers.length === 0 ? (
              <div className="space-y-3 px-5 py-10 text-center">
                <p className="text-xs font-semibold text-slate-600">
                  {mergerViewFilter === 'mine'
                    ? 'لم تقم بنشر أي عروض اندماج بعد.'
                    : mergerViewFilter === 'same-gov'
                      ? `لا توجد عروض اندماج نشطة حالياً في محافظة ${inferredCity}. يمكنك استعراض «كل المحافظات» أو نشر أول عرض.`
                      : 'لا توجد عروض اندماج مطابقة للتصفية الحالية.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {mergerViewFilter === 'same-gov' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMergerViewFilter('all');
                        setSelectedGovernorateFilter('الكل');
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      عرض كل المحافظات
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMergerForm(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>نشر عرض اندماج</span>
                  </button>
                </div>
              </div>
            ) : (
              filteredMergerOffers.map((offer) => {
                const isMine = offer.ownerId === currentUser.id;
                const isSameGov = offer.city === inferredCity;
                const isBusy = busyOfferId === offer.id;
                const waUrl = offer.contactPhone
                  ? buildWhatsAppUrl(
                      offer.contactPhone,
                      `مرحباً د. ${offer.doctorName}، بخصوص عرض الاندماج الخاص بـ ${offer.clinicName} (${offer.city}) على منصة احجز.`
                    )
                  : '';
                const dateLabel = offer.createdAt
                  ? offer.createdAt.slice(0, 10)
                  : '';

                return (
                  <article key={offer.id} className="space-y-2.5 px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">
                            {offer.clinicName}
                          </h4>
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                            {offer.mergerType}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              offer.scope === 'all-governorates'
                                ? 'bg-sky-50 text-sky-800'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {offer.scope === 'all-governorates'
                              ? 'كل المحافظات'
                              : 'نفس المحافظة فقط'}
                          </span>
                          {offer.status === 'مغلق' && (
                            <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              مغلق
                            </span>
                          )}
                        </div>

                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">
                            د. {offer.doctorName}
                          </span>
                          {offer.specialty && <span>· {offer.specialty}</span>}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-blue-700" />
                            {offer.city}
                            {offer.area ? ` — ${offer.area}` : ''}
                            {isSameGov ? ' (نفس محافظتك)' : ''}
                          </span>
                          {offer.chairsCount && (
                            <span className="tabular-nums">· {offer.chairsCount} كراسي</span>
                          )}
                          {dateLabel && (
                            <span className="font-mono text-[11px] text-slate-400">
                              {dateLabel}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {offer.contactPhone && !isMine && (
                          <>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>واتساب</span>
                            </a>
                            <a
                              href={`tel:${offer.contactPhone.replace(/[^\d+]/g, '')}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Phone className="h-3.5 w-3.5 text-blue-700" />
                              <span>اتصال</span>
                            </a>
                          </>
                        )}

                        {isMine && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleOfferStatus(offer)}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              {offer.status === 'نشط' ? 'إغلاق العرض' : 'إعادة فتح'}
                            </button>
                            {confirmDeleteOfferId === offer.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteOffer(offer.id)}
                                  className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 whitespace-nowrap"
                                >
                                  تأكيد الحذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOfferId(null)}
                                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteOfferId(offer.id)}
                                aria-label="حذف عرض الاندماج"
                                className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50/70 p-1.5 text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {offer.notes && (
                      <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">
                        {offer.notes}
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {activeView === 'used-market' && (
        <section className="clinical-surface overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">used market</h3>
              <p className="text-xs text-slate-500">
                سوق بيع وشراء أجهزة ومعدات طب الأسنان المستعملة بين العيادات
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddUsedForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddUsedForm ? 'إلغاء' : 'عرض جهاز للبيع'}</span>
            </button>
          </div>

          {showAddUsedForm && (
            <form
              onSubmit={handleAddUsedItem}
              className="space-y-3 border-b border-slate-200/80 bg-slate-50/70 p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    اسم الجهاز / المعدة
                  </label>
                  <input
                    type="text"
                    required
                    value={usedTitle}
                    onChange={(e) => setUsedTitle(e.target.value)}
                    placeholder="مثال: كرسي أسنان مستعمل بحالة ممتازة"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    السعر المطلوب
                  </label>
                  <input
                    type="text"
                    required
                    value={usedPrice}
                    onChange={(e) => setUsedPrice(e.target.value)}
                    placeholder="مثال: ٤٥,٠٠٠ ج.م"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">الحالة</label>
                  <select
                    value={usedCondition}
                    onChange={(e) => setUsedCondition(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="كالجديد">كالجديد</option>
                    <option value="ممتازة">ممتازة</option>
                    <option value="جيدة جداً">جيدة جداً</option>
                    <option value="مستعمل — يحتاج صيانة بسيطة">مستعمل — يحتاج صيانة بسيطة</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">المدينة</label>
                  <input
                    type="text"
                    required
                    value={usedCity}
                    onChange={(e) => setUsedCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  نشر العرض
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {usedItems.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                لا توجد أجهزة مستعملة معروضة حالياً. يمكنك إضافة عرض من زر «عرض جهاز للبيع».
              </div>
            ) : (
              usedItems.map((item) => {
                const requested = Boolean(registeredItems[item.id]);
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-500">
                        {item.condition} · {item.city} · {item.seller} ·{' '}
                        <span className="font-mono font-semibold text-slate-700">{item.price}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleRegistration(item.id)}
                      className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        requested
                          ? 'border border-sky-300 bg-sky-50 text-sky-800'
                          : 'bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      {requested ? 'تم طلب المعاينة' : 'طلب معاينة / شراء'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {activeView === 'trips' && (
        <section className="clinical-surface overflow-hidden rounded-2xl">
          <div className="border-b border-slate-200/80 px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-slate-900">week end</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {TRIPS.map((trip) => {
              const booked = Boolean(registeredItems[trip.id]);
              return (
                <div
                  key={trip.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="text-sm font-bold text-slate-900">{trip.title}</h4>
                    <p className="text-xs text-slate-500">
                      {trip.date} · {trip.details} ·{' '}
                      <span className="font-mono font-semibold text-slate-700">{trip.price}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRegistration(trip.id)}
                    className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      booked
                        ? 'border border-sky-300 bg-sky-50 text-sky-800'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    {booked ? 'تم تسجيل طلب الحجز' : 'حجز / استفسار'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
