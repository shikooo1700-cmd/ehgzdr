import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Check,
  Loader2,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { SupplierCompany, SupplyOrder, SupplyProduct } from '../types/dental.ts';
import { resolveProductImageUrl } from '../assets/media.ts';
import { StatusText } from './StatusText.tsx';

interface SupplierInventoryPanelProps {
  supplier: SupplierCompany | null;
  catalog: SupplyProduct[];
  orders: SupplyOrder[];
  onSaveCatalog: (nextCatalog: SupplyProduct[]) => Promise<void>;
  onJumpToCatalog?: () => void;
  onJumpToOrders?: () => void;
}

type InventoryFilter = 'all' | 'ok' | 'low' | 'out' | 'untracked';

function getThreshold(product: SupplyProduct): number {
  return typeof product.lowStockThreshold === 'number' && product.lowStockThreshold >= 0
    ? product.lowStockThreshold
    : 5;
}

function getStockStatus(product: SupplyProduct): 'ok' | 'low' | 'out' | 'untracked' {
  if (typeof product.stockQty !== 'number') {
    return product.inStock ? 'untracked' : 'out';
  }
  if (product.stockQty <= 0) return 'out';
  if (product.stockQty <= getThreshold(product)) return 'low';
  return 'ok';
}

function sanitizeNonNegativeInt(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  return Math.max(0, Math.min(1000000, parseInt(digits, 10) || 0));
}

export function SupplierInventoryPanel({
  supplier,
  catalog,
  orders,
  onSaveCatalog,
  onJumpToCatalog,
  onJumpToOrders,
}: SupplierInventoryPanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<InventoryFilter>('all');
  const [draftQty, setDraftQty] = useState<Record<string, number>>({});
  const [draftThreshold, setDraftThreshold] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  // Reserved quantities from pending ('جديد') orders that haven't been deducted yet
  const reservedByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const order of orders) {
      if (order.status === 'جديد' && !order.stockDeducted) {
        for (const item of order.items) {
          map[item.productId] = (map[item.productId] || 0) + item.qty;
        }
      }
    }
    return map;
  }, [orders]);

  // Sold / deducted quantities from active/completed orders
  const deductedByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const order of orders) {
      if (order.stockDeducted && !order.stockRestoredAt && order.status !== 'ملغي') {
        for (const item of order.items) {
          map[item.productId] = (map[item.productId] || 0) + item.qty;
        }
      }
    }
    return map;
  }, [orders]);

  const stats = useMemo(() => {
    let trackedCount = 0;
    let totalUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    let totalReserved = 0;

    for (const prod of catalog) {
      const st = getStockStatus(prod);
      if (typeof prod.stockQty === 'number') {
        trackedCount += 1;
        totalUnits += prod.stockQty;
      }
      if (st === 'low') lowCount += 1;
      if (st === 'out') outCount += 1;
      totalReserved += reservedByProductId[prod.id] || 0;
    }

    return {
      totalProducts: catalog.length,
      trackedCount,
      totalUnits,
      lowCount,
      outCount,
      totalReserved,
    };
  }, [catalog, reservedByProductId]);

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return catalog.filter((prod) => {
      if (statusFilter !== 'all' && getStockStatus(prod) !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        prod.name.toLowerCase().includes(q) ||
        prod.brand.toLowerCase().includes(q) ||
        prod.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchTerm, statusFilter]);

  const recentLinkedOrders = useMemo(() => {
    return [...orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);
  }, [orders]);

  function getRowQty(product: SupplyProduct): number {
    if (product.id in draftQty) return draftQty[product.id];
    return typeof product.stockQty === 'number' ? product.stockQty : 0;
  }

  function getRowThreshold(product: SupplyProduct): number {
    if (product.id in draftThreshold) return draftThreshold[product.id];
    return getThreshold(product);
  }

  function isRowDirty(product: SupplyProduct): boolean {
    const qtyChanged =
      product.id in draftQty && draftQty[product.id] !== product.stockQty;
    const thresholdChanged =
      product.id in draftThreshold && draftThreshold[product.id] !== getThreshold(product);
    return qtyChanged || thresholdChanged;
  }

  const dirtyIds = useMemo(
    () => catalog.filter((p) => isRowDirty(p)).map((p) => p.id),
    [catalog, draftQty, draftThreshold]
  );

  async function saveSingleProduct(product: SupplyProduct, overrideQty?: number) {
    setError('');
    setNotice('');
    setSavingId(product.id);
    try {
      const nextQty = overrideQty !== undefined ? Math.max(0, overrideQty) : getRowQty(product);
      const nextThreshold = getRowThreshold(product);
      const nextCatalog = catalog.map((item) =>
        item.id === product.id
          ? {
              ...item,
              stockQty: nextQty,
              lowStockThreshold: nextThreshold,
              inStock: nextQty > 0,
            }
          : item
      );
      await onSaveCatalog(nextCatalog);
      setDraftQty((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setDraftThreshold((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setNotice(`تم تحديث مخزون «${product.name}» إلى ${nextQty}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المخزون.');
    } finally {
      setSavingId(null);
    }
  }

  async function saveAllDirty() {
    if (dirtyIds.length === 0) return;
    setError('');
    setNotice('');
    setSavingAll(true);
    try {
      const dirtySet = new Set(dirtyIds);
      const nextCatalog = catalog.map((item) => {
        if (!dirtySet.has(item.id)) return item;
        const nextQty = getRowQty(item);
        const nextThreshold = getRowThreshold(item);
        return {
          ...item,
          stockQty: nextQty,
          lowStockThreshold: nextThreshold,
          inStock: nextQty > 0,
        };
      });
      await onSaveCatalog(nextCatalog);
      setDraftQty({});
      setDraftThreshold({});
      setNotice(`تم حفظ تحديثات المخزون لـ ${dirtyIds.length} صنف.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التحديثات.');
    } finally {
      setSavingAll(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <section className="clinical-surface overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-200">
              <Boxes className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                إدارة المخزون وربطه بالطلبات
              </h2>
              <p className="text-xs text-slate-500">
                {supplier
                  ? `${supplier.name} · يتم الخصم تلقائياً عند تأكيد الطلب والإرجاع عند الإلغاء.`
                  : 'أضف خامات في جدول الخامات أولاً لتبدأ تتبع المخزون وربطه بالطلبات.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dirtyIds.length > 0 && (
              <button
                type="button"
                disabled={savingAll}
                onClick={() => void saveAllDirty()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {savingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>حفظ كل التغييرات ({dirtyIds.length})</span>
              </button>
            )}
            {onJumpToCatalog && (
              <button
                type="button"
                onClick={onJumpToCatalog}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-500/60 hover:text-blue-800"
              >
                <Package className="h-3.5 w-3.5 text-blue-700" />
                <span>جدول الخامات</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 bg-slate-50/50 p-4 sm:grid-cols-4 sm:p-5">
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">إجمالي الأصناف المتتبعة</p>
            <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900">
              {stats.trackedCount}
              <span className="mr-1 font-sans text-xs font-medium text-slate-400">
                / {stats.totalProducts}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">إجمالي الوحدات بالمخزون</p>
            <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-blue-800">
              {stats.totalUnits.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">محجوز لطلبات جديدة</p>
            <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-sky-700">
              {stats.totalReserved.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">منخفض / نفد المخزون</p>
            <p
              className={`mt-1 font-mono text-xl font-extrabold tabular-nums ${
                stats.lowCount + stats.outCount > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {stats.lowCount + stats.outCount}
            </p>
          </div>
        </div>

        {(notice || error) && (
          <div
            className={`border-t px-4 py-2.5 text-xs font-semibold sm:px-5 ${
              error
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-sky-200 bg-sky-50 text-sky-900'
            }`}
          >
            {error || notice}
          </div>
        )}

        {/* Filters */}
        {catalog.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث باسم الخامة أو الماركة..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3 text-xs text-slate-900 outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `الكل (${catalog.length})` },
                  { id: 'low', label: `منخفض (${stats.lowCount})` },
                  { id: 'out', label: `نفد (${stats.outCount})` },
                  {
                    id: 'untracked',
                    label: `غير محدد (${stats.totalProducts - stats.trackedCount})`,
                  },
                ] as { id: InventoryFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inventory Table */}
        {catalog.length === 0 ? (
          <div className="border-t border-slate-100 p-10 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">لا توجد خامات مسجلة بعد</p>
            <p className="mt-1 text-xs text-slate-500">
              أضف خاماتك في جدول الخامات لتظهر هنا وتتمكن من ضبط الكميات وربطها بالطلبات.
            </p>
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="border-t border-slate-100 p-8 text-center text-xs text-slate-500">
            لا توجد أصناف مطابقة للبحث أو التصفية الحالية.
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-200/80">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">الخامة</th>
                  <th className="px-4 py-3 whitespace-nowrap">الكمية بالمخزون</th>
                  <th className="px-4 py-3 whitespace-nowrap">محجوز / منصرف</th>
                  <th className="px-4 py-3 whitespace-nowrap">الصافي المتاح</th>
                  <th className="px-4 py-3 whitespace-nowrap">حد التنبيه</th>
                  <th className="px-4 py-3 whitespace-nowrap">الحالة</th>
                  <th className="px-4 py-3 whitespace-nowrap">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalog.map((product) => {
                  const st = getStockStatus(product);
                  const isUntracked = typeof product.stockQty !== 'number';
                  const rowQty = getRowQty(product);
                  const rowThreshold = getRowThreshold(product);
                  const reserved = reservedByProductId[product.id] || 0;
                  const deducted = deductedByProductId[product.id] || 0;
                  const netAvailable = Math.max(0, rowQty - reserved);
                  const dirty = isRowDirty(product);
                  const imgSrc = resolveProductImageUrl(product.imageUrl);
                  const imgFailed = failedImgs[product.id];
                  const isSaving = savingId === product.id;

                  return (
                    <tr key={product.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            {imgSrc && !imgFailed ? (
                              <img
                                src={imgSrc}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImgs((prev) => ({ ...prev, [product.id]: true }))
                                }
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-4 w-4 text-blue-600/60" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{product.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {[product.brand, product.unit, `${product.price.toLocaleString('en-US')} ج.م`]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftQty((prev) => ({
                                ...prev,
                                [product.id]: Math.max(0, rowQty - 1),
                              }))
                            }
                            aria-label="تقليل الكمية"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            value={isUntracked && !(product.id in draftQty) ? '' : String(rowQty)}
                            placeholder="غير محدد"
                            onChange={(e) =>
                              setDraftQty((prev) => ({
                                ...prev,
                                [product.id]: sanitizeNonNegativeInt(e.target.value),
                              }))
                            }
                            aria-label={`كمية مخزون ${product.name}`}
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-bold tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftQty((prev) => ({
                                ...prev,
                                [product.id]: rowQty + 1,
                              }))
                            }
                            aria-label="زيادة الكمية"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftQty((prev) => ({
                                ...prev,
                                [product.id]: rowQty + 10,
                              }))
                            }
                            className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                            title="إضافة 10 وحدات"
                          >
                            +10
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="space-y-0.5 text-[11px]">
                          <div className="font-semibold text-sky-700">
                            محجوز: <span className="font-mono tabular-nums">{reserved}</span>
                          </div>
                          <div className="text-slate-500">
                            منصرف: <span className="font-mono tabular-nums">{deducted}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {isUntracked && !(product.id in draftQty) ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <span
                            className={`font-mono text-sm font-extrabold tabular-nums ${
                              reserved > rowQty
                                ? 'text-rose-700'
                                : netAvailable <= rowThreshold
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                            }`}
                          >
                            {netAvailable}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={String(rowThreshold)}
                          onChange={(e) =>
                            setDraftThreshold((prev) => ({
                              ...prev,
                              [product.id]: Math.min(10000, sanitizeNonNegativeInt(e.target.value)),
                            }))
                          }
                          aria-label={`حد تنبيه ${product.name}`}
                          className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-700 outline-none focus:border-blue-600"
                        />
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        {st === 'out' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>نفد المخزون</span>
                          </span>
                        ) : st === 'low' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>منخفض</span>
                          </span>
                        ) : st === 'untracked' ? (
                          <span className="text-xs font-medium text-slate-500">غير محدد</span>
                        ) : (
                          <span className="text-xs font-bold text-sky-700">متوفر</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!dirty || isSaving || savingAll}
                          onClick={() => void saveSingleProduct(product)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                            dirty
                              ? 'bg-blue-700 text-white hover:bg-blue-800'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>حفظ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Linked Orders Stock Movement */}
      <section className="clinical-surface overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              حركة المخزون المرتبطة بالطلبات
            </h3>
            <p className="text-[11px] text-slate-500">
              آخر الطلبات وحالة خصمها أو إرجاعها تلقائياً من رصيد المخزون.
            </p>
          </div>
          {onJumpToOrders && (
            <button
              type="button"
              onClick={onJumpToOrders}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-800"
            >
              عرض كل الطلبات
            </button>
          )}
        </div>

        {recentLinkedOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            لا توجد طلبات توريد مرتبطة بالمخزون حالياً.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">العميل / العيادة</th>
                  <th className="px-4 py-3 whitespace-nowrap">الأصناف والكميات</th>
                  <th className="px-4 py-3 whitespace-nowrap">حالة الطلب</th>
                  <th className="px-4 py-3 whitespace-nowrap">أثر المخزون</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentLinkedOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {order.customerName || 'عيادة'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {order.items.map((it) => `${it.name} (×${it.qty})`).join(' · ')}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusText status={order.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {order.stockRestoredAt ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>تم إرجاع الكمية للمخزون</span>
                        </span>
                      ) : order.stockDeducted ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          <span>تم الخصم من المخزون</span>
                        </span>
                      ) : order.status === 'جديد' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                          <span>محجوز بانتظار التأكيد</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">غير متتبع كمياً</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
