import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import { DOCTOR_PORTRAITS, MEDIA_ASSETS } from '../assets/media.ts';
import { EGYPT_LOCATIONS, getAreasForCity } from '../data/egyptLocations.ts';
import {
  DOCTORS_DIRECTORY,
  MEDICAL_SPECIALTIES,
} from '../data/seedData.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import type { BookedSlotEntry, DoctorProfile, PatientBooking } from '../types/dental.ts';
import {
  formatTimeArabic12h,
  getDayScheduleForDate,
  getSlotsForDate,
  getUpcomingWorkingDays,
  resolveEffectiveWorkingSchedule,
  WEEKDAYS_META,
} from '../utils/workingSchedule.ts';

function normalizeArabicText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\bدكتور\b|\bد\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getInitials(name: string): string {
  const cleaned = name.replace(/د\.|دكتور/g, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'د';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

export interface VisitorBookDoctorPayload {
  doctorName: string;
  date?: string;
  timeSlot?: string;
  chairNumber?: string;
  consultationFee?: number;
  clinicProfile?: DoctorProfile;
}

export interface VisitorHomeAction {
  type: 'focus-search' | 'show-all';
  seq: number;
}

interface DoctorSearchHomeProps {
  bookings: PatientBooking[];
  bookedSlots?: BookedSlotEntry[];
  registeredDoctors?: DoctorProfile[];
  excludedDoctorIds?: string[];
  excludedDoctorNames?: string[];
  externalQuery?: string;
  visitorAction?: VisitorHomeAction | null;
  onViewStateChange?: (state: {
    showingResults: boolean;
    doctorsCount: number;
    specialtiesCount: number;
  }) => void;
  onBookDoctor: (payload: VisitorBookDoctorPayload) => void;
  onOpenBookingTracker?: () => void;
}

export function DoctorSearchHome({
  bookings,
  bookedSlots = [],
  registeredDoctors = [],
  excludedDoctorIds = [],
  excludedDoctorNames = [],
  externalQuery = '',
  visitorAction = null,
  onViewStateChange,
  onBookDoctor,
  onOpenBookingTracker,
}: DoctorSearchHomeProps) {
  const { todayIso, tomorrowIso } = useCurrentDateIso();
  const [searchInput, setSearchInput] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('الكل');
  const [selectedCity, setSelectedCity] = useState<string>('كل المدن');
  const [selectedArea, setSelectedArea] = useState<string>('كل المناطق');
  const [searchTriggered, setSearchTriggered] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [previewImgFailed, setPreviewImgFailed] = useState(false);
  const [failedPortraits, setFailedPortraits] = useState<Record<string, boolean>>({});
  const [activeDoctorProfile, setActiveDoctorProfile] = useState<DoctorProfile | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchConsoleRef = useRef<HTMLElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);

  const effectiveQuery = searchInput.trim() || externalQuery.trim();
  const shouldShowResults =
    searchTriggered ||
    Boolean(effectiveQuery) ||
    selectedSpecialty !== 'الكل' ||
    selectedCity !== 'كل المدن' ||
    selectedArea !== 'كل المناطق';

  const allDoctors = useMemo<DoctorProfile[]>(() => {
    const merged: DoctorProfile[] = [];
    const knownLabels = new Set<string>();
    const knownNames = new Set<string>();
    const excludedIdSet = new Set(excludedDoctorIds.map((id) => id.trim()).filter(Boolean));
    const excludedNameSet = new Set(
      excludedDoctorNames.map((n) => normalizeArabicText(n)).filter(Boolean)
    );

    const isExcludedDoctor = (docItem: DoctorProfile) => {
      if (excludedIdSet.has(docItem.id)) return true;
      if (docItem.ownerId && excludedIdSet.has(docItem.ownerId)) return true;
      if (
        excludedIdSet.has(`doc_${docItem.id}`) ||
        excludedIdSet.has(docItem.id.replace(/^(doc_|local_doc_)/, ''))
      ) {
        return true;
      }
      return false;
    };

    const pushDoctor = (docItem: DoctorProfile) => {
      if (isExcludedDoctor(docItem)) return;
      const labelKey = normalizeArabicText(docItem.fullLabel);
      const nameKey = normalizeArabicText(docItem.name);
      if (labelKey && knownLabels.has(labelKey)) return;
      if (labelKey) knownLabels.add(labelKey);
      if (nameKey) knownNames.add(nameKey);
      merged.push(docItem);
    };

    for (const d of DOCTORS_DIRECTORY) pushDoctor(d);
    for (const d of registeredDoctors) pushDoctor(d);

    let extraIdx = 1;
    for (const b of bookings) {
      const label = b.doctorName?.trim();
      if (!label) continue;
      const [namePart, specPart] = label.split('—').map((s) => s.trim());
      const normLabel = normalizeArabicText(label);
      const normName = normalizeArabicText(namePart || label);
      if (
        (normLabel && excludedNameSet.has(normLabel)) ||
        (normName && excludedNameSet.has(normName))
      ) {
        continue;
      }
      if (knownLabels.has(normLabel) || (normName && knownNames.has(normName))) continue;
      knownLabels.add(normLabel);
      if (normName) knownNames.add(normName);

      const isDentalSub =
        !specPart || /أسنان|جذور|تقويم|زراعة|تركيبات|فم/i.test(specPart);
      const normalizedSpecialty = isDentalSub ? 'أسنان' : specPart;
      merged.push({
        id: `doc-extra-${extraIdx++}`,
        fullLabel: label,
        name: namePart || label,
        title: specPart ? `طبيب ${specPart}` : 'طبيب أسنان',
        specialty: normalizedSpecialty,
        city: 'القاهرة',
        area: 'العيادة الرئيسية',
        chairNumber: b.chairNumber || 'عيادة 1',
        experienceYears: 6,
        consultationFee: 350,
        rating: 4.8,
        reviewCount: 42,
        workingDays: 'السبت — الخميس',
        workingHours: '10:00 ص — 08:00 م',
        languages: ['العربية', 'الإنجليزية'],
        qualifications: 'بكالوريوس الطب والجراحة',
        bio: 'رعاية طبية تشخيصية وعلاجية وفق أحدث المعايير المعتمدة.',
        phone: '',
      });
    }

    return merged;
  }, [bookings, registeredDoctors, excludedDoctorIds, excludedDoctorNames]);

  const specialties = useMemo(() => {
    const base: string[] = [...MEDICAL_SPECIALTIES];
    const seen = new Set(base);
    const extras = allDoctors
      .map((d) => d.specialty)
      .filter((spec) => {
        if (!spec || seen.has(spec)) return false;
        seen.add(spec);
        return true;
      });
    return ['الكل', ...base, ...extras];
  }, [allDoctors]);

  const cities = useMemo(() => {
    const baseCities = EGYPT_LOCATIONS.map((item) => item.city);
    const seen = new Set(baseCities);
    const extras = allDoctors
      .map((d) => d.city)
      .filter((city) => {
        if (!city || seen.has(city)) return false;
        seen.add(city);
        return true;
      });
    return ['كل المدن', ...baseCities, ...extras];
  }, [allDoctors]);

  const areas = useMemo(() => {
    if (selectedCity === 'كل المدن') {
      const doctorAreas = Array.from(new Set(allDoctors.map((d) => d.area).filter(Boolean)));
      return ['كل المناطق', ...doctorAreas];
    }
    const baseAreas = getAreasForCity(selectedCity);
    const seen = new Set(baseAreas);
    const extras = allDoctors
      .filter((d) => normalizeArabicText(d.city) === normalizeArabicText(selectedCity))
      .map((d) => d.area)
      .filter((area) => {
        if (!area || seen.has(area)) return false;
        seen.add(area);
        return true;
      });
    return ['كل المناطق', ...baseAreas, ...extras];
  }, [allDoctors, selectedCity]);

  const doctorAvailability = useMemo(() => {
    const map = new Map<
      string,
      {
        todayOpen: string[];
        tomorrowOpen: string[];
        todayClosed: boolean;
        tomorrowClosed: boolean;
        nextLabel: string;
        nextDate: string;
        nextSlot: string;
        nextOpenSlots: string[];
        nextOpenDate: string;
        nextOpenDayLabel: string;
        hasAvailableWithinWindow: boolean;
      }
    >();

    for (const doc of allDoctors) {
      const takenByDate = new Map<string, Set<string>>();
      const markTaken = (dateStr: string, slot: string) => {
        let set = takenByDate.get(dateStr);
        if (!set) {
          set = new Set<string>();
          takenByDate.set(dateStr, set);
        }
        set.add(slot);
      };
      for (const b of bookings) {
        if (b.doctorName !== doc.fullLabel || b.status === 'ملغي') continue;
        markTaken(b.date, b.timeSlot);
      }
      for (const s of bookedSlots) {
        if (s.doctorName !== doc.fullLabel) continue;
        if (doc.ownerId && s.ownerId !== doc.ownerId) continue;
        markTaken(s.date, s.timeSlot);
      }

      const docEffectiveSchedule = resolveEffectiveWorkingSchedule(
        doc.workingSchedule,
        doc.workingDays,
        doc.workingHours
      );
      const todaySchedule = getDayScheduleForDate(todayIso, docEffectiveSchedule);
      const tomorrowSchedule = getDayScheduleForDate(tomorrowIso, docEffectiveSchedule);
      const todayClosed = !todaySchedule?.enabled;
      const tomorrowClosed = !tomorrowSchedule?.enabled;

      const takenToday = takenByDate.get(todayIso);
      const takenTomorrow = takenByDate.get(tomorrowIso);

      const todayOpen = getSlotsForDate(todayIso, docEffectiveSchedule).filter(
        (slot) => !takenToday?.has(slot)
      );
      const tomorrowOpen = getSlotsForDate(tomorrowIso, docEffectiveSchedule).filter(
        (slot) => !takenTomorrow?.has(slot)
      );

      const upcomingDays = getUpcomingWorkingDays(
        todayIso,
        tomorrowIso,
        docEffectiveSchedule,
        14,
        14
      );

      let nextLabel = 'لا توجد مواعيد متاحة حالياً';
      let nextDate = upcomingDays[0]?.iso || todayIso;
      let nextSlot = upcomingDays[0]?.slots[0] || '';
      let nextOpenSlots: string[] = [];
      let nextOpenDate = nextDate;
      let nextOpenDayLabel = upcomingDays[0]?.displayLabel || '';
      let hasAvailableWithinWindow = false;

      for (const day of upcomingDays) {
        const takenSet = takenByDate.get(day.iso);
        const openSlots = day.slots.filter((slot) => !takenSet?.has(slot));
        if (openSlots.length > 0) {
          nextDate = day.iso;
          nextSlot = openSlots[0];
          nextOpenSlots = openSlots;
          nextOpenDate = day.iso;
          nextOpenDayLabel = day.displayLabel;
          nextLabel =
            day.iso === todayIso
              ? `اليوم الساعة ${nextSlot}`
              : day.iso === tomorrowIso
                ? `غداً الساعة ${nextSlot}`
                : `${day.dayLabel} ${day.shortDate} الساعة ${nextSlot}`;
          hasAvailableWithinWindow = true;
          break;
        }
      }

      map.set(doc.fullLabel, {
        todayOpen,
        tomorrowOpen,
        todayClosed,
        tomorrowClosed,
        nextLabel,
        nextDate,
        nextSlot,
        nextOpenSlots,
        nextOpenDate,
        nextOpenDayLabel,
        hasAvailableWithinWindow,
      });
    }

    return map;
  }, [allDoctors, bookings, bookedSlots, todayIso, tomorrowIso]);

  const filteredDoctors = useMemo(() => {
    const normQuery = normalizeArabicText(effectiveQuery);
    return allDoctors.filter((doc) => {
      if (selectedSpecialty !== 'الكل' && doc.specialty !== selectedSpecialty) {
        return false;
      }
      const normAddress = normalizeArabicText(doc.clinicAddress || '');
      if (selectedCity !== 'كل المدن') {
        const normCity = normalizeArabicText(selectedCity);
        if (
          normalizeArabicText(doc.city) !== normCity &&
          !normAddress.includes(normCity)
        ) {
          return false;
        }
      }
      if (selectedArea !== 'كل المناطق') {
        const normArea = normalizeArabicText(selectedArea);
        if (
          normalizeArabicText(doc.area) !== normArea &&
          !normAddress.includes(normArea)
        ) {
          return false;
        }
      }
      if (!normQuery) return true;

      const searchable = normalizeArabicText(
        `${doc.name} ${doc.fullLabel} ${doc.title} ${doc.specialty} ${doc.clinicName || ''} ${doc.clinicAddress || ''} ${doc.city} ${doc.area}`
      );
      return normQuery.split(' ').every((token) => searchable.includes(token));
    });
  }, [
    allDoctors,
    effectiveQuery,
    selectedSpecialty,
    selectedCity,
    selectedArea,
  ]);

  const MAX_SEARCH_RESULTS = 20;
  const visibleDoctors = useMemo(
    () => filteredDoctors.slice(0, MAX_SEARCH_RESULTS),
    [filteredDoctors]
  );

  const featuredDoctors = useMemo(
    () => [...allDoctors].sort((a, b) => b.rating - a.rating).slice(0, 4),
    [allDoctors]
  );

  const quickSpecialties = useMemo(
    () => specialties.slice(0, 9),
    [specialties]
  );

  useEffect(() => {
    onViewStateChange?.({
      showingResults: shouldShowResults,
      doctorsCount: allDoctors.length,
      specialtiesCount: Math.max(specialties.length - 1, 0),
    });
  }, [shouldShowResults, allDoctors.length, specialties.length, onViewStateChange]);

  useEffect(() => {
    if (!visitorAction) return;
    if (visitorAction.type === 'focus-search') {
      searchConsoleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);
      return;
    }
    if (visitorAction.type === 'show-all') {
      setSearchInput('');
      setSelectedSpecialty('الكل');
      setSelectedCity('كل المدن');
      setSelectedArea('كل المناطق');
      setSearchTriggered(true);
      window.setTimeout(() => {
        resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [visitorAction]);

  function handleCityChange(city: string) {
    setSelectedCity(city);
    setSelectedArea('كل المناطق');
  }

  function resetFilters() {
    setSearchInput('');
    setSelectedSpecialty('الكل');
    setSelectedCity('كل المدن');
    setSelectedArea('كل المناطق');
    setSearchTriggered(false);
  }

  return (
    <div className="space-y-5 pb-2">
      {/* Editorial Clinical Hero + Integrated Search Console */}
      <section
        ref={searchConsoleRef}
        id="visitor-search-console"
        className="relative overflow-hidden rounded-3xl border border-blue-900/15 bg-blue-950 text-white shadow-md shadow-blue-950/15"
      >
        {!heroImgFailed ? (
          <img
            src={MEDIA_ASSETS.hospitalNurseHero}
            alt="مستشفى حديثة وممرضة تضم دفتراً بيدها اليمنى"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[24%_22%] lg:object-[20%_22%]"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-blue-950 via-blue-800 to-sky-700" />
        )}

        {/* Directional Royal-Blue Scrim: deep contrast on RTL text side, clear hospital & nurse on the left */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_left,rgba(23,37,84,0.92)_0%,rgba(23,37,84,0.8)_45%,rgba(30,58,138,0.45)_75%,rgba(30,58,138,0.22)_100%)] lg:bg-[linear-gradient(to_left,rgba(23,37,84,0.94)_0%,rgba(23,37,84,0.84)_40%,rgba(30,58,138,0.34)_64%,rgba(30,58,138,0.08)_100%)]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-blue-950/75 via-transparent to-blue-950/20 lg:from-blue-950/55" />

        <div className="relative z-10 p-5 sm:p-7 lg:p-8">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            {/* Value Proposition & Clinical Trust Metrics (Right side in RTL) */}
            <div className="flex flex-col justify-between gap-5 lg:col-span-7">
              <div className="space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-sky-200">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-200" />
                  <span>احجز · الحجز الطبي المباشر في مختلف المحافظات</span>
                </p>
                <h2 className="font-display text-2xl font-bold leading-tight text-white drop-shadow-xs sm:text-3xl lg:text-[2.15rem]">
                  اعثر على الطبيب المناسب واحجز موعدك بدقة وسهولة
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-blue-50/95">
                  استكشف الأطباء المعتمدين حسب القسم الطبي والمنطقة الجغرافية، وقارن المواعيد
                  المتاحة اليوم وغداً مع تأكيد الحجز إلكترونياً.
                </p>
              </div>

              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-white/25 border-t border-white/25 pt-3.5">
                <div className="pl-3 sm:pl-4">
                  <p className="font-mono text-lg font-bold tabular-nums text-white sm:text-2xl">
                    {specialties.length - 1}
                  </p>
                  <p className="mt-0.5 text-[11px] text-sky-100/95 sm:text-xs">قسماً وتخصصاً طبياً</p>
                </div>
                <div className="px-3 sm:px-4">
                  <p className="font-mono text-lg font-bold tabular-nums text-white sm:text-2xl">
                    {cities.length - 1}
                  </p>
                  <p className="mt-0.5 text-[11px] text-sky-100/95 sm:text-xs">مدينة ومحافظة</p>
                </div>
                <div className="pr-3 sm:pr-4">
                  <p className="font-mono text-lg font-bold tabular-nums text-yellow-300 sm:text-2xl">
                    24/7
                  </p>
                  <p className="mt-0.5 text-[11px] text-sky-100/95 sm:text-xs">حجز إلكتروني فوري</p>
                </div>
              </div>
            </div>

            {/* Open visual breathing space on desktop so the nurse hugging the notebook & hospital remain unobstructed */}
            <div className="hidden min-h-[190px] lg:col-span-5 lg:block" aria-hidden="true" />
          </div>

          {/* Compact Search Box — Departments & Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchTriggered(true);
            }}
            className="mt-4 w-full max-w-2xl rounded-xl border border-white/90 bg-white/95 p-2 text-slate-900 shadow-lg shadow-blue-950/20 backdrop-blur-xs"
          >
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-12 sm:items-center">
              <div className="col-span-2 sm:col-span-4">
                <label htmlFor="doctor-search-query" className="sr-only">
                  اسم الطبيب أو الكلمات المفتاحية
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    id="doctor-search-query"
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="ابحث باسم الطبيب..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/90 pr-8 pl-7 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-colors duration-150 focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSearchTriggered(false);
                      }}
                      aria-label="مسح البحث"
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="doctor-specialty-select" className="sr-only">
                  القسم الطبي
                </label>
                <select
                  id="doctor-specialty-select"
                  value={selectedSpecialty}
                  onChange={(e) => setSelectedSpecialty(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/90 px-2 text-[11px] font-semibold text-slate-800 outline-none transition-colors duration-150 focus:border-blue-600 focus:bg-white"
                >
                  {specialties.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec === 'الكل' ? 'كل الأقسام' : spec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="doctor-city-select" className="sr-only">
                  المحافظة / المدينة
                </label>
                <select
                  id="doctor-city-select"
                  value={selectedCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/90 px-2 text-[11px] font-semibold text-slate-800 outline-none transition-colors duration-150 focus:border-blue-600 focus:bg-white"
                >
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city === 'كل المدن' ? 'كل المدن' : city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="doctor-area-select" className="sr-only">
                  المنطقة
                </label>
                <select
                  id="doctor-area-select"
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/90 px-2 text-[11px] font-semibold text-slate-800 outline-none transition-colors duration-150 focus:border-blue-600 focus:bg-white"
                >
                  {areas.map((area) => (
                    <option key={area} value={area}>
                      {area === 'كل المناطق' && selectedCity !== 'كل المدن'
                        ? `كل ${selectedCity}`
                        : area}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>بحث</span>
                </button>
              </div>
            </div>
          </form>

          {onOpenBookingTracker && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenBookingTracker}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/25 whitespace-nowrap"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>لديك حجز مسبق؟ متابعة حالة حجزي</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Specialty Quick-Filter Strip */}
      <section aria-label="تصفية سريعة حسب القسم الطبي" className="clinical-surface rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ml-1 text-xs font-bold text-slate-700 whitespace-nowrap">
            الأقسام الطبية:
          </span>
          {quickSpecialties.map((spec) => {
            const isSelected = selectedSpecialty === spec;
            return (
              <button
                key={spec}
                type="button"
                onClick={() => {
                  setSelectedSpecialty(spec);
                  if (spec === 'الكل' && !effectiveQuery && selectedCity === 'كل المدن' && selectedArea === 'كل المناطق') {
                    setSearchTriggered(false);
                  } else {
                    setSearchTriggered(true);
                  }
                }}
                aria-pressed={isSelected}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800'
                }`}
              >
                {spec === 'الكل' ? 'جميع الأقسام' : spec}
              </button>
            );
          })}
        </div>
      </section>

      {/* Pre-Search Inviting Showcase vs. Results */}
      <div ref={resultsSectionRef} id="doctors-directory-results" className="space-y-5">
      {!shouldShowResults ? (
        <>
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
            {/* Compact 3-Step Clinical Flow */}
            <div className="clinical-surface flex flex-col justify-between rounded-2xl bg-white p-5 sm:p-6 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-700">تجربة حجز واضحة وسريعة</p>
                  <h3 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                    اختر تخصصك واحجز موعدك في ثلاث خطوات
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchTriggered(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span>عرض جميع الأطباء</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 divide-y divide-slate-200/80 border-t border-slate-200/80 sm:grid-cols-3 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
                <div className="pt-3.5 pb-3 sm:py-4 sm:pl-4">
                  <p className="font-mono text-xs font-bold tabular-nums text-blue-700">01.</p>
                  <p className="mt-1 font-display text-sm font-bold text-slate-900">
                    حدد القسم والمنطقة
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    اختر التخصص الطبي أو المحافظة للوصول لأقرب طبيب متاح.
                  </p>
                </div>

                <div className="py-3 sm:px-4 sm:py-4">
                  <p className="font-mono text-xs font-bold tabular-nums text-blue-700">02.</p>
                  <p className="mt-1 font-display text-sm font-bold text-slate-900">
                    قارن التقييم والكشف
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    اطلع على المؤهلات والخبرة وسعر الكشف المعلن بوضوح.
                  </p>
                </div>

                <div className="pt-3 pb-1 sm:py-4 sm:pr-4">
                  <p className="font-mono text-xs font-bold tabular-nums text-blue-700">03.</p>
                  <p className="mt-1 font-display text-sm font-bold text-slate-900">
                    أكّد موعدك فوراً
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    اختر الساعة المناسبة من مواعيد اليوم أو الغد بخطوة واحدة.
                  </p>
                </div>
              </div>
            </div>

            {/* Compact Clinic Visual Card */}
            <div className="clinical-surface relative flex flex-col justify-between overflow-hidden rounded-2xl bg-white lg:col-span-4">
              <div className="relative h-40 overflow-hidden bg-blue-50 lg:flex-1">
                {!previewImgFailed ? (
                  <img
                    src={MEDIA_ASSETS.clinicHero}
                    alt="عيادات احجز المجهزة لاستقبال المرضى"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-800 to-sky-700">
                    <Stethoscope className="h-9 w-9 text-blue-100" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-blue-950/80 via-blue-950/15 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-[11px] font-medium text-sky-200">مواعيد محدثة لحظياً</p>
                  <p className="mt-0.5 font-display text-sm font-bold">
                    أطباء متخصصون وتقنيات تشخيص حديثة
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-2.5 text-xs text-slate-600">
                <span className="truncate">جداول عيادات محدثة</span>
                <span className="font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap shrink-0">
                  {todayIso}
                </span>
              </div>
            </div>
          </section>

          {featuredDoctors.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    أطباء متاحون للحجز الآن
                  </h3>
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-700">
                    ({allDoctors.length})
                  </span>
                </div>
                {allDoctors.length > featuredDoctors.length && (
                  <button
                    type="button"
                    onClick={() => setSearchTriggered(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                  >
                    <span>عرض الكل</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {featuredDoctors.map((doc) => {
                  const portraitUrl = DOCTOR_PORTRAITS[doc.id];
                  const portraitFailed = Boolean(failedPortraits[doc.id]);
                  const avail = doctorAvailability.get(doc.fullLabel);
                  const quickSlots = (avail?.nextOpenSlots ?? []).slice(0, 3);
                  const quickDate = avail?.nextOpenDate || todayIso;

                  return (
                    <article
                      key={`featured-${doc.id}`}
                      className="clinical-surface flex flex-col justify-between rounded-2xl p-4 transition-colors duration-150 hover:border-blue-600/40 sm:p-5"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                          {portraitUrl && !portraitFailed ? (
                            <img
                              src={portraitUrl}
                              alt={doc.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedPortraits((prev) => ({ ...prev, [doc.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-700 to-blue-900 font-display text-base font-bold text-white">
                              {getInitials(doc.name)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="truncate font-display text-base font-bold text-slate-900">
                                {doc.name}
                              </h4>
                              <p className="truncate text-xs font-medium text-blue-800">
                                {doc.title}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-800">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                              <span className="font-mono tabular-nums">{doc.rating.toFixed(1)}</span>
                            </div>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="font-semibold text-slate-700">{doc.specialty}</span>
                            <span aria-hidden="true">·</span>
                            <span>{doc.clinicAddress || `${doc.area}، ${doc.city}`}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold tabular-nums text-slate-800">
                              {doc.consultationFee} ج.م
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {quickSlots.length > 0 ? (
                            quickSlots.map((slot) => (
                              <button
                                key={`feat-slot-${doc.id}-${slot}`}
                                type="button"
                                onClick={() =>
                                  onBookDoctor({
                                    doctorName: doc.fullLabel,
                                    date: quickDate,
                                    timeSlot: slot,
                                    chairNumber: doc.chairNumber,
                                    consultationFee: doc.consultationFee,
                                    clinicProfile: doc,
                                  })
                                }
                                className="rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-blue-900 transition-colors hover:border-blue-700 hover:bg-blue-700 hover:text-white whitespace-nowrap"
                              >
                                {slot}
                              </button>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              لا توجد مواعيد متاحة حالياً ضمن جدول العمل
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onBookDoctor({
                              doctorName: doc.fullLabel,
                              date: avail?.nextDate || todayIso,
                              timeSlot: avail?.nextSlot || undefined,
                              chairNumber: doc.chairNumber,
                              consultationFee: doc.consultationFee,
                              clinicProfile: doc,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          <span>حجز موعد</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : visibleDoctors.length === 0 ? (
        <section className="clinical-surface rounded-2xl p-8 text-center sm:p-10">
          <Stethoscope className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 font-display text-base font-bold text-slate-900">
            {allDoctors.length === 0
              ? 'لا يوجد أطباء مسجلون حالياً'
              : 'لم يتم العثور على طبيب مطابق لبحثك'}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {allDoctors.length === 0
              ? 'لم يتم تسجيل أطباء في الدليل بعد. عند انضمام الأطباء وتفعيل حساباتهم سيظهرون هنا تلقائياً.'
              : effectiveQuery
                ? `لا توجد نتائج مطابقة لـ «${effectiveQuery}» ضمن الفلاتر المختارة.`
                : selectedArea !== 'كل المناطق' && selectedCity !== 'كل المدن'
                  ? `لا يوجد أطباء متاحون حالياً في منطقة ${selectedArea} (${selectedCity}).`
                  : selectedCity !== 'كل المدن'
                    ? `لا يوجد أطباء متاحون حالياً في ${selectedCity} ضمن القسم المختار.`
                    : 'جرب تغيير القسم أو المدينة أو المنطقة لعرض الأطباء المتاحين.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {allDoctors.length > 0 && selectedArea !== 'كل المناطق' && selectedCity !== 'كل المدن' && (
              <button
                type="button"
                onClick={() => setSelectedArea('كل المناطق')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-700 bg-white px-4 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0"
              >
                <span>عرض أطباء {selectedCity}</span>
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <span>{allDoctors.length === 0 ? 'العودة' : 'مسح البحث'}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Active Search Results Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-display text-sm font-bold text-slate-900">نتائج البحث</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold tabular-nums text-blue-800">
                {filteredDoctors.length > MAX_SEARCH_RESULTS
                  ? `عرض ${visibleDoctors.length} من أصل ${filteredDoctors.length} أطباء`
                  : `${visibleDoctors.length} من ${allDoctors.length} أطباء`}
              </span>
              {selectedSpecialty !== 'الكل' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>القسم: {selectedSpecialty}</span>
                </>
              )}
              {selectedCity !== 'كل المدن' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{selectedCity}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              <span>مسح البحث</span>
            </button>
          </div>

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {visibleDoctors.map((doc) => {
              const portraitUrl = DOCTOR_PORTRAITS[doc.id];
              const portraitFailed = Boolean(failedPortraits[doc.id]);
              const avail = doctorAvailability.get(doc.fullLabel);
              const todayQuickSlots = avail?.todayOpen.slice(0, 4) ?? [];
              const tomorrowQuickSlots =
                todayQuickSlots.length === 0 ? (avail?.tomorrowOpen.slice(0, 4) ?? []) : [];
              const fallbackQuickSlots =
                todayQuickSlots.length === 0 && tomorrowQuickSlots.length === 0
                  ? (avail?.nextOpenSlots.slice(0, 4) ?? [])
                  : [];
              const displaySlots =
                todayQuickSlots.length > 0
                  ? todayQuickSlots
                  : tomorrowQuickSlots.length > 0
                    ? tomorrowQuickSlots
                    : fallbackQuickSlots;
              const displaySlotsDate =
                todayQuickSlots.length > 0
                  ? todayIso
                  : tomorrowQuickSlots.length > 0
                    ? tomorrowIso
                    : avail?.nextOpenDate || todayIso;
              const displaySlotsLabel =
                todayQuickSlots.length > 0
                  ? 'مواعيد اليوم'
                  : tomorrowQuickSlots.length > 0
                    ? 'مواعيد الغد'
                    : avail?.nextOpenDayLabel
                      ? `مواعيد ${avail.nextOpenDayLabel}`
                      : 'المواعيد المتاحة';

              return (
                <article
                  key={doc.id}
                  className="clinical-surface flex flex-col justify-between rounded-2xl p-5 transition-colors duration-150 hover:border-blue-600/40 sm:p-6"
                >
                  <div>
                    {/* Top Header: Portrait + Identity */}
                    <div className="flex items-start gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                        {portraitUrl && !portraitFailed ? (
                          <img
                            src={portraitUrl}
                            alt={doc.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedPortraits((prev) => ({ ...prev, [doc.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-700 to-blue-900 font-display text-lg font-bold text-white">
                            {getInitials(doc.name)}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-bold text-slate-900">
                              {doc.name}
                            </h3>
                            <p className="text-xs font-medium text-blue-800">{doc.title}</p>
                          </div>

                          <div className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            <span className="font-mono tabular-nums">{doc.rating.toFixed(1)}</span>
                            <span className="font-mono text-[11px] font-normal tabular-nums text-slate-500">
                              ({doc.reviewCount})
                            </span>
                          </div>
                        </div>

                        {/* Unboxed Metadata Row with typographic separators */}
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">{doc.specialty}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {doc.clinicAddress || `${doc.area}، ${doc.city}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            خبرة {doc.experienceYears} سنة
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bio */}
                    <p className="mt-4 text-xs leading-relaxed text-slate-600">{doc.bio}</p>

                    {/* Fee & Next Available */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Clock className="h-3.5 w-3.5 text-blue-700" />
                        <span>أقرب موعد متاح:</span>
                        <span className="font-mono font-semibold tabular-nums text-blue-800">
                          {avail?.nextLabel}
                        </span>
                      </div>
                      <div className="font-mono font-semibold tabular-nums text-slate-900">
                        الكشف: {doc.consultationFee} ج.م
                      </div>
                    </div>

                    {/* Interactive Open Slots */}
                    {displaySlots.length > 0 ? (
                      <div className="mt-3.5 border-t border-slate-100 pt-3.5">
                        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{displaySlotsLabel} — اختر ساعة للحجز الفوري:</span>
                          <span className="font-mono tabular-nums">{doc.workingHours}</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {displaySlots.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() =>
                                onBookDoctor({
                                  doctorName: doc.fullLabel,
                                  date: displaySlotsDate,
                                  timeSlot: slot,
                                  chairNumber: doc.chairNumber,
                                  consultationFee: doc.consultationFee,
                                  clinicProfile: doc,
                                })
                              }
                              className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-blue-900 transition-colors duration-150 hover:border-blue-700 hover:bg-blue-700 hover:text-white whitespace-nowrap shrink-0"
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3.5 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                        لا توجد مواعيد متاحة حالياً ضمن جدول عمل العيادة
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveDoctorProfile(doc)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                      <span>الملف الكامل والمواعيد</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onBookDoctor({
                          doctorName: doc.fullLabel,
                          date: avail?.nextDate || todayIso,
                          timeSlot: avail?.nextSlot || undefined,
                          chairNumber: doc.chairNumber,
                          consultationFee: doc.consultationFee,
                          clinicProfile: doc,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>حجز مع {doc.name}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}
      </div>

      {/* Doctor Full Profile Modal */}
      {activeDoctorProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="visitor-doctor-profile-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDoctorProfile(null);
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3.5">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {DOCTOR_PORTRAITS[activeDoctorProfile.id] &&
                  !failedPortraits[activeDoctorProfile.id] ? (
                    <img
                      src={DOCTOR_PORTRAITS[activeDoctorProfile.id]}
                      alt={activeDoctorProfile.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-blue-700 font-display text-base font-bold text-white">
                      {getInitials(activeDoctorProfile.name)}
                    </div>
                  )}
                </div>
                <div>
                  <h2
                    id="visitor-doctor-profile-title"
                    className="font-display text-lg font-bold text-slate-900"
                  >
                    {activeDoctorProfile.name}
                  </h2>
                  <p className="text-xs font-medium text-blue-800">{activeDoctorProfile.title}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveDoctorProfile(null)}
                aria-label="إغلاق"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 sm:grid-cols-4 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500">سعر الكشف</p>
                  <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                    {activeDoctorProfile.consultationFee} ج.م
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500">سنوات الخبرة</p>
                  <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                    {activeDoctorProfile.experienceYears} سنة
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500">التقييم</p>
                  <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900">
                    {activeDoctorProfile.rating.toFixed(1)} / 5
                  </p>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[11px] text-slate-500">موقع العيادة</p>
                  <p className="mt-1 text-xs font-semibold text-slate-900">
                    {activeDoctorProfile.clinicAddress || `${activeDoctorProfile.area} · ${activeDoctorProfile.chairNumber}`}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-900">المؤهلات والنبذة الطبية</h3>
                <p className="text-xs font-medium text-blue-800">
                  {activeDoctorProfile.qualifications}
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  {activeDoctorProfile.bio}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                  <span>أيام العمل: {activeDoctorProfile.workingDays}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    الساعات: {activeDoctorProfile.workingHours}
                  </span>
                  {activeDoctorProfile.phone && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Phone className="h-3 w-3" />
                        {activeDoctorProfile.phone}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Weekly Working Schedule Table */}
              {(() => {
                const effectiveSchedule = resolveEffectiveWorkingSchedule(
                  activeDoctorProfile.workingSchedule,
                  activeDoctorProfile.workingDays,
                  activeDoctorProfile.workingHours
                );
                return (
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Clock className="h-3.5 w-3.5 text-blue-700" />
                      <span>جدول مواعيد العمل الأسبوعي</span>
                    </h3>
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2">اليوم</th>
                            <th className="px-3.5 py-2">الحالة</th>
                            <th className="px-3.5 py-2">ساعات العمل</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {WEEKDAYS_META.map((day) => {
                            const row = effectiveSchedule[day.key];
                            return (
                              <tr key={day.key} className={row.enabled ? '' : 'bg-slate-50/60'}>
                                <td className="px-3.5 py-2 font-semibold text-slate-800">
                                  {day.label}
                                </td>
                                <td className="px-3.5 py-2">
                                  <span
                                    className={`font-semibold ${
                                      row.enabled ? 'text-sky-700' : 'text-slate-400'
                                    }`}
                                  >
                                    {row.enabled ? 'يوم عمل' : 'إجازة'}
                                  </span>
                                </td>
                                <td className="px-3.5 py-2 font-mono tabular-nums text-slate-700">
                                  {row.enabled
                                    ? `${formatTimeArabic12h(row.start)} — ${formatTimeArabic12h(row.end)}`
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Today, Tomorrow & Next Available Working Day Slots */}
              {(() => {
                const avail = doctorAvailability.get(activeDoctorProfile.fullLabel);
                const todaySlots = avail?.todayOpen ?? [];
                const tomorrowSlots = avail?.tomorrowOpen ?? [];
                const showNextWorkingDay =
                  todaySlots.length === 0 &&
                  tomorrowSlots.length === 0 &&
                  (avail?.nextOpenSlots.length ?? 0) > 0 &&
                  avail?.nextOpenDate !== todayIso &&
                  avail?.nextOpenDate !== tomorrowIso;
                return (
                  <div className="space-y-4 border-t border-slate-200 pt-4">
                    <div>
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <CheckCircle2 className="h-3.5 w-3.5 text-blue-700" />
                        <span>المواعيد المتاحة اليوم ({todayIso})</span>
                      </p>
                      {avail?.todayClosed ? (
                        <p className="text-xs text-amber-800">اليوم إجازة رسمية للعيادة.</p>
                      ) : todaySlots.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          لا توجد ساعات متاحة اليوم — يمكنك اختيار موعد في يوم عمل آخر.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {todaySlots.slice(0, 12).map((slot) => (
                            <button
                              key={`today-${slot}`}
                              type="button"
                              onClick={() => {
                                const doc = activeDoctorProfile;
                                setActiveDoctorProfile(null);
                                onBookDoctor({
                                  doctorName: doc.fullLabel,
                                  date: todayIso,
                                  timeSlot: slot,
                                  chairNumber: doc.chairNumber,
                                  consultationFee: doc.consultationFee,
                                  clinicProfile: doc,
                                });
                              }}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800 transition-colors duration-150 hover:border-blue-700 hover:bg-blue-700 hover:text-white whitespace-nowrap shrink-0"
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <CalendarClock className="h-3.5 w-3.5 text-blue-700" />
                        <span>المواعيد المتاحة غداً ({tomorrowIso})</span>
                      </p>
                      {avail?.tomorrowClosed ? (
                        <p className="text-xs text-amber-800">غداً إجازة رسمية للعيادة.</p>
                      ) : tomorrowSlots.length === 0 ? (
                        <p className="text-xs text-slate-500">لا توجد ساعات متاحة غداً.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {tomorrowSlots.slice(0, 12).map((slot) => (
                            <button
                              key={`tomorrow-${slot}`}
                              type="button"
                              onClick={() => {
                                const doc = activeDoctorProfile;
                                setActiveDoctorProfile(null);
                                onBookDoctor({
                                  doctorName: doc.fullLabel,
                                  date: tomorrowIso,
                                  timeSlot: slot,
                                  chairNumber: doc.chairNumber,
                                  consultationFee: doc.consultationFee,
                                  clinicProfile: doc,
                                });
                              }}
                              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800 transition-colors duration-150 hover:border-blue-700 hover:bg-blue-700 hover:text-white whitespace-nowrap shrink-0"
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {showNextWorkingDay && avail && (
                      <div>
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <CalendarClock className="h-3.5 w-3.5 text-blue-700" />
                          <span>
                            أقرب يوم عمل متاح: {avail.nextOpenDayLabel} ({avail.nextOpenDate})
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {avail.nextOpenSlots.slice(0, 12).map((slot) => (
                            <button
                              key={`next-${slot}`}
                              type="button"
                              onClick={() => {
                                const doc = activeDoctorProfile;
                                setActiveDoctorProfile(null);
                                onBookDoctor({
                                  doctorName: doc.fullLabel,
                                  date: avail.nextOpenDate,
                                  timeSlot: slot,
                                  chairNumber: doc.chairNumber,
                                  consultationFee: doc.consultationFee,
                                  clinicProfile: doc,
                                });
                              }}
                              className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-blue-900 transition-colors duration-150 hover:border-blue-700 hover:bg-blue-700 hover:text-white whitespace-nowrap shrink-0"
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
