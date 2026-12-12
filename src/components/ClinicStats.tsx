import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BarChart3,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TODAY_ISO } from '../data/seedData.ts';
import type {
  AuthUser,
  ClinicExpense,
  ClinicExpenseCategory,
  NavSection,
  WorkspaceData,
} from '../types/dental.ts';

interface ClinicStatsProps {
  workspace: WorkspaceData;
  currentUser?: AuthUser | null;
  onNavigate?: (section: NavSection) => void;
  cloudExpenses?: ClinicExpense[];
  cloudExpensesLoading?: boolean;
  onAddCloudExpense?: (payload: {
    title: string;
    category: ClinicExpenseCategory;
    amount: number;
    date: string;
  }) => Promise<void>;
  onDeleteCloudExpense?: (id: string) => Promise<void>;
}

type ExpenseCategory = ClinicExpenseCategory;

interface CustomClinicExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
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

const EXPENSE_CATEGORIES: ExpenseCategory[] = ['إيجار', 'رواتب', 'صيانة', 'مرافق', 'أخرى'];

function getLocalTodayIso(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getStorageKey(userId?: string): string {
  return `sanad_clinic_expenses_${userId || 'default'}`;
}

function loadCustomExpenses(userId?: string): CustomClinicExpense[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomClinicExpense[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomExpenses(userId: string | undefined, items: CustomClinicExpense[]) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function extractIsoDate(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return '';
}

function formatCurrency(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} ج.م`;
}

export function ClinicStats({
  workspace,
  currentUser,
  onNavigate,
  cloudExpenses,
  cloudExpensesLoading = false,
  onAddCloudExpense,
  onDeleteCloudExpense,
}: ClinicStatsProps) {
  const isPolyclinic = currentUser?.clinicType === 'polyclinic';
  const entityTitle = isPolyclinic ? 'إحصائيات المركز' : 'إحصائيات العيادة';
  const localTodayIso = getLocalTodayIso();
  const isCloudBacked = Boolean(onAddCloudExpense);

  const [localExpenses, setLocalExpenses] = useState<CustomClinicExpense[]>(() =>
    loadCustomExpenses(currentUser?.id)
  );
  const customExpenses: CustomClinicExpense[] = isCloudBacked
    ? (cloudExpenses ?? [])
    : localExpenses;
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('إيجار');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(TODAY_ISO);
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(null);
  const [expenseError, setExpenseError] = useState('');

  // Collect all income & expense records with normalized YYYY-MM-DD dates
  const ledger = useMemo(() => {
    const incomeEntries = workspace.bookings
      .filter((b) => b.status !== 'ملغي')
      .map((b) => {
        const isoDate = extractIsoDate(b.date) || extractIsoDate(b.createdAt) || TODAY_ISO;
        const collected = typeof b.paidAmount === 'number' && b.paidAmount > 0 ? b.paidAmount : 0;
        return {
          id: b.id,
          date: isoDate,
          month: isoDate.slice(0, 7),
          year: isoDate.slice(0, 4),
          amount: collected,
          label: b.patientName,
        };
      });

    const expenseEntries: Array<{
      id: string;
      date: string;
      month: string;
      year: string;
      amount: number;
      title: string;
      source: string;
      isCustom: boolean;
    }> = [];

    for (const order of workspace.supplyOrders) {
      const isoDate = extractIsoDate(order.createdAt) || TODAY_ISO;
      expenseEntries.push({
        id: `sup-${order.id}`,
        date: isoDate,
        month: isoDate.slice(0, 7),
        year: isoDate.slice(0, 4),
        amount: order.totalAmount || 0,
        title: `توريد خامات · ${order.supplierName}`,
        source: 'توريد خامات',
        isCustom: false,
      });
    }

    for (const labOrder of workspace.labOrders) {
      const isoDate =
        extractIsoDate(labOrder.createdAt) || extractIsoDate(labOrder.dueDate) || TODAY_ISO;
      expenseEntries.push({
        id: `lab-${labOrder.id}`,
        date: isoDate,
        month: isoDate.slice(0, 7),
        year: isoDate.slice(0, 4),
        amount: labOrder.estimatedCost || 0,
        title: `حالة معمل · ${labOrder.labName}`,
        source: 'معمل تركيبات',
        isCustom: false,
      });
    }

    for (const custom of customExpenses) {
      const isoDate = extractIsoDate(custom.date) || localTodayIso;
      expenseEntries.push({
        id: custom.id,
        date: isoDate,
        month: isoDate.slice(0, 7),
        year: isoDate.slice(0, 4),
        amount: custom.amount || 0,
        title: custom.title,
        source: custom.category,
        isCustom: true,
      });
    }

    const yearsSet = new Set<string>([localTodayIso.slice(0, 4), TODAY_ISO.slice(0, 4)]);
    for (const i of incomeEntries) if (i.year) yearsSet.add(i.year);
    for (const e of expenseEntries) if (e.year) yearsSet.add(e.year);
    const availableYears = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));

    const monthsWithData = Array.from(
      new Set([
        ...incomeEntries.map((i) => i.month),
        ...expenseEntries.map((e) => e.month),
      ])
    )
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));

    return {
      incomeEntries,
      expenseEntries,
      availableYears,
      defaultYear: availableYears[0] || localTodayIso.slice(0, 4),
      defaultMonth: monthsWithData[0] || localTodayIso.slice(0, 7),
    };
  }, [workspace.bookings, workspace.supplyOrders, workspace.labOrders, customExpenses, localTodayIso]);

  const [selectedYear, setSelectedYear] = useState<string>(() => ledger.defaultYear);
  const [selectedMonthNumber, setSelectedMonthNumber] = useState<string>(
    () => ledger.defaultMonth.slice(5, 7) || localTodayIso.slice(5, 7)
  );

  const selectedMonthIso = `${selectedYear}-${selectedMonthNumber}`;

  const financialStats = useMemo(() => {
    const monthlyIncome = ledger.incomeEntries
      .filter((i) => i.month === selectedMonthIso)
      .reduce((sum, i) => sum + i.amount, 0);

    const annualIncome = ledger.incomeEntries
      .filter((i) => i.year === selectedYear)
      .reduce((sum, i) => sum + i.amount, 0);

    const monthlyExpenseItems = ledger.expenseEntries
      .filter((e) => e.month === selectedMonthIso)
      .sort((a, b) => b.date.localeCompare(a.date));

    const annualExpenseItems = ledger.expenseEntries.filter((e) => e.year === selectedYear);

    const monthlyExpenses = monthlyExpenseItems.reduce((sum, e) => sum + e.amount, 0);
    const annualExpenses = annualExpenseItems.reduce((sum, e) => sum + e.amount, 0);

    const monthlyNetProfit = monthlyIncome - monthlyExpenses;
    const annualNetProfit = annualIncome - annualExpenses;

    const monthlyBreakdown = ARABIC_MONTHS.map((name, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const monthKey = `${selectedYear}-${mm}`;
      const income = ledger.incomeEntries
        .filter((i) => i.month === monthKey)
        .reduce((sum, i) => sum + i.amount, 0);
      const expenses = ledger.expenseEntries
        .filter((e) => e.month === monthKey)
        .reduce((sum, e) => sum + e.amount, 0);
      return {
        monthKey,
        monthName: name,
        income,
        expenses,
        netProfit: income - expenses,
        isSelected: monthKey === selectedMonthIso,
      };
    });

    return {
      monthlyIncome,
      annualIncome,
      monthlyExpenses,
      annualExpenses,
      monthlyNetProfit,
      annualNetProfit,
      monthlyExpenseItems,
      monthlyBreakdown,
    };
  }, [ledger, selectedYear, selectedMonthIso]);

  const weeklyStats = useMemo(() => {
    const arabicDays = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const [year, month, day] = TODAY_ISO.split('-').map(Number);
    const anchorUtc = Date.UTC(year, month - 1, day);

    const days: Array<{
      date: string;
      dayName: string;
      shortDate: string;
      count: number;
      isToday: boolean;
    }> = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const current = new Date(anchorUtc - offset * 86_400_000);
      const iso = current.toISOString().slice(0, 10);
      const dayName = arabicDays[current.getUTCDay()];
      const mm = String(current.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(current.getUTCDate()).padStart(2, '0');
      const count = workspace.bookings.filter(
        (b) => b.date === iso && b.status !== 'ملغي'
      ).length;

      days.push({
        date: iso,
        dayName: offset === 0 ? 'اليوم' : dayName,
        shortDate: `${dd}/${mm}`,
        count,
        isToday: offset === 0,
      });
    }

    const total = days.reduce((sum, d) => sum + d.count, 0);
    const average = (total / 7).toFixed(1);
    const todayCount = workspace.bookings.filter(
      (b) => (b.date === TODAY_ISO || b.date === localTodayIso) && b.status !== 'ملغي'
    ).length;

    return { days, total, average, todayCount };
  }, [workspace.bookings, localTodayIso]);

  async function handleAddExpense(e: FormEvent) {
    e.preventDefault();
    const parsedAmount = Number(expenseAmount);
    if (!expenseTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return;
    }
    const targetDate = expenseDate || `${selectedMonthIso}-01`;
    setExpenseError('');

    if (isCloudBacked && onAddCloudExpense) {
      setSavingExpense(true);
      try {
        await onAddCloudExpense({
          title: expenseTitle.trim(),
          category: expenseCategory,
          amount: parsedAmount,
          date: targetDate,
        });
        setExpenseTitle('');
        setExpenseAmount('');
        setShowExpenseForm(false);
        setSelectedYear(targetDate.slice(0, 4));
        setSelectedMonthNumber(targetDate.slice(5, 7));
      } catch (err) {
        setExpenseError(err instanceof Error ? err.message : 'تعذر حفظ المصروف.');
      } finally {
        setSavingExpense(false);
      }
      return;
    }

    const nextItem: CustomClinicExpense = {
      id: `exp-${Date.now()}`,
      title: expenseTitle.trim(),
      category: expenseCategory,
      amount: parsedAmount,
      date: targetDate,
    };
    const nextList = [nextItem, ...localExpenses];
    setLocalExpenses(nextList);
    saveCustomExpenses(currentUser?.id, nextList);
    setExpenseTitle('');
    setExpenseAmount('');
    setShowExpenseForm(false);
    setSelectedYear(nextItem.date.slice(0, 4));
    setSelectedMonthNumber(nextItem.date.slice(5, 7));
  }

  async function handleDeleteCustomExpense(id: string) {
    setExpenseError('');
    if (isCloudBacked && onDeleteCloudExpense) {
      setDeletingExpenseId(id);
      try {
        await onDeleteCloudExpense(id);
      } catch (err) {
        setExpenseError(err instanceof Error ? err.message : 'تعذر حذف المصروف.');
      } finally {
        setDeletingExpenseId(null);
      }
      return;
    }

    const nextList = localExpenses.filter((item) => item.id !== id);
    setLocalExpenses(nextList);
    saveCustomExpenses(currentUser?.id, nextList);
  }

  const selectedMonthLabel =
    ARABIC_MONTHS[Math.max(0, Number(selectedMonthNumber) - 1)] || selectedMonthNumber;

  return (
    <div className="space-y-6">
      {/* Financial Summary: Monthly & Annual Income, Expenses, and Net Profit */}
      <section
        aria-label="الملخص المالي للعيادة"
        className="clinical-surface overflow-hidden rounded-2xl p-5 sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                الإحصائيات المالية — {entityTitle}
              </h2>
              <p className="text-xs text-slate-500">
                متابعة الدخل والمصروفات الشهرية والسنوية وصافي الربح ({selectedMonthLabel}{' '}
                <span className="font-mono tabular-nums">{selectedYear}</span>)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="اختر الشهر"
              value={selectedMonthNumber}
              onChange={(e) => setSelectedMonthNumber(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600"
            >
              {ARABIC_MONTHS.map((name, idx) => {
                const mm = String(idx + 1).padStart(2, '0');
                return (
                  <option key={mm} value={mm}>
                    {name}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="اختر السنة"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-800 outline-none focus:border-teal-600"
            >
              {ledger.availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setExpenseDate(`${selectedMonthIso}-12`);
                setShowExpenseForm((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>تسجيل مصروف</span>
            </button>
          </div>
        </div>

        {showExpenseForm && (
          <form
            onSubmit={handleAddExpense}
            className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                بيان المصروف
              </label>
              <input
                type="text"
                required
                value={expenseTitle}
                onChange={(e) => setExpenseTitle(e.target.value)}
                placeholder="مثال: إيجار العيادة أو رواتب"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">البند</label>
              <select
                value={expenseCategory}
                onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-teal-600"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                المبلغ (ج.م)
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-teal-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">التاريخ</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-end gap-1.5 sm:col-span-2">
              <button
                type="submit"
                disabled={savingExpense}
                className="flex-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {savingExpense ? 'جاري الحفظ...' : 'حفظ'}
              </button>
              <button
                type="button"
                onClick={() => setShowExpenseForm(false)}
                aria-label="إغلاق نموذج المصروف"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {expenseError && (
              <p className="text-xs font-medium text-rose-700 sm:col-span-12">{expenseError}</p>
            )}
          </form>
        )}

        {/* 6 Financial KPIs: Monthly & Annual Income, Expenses, Net Profit */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* Monthly Income */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              الدخل الشهري ({selectedMonthLabel})
            </p>
            <p className="mt-1.5 font-mono text-xl font-extrabold tabular-nums text-teal-800">
              {formatCurrency(financialStats.monthlyIncome)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">المتحصل من حجوزات المرضى</p>
          </div>

          {/* Monthly Expenses */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              المصروفات الشهرية ({selectedMonthLabel})
            </p>
            <p className="mt-1.5 font-mono text-xl font-extrabold tabular-nums text-amber-800">
              {formatCurrency(financialStats.monthlyExpenses)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              التوريدات والمعامل والمصروفات المسجلة
            </p>
          </div>

          {/* Monthly Net Profit */}
          <div
            className={`rounded-xl border p-4 ${
              financialStats.monthlyNetProfit >= 0
                ? 'border-emerald-200 bg-emerald-50/45'
                : 'border-rose-200 bg-rose-50/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                صافي الربح الشهري ({selectedMonthLabel})
              </p>
              {financialStats.monthlyNetProfit >= 0 ? (
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              ) : (
                <TrendingDown className="h-4 w-4 text-rose-700" />
              )}
            </div>
            <p
              className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${
                financialStats.monthlyNetProfit >= 0 ? 'text-emerald-800' : 'text-rose-800'
              }`}
            >
              {formatCurrency(financialStats.monthlyNetProfit)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-600">
              {financialStats.monthlyNetProfit >= 0 ? 'فائض ربح شهري' : 'عجز شهري'}
            </p>
          </div>

          {/* Annual Income */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4">
            <p className="text-xs font-medium text-slate-500">
              الدخل السنوي (<span className="font-mono tabular-nums">{selectedYear}</span>)
            </p>
            <p className="mt-1.5 font-mono text-xl font-extrabold tabular-nums text-teal-800">
              {formatCurrency(financialStats.annualIncome)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">إجمالي إيرادات العام</p>
          </div>

          {/* Annual Expenses */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4">
            <p className="text-xs font-medium text-slate-500">
              المصروفات السنوية (<span className="font-mono tabular-nums">{selectedYear}</span>)
            </p>
            <p className="mt-1.5 font-mono text-xl font-extrabold tabular-nums text-amber-800">
              {formatCurrency(financialStats.annualExpenses)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">إجمالي مصروفات العام</p>
          </div>

          {/* Annual Net Profit */}
          <div
            className={`rounded-xl border p-4 ${
              financialStats.annualNetProfit >= 0
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-rose-200 bg-rose-50/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                صافي الربح السنوي (<span className="font-mono tabular-nums">{selectedYear}</span>)
              </p>
              {financialStats.annualNetProfit >= 0 ? (
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              ) : (
                <TrendingDown className="h-4 w-4 text-rose-700" />
              )}
            </div>
            <p
              className={`mt-1.5 font-mono text-xl font-extrabold tabular-nums ${
                financialStats.annualNetProfit >= 0 ? 'text-emerald-800' : 'text-rose-800'
              }`}
            >
              {formatCurrency(financialStats.annualNetProfit)}
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-600">
              {financialStats.annualNetProfit >= 0 ? 'صافي ربح سنوي إيجابي' : 'عجز سنوي'}
            </p>
          </div>
        </div>

        {/* Annual Monthly Income vs Expenses BarChart */}
        <div className="mt-6 border-t border-slate-200/80 pt-5">
          <h3 className="mb-3 font-display text-sm font-bold text-slate-900">
            مقارنة الدخل والمصروفات وصافي الربح خلال أشهر{' '}
            <span className="font-mono tabular-nums">{selectedYear}</span>
          </h3>
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={financialStats.monthlyBreakdown}
                margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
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
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0]
                      .payload as (typeof financialStats.monthlyBreakdown)[number];
                    return (
                      <div
                        dir="rtl"
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                      >
                        <p className="text-xs font-bold text-slate-900">
                          {item.monthName} {selectedYear}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          الدخل:{' '}
                          <span className="font-mono font-bold tabular-nums text-teal-700">
                            {formatCurrency(item.income)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          المصروفات:{' '}
                          <span className="font-mono font-bold tabular-nums text-amber-700">
                            {formatCurrency(item.expenses)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-700">
                          صافي الربح:{' '}
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              item.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {formatCurrency(item.netProfit)}
                          </span>
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="income"
                  name="الدخل"
                  fill="#0f766e"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="expenses"
                  name="المصروفات"
                  fill="#d97706"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="netProfit"
                  name="صافي الربح"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Selected Month Expenses Ledger */}
        <div className="mt-5 border-t border-slate-200/80 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800">
              تفاصيل مصروفات شهر {selectedMonthLabel} ({financialStats.monthlyExpenseItems.length})
            </h3>
            <span className="font-mono text-xs font-bold tabular-nums text-amber-800">
              {formatCurrency(financialStats.monthlyExpenses)}
            </span>
          </div>

          {!showExpenseForm && expenseError && (
            <p className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {expenseError}
            </p>
          )}

          {cloudExpensesLoading && financialStats.monthlyExpenseItems.length === 0 ? (
            <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
          ) : financialStats.monthlyExpenseItems.length === 0 ? (
            <p className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-center text-xs text-slate-500">
              لا توجد مصروفات مسجلة في هذا الشهر.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
              {financialStats.monthlyExpenseItems.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">{exp.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {exp.source} · <span className="font-mono tabular-nums">{exp.date}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-amber-800">
                      {formatCurrency(exp.amount)}
                    </span>
                    {exp.isCustom && (
                      <button
                        type="button"
                        disabled={deletingExpenseId === exp.id}
                        onClick={() => void handleDeleteCustomExpense(exp.id)}
                        aria-label={`حذف مصروف ${exp.title}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Clinic / Center Statistics: Past 7 Days Bookings Chart */}
      <section className="clinical-surface overflow-hidden rounded-2xl p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
                {entityTitle} — معدل الحجوزات
              </h2>
              <p className="text-xs text-slate-500">
                {currentUser?.entityName && !currentUser.entityName.includes('Firestore')
                  ? `${currentUser.entityName} · `
                  : ''}
                عدد الحجوزات اليومية خلال الأسبوع الماضي
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200/70 bg-slate-50 px-3 py-1.5">
              <span className="text-slate-500">حجوزات اليوم: </span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {weeklyStats.todayCount}
              </span>
            </div>
            <div className="rounded-xl border border-slate-200/70 bg-slate-50 px-3 py-1.5">
              <span className="text-slate-500">إجمالي الأسبوع: </span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {weeklyStats.total}
              </span>
            </div>
            <div className="rounded-xl border border-teal-200/70 bg-teal-50/70 px-3 py-1.5">
              <span className="text-teal-800">المتوسط اليومي: </span>
              <span className="font-mono font-bold tabular-nums text-teal-900">
                {weeklyStats.average}
              </span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>جدول المواعيد</span>
              </button>
            )}
          </div>
        </div>

        <div className="h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weeklyStats.days}
              margin={{ top: 10, right: 12, left: -18, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="dayName"
                tick={{ fill: '#475569', fontSize: 12, fontWeight: 500 }}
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
                  const item = payload[0].payload as (typeof weeklyStats.days)[number];
                  return (
                    <div
                      dir="rtl"
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-right shadow-lg"
                    >
                      <p className="text-xs font-bold text-slate-900">
                        {item.dayName} ({item.date})
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        عدد الحجوزات:{' '}
                        <span className="font-mono font-bold tabular-nums text-teal-700">
                          {item.count}
                        </span>
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="count" name="الحجوزات" radius={[8, 8, 0, 0]} maxBarSize={42}>
                {weeklyStats.days.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={entry.isToday ? '#0f766e' : '#14b8a6'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
