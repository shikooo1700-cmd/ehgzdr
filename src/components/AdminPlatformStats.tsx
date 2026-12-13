import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarCheck2,
  Layers,
  Package,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DOCTORS_DIRECTORY } from '../data/seedData.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import type {
  AuthUser,
  DentalLab,
  MaintenanceCompany,
  PatientBooking,
  PlatformAggregateCounts,
  SupplierCompany,
} from '../types/dental.ts';

interface AdminPlatformStatsProps {
  registrations: AuthUser[];
  currentAdmin?: AuthUser | null;
  bookings: PatientBooking[];
  suppliers: SupplierCompany[];
  maintenanceCompanies?: MaintenanceCompany[];
  labs?: DentalLab[];
  platformCounts?: PlatformAggregateCounts | null;
  hasMoreBookings?: boolean;
  loadingMoreBookings?: boolean;
  onLoadMoreBookings?: () => Promise<void>;
  loading: boolean;
  error?: string;
  onRefresh: () => void;
  embedded?: boolean;
}

type BookingRangeFilter = '7d' | '14d' | 'all';
type BookingChartMode = 'bar' | 'area';
type UserScopeMode = 'registered' | 'platform';
type SupplierCategoryMode = 'specialties' | 'catalog';

const ARABIC_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const ROLE_COLORS = {
  doctors: '#0f766e',
  suppliers: '#0284c7',
  maintenance: '#d97706',
  labs: '#6366f1',
  admin: '#334155',
} as const;

const SUPPLIER_BAR_PALETTE = [
  '#0f766e',
  '#0d9488',
  '#14b8a6',
  '#0284c7',
  '#0369a1',
  '#0f766e',
  '#0d9488',
  '#14b8a6',
  '#0284c7',
  '#0369a1',
  '#0f766e',
  '#0d9488',
];

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function getArabicDayName(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ARABIC_DAYS[dt.getUTCDay()] || '';
}

function normalizeName(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\bدكتور\b|\bد\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function AdminPlatformStats({
  registrations,
  currentAdmin,
  bookings,
  suppliers,
  maintenanceCompanies = [],
  labs = [],
  platformCounts,
  hasMoreBookings = false,
  loadingMoreBookings = false,
  onLoadMoreBookings,
  loading,
  error,
  onRefresh,
  embedded = false,
}: AdminPlatformStatsProps) {
  const [bookingRange, setBookingRange] = useState<BookingRangeFilter>('14d');
  const [bookingChartMode, setBookingChartMode] = useState<BookingChartMode>('bar');
  const [userScope, setUserScope] = useState<UserScopeMode>('registered');
  const { todayIso } = useCurrentDateIso();
  const [supplierCategoryMode, setSupplierCategoryMode] =
    useState<SupplierCategoryMode>('specialties');

  // 1. User metrics (registered accounts vs full platform directory)
  const userStats = useMemo(() => {
    let regDoctors = 0;
    let regSuppliers = 0;
    let regMaintenance = 0;
    let regLabs = 0;

    let approved = 0;
    let pending = 0;
    let rejected = 0;

    const seenDoctorNames = new Set<string>();
    const seenSupplierNames = new Set<string>();
    const seenMaintenanceNames = new Set<string>();
    const seenLabNames = new Set<string>();

    for (const u of registrations) {
      const status = u.approvalStatus || 'approved';
      if (status === 'approved') approved += 1;
      else if (status === 'rejected') rejected += 1;
      else pending += 1;

      if (u.role === 'doctor') {
        regDoctors += 1;
        seenDoctorNames.add(normalizeName(u.fullName));
      } else if (u.role === 'supplier') {
        regSuppliers += 1;
        seenSupplierNames.add(normalizeName(u.entityName || u.fullName));
      } else if (u.role === 'company' && u.companyType === 'lab') {
        regLabs += 1;
        seenLabNames.add(normalizeName(u.entityName || u.fullName));
      } else if (u.role === 'company') {
        regMaintenance += 1;
        seenMaintenanceNames.add(normalizeName(u.entityName || u.fullName));
      }
    }

    const adminCount = currentAdmin ? 1 : 0;
    const totalRegistered = registrations.length + adminCount;

    let extraDirDoctors = 0;
    for (const d of DOCTORS_DIRECTORY) {
      if (!seenDoctorNames.has(normalizeName(d.name))) extraDirDoctors += 1;
    }
    let extraDirSuppliers = 0;
    for (const s of suppliers) {
      if (!seenSupplierNames.has(normalizeName(s.name))) extraDirSuppliers += 1;
    }
    let extraDirMaintenance = 0;
    for (const m of maintenanceCompanies) {
      if (!seenMaintenanceNames.has(normalizeName(m.name))) extraDirMaintenance += 1;
    }
    let extraDirLabs = 0;
    for (const l of labs) {
      if (!seenLabNames.has(normalizeName(l.name))) extraDirLabs += 1;
    }

    const registeredBreakdown = [
      { key: 'doctors', name: 'الأطباء', count: regDoctors, color: ROLE_COLORS.doctors },
      { key: 'suppliers', name: 'موردو الخامات', count: regSuppliers, color: ROLE_COLORS.suppliers },
      {
        key: 'maintenance',
        name: 'شركات الصيانة',
        count: regMaintenance,
        color: ROLE_COLORS.maintenance,
      },
      { key: 'labs', name: 'المعامل الفنية', count: regLabs, color: ROLE_COLORS.labs },
      { key: 'admin', name: 'إدارة المنصة', count: adminCount, color: ROLE_COLORS.admin },
    ];

    const platformBreakdown = [
      {
        key: 'doctors',
        name: 'الأطباء',
        count: regDoctors + extraDirDoctors,
        color: ROLE_COLORS.doctors,
      },
      {
        key: 'suppliers',
        name: 'موردو الخامات',
        count: regSuppliers + extraDirSuppliers,
        color: ROLE_COLORS.suppliers,
      },
      {
        key: 'maintenance',
        name: 'شركات الصيانة',
        count: regMaintenance + extraDirMaintenance,
        color: ROLE_COLORS.maintenance,
      },
      {
        key: 'labs',
        name: 'المعامل الفنية',
        count: regLabs + extraDirLabs,
        color: ROLE_COLORS.labs,
      },
      { key: 'admin', name: 'إدارة المنصة', count: adminCount, color: ROLE_COLORS.admin },
    ];

    const totalPlatform = platformBreakdown.reduce((sum, item) => sum + item.count, 0);

    return {
      totalRegistered,
      totalPlatform,
      approved: approved + adminCount,
      pending,
      rejected,
      registeredBreakdown,
      platformBreakdown,
    };
  }, [registrations, currentAdmin, suppliers, maintenanceCompanies, labs]);

  const activeUserSeries = useMemo(() => {
    const raw =
      userScope === 'registered' ? userStats.registeredBreakdown : userStats.platformBreakdown;
    const total = raw.reduce((sum, item) => sum + item.count, 0);
    return {
      total,
      items: raw.map((item) => ({
        ...item,
        share: total > 0 ? Math.round((item.count / total) * 100) : 0,
      })),
      chartItems: raw.filter((item) => item.count > 0),
    };
  }, [userScope, userStats]);

  // 2. Daily Active Bookings
  const bookingStats = useMemo(() => {
    const activeBookings = bookings.filter((b) => b.status !== 'ملغي' && Boolean(b.date));
    const cancelledCount = bookings.filter((b) => b.status === 'ملغي').length;
    const totalAllBookings = bookings.length;

    const byDate = new Map<
      string,
      {
        date: string;
        scheduled: number;
        completed: number;
        total: number;
        online: number;
        clinic: number;
      }
    >();

    for (const b of activeBookings) {
      const dateKey = b.date.slice(0, 10);
      const entry = byDate.get(dateKey) ?? {
        date: dateKey,
        scheduled: 0,
        completed: 0,
        total: 0,
        online: 0,
        clinic: 0,
      };
      if (b.status === 'مكتمل') {
        entry.completed += 1;
      } else {
        entry.scheduled += 1;
      }
      if (b.source === 'حجز إلكتروني') {
        entry.online += 1;
      } else {
        entry.clinic += 1;
      }
      entry.total += 1;
      byDate.set(dateKey, entry);
    }

    const sortedAllDays = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        ...item,
        shortDate: formatShortDate(item.date),
        dayName: item.date === todayIso ? 'اليوم' : getArabicDayName(item.date),
      }));

    const slicedDays =
      bookingRange === '7d'
        ? sortedAllDays.slice(-7)
        : bookingRange === '14d'
          ? sortedAllDays.slice(-14)
          : sortedAllDays;

    const activeTotal = activeBookings.length;
    const activeDaysCount = sortedAllDays.length || 1;
    const dailyAverage = (activeTotal / activeDaysCount).toFixed(1);
    const todayActive = byDate.get(todayIso)?.total ?? 0;
    const peakDay = sortedAllDays.reduce(
      (best, cur) => (cur.total > best.total ? cur : best),
      sortedAllDays[0] ?? { date: todayIso, shortDate: '—', dayName: '—', total: 0 }
    );
    const activeRate =
      totalAllBookings > 0 ? Math.round((activeTotal / totalAllBookings) * 100) : 100;

    const aggregateActiveTotal = platformCounts
      ? Math.max(activeTotal, platformCounts.totalBookings - platformCounts.cancelledBookings)
      : activeTotal;
    const aggregateCancelledCount = platformCounts
      ? Math.max(cancelledCount, platformCounts.cancelledBookings)
      : cancelledCount;
    const aggregateTotalBookings = aggregateActiveTotal + aggregateCancelledCount;
    const aggregateActiveRate =
      aggregateTotalBookings > 0
        ? Math.round((aggregateActiveTotal / aggregateTotalBookings) * 100)
        : activeRate;

    return {
      activeTotal: aggregateActiveTotal,
      cancelledCount: aggregateCancelledCount,
      dailyAverage,
      todayActive,
      peakDay,
      activeRate: aggregateActiveRate,
      series: slicedDays,
      allDaysCount: sortedAllDays.length,
    };
  }, [bookings, bookingRange, platformCounts, todayIso]);

  // 3. Category-wise Supplier Count
  const supplierCategoryStats = useMemo(() => {
    const categoryMap = new Map<
      string,
      {
        category: string;
        supplierIds: Set<string>;
        supplierNames: string[];
        productCount: number;
      }
    >();

    for (const sup of suppliers) {
      if (supplierCategoryMode === 'specialties') {
        const cats = sup.specialties.length > 0 ? sup.specialties : ['توريدات عامة'];
        for (const cat of cats) {
          const cleanCat = cat.trim();
          if (!cleanCat) continue;
          const entry = categoryMap.get(cleanCat) ?? {
            category: cleanCat,
            supplierIds: new Set<string>(),
            supplierNames: [],
            productCount: 0,
          };
          if (!entry.supplierIds.has(sup.id)) {
            entry.supplierIds.add(sup.id);
            entry.supplierNames.push(sup.name);
          }
          entry.productCount += sup.catalog.filter((p) => p.category.trim() === cleanCat).length;
          categoryMap.set(cleanCat, entry);
        }
      } else {
        const seenForSup = new Set<string>();
        for (const prod of sup.catalog) {
          const cleanCat = prod.category.trim() || 'مستلزمات عامة';
          const entry = categoryMap.get(cleanCat) ?? {
            category: cleanCat,
            supplierIds: new Set<string>(),
            supplierNames: [],
            productCount: 0,
          };
          entry.productCount += 1;
          if (!seenForSup.has(cleanCat)) {
            seenForSup.add(cleanCat);
            entry.supplierIds.add(sup.id);
            entry.supplierNames.push(sup.name);
          }
          categoryMap.set(cleanCat, entry);
        }
      }
    }

    const rows = Array.from(categoryMap.values())
      .map((item) => ({
        category: item.category,
        supplierCount: item.supplierIds.size,
        productCount: item.productCount,
        supplierNames: item.supplierNames,
      }))
      .sort((a, b) => {
        if (b.supplierCount !== a.supplierCount) return b.supplierCount - a.supplierCount;
        return b.productCount - a.productCount;
      });

    const totalProducts = suppliers.reduce((sum, s) => sum + s.catalog.length, 0);

    return {
      rows,
      categoryCount: rows.length,
      totalSuppliers: suppliers.length,
      totalProducts,
      topCategory: rows[0] ?? null,
    };
  }, [suppliers, supplierCategoryMode]);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      {!embedded ? (
        <section className="clinical-surface rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  إحصائيات المنصة والتحليلات التشغيلية
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  متابعة إجمالي المستخدمين، الحجوزات النشطة اليومية، وتوزيع شركات التوريد حسب فئات الخامات والمستلزمات.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث الإحصائيات</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}
        </section>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      ) : null}

      {/* 4-Metric KPI Strip */}
      <section className="clinical-surface grid grid-cols-2 divide-y divide-slate-200/80 overflow-hidden rounded-2xl sm:grid-cols-4 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">إجمالي المستخدمين</p>
            <Users className="h-4 w-4 text-teal-700 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {platformCounts
              ? Math.max(userStats.totalRegistered, platformCounts.totalUsers)
              : userStats.totalRegistered}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {platformCounts
              ? Math.max(userStats.approved, platformCounts.approvedUsers)
              : userStats.approved}{' '}
            مفعّل ·{' '}
            {platformCounts
              ? Math.max(userStats.pending, platformCounts.pendingUsers)
              : userStats.pending}{' '}
            قيد المراجعة
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">الحجوزات النشطة</p>
            <CalendarCheck2 className="h-4 w-4 text-teal-700 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-teal-800">
            {bookingStats.activeTotal}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            متوسط {bookingStats.dailyAverage} يومياً · {bookingStats.todayActive} اليوم
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">موردو الخامات والفئات</p>
            <Package className="h-4 w-4 text-sky-700 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {supplierCategoryStats.totalSuppliers}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {supplierCategoryStats.categoryCount} فئة · {supplierCategoryStats.totalProducts} منتج
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">معدل استمرار الحجوزات</p>
            <Activity className="h-4 w-4 text-emerald-700 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {bookingStats.activeRate}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            ذروة اليوم: {bookingStats.peakDay.total} حجز ({bookingStats.peakDay.shortDate})
          </p>
        </div>
      </section>

      {/* Primary Chart: Daily Active Bookings */}
      <section className="clinical-surface rounded-2xl p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
              الحجوزات النشطة اليومية
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              توزيع الحجوزات اليومية غير الملغاة بين المواعيد المؤكدة/الجارية والحالات المكتملة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 rounded-xl bg-slate-100 p-1"
              role="tablist"
              aria-label="نطاق الأيام"
            >
              {[
                { id: '7d' as const, label: 'آخر 7 أيام' },
                { id: '14d' as const, label: 'آخر 14 يوم' },
                { id: 'all' as const, label: `الكل (${bookingStats.allDaysCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={bookingRange === tab.id}
                  onClick={() => setBookingRange(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    bookingRange === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-1"
              role="tablist"
              aria-label="نوع الرسم البياني للحجوزات"
            >
              <button
                type="button"
                role="tab"
                aria-selected={bookingChartMode === 'bar'}
                onClick={() => setBookingChartMode('bar')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  bookingChartMode === 'bar'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                أعمدة
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={bookingChartMode === 'area'}
                onClick={() => setBookingChartMode('area')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  bookingChartMode === 'area'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                منحنى مساحي
              </button>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Legend */}
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#0f766e]" aria-hidden="true" />
            <span>مؤكد وقيد المتابعة</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#5eead4]" aria-hidden="true" />
            <span>مكتمل</span>
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-slate-500 tabular-nums">
            مستبعد: {bookingStats.cancelledCount} حجز ملغي
          </span>
        </div>

        {loading && bookingStats.series.length === 0 ? (
          <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
        ) : bookingStats.series.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center">
            <p className="text-sm font-semibold text-slate-700">لا توجد حجوزات نشطة لعرضها حالياً.</p>
            <p className="mt-1 text-xs text-slate-500">
              ستظهر الإحصائيات اليومية تلقائياً فور تسجيل الحجوزات عبر العيادات أو الحجز الإلكتروني.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              {bookingChartMode === 'bar' ? (
                <BarChart
                  data={bookingStats.series}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fill: '#475569', fontSize: 11, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as (typeof bookingStats.series)[number];
                      return (
                        <div
                          dir="rtl"
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                        >
                          <p className="text-xs font-bold text-slate-900">
                            {item.dayName} · <span className="font-mono tabular-nums">{item.date}</span>
                          </p>
                          <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                            <p>
                              إجمالي النشط:{' '}
                              <span className="font-mono font-bold tabular-nums text-slate-900">
                                {item.total}
                              </span>
                            </p>
                            <p>
                              مؤكد / جاري:{' '}
                              <span className="font-mono font-semibold tabular-nums text-teal-700">
                                {item.scheduled}
                              </span>
                            </p>
                            <p>
                              مكتمل:{' '}
                              <span className="font-mono font-semibold tabular-nums text-teal-600">
                                {item.completed}
                              </span>
                            </p>
                            <p className="pt-1 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
                              إلكتروني {item.online} · استقبال {item.clinic}
                            </p>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="scheduled"
                    stackId="bookings"
                    name="مؤكد وقيد المتابعة"
                    fill="#0f766e"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="completed"
                    stackId="bookings"
                    name="مكتمل"
                    fill="#5eead4"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={bookingStats.series}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="activeBookingsGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fill: '#475569', fontSize: 11, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as (typeof bookingStats.series)[number];
                      return (
                        <div
                          dir="rtl"
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                        >
                          <p className="text-xs font-bold text-slate-900">
                            {item.dayName} · <span className="font-mono tabular-nums">{item.date}</span>
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            الحجوزات النشطة:{' '}
                            <span className="font-mono font-bold tabular-nums text-teal-700">
                              {item.total}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            مؤكد/جاري {item.scheduled} · مكتمل {item.completed}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="الحجوزات النشطة"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    fill="url(#activeBookingsGradient)"
                    activeDot={{ r: 5, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        {hasMoreBookings && onLoadMoreBookings && (
          <div className="mt-4 flex justify-center border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => void onLoadMoreBookings()}
              disabled={loadingMoreBookings}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              {loadingMoreBookings ? 'جاري تحميل حجوزات أقدم...' : 'تحميل المزيد من الحجوزات'}
            </button>
          </div>
        )}
      </section>

      {/* Two-Column Breakdown: Total Users + Category-Wise Supplier Count */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left/Right Column 1: Total Users Distribution (5 cols) */}
        <section className="clinical-surface flex flex-col rounded-2xl p-5 sm:p-6 lg:col-span-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                إجمالي المستخدمين حسب الفئة
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                توزيع الحسابات المسجلة والأدلة المعتمدة على المنصة
              </p>
            </div>

            <div
              className="flex items-center gap-1 rounded-xl bg-slate-100 p-1"
              role="tablist"
              aria-label="نطاق إحصاء المستخدمين"
            >
              <button
                type="button"
                role="tab"
                aria-selected={userScope === 'registered'}
                onClick={() => setUserScope('registered')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  userScope === 'registered'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                المسجلين ({userStats.totalRegistered})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={userScope === 'platform'}
                onClick={() => setUserScope('platform')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  userScope === 'platform'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                شامل الدليل ({userStats.totalPlatform})
              </button>
            </div>
          </div>

          {loading && activeUserSeries.total === 0 ? (
            <div className="h-56 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div className="relative h-52 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeUserSeries.chartItems}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                      stroke="#ffffff"
                      strokeWidth={2}
                    >
                      {activeUserSeries.chartItems.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const item = payload[0].payload as (typeof activeUserSeries.items)[number];
                        return (
                          <div
                            dir="rtl"
                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-right shadow-lg"
                          >
                            <p className="text-xs font-bold text-slate-900">{item.name}</p>
                            <p className="mt-1 text-xs text-slate-600 tabular-nums">
                              العدد:{' '}
                              <span className="font-mono font-bold text-slate-900">
                                {item.count}
                              </span>{' '}
                              ({item.share}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center KPI inside Donut */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {activeUserSeries.total}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">إجمالي</span>
                </div>
              </div>

              {/* Clean Hairline Breakdown List */}
              <div className="divide-y divide-slate-100 border-t border-slate-200/80">
                {activeUserSeries.items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-700">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-[11px] text-slate-400">{item.share}%</span>
                      <span className="font-bold text-slate-900">{item.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Column 2: Category-Wise Supplier Count (7 cols) */}
        <section className="clinical-surface flex flex-col rounded-2xl p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                عدد الموردين حسب الفئة
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                توزيع شركات التوريد المسجلة وفق التخصصات وفئات المستلزمات الطبية
              </p>
            </div>

            <div
              className="flex items-center gap-1 rounded-xl bg-slate-100 p-1"
              role="tablist"
              aria-label="تصنيف الموردين"
            >
              <button
                type="button"
                role="tab"
                aria-selected={supplierCategoryMode === 'specialties'}
                onClick={() => setSupplierCategoryMode('specialties')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  supplierCategoryMode === 'specialties'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                تخصصات الموردين
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={supplierCategoryMode === 'catalog'}
                onClick={() => setSupplierCategoryMode('catalog')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  supplierCategoryMode === 'catalog'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                فئات الكتالوج
              </button>
            </div>
          </div>

          {supplierCategoryStats.rows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
              <Layers className="h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                لا توجد فئات موردين متاحة حالياً.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div className="h-80 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={supplierCategoryStats.rows}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={132}
                      tick={{ fill: '#334155', fontSize: 11, fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const item = payload[0]
                          .payload as (typeof supplierCategoryStats.rows)[number];
                        return (
                          <div
                            dir="rtl"
                            className="max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                          >
                            <p className="text-xs font-bold text-slate-900">{item.category}</p>
                            <div className="mt-1 space-y-0.5 text-xs text-slate-600 tabular-nums">
                              <p>
                                عدد الموردين:{' '}
                                <span className="font-mono font-bold text-teal-700">
                                  {item.supplierCount}
                                </span>
                              </p>
                              <p>
                                أصناف الكتالوج:{' '}
                                <span className="font-mono font-semibold text-slate-900">
                                  {item.productCount}
                                </span>
                              </p>
                            </div>
                            <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] leading-relaxed text-slate-500">
                              {item.supplierNames.join(' · ')}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="supplierCount"
                      name="عدد الموردين"
                      radius={[0, 6, 6, 0]}
                      maxBarSize={22}
                    >
                      {supplierCategoryStats.rows.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={SUPPLIER_BAR_PALETTE[idx % SUPPLIER_BAR_PALETTE.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {supplierCategoryStats.topCategory && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs text-slate-600">
                  <span>
                    أكثر فئة تغطية:{' '}
                    <strong className="font-semibold text-slate-900">
                      {supplierCategoryStats.topCategory.category}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {supplierCategoryStats.topCategory.supplierCount} موردين ·{' '}
                    {supplierCategoryStats.topCategory.productCount} منتج
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
