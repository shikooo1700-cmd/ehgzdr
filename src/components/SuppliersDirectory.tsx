import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  FlaskConical,
  Minus,
  Package,
  Pencil,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { MEDIA_ASSETS, SUPPLIER_IMAGES } from '../assets/media.ts';
import type {
  DentalLab,
  MaintenanceCompany,
  MaintenanceUrgency,
  ServiceEntityType,
  ServiceReview,
  SupplierCompany,
  SupplyOrderItem,
  SupplyProduct,
} from '../types/dental.ts';
import {
  ClinicAlertsSection,
  type ClinicAlertAction,
  type ClinicAlertItem,
} from './ClinicAlertsSection.tsx';
import { LabsDropdownList } from './LabsDropdownList.tsx';
import { MaintenanceDropdownList } from './MaintenanceDropdownList.tsx';
import {
  computeEntityRatingSummary,
  InlineStarSummary,
  ServiceReviewsModal,
  type ReviewModalTarget,
} from './ServiceReviewsModal.tsx';

type ClinicCompanyCategory = 'supplies' | 'maintenance' | 'labs';

interface SuppliersDirectoryProps {
  suppliers: SupplierCompany[];
  maintenanceCompanies?: MaintenanceCompany[];
  labs?: DentalLab[];
  searchQuery: string;
  reviews?: ServiceReview[];
  currentUserId?: string;
  canReview?: boolean;
  alerts?: ClinicAlertItem[];
  hasDismissedAlerts?: boolean;
  onDismissAlert?: (id: string) => void;
  onRestoreAlerts?: () => void;
  onExecuteAlertAction?: (action: ClinicAlertAction) => void;
  onSaveReview?: (payload: {
    entityType: ServiceEntityType;
    entityId: string;
    entityName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onCreateSupplyOrder: (payload: {
    supplierId: string;
    supplierName: string;
    items: SupplyOrderItem[];
    deliveryAddress: string;
    notes?: string;
  }) => Promise<void>;
  onCreateMaintenanceTicket?: (payload: {
    companyId: string;
    companyName: string;
    equipmentType: string;
    equipmentBrand: string;
    urgency: MaintenanceUrgency;
    preferredDate: string;
    description: string;
  }) => Promise<void>;
  onCreateLabOrder?: (payload: {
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
  onRenameSupplier?: (id: string, name: string) => Promise<void>;
}

export function SuppliersDirectory({
  suppliers,
  maintenanceCompanies = [],
  labs = [],
  searchQuery,
  reviews = [],
  currentUserId,
  canReview = false,
  alerts,
  hasDismissedAlerts = false,
  onDismissAlert,
  onRestoreAlerts,
  onExecuteAlertAction,
  onSaveReview,
  onDeleteReview,
  onCreateSupplyOrder,
  onCreateMaintenanceTicket,
  onCreateLabOrder,
  onRenameSupplier,
}: SuppliersDirectoryProps) {
  const [activeCategory, setActiveCategory] = useState<ClinicCompanyCategory>('supplies');
  const [failedSupplierImgs, setFailedSupplierImgs] = useState<Record<string, boolean>>({});
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedDropdownId, setSelectedDropdownId] = useState<string>('all');
  const [expandedSupplierIds, setExpandedSupplierIds] = useState<string[]>(() =>
    suppliers[0]?.id ? [suppliers[0].id] : []
  );
  const [reviewTarget, setReviewTarget] = useState<ReviewModalTarget | null>(null);

  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [cartSupplierId, setCartSupplierId] = useState<string | null>(null);
  const [cartItems, setCartItems] = useState<SupplyOrderItem[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState('');

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const s of suppliers) {
      if (s.city.trim()) set.add(s.city.trim());
    }
    return Array.from(set);
  }, [suppliers]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      if (selectedCity !== 'all' && s.city.trim() !== selectedCity) {
        return false;
      }
      if (selectedDropdownId !== 'all' && s.id !== selectedDropdownId) {
        return false;
      }
      if (effectiveSearch) {
        const productNames = s.catalog.map((p) => `${p.name} ${p.brand}`).join(' ');
        const hay = `${s.name} ${s.city} ${s.specialties.join(' ')} ${productNames}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [suppliers, selectedCity, selectedDropdownId, effectiveSearch]);

  const cartSupplier = suppliers.find((s) => s.id === cartSupplierId) || null;
  const cartTotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  function toggleSupplierDropdown(supplierId: string) {
    setExpandedSupplierIds((prev) =>
      prev.includes(supplierId) ? prev.filter((id) => id !== supplierId) : [...prev, supplierId]
    );
    if (editingSupplierId && editingSupplierId !== supplierId) {
      setEditingSupplierId(null);
    }
  }

  function handleDropdownSelect(nextId: string) {
    setSelectedDropdownId(nextId);
    if (nextId !== 'all') {
      setExpandedSupplierIds((prev) => (prev.includes(nextId) ? prev : [...prev, nextId]));
    }
  }

  async function saveSupplierName(e: FormEvent, supplierId: string) {
    e.preventDefault();
    if (!onRenameSupplier || !nameDraft.trim()) return;
    setSavingName(true);
    try {
      await onRenameSupplier(supplierId, nameDraft.trim());
      setEditingSupplierId(null);
    } finally {
      setSavingName(false);
    }
  }

  function addToCart(supplier: SupplierCompany, product: SupplyProduct) {
    setOrderSuccess('');
    if (cartSupplierId && cartSupplierId !== supplier.id) {
      setCartSupplierId(supplier.id);
      setCartItems([
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          qty: 1,
          price: product.price,
        },
      ]);
      return;
    }

    setCartSupplierId(supplier.id);
    setCartItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) => (i.productId === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          qty: 1,
          price: product.price,
        },
      ];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCartItems((prev) =>
      prev
        .map((i) => (i.productId === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  }

  async function submitOrder(e: FormEvent) {
    e.preventDefault();
    if (!cartSupplier || cartItems.length === 0) return;
    setSubmitting(true);
    try {
      await onCreateSupplyOrder({
        supplierId: cartSupplier.id,
        supplierName: cartSupplier.name,
        items: cartItems,
        deliveryAddress,
        notes: orderNotes,
      });
      setOrderSuccess(`تم إرسال طلب التوريد إلى ${cartSupplier.name}.`);
      setCartItems([]);
      setCartSupplierId(null);
      setOrderNotes('');
    } finally {
      setSubmitting(false);
    }
  }

  const hasCart = cartItems.length > 0 && Boolean(cartSupplier);
  const showCategoryTabs =
    Boolean(onCreateMaintenanceTicket && maintenanceCompanies.length > 0) ||
    Boolean(onCreateLabOrder && labs.length > 0);

  return (
    <div className="space-y-5">
      {alerts && onDismissAlert && onRestoreAlerts && onExecuteAlertAction && (
        <ClinicAlertsSection
          alerts={alerts}
          hasDismissedAlerts={hasDismissedAlerts}
          onDismissAlert={onDismissAlert}
          onRestoreAlerts={onRestoreAlerts}
          onExecuteAction={onExecuteAlertAction}
        />
      )}

      {showCategoryTabs && (
        <div
          role="tablist"
          aria-label="تصنيف شركات التوريد والخدمات"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'supplies'}
            onClick={() => setActiveCategory('supplies')}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              activeCategory === 'supplies'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="h-4 w-4 shrink-0" />
            <span>توريد خامات</span>
            <span className="hidden font-mono text-[11px] tabular-nums text-slate-400 sm:inline">
              ({suppliers.length})
            </span>
          </button>

          {onCreateMaintenanceTicket && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'maintenance'}
              onClick={() => setActiveCategory('maintenance')}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                activeCategory === 'maintenance'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span>صيانة</span>
              <span className="hidden font-mono text-[11px] tabular-nums text-slate-400 sm:inline">
                ({maintenanceCompanies.length})
              </span>
            </button>
          )}

          {onCreateLabOrder && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'labs'}
              onClick={() => setActiveCategory('labs')}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                activeCategory === 'labs'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="h-4 w-4 shrink-0" />
              <span>معامل تركيبات</span>
              <span className="hidden font-mono text-[11px] tabular-nums text-slate-400 sm:inline">
                ({labs.length})
              </span>
            </button>
          )}
        </div>
      )}

      {activeCategory === 'maintenance' && onCreateMaintenanceTicket ? (
        <MaintenanceDropdownList
          companies={maintenanceCompanies}
          searchQuery={searchQuery}
          reviews={reviews}
          currentUserId={currentUserId}
          canReview={canReview}
          onOpenReviews={(target) => setReviewTarget(target)}
          onCreateTicket={onCreateMaintenanceTicket}
        />
      ) : activeCategory === 'labs' && onCreateLabOrder ? (
        <LabsDropdownList
          labs={labs}
          searchQuery={searchQuery}
          reviews={reviews}
          currentUserId={currentUserId}
          canReview={canReview}
          onOpenReviews={(target) => setReviewTarget(target)}
          onCreateLabOrder={onCreateLabOrder}
        />
      ) : (
        <>
          {orderSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
              <Check className="h-4 w-4 shrink-0" />
              <span>{orderSuccess}</span>
            </div>
          )}

          <div className={`grid grid-cols-1 gap-5 ${hasCart ? 'lg:grid-cols-12' : ''}`}>
        {/* Dropdown Companies & Expandable Catalog Accordions */}
        <section
          aria-label="قوائم شركات توريد الخامات"
          className={`clinical-surface overflow-hidden rounded-2xl ${hasCart ? 'lg:col-span-8' : ''}`}
        >
          <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900">
                شركات توريد الخامات
              </h2>
              <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                ({filteredSuppliers.length})
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
              <div className="relative">
                <select
                  aria-label="اختر شركة توريد من القائمة المنسدلة"
                  value={selectedDropdownId}
                  onChange={(e) => handleDropdownSelect(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-teal-500/60 focus:border-teal-600 focus:bg-white sm:w-56"
                >
                  <option value="all">كل شركات التوريد ({suppliers.length})</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.city}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              </div>

              <div className="relative">
                <select
                  aria-label="تصفية الشركات حسب المدينة"
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setSelectedDropdownId('all');
                  }}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-teal-500/60 focus:border-teal-600 focus:bg-white sm:w-40"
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

          {filteredSuppliers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {suppliers.length === 0 ? 'لا توجد شركات توريد مسجلة حالياً.' : 'لا توجد شركات مطابقة'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80">
              {filteredSuppliers.map((supplier, idx) => {
                const isExpanded =
                  expandedSupplierIds.includes(supplier.id) ||
                  selectedDropdownId === supplier.id;
                const coverImg = SUPPLIER_IMAGES[supplier.id] || MEDIA_ASSETS.suppliesCatalog;
                const hasFailed = Boolean(failedSupplierImgs[supplier.id]);
                const summary = computeEntityRatingSummary(
                  supplier.rating,
                  supplier.reviewCount,
                  reviews,
                  'supplier',
                  supplier.id,
                  currentUserId
                );
                const isEditingThis = editingSupplierId === supplier.id;

                return (
                  <div key={supplier.id} className="bg-white">
                    {/* Dropdown Header Row */}
                    <button
                      type="button"
                      onClick={() => toggleSupplierDropdown(supplier.id)}
                      aria-expanded={isExpanded}
                      aria-controls={`supplier-dropdown-${supplier.id}`}
                      className={`group flex w-full items-center gap-3 px-4 py-3.5 text-right transition-colors sm:px-5 ${
                        isExpanded ? 'bg-teal-50/60' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <div className="h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs">
                        {!hasFailed ? (
                          <img
                            src={coverImg}
                            alt={supplier.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedSupplierImgs((prev) => ({ ...prev, [supplier.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package className="h-4 w-4 text-teal-700" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-slate-900">
                            {supplier.name}
                          </h3>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-amber-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                              {summary.averageRating.toFixed(1)}
                            </span>
                            <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
                              {supplier.catalog.length} أصناف
                            </span>
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {supplier.city} · {supplier.deliverySpeed} · الحد الأدنى{' '}
                          <span className="font-mono tabular-nums">
                            {supplier.minOrder.toLocaleString('en-US')}
                          </span>{' '}
                          ج.م
                        </p>
                      </div>

                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-teal-700' : 'group-hover:text-slate-700'
                        }`}
                      />
                    </button>

                    {/* Dropdown Content: Supplier Meta + Catalog */}
                    {isExpanded && (
                      <div
                        id={`supplier-dropdown-${supplier.id}`}
                        className="border-t border-slate-200/75 bg-slate-50/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-white/80 px-4 py-2.5 sm:px-5">
                          <div className="min-w-0 flex-1">
                            {isEditingThis ? (
                              <form
                                onSubmit={(e) => saveSupplierName(e, supplier.id)}
                                className="flex items-center gap-2"
                              >
                                <input
                                  type="text"
                                  required
                                  value={nameDraft}
                                  onChange={(e) => setNameDraft(e.target.value)}
                                  aria-label="تعديل اسم شركة التوريد"
                                  className="w-full max-w-xs rounded-lg border border-teal-600 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={savingName}
                                  className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSupplierId(null)}
                                  aria-label="إلغاء تعديل الاسم"
                                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </form>
                            ) : (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                                <span className="font-mono tabular-nums text-slate-700">
                                  {supplier.phone}
                                </span>
                                <span aria-hidden="true">·</span>
                                <InlineStarSummary
                                  summary={summary}
                                  canReview={canReview}
                                  onOpenReviews={() =>
                                    setReviewTarget({
                                      entityType: 'supplier',
                                      entityId: supplier.id,
                                      entityName: supplier.name,
                                      baseRating: supplier.rating,
                                      baseReviewCount: supplier.reviewCount,
                                    })
                                  }
                                />
                                {onRenameSupplier && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNameDraft(supplier.name);
                                        setEditingSupplierId(supplier.id);
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-700"
                                    >
                                      <Pencil className="h-3 w-3" />
                                      <span>تعديل الاسم</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setReviewTarget({
                                entityType: 'supplier',
                                entityId: supplier.id,
                                entityName: supplier.name,
                                baseRating: supplier.rating,
                                baseReviewCount: supplier.reviewCount,
                              })
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-900 whitespace-nowrap"
                          >
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            <span>{canReview ? 'قيّم تجربتك' : 'التقييمات'}</span>
                          </button>
                        </div>

                        <div className="divide-y divide-slate-200/60">
                          {supplier.catalog.map((product) => {
                            const inCart =
                              cartSupplierId === supplier.id
                                ? cartItems.find((i) => i.productId === product.id)
                                : undefined;

                            return (
                              <div
                                key={product.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/90 sm:px-5"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {product.name}
                                  </p>
                                  <p className="truncate text-xs text-slate-500">
                                    {product.brand} · {product.unit}
                                  </p>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                                    {product.price.toLocaleString('en-US')} ج.م
                                  </span>

                                  {inCart ? (
                                    <div className="flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 p-0.5">
                                      <button
                                        type="button"
                                        onClick={() => updateQty(product.id, 1)}
                                        className="rounded-lg p-1 text-teal-800 hover:bg-teal-100"
                                        aria-label="زيادة الكمية"
                                      >
                                        <Plus className="h-3 w-3" />
                                      </button>
                                      <span className="min-w-[18px] text-center font-mono text-xs font-semibold tabular-nums text-teal-900">
                                        {inCart.qty}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => updateQty(product.id, -1)}
                                        className="rounded-lg p-1 text-teal-800 hover:bg-teal-100"
                                        aria-label="تقليل الكمية"
                                      >
                                        <Minus className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => addToCart(supplier, product)}
                                      className="inline-flex items-center gap-1 rounded-xl border border-teal-700/70 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-700 hover:text-white whitespace-nowrap"
                                    >
                                      <Plus className="h-3 w-3" />
                                      <span>أضف</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Cart & Checkout Panel (Shown when items added) */}
        {hasCart && cartSupplier && (
          <div className="lg:col-span-4">
            <form
              onSubmit={submitOrder}
              className="clinical-surface sticky top-20 space-y-3 rounded-2xl border-teal-200 p-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-teal-700" />
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    طلب من {cartSupplier.name}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartItems([]);
                    setCartSupplierId(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>تفريغ</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {cartItems.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between py-2 text-xs">
                    <span className="truncate font-medium text-slate-800">
                      {item.name} × <span className="font-mono tabular-nums">{item.qty}</span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                      {(item.price * item.qty).toLocaleString('en-US')} ج.م
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-slate-900">
                <span>الإجمالي</span>
                <span className="font-mono tabular-nums text-teal-700">
                  {cartTotal.toLocaleString('en-US')} ج.م
                </span>
              </div>

              <div className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="عنوان التوصيل"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                />
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="ملاحظات (اختياري)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? 'جاري الإرسال...' : 'إرسال الطلب'}
              </button>
            </form>
          </div>
        )}
      </div>
        </>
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
