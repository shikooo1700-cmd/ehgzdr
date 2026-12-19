import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  SlidersHorizontal,
  Table2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SupplyOrder, SupplyProduct } from '../types/dental.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import {
  parseNumericValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from '../utils/numericInput.ts';

interface SupplierSalesAnalyticsProps {
  supplierId?: string;
  supplierName: string;
  orders: SupplyOrder[];
  catalog: SupplyProduct[];
  onJumpToCatalog?: () => void;
}

type RevenueScope = 'confirmed_only' | 'all_active';
type ProductChartMetric = 'revenue' | 'qty';

interface ProfitPreferences {
  marginPct: number;
  monthlyOverhead: number;
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const CHART_PALETTE = [
  '#1d4ed8',
  '#0284c7',
  '#f59e0b',
  '#dc2626',
  '#4f46e5',
  '#0f766e',
  '#2563eb',
  '#b45309',
];

function formatEgp(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} ج.م`;
}

function extractIsoDate(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getProfitPrefsKey(supplierKey: string): string {
  return `ehgez_supplier_profit_prefs_${supplierKey || 'default'}`;
}

function loadProfitPreferences(supplierKey: string): ProfitPreferences {
  try {
    const raw = localStorage.getItem(getProfitPrefsKey(supplierKey));
    if (!raw) return { marginPct: 25, monthlyOverhead: 0 };
    const parsed = JSON.parse(raw) as Partial<ProfitPreferences>;
    const margin = Number(parsed.marginPct);
    const overhead = Number(parsed.monthlyOverhead);
    return {
      marginPct: Number.isFinite(margin) ? Math.min(95, Math.max(1, margin)) : 25,
      monthlyOverhead: Number.isFinite(overhead) ? Math.max(0, overhead) : 0,
    };
  } catch {
    return { marginPct: 25, monthlyOverhead: 0 };
  }
}

export function SupplierSalesAnalytics({
  supplierId,
  supplierName,
  orders,
  catalog,
  onJumpToCatalog,
}: SupplierSalesAnalyticsProps) {
  const { todayIso } = useCurrentDateIso();
  const prefsKey = supplierId || 'default';

  const [prefs, setPrefs] = useState<ProfitPreferences>(() => loadProfitPreferences(prefsKey));
  const [marginInput, setMarginInput] = useState(() => String(loadProfitPreferences(prefsKey).marginPct));
  const [overheadInput, setOverheadInput] = useState(() => String(loadProfitPreferences(prefsKey).monthlyOverhead));
  const [showProfitSettings, setShowProfitSettings] = useState(false);
  const [showMonthlyTable, setShowMonthlyTable] = useState(false);
  const [revenueScope, setRevenueScope] = useState<RevenueScope>('all_active');
  const [productMetric, setProductMetric] = useState<ProductChartMetric>('revenue');

  useEffect(() => {
    const loaded = loadProfitPreferences(prefsKey);
    setPrefs(loaded);
    setMarginInput(String(loaded.marginPct));
    setOverheadInput(String(loaded.monthlyOverhead));
  }, [prefsKey]);

  function updatePrefs(next: ProfitPreferences) {
    setPrefs(next);
    try {
      localStorage.setItem(getProfitPrefsKey(prefsKey), JSON.stringify(next));
    } catch {
      // ignore local storage quota errors
    }
  }

  const catalogById = useMemo(() => {
    const map = new Map<string, SupplyProduct>();
    for (const item of catalog) {
      map.set(item.id, item);
    }
    return map;
  }, [catalog]);

  const catalogByName = useMemo(() => {
    const map = new Map<string, SupplyProduct>();
    for (const item of catalog) {
      map.set(item.name.trim().toLowerCase(), item);
    }
    return map;
  }, [catalog]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([todayIso.slice(0, 4)]);
    for (const order of orders) {
      const iso = extractIsoDate(order.createdAt);
      if (iso) set.add(iso.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [orders, todayIso]);

  const [selectedYear, setSelectedYear] = useState<string>(() => todayIso.slice(0, 4));
  useEffect(() => {
    if (!availableYears.includes(selectedYear) && availableYears[0]) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const analytics = useMemo(() => {
    const yearOrders = orders.filter((o) => {
      if (o.status === 'ملغي') return false;
      const iso = extractIsoDate(o.createdAt) || todayIso;
      if (iso.slice(0, 4) !== selectedYear) return false;
      if (revenueScope === 'confirmed_only' && o.status === 'جديد') return false;
      return true;
    });

    const cancelledCount = orders.filter((o) => {
      if (o.status !== 'ملغي') return false;
      const iso = extractIsoDate(o.createdAt) || todayIso;
      return iso.slice(0, 4) === selectedYear;
    }).length;

    const monthlyBuckets = ARABIC_MONTHS.map((monthName, index) => ({
      monthIndex: index + 1,
      monthKey: `${selectedYear}-${String(index + 1).padStart(2, '0')}`,
      monthName,
      confirmedSales: 0,
      pendingSales: 0,
      totalSales: 0,
      estimatedCost: 0,
      netProfit: 0,
      ordersCount: 0,
      unitsSold: 0,
    }));

    const productAgg = new Map<
      string,
      {
        key: string;
        name: string;
        category: string;
        revenue: number;
        qty: number;
        ordersCount: number;
      }
    >();

    const categoryAgg = new Map<
      string,
      {
        category: string;
        revenue: number;
        qty: number;
      }
    >();

    for (const order of yearOrders) {
      const iso = extractIsoDate(order.createdAt) || todayIso;
      const monthIdx = Math.max(0, Math.min(11, Number(iso.slice(5, 7)) - 1));
      const bucket = monthlyBuckets[monthIdx];
      const amount = Number(order.totalAmount) || 0;

      if (order.status === 'جديد') {
        bucket.pendingSales += amount;
      } else {
        bucket.confirmedSales += amount;
      }
      bucket.totalSales += amount;
      bucket.ordersCount += 1;

      const seenProductsInOrder = new Set<string>();
      for (const item of order.items) {
        const qty = Math.max(0, Number(item.qty) || 0);
        const lineRevenue = qty * (Number(item.price) || 0);
        bucket.unitsSold += qty;

        const catalogMatch =
          catalogById.get(item.productId) ||
          catalogByName.get(item.name.trim().toLowerCase());
        const category = catalogMatch?.category || 'خامات ومستلزمات أخرى';
        const prodKey = item.productId || item.name.trim().toLowerCase();

        const existingProd = productAgg.get(prodKey) || {
          key: prodKey,
          name: item.name,
          category,
          revenue: 0,
          qty: 0,
          ordersCount: 0,
        };
        existingProd.revenue += lineRevenue;
        existingProd.qty += qty;
        if (!seenProductsInOrder.has(prodKey)) {
          existingProd.ordersCount += 1;
          seenProductsInOrder.add(prodKey);
        }
        productAgg.set(prodKey, existingProd);

        const existingCat = categoryAgg.get(category) || {
          category,
          revenue: 0,
          qty: 0,
        };
        existingCat.revenue += lineRevenue;
        existingCat.qty += qty;
        categoryAgg.set(category, existingCat);
      }
    }

    const marginRatio = prefs.marginPct / 100;
    const overhead = prefs.monthlyOverhead;

    for (const bucket of monthlyBuckets) {
      const hasActivity = bucket.totalSales > 0;
      const grossProfit = bucket.totalSales * marginRatio;
      const appliedOverhead = hasActivity ? overhead : 0;
      bucket.estimatedCost = Math.round(bucket.totalSales - grossProfit + appliedOverhead);
      bucket.netProfit = hasActivity ? Math.round(grossProfit - appliedOverhead) : 0;
      bucket.confirmedSales = Math.round(bucket.confirmedSales);
      bucket.pendingSales = Math.round(bucket.pendingSales);
      bucket.totalSales = Math.round(bucket.totalSales);
    }

    const annualRevenue = monthlyBuckets.reduce((sum, b) => sum + b.totalSales, 0);
    const annualConfirmedRevenue = monthlyBuckets.reduce((sum, b) => sum + b.confirmedSales, 0);
    const annualProfit = monthlyBuckets.reduce((sum, b) => sum + b.netProfit, 0);
    const annualUnits = monthlyBuckets.reduce((sum, b) => sum + b.unitsSold, 0);

    const topMonth = monthlyBuckets.reduce(
      (best, cur) => (cur.totalSales > best.totalSales ? cur : best),
      monthlyBuckets[0]
    );

    const topProductsByRevenue = Array.from(productAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
      .map((p) => ({
        ...p,
        shortName: p.name.length > 22 ? `${p.name.slice(0, 20)}...` : p.name,
        sharePct: annualRevenue > 0 ? Math.round((p.revenue / annualRevenue) * 100) : 0,
      }));

    const topProductsByQty = Array.from(productAgg.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8)
      .map((p) => ({
        ...p,
        shortName: p.name.length > 22 ? `${p.name.slice(0, 20)}...` : p.name,
        sharePct: annualUnits > 0 ? Math.round((p.qty / annualUnits) * 100) : 0,
      }));

    const categoryBreakdown = Array.from(categoryAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .map((c, idx) => ({
        ...c,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        sharePct: annualRevenue > 0 ? Math.round((c.revenue / annualRevenue) * 100) : 0,
      }));

    return {
      yearOrdersCount: yearOrders.length,
      cancelledCount,
      annualRevenue,
      annualConfirmedRevenue,
      annualProfit,
      annualUnits,
      topMonth,
      topProduct: topProductsByRevenue[0] || null,
      monthlyBuckets,
      topProductsData: productMetric === 'revenue' ? topProductsByRevenue : topProductsByQty,
      categoryBreakdown,
    };
  }, [
    orders,
    selectedYear,
    revenueScope,
    todayIso,
    catalogById,
    catalogByName,
    prefs.marginPct,
    prefs.monthlyOverhead,
    productMetric,
  ]);

  const hasOrderData = analytics.yearOrdersCount > 0;

  return (
    <section
      id="supplier-sales-analytics"
      aria-label="إحصائيات مبيعات منتجات الخامات وأرباح الشركة الشهرية"
      className="clinical-surface overflow-hidden rounded-2xl border-blue-200/80"
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 bg-gradient-to-l from-blue-50/75 to-white px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
              إحصائيات مبيعات الخامات وأرباح الشركة الشهرية
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{supplierName}</span>
              <span aria-hidden="true">·</span>
              <span>هامش الربح التقديري {prefs.marginPct}%</span>
              {analytics.cancelledCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-700">
                    تم استبعاد {analytics.cancelledCount} طلب ملغي
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setRevenueScope('all_active')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                revenueScope === 'all_active'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              كل الطلبات الفعالة
            </button>
            <button
              type="button"
              onClick={() => setRevenueScope('confirmed_only')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                revenueScope === 'confirmed_only'
                  ? 'bg-white text-blue-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المؤكدة والمكتملة فقط
            </button>
          </div>

          <select
            aria-label="اختر سنة الإحصائيات"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold tabular-nums text-slate-800 outline-none focus:border-blue-600"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowProfitSettings((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              showProfitSettings
                ? 'border-blue-600 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>إعدادات الربح</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMonthlyTable((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              showMonthlyTable
                ? 'border-blue-600 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>الجدول الشهري</span>
          </button>
        </div>
      </div>

      {/* Profit Calculation Settings Bar */}
      {showProfitSettings && (
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4 py-3.5 sm:grid-cols-3 sm:px-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              نسبة هامش الربح (%)
            </label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              value={marginInput}
              onChange={(e) => {
                const cleaned = sanitizeIntegerInput(e.target.value);
                setMarginInput(cleaned);
                const val = parseNumericValue(cleaned);
                if (val !== undefined) {
                  updatePrefs({
                    ...prefs,
                    marginPct: Math.min(95, Math.max(1, val)),
                  });
                }
              }}
              onBlur={() => setMarginInput(String(prefs.marginPct))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              مصاريف تشغيلية شهرية ثابتة (ج.م)
            </label>
            <input
              type="text"
              inputMode="decimal"
              dir="ltr"
              autoComplete="off"
              value={overheadInput}
              onChange={(e) => {
                const cleaned = sanitizeDecimalInput(e.target.value);
                setOverheadInput(cleaned);
                const val = parseNumericValue(cleaned);
                if (val !== undefined) {
                  updatePrefs({
                    ...prefs,
                    monthlyOverhead: Math.max(0, val),
                  });
                } else if (cleaned === '') {
                  updatePrefs({ ...prefs, monthlyOverhead: 0 });
                }
              }}
              onBlur={() => setOverheadInput(String(prefs.monthlyOverhead))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-end">
            <p className="text-[11px] leading-relaxed text-slate-600">
              يُحتسب صافي الربح الشهري تلقائياً وفق المعادلة: (إجمالي مبيعات الشهر × نسبة الهامش) − المصاريف الشهرية للأشهر النشطة.
            </p>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200/80 border-b border-slate-200/80 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x lg:divide-x-reverse">
        <div className="p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">
            إجمالي مبيعات <span className="font-mono tabular-nums">{selectedYear}</span>
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-blue-800">
            {formatEgp(analytics.annualRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            <span className="font-mono font-semibold tabular-nums">
              {analytics.yearOrdersCount}
            </span>{' '}
            طلب ·{' '}
            <span className="font-mono font-semibold tabular-nums">{analytics.annualUnits}</span>{' '}
            وحدة مباعة
          </p>
        </div>

        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">صافي الأرباح التقديرية</p>
            {analytics.annualProfit >= 0 ? (
              <TrendingUp className="h-4 w-4 text-sky-700" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-700" />
            )}
          </div>
          <p
            className={`mt-1 font-mono text-xl font-extrabold tabular-nums ${
              analytics.annualProfit >= 0 ? 'text-sky-700' : 'text-red-700'
            }`}
          >
            {formatEgp(analytics.annualProfit)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            بهامش ربح <span className="font-mono tabular-nums">{prefs.marginPct}%</span>
            {prefs.monthlyOverhead > 0 && (
              <>
                {' '}
                · مصاريف{' '}
                <span className="font-mono tabular-nums">
                  {formatEgp(prefs.monthlyOverhead)}
                </span>
                /شهر
              </>
            )}
          </p>
        </div>

        <div className="p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">أعلى شهر في المبيعات</p>
          <p className="mt-1 font-display text-lg font-extrabold text-slate-900">
            {analytics.topMonth && analytics.topMonth.totalSales > 0
              ? analytics.topMonth.monthName
              : '—'}
          </p>
          <p className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-amber-700">
            {analytics.topMonth && analytics.topMonth.totalSales > 0
              ? `${formatEgp(analytics.topMonth.totalSales)} (ربح ${formatEgp(
                  analytics.topMonth.netProfit
                )})`
              : 'بانتظار تسجيل مبيعات'}
          </p>
        </div>

        <div className="p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">أكثر خامة مبيعاً</p>
          <p className="mt-1 truncate font-display text-base font-extrabold text-slate-900">
            {analytics.topProduct ? analytics.topProduct.name : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {analytics.topProduct ? (
              <>
                <span className="font-mono font-semibold tabular-nums text-blue-700">
                  {formatEgp(analytics.topProduct.revenue)}
                </span>{' '}
                ·{' '}
                <span className="font-mono tabular-nums">{analytics.topProduct.qty}</span> وحدة
              </>
            ) : (
              'لم تُبع أي خامة بعد'
            )}
          </p>
        </div>
      </div>

      {/* Main Charts or Empty State */}
      {!hasOrderData ? (
        <div className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
          <BarChart3 className="h-9 w-9 text-blue-700/70" />
          <div className="max-w-md space-y-1">
            <p className="text-sm font-bold text-slate-900">
              لا توجد مبيعات مسجلة لعام {selectedYear} حتى الآن
            </p>
            <p className="text-xs leading-relaxed text-slate-500">
              ستظهر هنا الرسوم البيانية التفصيلية لأرباح الشركة الشهرية وأكثر منتجات الخامات مبيعاً وتوزيع التصنيفات فور وصول طلبات العيادات.
            </p>
          </div>
          {onJumpToCatalog && (
            <button
              type="button"
              onClick={onJumpToCatalog}
              className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800"
            >
              إضافة منتجات إلى جدول الخامات
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6 p-4 sm:p-5">
          {/* Chart 1: Monthly Sales & Net Profit ComposedChart */}
          <div className="border-b border-slate-200/80 pb-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  تطور المبيعات والأرباح الشهرية خلال{' '}
                  <span className="font-mono tabular-nums">{selectedYear}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  مقارنة المبيعات المؤكدة والطلبات الجديدة مع خط صافي الربح الشهري بالجنيه المصري
                </p>
              </div>
            </div>

            <div className="h-72 w-full sm:h-80" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={analytics.monthlyBuckets}
                  margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="monthName"
                    tick={{ fill: '#475569', fontSize: 11, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(29, 78, 216, 0.05)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0]
                        .payload as (typeof analytics.monthlyBuckets)[number];
                      return (
                        <div
                          dir="rtl"
                          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                        >
                          <p className="text-xs font-bold text-slate-900">
                            {row.monthName} {selectedYear}
                          </p>
                          <p className="mt-1.5 text-xs text-slate-600">
                            مبيعات مؤكدة:{' '}
                            <span className="font-mono font-bold tabular-nums text-blue-700">
                              {formatEgp(row.confirmedSales)}
                            </span>
                          </p>
                          {revenueScope === 'all_active' && (
                            <p className="mt-0.5 text-xs text-slate-600">
                              بانتظار التأكيد:{' '}
                              <span className="font-mono font-bold tabular-nums text-amber-600">
                                {formatEgp(row.pendingSales)}
                              </span>
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-slate-700">
                            صافي الربح:{' '}
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                row.netProfit >= 0 ? 'text-sky-700' : 'text-red-700'
                              }`}
                            >
                              {formatEgp(row.netProfit)}
                            </span>
                          </p>
                          <p className="mt-1 border-t border-slate-100 pt-1 text-[11px] text-slate-500">
                            <span className="font-mono tabular-nums">{row.ordersCount}</span> طلب ·{' '}
                            <span className="font-mono tabular-nums">{row.unitsSold}</span> وحدة
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="confirmedSales"
                    name="المبيعات المؤكدة"
                    stackId="sales"
                    fill="#1d4ed8"
                    radius={
                      revenueScope === 'confirmed_only' ? [6, 6, 0, 0] : [0, 0, 0, 0]
                    }
                    maxBarSize={32}
                  />
                  {revenueScope === 'all_active' && (
                    <Bar
                      dataKey="pendingSales"
                      name="طلبات بانتظار التأكيد"
                      stackId="sales"
                      fill="#f59e0b"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="netProfit"
                    name="صافي الربح الشهري"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#0284c7', strokeWidth: 1.5, stroke: '#ffffff' }}
                    activeDot={{ r: 5, fill: '#0369a1' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Charts 2 & 3 Split Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Chart 2: Top Products Sales Horizontal BarChart */}
            <div className="lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    مبيعات منتجات الخامات الأعلى طلباً
                  </h3>
                  <p className="text-xs text-slate-500">
                    ترتيب أفضل {analytics.topProductsData.length} منتجات في الجدول
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                  <button
                    type="button"
                    onClick={() => setProductMetric('revenue')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      productMetric === 'revenue'
                        ? 'bg-white text-blue-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    حسب الإيرادات (ج.م)
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductMetric('qty')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      productMetric === 'qty'
                        ? 'bg-white text-blue-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    حسب الكمية المباعة
                  </button>
                </div>
              </div>

              <div className="h-72 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topProductsData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={130}
                      tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(29, 78, 216, 0.05)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const item = payload[0]
                          .payload as (typeof analytics.topProductsData)[number];
                        return (
                          <div
                            dir="rtl"
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                          >
                            <p className="text-xs font-bold text-slate-900">{item.name}</p>
                            <p className="text-[11px] text-slate-500">{item.category}</p>
                            <p className="mt-1.5 text-xs text-slate-700">
                              الإيرادات:{' '}
                              <span className="font-mono font-bold tabular-nums text-blue-700">
                                {formatEgp(item.revenue)}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs text-slate-700">
                              الكمية المباعة:{' '}
                              <span className="font-mono font-bold tabular-nums text-sky-700">
                                {item.qty}
                              </span>{' '}
                              وحدة ({item.ordersCount} طلب)
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey={productMetric}
                      name={productMetric === 'revenue' ? 'إجمالي المبيعات' : 'الكمية المباعة'}
                      radius={[0, 6, 6, 0]}
                      barSize={20}
                    >
                      {analytics.topProductsData.map((entry, idx) => (
                        <Cell
                          key={entry.key}
                          fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 3: Category Sales Distribution Donut Chart */}
            <div className="border-t border-slate-200/80 pt-5 lg:col-span-5 lg:border-t-0 lg:border-r lg:border-slate-200/80 lg:pt-0 lg:pr-6">
              <div className="mb-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  توزيع المبيعات حسب تصنيف الخامات
                </h3>
                <p className="text-xs text-slate-500">
                  حصة كل فئة من إجمالي إيرادات العام
                </p>
              </div>

              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="h-52 w-full sm:col-span-6" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.categoryBreakdown}
                        dataKey="revenue"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {analytics.categoryBreakdown.map((entry) => (
                          <Cell key={entry.category} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const item = payload[0]
                            .payload as (typeof analytics.categoryBreakdown)[number];
                          return (
                            <div
                              dir="rtl"
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-right shadow-lg"
                            >
                              <p className="text-xs font-bold text-slate-900">{item.category}</p>
                              <p className="mt-1 font-mono text-xs font-bold tabular-nums text-blue-700">
                                {formatEgp(item.revenue)} ({item.sharePct}%)
                              </p>
                              <p className="text-[11px] text-slate-500">
                                <span className="font-mono tabular-nums">{item.qty}</span> وحدة
                              </p>
                            </div>
                          );
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="divide-y divide-slate-200/70 sm:col-span-6">
                  {analytics.categoryBreakdown.map((cat) => (
                    <div
                      key={cat.category}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate font-semibold text-slate-800">
                          {cat.category}
                        </span>
                      </div>
                      <div className="shrink-0 text-left font-mono tabular-nums">
                        <span className="font-bold text-slate-900">
                          {formatEgp(cat.revenue)}
                        </span>
                        <span className="mr-1.5 text-[11px] text-slate-500">
                          {cat.sharePct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Optional Detailed Monthly Breakdown Table */}
          {showMonthlyTable && (
            <div className="overflow-x-auto border-t border-slate-200/80 pt-5">
              <table className="w-full min-w-[640px] text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">الشهر</th>
                    <th className="px-3.5 py-2.5">الطلبات</th>
                    <th className="px-3.5 py-2.5">الوحدات</th>
                    <th className="px-3.5 py-2.5">المبيعات المؤكدة</th>
                    <th className="px-3.5 py-2.5">بانتظار التأكيد</th>
                    <th className="px-3.5 py-2.5">التكلفة والمصاريف</th>
                    <th className="px-3.5 py-2.5">صافي الربح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white">
                  {analytics.monthlyBuckets.map((row) => (
                    <tr
                      key={row.monthKey}
                      className={row.totalSales > 0 ? 'bg-white' : 'bg-slate-50/40 text-slate-400'}
                    >
                      <td className="px-3.5 py-2 font-bold text-slate-900">{row.monthName}</td>
                      <td className="px-3.5 py-2 font-mono tabular-nums">{row.ordersCount}</td>
                      <td className="px-3.5 py-2 font-mono tabular-nums">{row.unitsSold}</td>
                      <td className="px-3.5 py-2 font-mono font-semibold tabular-nums text-blue-800">
                        {formatEgp(row.confirmedSales)}
                      </td>
                      <td className="px-3.5 py-2 font-mono tabular-nums text-amber-700">
                        {formatEgp(row.pendingSales)}
                      </td>
                      <td className="px-3.5 py-2 font-mono tabular-nums text-slate-600">
                        {formatEgp(row.estimatedCost)}
                      </td>
                      <td
                        className={`px-3.5 py-2 font-mono font-bold tabular-nums ${
                          row.netProfit > 0
                            ? 'text-sky-700'
                            : row.netProfit < 0
                              ? 'text-red-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatEgp(row.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
