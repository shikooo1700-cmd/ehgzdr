import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  FlaskConical,
  ImagePlus,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  MEDIA_ASSETS,
  PRODUCT_IMAGE_PRESETS,
  resolveProductImageUrl,
  SUPPLIER_IMAGES,
} from '../assets/media.ts';
import { COMPANY_TARGET_SPECIALTIES, MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import { parseNumericValue, sanitizeDecimalInput } from '../utils/numericInput.ts';
import type {
  AuthUser,
  DentalLab,
  MaintenanceCompany,
  MaintenanceUrgency,
  ServiceEntityType,
  ServiceReview,
  SupplierCompany,
  SupplyOrder,
  SupplyOrderItem,
  SupplyOrderStatus,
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
import { SupplierInventoryPanel } from './SupplierInventoryPanel.tsx';
import { SupplierSalesAnalytics } from './SupplierSalesAnalytics.tsx';

type ClinicCompanyCategory = 'all' | 'supplies' | 'labs' | 'maintenance';
type ProductPriceBand = 'all' | 'under_500' | '500_2000' | 'over_2000';
type ProductSortOrder = 'default' | 'price_asc' | 'price_desc';

const CUSTOM_TARGET_SPECIALTY_VALUE = '__custom__';

function isKnownCompanyTargetSpecialty(value?: string): boolean {
  return Boolean(value && (COMPANY_TARGET_SPECIALTIES as readonly string[]).includes(value));
}

function normalizeSpecialtyText(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

function doesCompanyServeSpecialty(
  companySpecialties: string[] | undefined,
  targetSpecialty: string | undefined,
  selectedSpecialty: string
): boolean {
  if (!selectedSpecialty || selectedSpecialty === 'all') return true;
  const normSelected = normalizeSpecialtyText(selectedSpecialty);
  if (!normSelected) return true;

  const candidates = [targetSpecialty, ...(companySpecialties || [])]
    .map((item) => (item ? item.trim() : ''))
    .filter(Boolean);

  if (candidates.length === 0) return false;

  return candidates.some((entry) => {
    const normEntry = normalizeSpecialtyText(entry);
    if (
      normEntry === 'جميع التخصصات الطبيه' ||
      normEntry === 'جميع التخصصات' ||
      normEntry === 'كل التخصصات' ||
      normEntry === 'كل التخصصات الطبيه'
    ) {
      return true;
    }
    if (normEntry === normSelected) return true;
    if (
      normSelected.length >= 4 &&
      normEntry.length >= 4 &&
      (normEntry.includes(normSelected) || normSelected.includes(normEntry))
    ) {
      return true;
    }
    return false;
  });
}

function resolveCompanySpecialtyLabel(
  targetSpecialty: string | undefined,
  companySpecialties: string[] | undefined
): string {
  const direct = targetSpecialty?.trim();
  if (direct) return direct;
  const first = companySpecialties?.find((s) => s.trim())?.trim();
  return first || 'جميع التخصصات الطبية';
}

interface ProductFilterState {
  query: string;
  category: string;
  priceBand: ProductPriceBand;
  sortBy: ProductSortOrder;
}

const DEFAULT_PRODUCT_FILTER: ProductFilterState = {
  query: '',
  category: 'all',
  priceBand: 'all',
  sortBy: 'default',
};

function filterAndSortCatalog(
  catalog: SupplyProduct[],
  filter: ProductFilterState
): SupplyProduct[] {
  const q = filter.query.trim().toLowerCase();
  const filtered = catalog.filter((product) => {
    if (filter.category !== 'all' && product.category !== filter.category) {
      return false;
    }
    if (filter.priceBand === 'under_500' && product.price >= 500) {
      return false;
    }
    if (
      filter.priceBand === '500_2000' &&
      (product.price < 500 || product.price > 2000)
    ) {
      return false;
    }
    if (filter.priceBand === 'over_2000' && product.price <= 2000) {
      return false;
    }
    if (q) {
      const hay = `${product.name} ${product.brand} ${product.category} ${product.unit}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filter.sortBy === 'price_asc') {
    return [...filtered].sort((a, b) => a.price - b.price);
  }
  if (filter.sortBy === 'price_desc') {
    return [...filtered].sort((a, b) => b.price - a.price);
  }
  return filtered;
}

function ProductTableFilterBar({
  catalog,
  filteredCount,
  value,
  onChange,
  onReset,
}: {
  catalog: SupplyProduct[];
  filteredCount: number;
  value: ProductFilterState;
  onChange: (next: ProductFilterState) => void;
  onReset: () => void;
}) {
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of catalog) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    return Array.from(set);
  }, [catalog]);

  const isDirty =
    Boolean(value.query.trim()) ||
    value.category !== 'all' ||
    value.priceBand !== 'all' ||
    value.sortBy !== 'default';

  return (
    <div className="flex flex-col gap-2.5 border-b border-slate-200/80 bg-slate-50/75 px-4 py-3 sm:px-5">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
        <div className="relative min-w-[190px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={value.query}
            onChange={(e) => onChange({ ...value, query: e.target.value })}
            placeholder="بحث سريع في الجدول (اسم الخامة، الماركة، الوحدة)..."
            aria-label="بحث في جدول منتجات الخامات"
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-8 pl-7 text-xs text-slate-900 outline-none transition-colors focus:border-blue-600"
          />
          {value.query && (
            <button
              type="button"
              onClick={() => onChange({ ...value, query: '' })}
              aria-label="مسح بحث المنتجات"
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <select
          aria-label="تصفية المنتجات حسب الفئة"
          value={value.category}
          onChange={(e) => onChange({ ...value, category: e.target.value })}
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
        >
          <option value="all">كل الفئات ({categories.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="تصفية المنتجات حسب السعر"
          value={value.priceBand}
          onChange={(e) =>
            onChange({ ...value, priceBand: e.target.value as ProductPriceBand })
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
        >
          <option value="all">كل الأسعار</option>
          <option value="under_500">أقل من 500 ج.م</option>
          <option value="500_2000">من 500 إلى 2,000 ج.م</option>
          <option value="over_2000">أكثر من 2,000 ج.م</option>
        </select>

        <select
          aria-label="ترتيب المنتجات حسب السعر"
          value={value.sortBy}
          onChange={(e) =>
            onChange({ ...value, sortBy: e.target.value as ProductSortOrder })
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
        >
          <option value="default">الترتيب الافتراضي</option>
          <option value="price_asc">السعر: الأقل أولاً</option>
          <option value="price_desc">السعر: الأعلى أولاً</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          عرض <strong className="font-mono tabular-nums text-slate-800">{filteredCount}</strong> من
          أصل <strong className="font-mono tabular-nums text-slate-800">{catalog.length}</strong>{' '}
          صنف
        </span>
        {isDirty && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900"
          >
            <X className="h-3 w-3" />
            <span>مسح الفلاتر</span>
          </button>
        )}
      </div>
    </div>
  );
}

const PRODUCT_CATEGORIES = [
  'حشوات وكمبوزيت',
  'تخدير ومستهلكات',
  'تعقيم ومطهرات',
  'علاج جذور',
  'مستلزمات تقويم',
  'زراعة وغرسات',
  'أفلام وأشعة',
  'تبييض وتجميل',
  'خامات ومستلزمات عامة',
];

interface SuppliersDirectoryProps {
  suppliers: SupplierCompany[];
  maintenanceCompanies?: MaintenanceCompany[];
  labs?: DentalLab[];
  searchQuery: string;
  reviews?: ServiceReview[];
  currentUser?: AuthUser | null;
  currentUserId?: string;
  canReview?: boolean;
  supplyOrders?: SupplyOrder[];
  supplierView?: 'catalog' | 'inventory' | 'analytics';
  onChangeSupplierView?: (view: 'catalog' | 'inventory' | 'analytics') => void;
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
    supplierOwnerId?: string;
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
  onSaveSupplierCompany?: (payload: {
    id?: string;
    name: string;
    city: string;
    area: string;
    phone: string;
    deliverySpeed: string;
    minOrder: number;
    description: string;
    specialties?: string[];
    catalog: SupplyProduct[];
  }) => Promise<SupplierCompany | void>;
  onUpdateCompanyTargetSpecialty?: (targetSpecialty: string) => Promise<void>;
  onUpdateSupplyOrderStatus?: (id: string, status: SupplyOrderStatus) => Promise<void>;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة ملف الصورة المختار.'));
      el.src = objectUrl;
    });
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر معالجة الصورة في المتصفح.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SuppliersDirectory({
  suppliers,
  maintenanceCompanies = [],
  labs = [],
  searchQuery,
  reviews = [],
  currentUser = null,
  currentUserId,
  canReview = false,
  supplyOrders = [],
  supplierView = 'catalog',
  onChangeSupplierView,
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
  onSaveSupplierCompany,
  onUpdateCompanyTargetSpecialty,
  onUpdateSupplyOrderStatus,
}: SuppliersDirectoryProps) {
  const effectiveUserId = currentUser?.id ?? currentUserId;
  const isSupplierOwner = currentUser?.role === 'supplier';

  const [activeCategory, setActiveCategory] = useState<ClinicCompanyCategory>(() =>
    isSupplierOwner ? 'supplies' : 'all'
  );
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>(
    () => currentUser?.specialty?.trim() || 'all'
  );
  const lastUserSpecialtyRef = useRef<string>(currentUser?.specialty?.trim() || '');
  const [focusedCompanyId, setFocusedCompanyId] = useState<string | null>(null);
  const [failedSupplierImgs, setFailedSupplierImgs] = useState<Record<string, boolean>>({});
  const [failedProductImgs, setFailedProductImgs] = useState<Record<string, boolean>>({});
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedDropdownId, setSelectedDropdownId] = useState<string>('all');
  const [expandedSidebarGroups, setExpandedSidebarGroups] = useState<
    Record<'supplies' | 'labs' | 'maintenance', boolean>
  >({
    supplies: true,
    labs: false,
    maintenance: false,
  });
  const [expandedSupplierIds, setExpandedSupplierIds] = useState<string[]>(() =>
    suppliers[0]?.id ? [suppliers[0].id] : []
  );

  useEffect(() => {
    if (isSupplierOwner) {
      setActiveCategory('supplies');
    }
  }, [isSupplierOwner]);

  useEffect(() => {
    const nextUserSpec = currentUser?.specialty?.trim() || '';
    if (nextUserSpec !== lastUserSpecialtyRef.current) {
      lastUserSpecialtyRef.current = nextUserSpec;
      setSelectedSpecialty(nextUserSpec || 'all');
    }
  }, [currentUser?.specialty]);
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

  // Supplier Owner state
  const ownSupplier = useMemo(
    () =>
      isSupplierOwner && effectiveUserId
        ? suppliers.find(
            (s) => s.ownerId === effectiveUserId || s.id === `sup_${effectiveUserId}`
          ) || null
        : null,
    [suppliers, isSupplierOwner, effectiveUserId]
  );

  const [companyName, setCompanyName] = useState('');
  const [companyCity, setCompanyCity] = useState('القاهرة');
  const [companyArea, setCompanyArea] = useState('مدينة نصر');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companySpeed, setCompanySpeed] = useState('خلال 24 ساعة');
  const [companyMinOrder, setCompanyMinOrder] = useState('500');
  const [companyDescription, setCompanyDescription] = useState('');
  const [companyTargetSpecialtyChoice, setCompanyTargetSpecialtyChoice] = useState<string>(
    COMPANY_TARGET_SPECIALTIES[0]
  );
  const [companyCustomTargetSpecialty, setCompanyCustomTargetSpecialty] = useState('');

  // Product editor state
  const productFormRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodCategory, setProdCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [prodUnit, setProdUnit] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStockQty, setProdStockQty] = useState('');
  const [prodLowStockThreshold, setProdLowStockThreshold] = useState('5');
  const [prodInStock, setProdInStock] = useState(true);
  const [prodImageUrl, setProdImageUrl] = useState('preset:sup-1');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingCatalog, setSavingCatalog] = useState(false);
  const [catalogNotice, setCatalogNotice] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [cartNotice, setCartNotice] = useState('');

  const syncedOwnerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isSupplierOwner) return;
    const preferredTarget =
      currentUser?.targetSpecialty?.trim() || ownSupplier?.specialties?.[0]?.trim() || '';
    if (ownSupplier) {
      const stamp = `${ownSupplier.id}:${ownSupplier.name}:${ownSupplier.city}:${ownSupplier.area}:${ownSupplier.phone}:${ownSupplier.deliverySpeed}:${ownSupplier.minOrder}:${ownSupplier.description}:${preferredTarget}`;
      if (syncedOwnerRef.current !== stamp) {
        syncedOwnerRef.current = stamp;
        setCompanyName(ownSupplier.name);
        setCompanyCity(ownSupplier.city);
        setCompanyArea(ownSupplier.area);
        setCompanyPhone(ownSupplier.phone);
        setCompanySpeed(ownSupplier.deliverySpeed);
        setCompanyMinOrder(String(ownSupplier.minOrder || 0));
        setCompanyDescription(ownSupplier.description);
        if (!preferredTarget) {
          setCompanyTargetSpecialtyChoice(COMPANY_TARGET_SPECIALTIES[0]);
          setCompanyCustomTargetSpecialty('');
        } else if (isKnownCompanyTargetSpecialty(preferredTarget)) {
          setCompanyTargetSpecialtyChoice(preferredTarget);
          setCompanyCustomTargetSpecialty('');
        } else {
          setCompanyTargetSpecialtyChoice(CUSTOM_TARGET_SPECIALTY_VALUE);
          setCompanyCustomTargetSpecialty(preferredTarget);
        }
      }
    } else if (currentUser && syncedOwnerRef.current !== `init-user:${preferredTarget}`) {
      syncedOwnerRef.current = `init-user:${preferredTarget}`;
      setCompanyName(currentUser.entityName || currentUser.fullName || 'شركة توريد خامات');
      setCompanyPhone(currentUser.phone || '');
      setCompanyDescription('توريد خامات ومستلزمات طبية معتمدة للعيادات والمراكز.');
      if (!preferredTarget) {
        setCompanyTargetSpecialtyChoice(COMPANY_TARGET_SPECIALTIES[0]);
        setCompanyCustomTargetSpecialty('');
      } else if (isKnownCompanyTargetSpecialty(preferredTarget)) {
        setCompanyTargetSpecialtyChoice(preferredTarget);
        setCompanyCustomTargetSpecialty('');
      } else {
        setCompanyTargetSpecialtyChoice(CUSTOM_TARGET_SPECIALTY_VALUE);
        setCompanyCustomTargetSpecialty(preferredTarget);
      }
    }
  }, [isSupplierOwner, ownSupplier, currentUser]);

  const ownerCatalog = useMemo(() => ownSupplier?.catalog ?? [], [ownSupplier]);
  const [ownerProductFilter, setOwnerProductFilter] = useState<ProductFilterState>(
    DEFAULT_PRODUCT_FILTER
  );
  const [ownerStockFilter, setOwnerStockFilter] = useState<'in_stock' | 'out_of_stock' | 'all'>(
    'in_stock'
  );
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [supplierTableFilters, setSupplierTableFilters] = useState<
    Record<string, ProductFilterState>
  >({});

  const ownerInStockCount = useMemo(
    () => ownerCatalog.filter((p) => p.inStock).length,
    [ownerCatalog]
  );
  const ownerOutOfStockCount = useMemo(
    () => ownerCatalog.filter((p) => !p.inStock).length,
    [ownerCatalog]
  );

  const filteredOwnerCatalog = useMemo(() => {
    const byStock =
      ownerStockFilter === 'in_stock'
        ? ownerCatalog.filter((p) => p.inStock)
        : ownerStockFilter === 'out_of_stock'
          ? ownerCatalog.filter((p) => !p.inStock)
          : ownerCatalog;
    return filterAndSortCatalog(byStock, ownerProductFilter);
  }, [ownerCatalog, ownerProductFilter, ownerStockFilter]);

  const incomingOrders = useMemo(() => {
    if (!isSupplierOwner || !effectiveUserId) return [];
    return supplyOrders.filter(
      (o) =>
        o.supplierOwnerId === effectiveUserId ||
        (ownSupplier ? o.supplierId === ownSupplier.id : false)
    );
  }, [supplyOrders, isSupplierOwner, effectiveUserId, ownSupplier]);

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const specialtyOptions = useMemo(() => {
    const map = new Map<string, string>();
    const addOpt = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      const norm = normalizeSpecialtyText(clean);
      if (
        !norm ||
        norm === 'جميع التخصصات الطبيه' ||
        norm === 'جميع التخصصات' ||
        norm === 'كل التخصصات'
      ) {
        return;
      }
      if (!map.has(norm)) map.set(norm, clean);
    };

    for (const spec of MEDICAL_SPECIALTIES) addOpt(spec);
    addOpt(currentUser?.specialty);
    for (const s of suppliers) {
      addOpt(s.targetSpecialty);
      addOpt(s.specialties?.[0]);
    }
    for (const l of labs) {
      addOpt(l.targetSpecialty);
      addOpt(l.specialties?.[0]);
    }
    for (const m of maintenanceCompanies) {
      addOpt(m.targetSpecialty);
      addOpt(m.specialties?.[0]);
    }
    return Array.from(map.values());
  }, [currentUser?.specialty, suppliers, labs, maintenanceCompanies]);

  const matchingSuppliers = useMemo(
    () =>
      isSupplierOwner
        ? suppliers
        : suppliers.filter((s) =>
            doesCompanyServeSpecialty(s.specialties, s.targetSpecialty, selectedSpecialty)
          ),
    [suppliers, isSupplierOwner, selectedSpecialty]
  );

  const matchingLabs = useMemo(
    () =>
      labs.filter((l) =>
        doesCompanyServeSpecialty(l.specialties, l.targetSpecialty, selectedSpecialty)
      ),
    [labs, selectedSpecialty]
  );

  const matchingMaintenance = useMemo(
    () =>
      maintenanceCompanies.filter((m) =>
        doesCompanyServeSpecialty(m.specialties, m.targetSpecialty, selectedSpecialty)
      ),
    [maintenanceCompanies, selectedSpecialty]
  );

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const s of matchingSuppliers) {
      if (s.city.trim()) set.add(s.city.trim());
    }
    return Array.from(set);
  }, [matchingSuppliers]);

  const allDirectoryCities = useMemo(() => {
    const set = new Set<string>();
    for (const s of matchingSuppliers) {
      if (s.city.trim()) set.add(s.city.trim());
    }
    for (const l of matchingLabs) {
      if (l.city.trim()) set.add(l.city.trim());
    }
    for (const m of matchingMaintenance) {
      if (m.city.trim()) set.add(m.city.trim());
    }
    return Array.from(set);
  }, [matchingSuppliers, matchingLabs, matchingMaintenance]);

  const filteredSuppliers = useMemo(() => {
    return matchingSuppliers.filter((s) => {
      if (selectedCity !== 'all' && s.city.trim() !== selectedCity) {
        return false;
      }
      if (selectedDropdownId !== 'all' && s.id !== selectedDropdownId) {
        return false;
      }
      if (effectiveSearch) {
        const productNames = s.catalog.map((p) => `${p.name} ${p.brand} ${p.category}`).join(' ');
        const hay = `${s.name} ${s.city} ${s.targetSpecialty || ''} ${s.specialties.join(' ')} ${productNames}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [matchingSuppliers, selectedCity, selectedDropdownId, effectiveSearch]);

  const unifiedCompaniesList = useMemo(() => {
    type UnifiedEntry = {
      id: string;
      kind: 'supplies' | 'labs' | 'maintenance';
      typeLabel: string;
      actionLabel: string;
      name: string;
      city: string;
      phone: string;
      targetLabel: string;
      detailText: string;
      countLabel: string;
      averageRating: number;
      reviewCount: number;
      coverImg?: string;
    };

    const entries: UnifiedEntry[] = [];

    for (const s of matchingSuppliers) {
      const summary = computeEntityRatingSummary(
        s.rating,
        s.reviewCount,
        reviews,
        'supplier',
        s.id,
        effectiveUserId
      );
      entries.push({
        id: s.id,
        kind: 'supplies',
        typeLabel: 'شركة خامات',
        actionLabel: 'عرض الأصناف والطلب',
        name: s.name,
        city: s.city,
        phone: s.phone,
        targetLabel: resolveCompanySpecialtyLabel(s.targetSpecialty, s.specialties),
        detailText: `${s.deliverySpeed} · الحد الأدنى ${s.minOrder.toLocaleString('en-US')} ج.م`,
        countLabel: `${s.catalog.length} أصناف`,
        averageRating: summary.averageRating,
        reviewCount: summary.totalReviews,
        coverImg: SUPPLIER_IMAGES[s.id] || MEDIA_ASSETS.suppliesCatalog,
      });
    }

    for (const l of matchingLabs) {
      const summary = computeEntityRatingSummary(
        l.rating,
        l.reviewCount,
        reviews,
        'lab',
        l.id,
        effectiveUserId
      );
      entries.push({
        id: l.id,
        kind: 'labs',
        typeLabel: 'معمل',
        actionLabel: 'عرض الأسعار وإرسال حالة',
        name: l.name,
        city: l.city,
        phone: l.phone,
        targetLabel: resolveCompanySpecialtyLabel(l.targetSpecialty, l.specialties),
        detailText: `التسليم خلال ${l.turnaroundDays} أيام${l.digitalScanSupport ? ' · يدعم المسح الرقمي' : ''}`,
        countLabel: `${l.pricing.length} تركيبات`,
        averageRating: summary.averageRating,
        reviewCount: summary.totalReviews,
        coverImg: MEDIA_ASSETS.labCadcam,
      });
    }

    for (const m of matchingMaintenance) {
      const summary = computeEntityRatingSummary(
        m.rating,
        m.reviewCount,
        reviews,
        'maintenance',
        m.id,
        effectiveUserId
      );
      entries.push({
        id: m.id,
        kind: 'maintenance',
        typeLabel: 'صيانة وخدمات أخرى',
        actionLabel: 'عرض الباقات وطلب صيانة',
        name: m.name,
        city: m.city,
        phone: m.phone,
        targetLabel: resolveCompanySpecialtyLabel(m.targetSpecialty, m.specialties),
        detailText: `استجابة ${m.responseTime}${m.emergency24h ? ' · طوارئ ٢٤ ساعة' : ''}`,
        countLabel: `${m.servicePackages.length} باقات`,
        averageRating: summary.averageRating,
        reviewCount: summary.totalReviews,
        coverImg: MEDIA_ASSETS.equipmentTech,
      });
    }

    return entries.filter((entry) => {
      if (selectedCity !== 'all' && entry.city.trim() !== selectedCity) {
        return false;
      }
      if (effectiveSearch) {
        const hay = `${entry.name} ${entry.typeLabel} ${entry.city} ${entry.targetLabel} ${entry.detailText}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [
    matchingSuppliers,
    matchingLabs,
    matchingMaintenance,
    reviews,
    effectiveUserId,
    selectedCity,
    effectiveSearch,
  ]);

  const cartSupplier = suppliers.find((s) => s.id === cartSupplierId) || null;
  const cartTotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);

  const resolvedCompanyTargetSpecialty =
    companyTargetSpecialtyChoice === CUSTOM_TARGET_SPECIALTY_VALUE
      ? companyCustomTargetSpecialty.trim()
      : companyTargetSpecialtyChoice;

  function buildCompanyPayload(nextCatalog: SupplyProduct[]) {
    const primaryTarget =
      resolvedCompanyTargetSpecialty ||
      currentUser?.targetSpecialty?.trim() ||
      ownSupplier?.specialties?.[0] ||
      'خامات طبية';
    const extraSpecialties = (ownSupplier?.specialties || []).filter(
      (s) => s.trim() && s.trim() !== primaryTarget
    );
    return {
      id: ownSupplier?.id || (effectiveUserId ? `sup_${effectiveUserId}` : undefined),
      name:
        companyName.trim() ||
        ownSupplier?.name ||
        currentUser?.entityName ||
        'شركة توريد خامات',
      city: companyCity.trim() || ownSupplier?.city || 'القاهرة',
      area: companyArea.trim() || ownSupplier?.area || 'مدينة نصر',
      phone: companyPhone.trim() || ownSupplier?.phone || currentUser?.phone || '01000000000',
      deliverySpeed: companySpeed.trim() || ownSupplier?.deliverySpeed || 'خلال 24 ساعة',
      minOrder: Math.max(0, parseNumericValue(companyMinOrder) ?? 0),
      description:
        companyDescription.trim() ||
        ownSupplier?.description ||
        'توريد خامات ومستلزمات طبية للعيادات.',
      specialties: [primaryTarget, ...extraSpecialties].slice(0, 10),
      catalog: nextCatalog,
    };
  }

  function resetProductForm() {
    setEditingProductId(null);
    setProdName('');
    setProdBrand('');
    setProdCategory(PRODUCT_CATEGORIES[0]);
    setProdUnit('');
    setProdPrice('');
    setProdStockQty('');
    setProdLowStockThreshold('5');
    setProdInStock(true);
    setProdImageUrl('preset:sup-1');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function startEditProduct(product: SupplyProduct) {
    setCatalogNotice('');
    setCatalogError('');
    setEditingProductId(product.id);
    setProductFormOpen(true);
    setProdName(product.name);
    setProdBrand(product.brand);
    setProdCategory(product.category || PRODUCT_CATEGORIES[0]);
    setProdUnit(product.unit);
    setProdPrice(String(product.price));
    setProdStockQty(typeof product.stockQty === 'number' ? String(product.stockQty) : '');
    setProdLowStockThreshold(
      typeof product.lowStockThreshold === 'number' ? String(product.lowStockThreshold) : '5'
    );
    setProdInStock(product.inStock);
    setProdImageUrl(product.imageUrl || 'preset:sup-1');
    window.setTimeout(() => {
      productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  async function handleProductImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatalogError('');
    setCatalogNotice('');

    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setCatalogError('يرجى اختيار صورة بصيغة JPG أو PNG أو WebP.');
      return;
    }

    setUploadingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const res = await fetch('/api/uploads/product-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'تعذر رفع صورة المنتج.');
      }
      const data = (await res.json()) as { url: string };
      setProdImageUrl(data.url);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'تعذر رفع الصورة. يمكنك اختيار صورة جاهزة بالأسفل.'
      );
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleSubmitProduct(e: FormEvent) {
    e.preventDefault();
    if (!onSaveSupplierCompany) return;
    setCatalogError('');
    setCatalogNotice('');

    const cleanName = prodName.trim();
    const numericPrice = parseNumericValue(prodPrice);
    if (!cleanName) {
      setCatalogError('يرجى كتابة اسم الخامة أو المنتج.');
      return;
    }
    if (numericPrice === undefined || numericPrice < 0) {
      setCatalogError('يرجى إدخال سعر صحيح للمنتج.');
      return;
    }
    if (!editingProductId && ownerCatalog.length >= 50) {
      setCatalogError('الحد الأقصى للجدول هو 50 منتجاً.');
      return;
    }

    const cleanImg = prodImageUrl.trim();
    const rawStockDigits = prodStockQty.replace(/[^0-9]/g, '');
    const parsedStockQty = rawStockDigits ? Math.min(1000000, parseInt(rawStockDigits, 10) || 0) : undefined;
    const rawThresholdDigits = prodLowStockThreshold.replace(/[^0-9]/g, '');
    const parsedThreshold = rawThresholdDigits
      ? Math.min(10000, parseInt(rawThresholdDigits, 10) || 0)
      : undefined;
    const nextItem: SupplyProduct = {
      id: editingProductId || `prod-${Date.now()}`,
      name: cleanName,
      brand: prodBrand.trim() || 'عام',
      category: prodCategory.trim() || 'خامات ومستلزمات عامة',
      unit: prodUnit.trim() || 'عبوة',
      price: Math.round(numericPrice * 100) / 100,
      inStock: parsedStockQty !== undefined ? parsedStockQty > 0 && prodInStock : prodInStock,
      ...(parsedStockQty !== undefined ? { stockQty: parsedStockQty } : {}),
      ...(parsedThreshold !== undefined ? { lowStockThreshold: parsedThreshold } : {}),
      ...(cleanImg && !cleanImg.startsWith('data:') ? { imageUrl: cleanImg.slice(0, 400) } : {}),
    };

    const nextCatalog = editingProductId
      ? ownerCatalog.map((item) => (item.id === editingProductId ? nextItem : item))
      : [nextItem, ...ownerCatalog];

    setSavingCatalog(true);
    try {
      await onSaveSupplierCompany(buildCompanyPayload(nextCatalog));
      setCatalogNotice(
        editingProductId ? 'تم تحديث بيانات المنتج والصورة بنجاح.' : 'تمت إضافة الخامة إلى الجدول بنجاح.'
      );
      resetProductForm();
      setProductFormOpen(false);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'تعذر حفظ المنتج. يرجى التحقق من البيانات.'
      );
    } finally {
      setSavingCatalog(false);
    }
  }

  async function handleToggleProductStock(product: SupplyProduct) {
    if (!onSaveSupplierCompany) return;
    setCatalogError('');
    setCatalogNotice('');
    setSavingCatalog(true);
    try {
      const nextCatalog = ownerCatalog.map((p) =>
        p.id === product.id ? { ...p, inStock: !p.inStock } : p
      );
      await onSaveSupplierCompany(buildCompanyPayload(nextCatalog));
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'تعذر تحديث حالة التوفر.');
    } finally {
      setSavingCatalog(false);
    }
  }

  async function handleDeleteProduct(productId: string) {
    if (!onSaveSupplierCompany) return;
    setCatalogError('');
    setCatalogNotice('');
    setSavingCatalog(true);
    try {
      const nextCatalog = ownerCatalog.filter((p) => p.id !== productId);
      await onSaveSupplierCompany(buildCompanyPayload(nextCatalog));
      if (editingProductId === productId) {
        resetProductForm();
      }
      setCatalogNotice('تم حذف المنتج من الجدول.');
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'تعذر حذف المنتج.');
    } finally {
      setSavingCatalog(false);
    }
  }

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
    const outOfStock =
      !product.inStock || (typeof product.stockQty === 'number' && product.stockQty <= 0);
    if (outOfStock) return;
    setOrderSuccess('');
    setCartNotice('');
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
        if (typeof product.stockQty === 'number' && existing.qty >= product.stockQty) {
          setCartNotice(`الحد الأقصى المتاح بالمخزون لصنف «${product.name}» هو ${product.stockQty}.`);
          return prev;
        }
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
    setCartNotice('');
    setCartItems((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId) return i;
          const nextQty = i.qty + delta;
          if (delta > 0 && cartSupplier) {
            const prod = cartSupplier.catalog.find((p) => p.id === productId);
            if (prod && typeof prod.stockQty === 'number' && nextQty > prod.stockQty) {
              setCartNotice(`الحد الأقصى المتاح بالمخزون لصنف «${prod.name}» هو ${prod.stockQty}.`);
              return i;
            }
          }
          return { ...i, qty: nextQty };
        })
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
        supplierOwnerId: cartSupplier.ownerId,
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
  const showCategoryFilterBar = !isSupplierOwner;
  const totalMatchingCompaniesCount =
    matchingSuppliers.length + matchingLabs.length + matchingMaintenance.length;
  const previewSrc = resolveProductImageUrl(prodImageUrl);

  function openCompanyFromUnifiedList(itemId: string, kind: 'supplies' | 'labs' | 'maintenance') {
    setFocusedCompanyId(itemId);
    setSelectedCity('all');
    if (kind === 'supplies') {
      setSelectedDropdownId(itemId);
      setExpandedSupplierIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
    }
    setExpandedSidebarGroups((prev) => ({ ...prev, [kind]: true }));
    setActiveCategory(kind);
  }

  function toggleSidebarCategory(group: 'supplies' | 'labs' | 'maintenance') {
    setExpandedSidebarGroups((prev) => ({ ...prev, [group]: !prev[group] }));
    setActiveCategory(group);
    setFocusedCompanyId(null);
    if (group === 'supplies') {
      setSelectedDropdownId('all');
    }
  }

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

      <div
        dir="rtl"
        className={showCategoryFilterBar ? 'flex flex-col items-start gap-5 md:flex-row' : ''}
      >
        {showCategoryFilterBar && (
          <aside
            aria-label="القائمة الجانبية لأنواع الشركات"
            className="w-full overflow-hidden rounded-2xl border border-indigo-200/80 border-r-4 border-r-indigo-600 bg-white shadow-sm md:order-1 md:sticky md:top-20 md:w-60 md:shrink-0 lg:w-64"
          >
            {/* Colorful Gradient Header */}
            <div className="bg-indigo-700 bg-gradient-to-br from-blue-700 via-indigo-700 to-teal-600 p-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs">
                  <Building2 className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold leading-tight">
                    أنواع الشركات
                  </h2>
                  <p className="mt-0.5 text-[11px] text-blue-100">
                    <span className="font-mono tabular-nums font-semibold text-white">
                      {totalMatchingCompaniesCount}
                    </span>{' '}
                    جهة متاحة حالياً
                  </p>
                </div>
              </div>

              <div className="relative mt-3">
                <select
                  aria-label="تصفية الشركات حسب التخصص الطبي"
                  value={selectedSpecialty}
                  onChange={(e) => {
                    setSelectedSpecialty(e.target.value);
                    setSelectedDropdownId('all');
                    setFocusedCompanyId(null);
                  }}
                  className="w-full appearance-none rounded-xl border border-white/25 bg-white/15 py-2 pr-3 pl-8 text-xs font-semibold text-white outline-none transition-colors hover:bg-white/20 focus:border-white focus:bg-white/25"
                >
                  <option value="all" className="text-slate-900">
                    كل التخصصات
                  </option>
                  {specialtyOptions.map((spec) => (
                    <option key={spec} value={spec} className="text-slate-900">
                      {spec}
                      {currentUser?.specialty?.trim() === spec ? ' (تخصصي)' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/85" />
              </div>
            </div>

            {/* Colored Accordion Dropdown Groups */}
            <nav aria-label="قوائم أنواع الشركات المنسدلة" className="space-y-2.5 p-3">
              {/* All Companies */}
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setSelectedDropdownId('all');
                  setFocusedCompanyId(null);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-right text-xs font-bold text-indigo-950 transition-colors ${
                  activeCategory === 'all'
                    ? 'border-indigo-400 border-r-4 border-r-indigo-600 bg-indigo-100 shadow-xs'
                    : 'border-indigo-200/80 bg-indigo-50/70 hover:border-indigo-300 hover:bg-indigo-100/80'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Building2 className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">كل أنواع الشركات</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-indigo-700">
                  ({totalMatchingCompaniesCount})
                </span>
              </button>

              {/* Supplies Dropdown Group (Blue) */}
              <div
                className={`overflow-hidden rounded-xl border transition-colors ${
                  activeCategory === 'supplies'
                    ? 'border-blue-400 border-r-4 border-r-blue-600 bg-blue-50/80 shadow-xs'
                    : 'border-blue-200/80 bg-blue-50/35'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={expandedSidebarGroups.supplies}
                  onClick={() => toggleSidebarCategory('supplies')}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right text-xs font-bold text-blue-950 transition-colors ${
                    activeCategory === 'supplies'
                      ? 'bg-blue-100/90'
                      : 'hover:bg-blue-100/70'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <Package className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">شركات الخامات</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-blue-700">
                    <span className="font-mono text-[11px] tabular-nums">
                      ({matchingSuppliers.length})
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        expandedSidebarGroups.supplies ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {expandedSidebarGroups.supplies && (
                  <div className="max-h-60 space-y-1 overflow-y-auto border-t border-blue-200/70 bg-white/95 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('supplies');
                        setSelectedDropdownId('all');
                        setFocusedCompanyId(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-[11px] font-semibold text-blue-950 transition-colors ${
                        activeCategory === 'supplies' && selectedDropdownId === 'all'
                          ? 'bg-blue-100 ring-1 ring-inset ring-blue-300'
                          : 'hover:bg-blue-50'
                      }`}
                    >
                      <span>عرض كل شركات الخامات</span>
                      <span className="font-mono text-[10px] tabular-nums text-blue-700">
                        {matchingSuppliers.length}
                      </span>
                    </button>
                    {matchingSuppliers.length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-slate-500">
                        لا توجد شركات خامات مطابقة
                      </p>
                    ) : (
                      matchingSuppliers.map((sup) => {
                        const isSelected =
                          activeCategory === 'supplies' && selectedDropdownId === sup.id;
                        return (
                          <button
                            key={`sidebar-sup-${sup.id}`}
                            type="button"
                            onClick={() => openCompanyFromUnifiedList(sup.id, 'supplies')}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-[11px] text-slate-800 transition-colors ${
                              isSelected
                                ? 'bg-blue-100 font-bold text-blue-950 ring-1 ring-inset ring-blue-300'
                                : 'font-medium hover:bg-blue-50'
                            }`}
                          >
                            <span className="truncate">{sup.name}</span>
                            <span
                              className={`shrink-0 font-mono text-[10px] tabular-nums ${
                                isSelected ? 'text-blue-700' : 'text-slate-500'
                              }`}
                            >
                              {sup.catalog.length}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Labs Dropdown Group (Violet) */}
              <div
                className={`overflow-hidden rounded-xl border transition-colors ${
                  activeCategory === 'labs'
                    ? 'border-violet-400 border-r-4 border-r-violet-600 bg-violet-50/80 shadow-xs'
                    : 'border-violet-200/80 bg-violet-50/35'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={expandedSidebarGroups.labs}
                  onClick={() => toggleSidebarCategory('labs')}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right text-xs font-bold text-violet-950 transition-colors ${
                    activeCategory === 'labs'
                      ? 'bg-violet-100/90'
                      : 'hover:bg-violet-100/70'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
                      <FlaskConical className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">المعامل الفنية</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-violet-700">
                    <span className="font-mono text-[11px] tabular-nums">
                      ({matchingLabs.length})
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        expandedSidebarGroups.labs ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {expandedSidebarGroups.labs && (
                  <div className="max-h-60 space-y-1 overflow-y-auto border-t border-violet-200/70 bg-white/95 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('labs');
                        setFocusedCompanyId(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-[11px] font-semibold text-violet-950 transition-colors ${
                        activeCategory === 'labs' && !focusedCompanyId
                          ? 'bg-violet-100 ring-1 ring-inset ring-violet-300'
                          : 'hover:bg-violet-50'
                      }`}
                    >
                      <span>عرض كل المعامل</span>
                      <span className="font-mono text-[10px] tabular-nums text-violet-700">
                        {matchingLabs.length}
                      </span>
                    </button>
                    {matchingLabs.length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-slate-500">
                        لا توجد معامل مطابقة
                      </p>
                    ) : (
                      matchingLabs.map((lab) => {
                        const isSelected =
                          activeCategory === 'labs' && focusedCompanyId === lab.id;
                        return (
                          <button
                            key={`sidebar-lab-${lab.id}`}
                            type="button"
                            onClick={() => openCompanyFromUnifiedList(lab.id, 'labs')}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-[11px] text-slate-800 transition-colors ${
                              isSelected
                                ? 'bg-violet-100 font-bold text-violet-950 ring-1 ring-inset ring-violet-300'
                                : 'font-medium hover:bg-violet-50'
                            }`}
                          >
                            <span className="truncate">{lab.name}</span>
                            <span
                              className={`shrink-0 text-[10px] ${
                                isSelected ? 'text-violet-700' : 'text-slate-500'
                              }`}
                            >
                              {lab.city}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Maintenance Dropdown Group (Emerald/Teal) */}
              <div
                className={`overflow-hidden rounded-xl border transition-colors ${
                  activeCategory === 'maintenance'
                    ? 'border-emerald-400 border-r-4 border-r-emerald-600 bg-emerald-50/80 shadow-xs'
                    : 'border-emerald-200/80 bg-emerald-50/35'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={expandedSidebarGroups.maintenance}
                  onClick={() => toggleSidebarCategory('maintenance')}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right text-xs font-bold text-emerald-950 transition-colors ${
                    activeCategory === 'maintenance'
                      ? 'bg-emerald-100/90'
                      : 'hover:bg-emerald-100/70'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                      <Wrench className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">صيانة وخدمات أخرى</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-emerald-700">
                    <span className="font-mono text-[11px] tabular-nums">
                      ({matchingMaintenance.length})
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        expandedSidebarGroups.maintenance ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {expandedSidebarGroups.maintenance && (
                  <div className="max-h-60 space-y-1 overflow-y-auto border-t border-emerald-200/70 bg-white/95 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('maintenance');
                        setFocusedCompanyId(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-[11px] font-semibold text-emerald-950 transition-colors ${
                        activeCategory === 'maintenance' && !focusedCompanyId
                          ? 'bg-emerald-100 ring-1 ring-inset ring-emerald-300'
                          : 'hover:bg-emerald-50'
                      }`}
                    >
                      <span>عرض كل شركات الصيانة</span>
                      <span className="font-mono text-[10px] tabular-nums text-emerald-700">
                        {matchingMaintenance.length}
                      </span>
                    </button>
                    {matchingMaintenance.length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-slate-500">
                        لا توجد شركات صيانة مطابقة
                      </p>
                    ) : (
                      matchingMaintenance.map((comp) => {
                        const isSelected =
                          activeCategory === 'maintenance' && focusedCompanyId === comp.id;
                        return (
                          <button
                            key={`sidebar-mnt-${comp.id}`}
                            type="button"
                            onClick={() => openCompanyFromUnifiedList(comp.id, 'maintenance')}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right text-[11px] text-slate-800 transition-colors ${
                              isSelected
                                ? 'bg-emerald-100 font-bold text-emerald-950 ring-1 ring-inset ring-emerald-300'
                                : 'font-medium hover:bg-emerald-50'
                            }`}
                          >
                            <span className="truncate">{comp.name}</span>
                            <span
                              className={`shrink-0 text-[10px] ${
                                isSelected ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {comp.city}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </nav>
          </aside>
        )}

        <div
          className={showCategoryFilterBar ? 'min-w-0 w-full flex-1 space-y-5 md:order-2' : 'space-y-5'}
        >
      {activeCategory === 'all' && !isSupplierOwner ? (
        <section
          aria-label="قائمة الشركات والجهات المطابقة للتخصص"
          className="clinical-surface overflow-hidden rounded-2xl"
        >
          <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {selectedSpecialty === 'all'
                  ? 'جميع الشركات والمعامل المعتمدة'
                  : `الجهات التي تخدم تخصص ${selectedSpecialty}`}
              </h3>
              <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                ({unifiedCompaniesList.length})
              </span>
            </div>

            <div className="relative">
              <select
                aria-label="تصفية الجهات حسب المدينة"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-blue-500/60 focus:border-blue-600 focus:bg-white sm:w-44"
              >
                <option value="all">كل المدن</option>
                {allDirectoryCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          </div>

          {unifiedCompaniesList.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center text-xs text-slate-500">
              <p>
                {suppliers.length + labs.length + maintenanceCompanies.length === 0
                  ? 'لا توجد شركات أو معامل مسجلة ومفعلة حالياً.'
                  : selectedSpecialty !== 'all'
                    ? `لا توجد شركات خامات أو معامل أو صيانة مسجلة حالياً لتخصص "${selectedSpecialty}".`
                    : 'لا توجد نتائج مطابقة للبحث أو المدينة المحددة.'}
              </p>
              {selectedSpecialty !== 'all' &&
                suppliers.length + labs.length + maintenanceCompanies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSpecialty('all')}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-800 whitespace-nowrap"
                  >
                    عرض شركات جميع التخصصات
                  </button>
                )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80">
              {unifiedCompaniesList.map((entry, idx) => (
                <div
                  key={`${entry.kind}-${entry.id}`}
                  className="flex flex-col gap-3 bg-white px-4 py-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      {entry.kind === 'supplies' ? (
                        <Package className="h-4 w-4 text-blue-700" />
                      ) : entry.kind === 'labs' ? (
                        <FlaskConical className="h-4 w-4 text-blue-700" />
                      ) : (
                        <Wrench className="h-4 w-4 text-blue-700" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h4 className="truncate text-sm font-bold text-slate-900">{entry.name}</h4>
                        <span className="text-xs font-semibold text-blue-700 whitespace-nowrap">
                          {entry.typeLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums text-amber-700">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {entry.averageRating.toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        التخصص: {entry.targetLabel} · {entry.city} ·{' '}
                        <span className="font-mono tabular-nums">{entry.phone}</span> ·{' '}
                        {entry.detailText} ·{' '}
                        <span className="font-mono tabular-nums">{entry.countLabel}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openCompanyFromUnifiedList(entry.id, entry.kind)}
                      className="rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                    >
                      {entry.actionLabel}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : activeCategory === 'maintenance' ? (
        <div className="space-y-3">
          {matchingMaintenance.length === 0 &&
            maintenanceCompanies.length > 0 &&
            selectedSpecialty !== 'all' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                <span>
                  لا توجد شركات صيانة أو خدمات أخرى مطابقة لتخصص &quot;{selectedSpecialty}&quot;.
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSpecialty('all')}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-800 whitespace-nowrap"
                >
                  عرض جميع التخصصات
                </button>
              </div>
            )}
          {onCreateMaintenanceTicket ? (
            <MaintenanceDropdownList
              companies={matchingMaintenance}
              searchQuery={searchQuery}
              reviews={reviews}
              currentUserId={effectiveUserId}
              canReview={canReview}
              focusEntityId={focusedCompanyId}
              onOpenReviews={(target) => setReviewTarget(target)}
              onCreateTicket={onCreateMaintenanceTicket}
            />
          ) : (
            <div className="clinical-surface rounded-2xl p-8 text-center text-xs text-slate-500">
              عرض شركات الصيانة متاح لحسابات العيادات والأطباء.
            </div>
          )}
        </div>
      ) : activeCategory === 'labs' ? (
        <div className="space-y-3">
          {matchingLabs.length === 0 && labs.length > 0 && selectedSpecialty !== 'all' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
              <span>لا توجد معامل مطابقة لتخصص &quot;{selectedSpecialty}&quot;.</span>
              <button
                type="button"
                onClick={() => setSelectedSpecialty('all')}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-800 whitespace-nowrap"
              >
                عرض جميع التخصصات
              </button>
            </div>
          )}
          {onCreateLabOrder ? (
            <LabsDropdownList
              labs={matchingLabs}
              searchQuery={searchQuery}
              reviews={reviews}
              currentUserId={effectiveUserId}
              canReview={canReview}
              focusEntityId={focusedCompanyId}
              onOpenReviews={(target) => setReviewTarget(target)}
              onCreateLabOrder={onCreateLabOrder}
            />
          ) : (
            <div className="clinical-surface rounded-2xl p-8 text-center text-xs text-slate-500">
              عرض المعامل متاح لحسابات العيادات والأطباء.
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Supplier Owner Inventory View */}
          {isSupplierOwner && supplierView === 'inventory' && onSaveSupplierCompany && (
            <SupplierInventoryPanel
              supplier={ownSupplier}
              catalog={ownerCatalog}
              orders={incomingOrders}
              onSaveCatalog={async (nextCatalog) => {
                await onSaveSupplierCompany(buildCompanyPayload(nextCatalog));
              }}
              onJumpToCatalog={() => onChangeSupplierView?.('catalog')}
            />
          )}

          {/* Supplier Owner Analytics View (shown only when explicitly selected) */}
          {isSupplierOwner && supplierView === 'analytics' && (
            <div className="space-y-4">
              {onChangeSupplierView && (
                <button
                  type="button"
                  onClick={() => onChangeSupplierView('catalog')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-500/60 hover:text-blue-800"
                >
                  <Package className="h-3.5 w-3.5 text-blue-700" />
                  <span>العودة إلى جدول الخامات المتوفرة</span>
                </button>
              )}
              <SupplierSalesAnalytics
                supplierId={ownSupplier?.id || (effectiveUserId ? `sup_${effectiveUserId}` : undefined)}
                supplierName={
                  ownSupplier?.name ||
                  currentUser?.entityName ||
                  currentUser?.fullName ||
                  'شركة توريد الخامات'
                }
                orders={incomingOrders}
                catalog={ownerCatalog}
                onJumpToCatalog={() => {
                  onChangeSupplierView?.('catalog');
                  setProductFormOpen(true);
                }}
              />
            </div>
          )}

          {/* Supplier Owner: Clean Available Materials Table ONLY (other tables removed from this view) */}
          {isSupplierOwner && supplierView === 'catalog' && onSaveSupplierCompany && (
            <section
              aria-label="جدول الخامات المتوفرة"
              className="clinical-surface overflow-hidden rounded-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-200">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      جدول الخامات المتوفرة
                    </h2>
                    <p className="text-xs text-slate-500">
                      {ownSupplier
                        ? `${ownerInStockCount} خامة متوفرة للطلب · إجمالي ${ownerCatalog.length} / 50 صنف`
                        : 'أضف أول خامة ليظهر جدول منتجاتك فوراً لجميع الأطباء.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (productFormOpen && editingProductId) {
                        resetProductForm();
                      }
                      setProductFormOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{productFormOpen ? 'إغلاق نموذج الإضافة' : 'إضافة خامة جديدة'}</span>
                  </button>
                </div>
              </div>

              {(catalogNotice || catalogError) && (
                <div
                  className={`border-b px-4 py-2.5 text-xs font-semibold sm:px-5 ${
                    catalogError
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-sky-200 bg-sky-50 text-sky-900'
                  }`}
                >
                  {catalogError || catalogNotice}
                </div>
              )}

              {/* Add / Edit Product Form (shown when toggled or editing or catalog empty) */}
              {(productFormOpen || Boolean(editingProductId) || ownerCatalog.length === 0) && (
              <form
                ref={productFormRef}
                onSubmit={handleSubmitProduct}
                className="space-y-4 border-b border-slate-200/80 bg-white p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900">
                    {editingProductId ? 'تعديل خامة في الجدول' : 'إضافة خامة / منتج جديد إلى الجدول'}
                  </h3>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>إلغاء التعديل</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="lg:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      اسم المنتج / الخامة *
                    </label>
                    <input
                      type="text"
                      required
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="مثال: كمبوزيت نانوي A2"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      الماركة
                    </label>
                    <input
                      type="text"
                      value={prodBrand}
                      onChange={(e) => setProdBrand(e.target.value)}
                      placeholder="مثال: 3M / Ivoclar"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      التصنيف
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      الوحدة / العبوة
                    </label>
                    <input
                      type="text"
                      value={prodUnit}
                      onChange={(e) => setProdUnit(e.target.value)}
                      placeholder="مثال: سرنجة 4 جم"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      السعر (ج.م) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      autoComplete="off"
                      required
                      value={prodPrice}
                      onChange={(e) => setProdPrice(sanitizeDecimalInput(e.target.value))}
                      placeholder="450"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      كمية المخزون
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="off"
                      value={prodStockQty}
                      onChange={(e) => setProdStockQty(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="مثال: 50"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      حد تنبيه النقص
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      autoComplete="off"
                      value={prodLowStockThreshold}
                      onChange={(e) =>
                        setProdLowStockThreshold(e.target.value.replace(/[^0-9]/g, ''))
                      }
                      placeholder="5"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {/* Product Image Picker & Preview */}
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                        {previewSrc ? (
                          <img
                            src={previewSrc}
                            alt={prodName || 'معاينة صورة المنتج'}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImagePlus className="h-5 w-5 text-slate-400" />
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-600 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 transition-colors hover:bg-blue-50">
                            {uploadingImage ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>{uploadingImage ? 'جاري الرفع...' : 'رفع صورة من الجهاز'}</span>
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => void handleProductImageFile(e)}
                              className="sr-only"
                            />
                          </label>

                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={prodInStock}
                              onChange={(e) => setProdInStock(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            />
                            <span>متوفر للطلب حالياً</span>
                          </label>
                        </div>

                        <input
                          type="text"
                          dir="ltr"
                          value={prodImageUrl.startsWith('preset:') ? '' : prodImageUrl}
                          onChange={(e) => setProdImageUrl(e.target.value)}
                          placeholder="أو الصق رابط صورة مباشر (https://...)"
                          className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-700 outline-none focus:border-blue-600"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingCatalog || uploadingImage}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                    >
                      {savingCatalog ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : editingProductId ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      <span>{editingProductId ? 'حفظ تعديل المنتج' : 'إضافة للجدول'}</span>
                    </button>
                  </div>

                  {/* Built-in Product Presets */}
                  <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-600">
                      أو اختر صورة جاهزة حسب نوع الخامة:
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRODUCT_IMAGE_PRESETS.map((preset) => {
                        const selected = prodImageUrl === preset.key;
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => setProdImageUrl(preset.key)}
                            title={preset.label}
                            className={`flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-medium transition-colors ${
                              selected
                                ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-600/30'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400'
                            }`}
                          >
                            <img
                              src={preset.src}
                              alt={preset.label}
                              className="h-6 w-6 rounded-md object-cover"
                            />
                            <span className="whitespace-nowrap">{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </form>
              )}

              {/* Stock Availability Filter Strip */}
              {ownerCatalog.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2.5 sm:px-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOwnerStockFilter('in_stock')}
                      aria-pressed={ownerStockFilter === 'in_stock'}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        ownerStockFilter === 'in_stock'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                      }`}
                    >
                      الخامات المتوفرة ({ownerInStockCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOwnerStockFilter('out_of_stock')}
                      aria-pressed={ownerStockFilter === 'out_of_stock'}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        ownerStockFilter === 'out_of_stock'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                      }`}
                    >
                      غير متوفرة ({ownerOutOfStockCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOwnerStockFilter('all')}
                      aria-pressed={ownerStockFilter === 'all'}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        ownerStockFilter === 'all'
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                      }`}
                    >
                      كل الأصناف ({ownerCatalog.length})
                    </button>
                  </div>
                </div>
              )}

              {/* Owner Products Search & Filter Bar */}
              {ownerCatalog.length > 0 && (
                <ProductTableFilterBar
                  catalog={ownerCatalog}
                  filteredCount={filteredOwnerCatalog.length}
                  value={ownerProductFilter}
                  onChange={setOwnerProductFilter}
                  onReset={() => setOwnerProductFilter(DEFAULT_PRODUCT_FILTER)}
                />
              )}

              {/* Owner Available Materials Square Cards Grid */}
              <div className="bg-slate-50/40 p-4 sm:p-5">
                {ownerCatalog.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500">
                    لا توجد خامات مضافة حالياً. استخدم نموذج الإضافة أعلاه لإضافة خاماتك المتوفرة مع صورها وأسعارها.
                  </div>
                ) : filteredOwnerCatalog.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500">
                    <p>
                      {ownerStockFilter === 'in_stock'
                        ? 'لا توجد خامات متوفرة حالياً مطابقة للبحث أو التصفية.'
                        : 'لا توجد خامات مطابقة لمعايير البحث أو الفلترة الحالية.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOwnerStockFilter('all');
                        setOwnerProductFilter(DEFAULT_PRODUCT_FILTER);
                      }}
                      className="mt-2 font-semibold text-blue-700 hover:underline"
                    >
                      عرض كل المنتجات
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                    {filteredOwnerCatalog.map((product) => {
                      const imgSrc = resolveProductImageUrl(product.imageUrl);
                      const imgFailed = Boolean(failedProductImgs[product.id]);
                      const inCart =
                        ownSupplier && cartSupplierId === ownSupplier.id
                          ? cartItems.find((i) => i.productId === product.id)
                          : undefined;

                      return (
                        <article
                          key={product.id}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-150 hover:border-blue-300 hover:shadow-md"
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                            {imgSrc && !imgFailed ? (
                              <img
                                src={imgSrc}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedProductImgs((prev) => ({
                                    ...prev,
                                    [product.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <Package className="h-10 w-10 text-blue-600/60" />
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={savingCatalog}
                              onClick={() => void handleToggleProductStock(product)}
                              title="تغيير حالة التوفر"
                              className={`absolute top-2.5 right-2.5 rounded-lg px-2 py-1 text-[10px] font-bold shadow-xs backdrop-blur-xs transition-colors ${
                                product.inStock
                                  ? 'bg-sky-600/90 text-white hover:bg-sky-700'
                                  : 'bg-rose-600/90 text-white hover:bg-rose-700'
                              }`}
                            >
                              {product.inStock ? 'متوفر' : 'غير متوفر'}
                            </button>
                          </div>

                          <div className="flex flex-1 flex-col gap-2 p-3">
                            <div className="min-h-[2.4rem]">
                              <h3 className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                                {product.name}
                              </h3>
                              {(product.brand || product.unit) && (
                                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                  {[product.brand, product.unit].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <p className="font-mono text-sm font-extrabold tabular-nums text-blue-800 sm:text-base">
                                {product.price.toLocaleString('en-US')}{' '}
                                <span className="font-sans text-xs font-semibold text-blue-700">
                                  ج.م
                                </span>
                              </p>
                              {typeof product.stockQty === 'number' && (
                                <span
                                  className={`font-mono text-[11px] font-bold tabular-nums ${
                                    product.stockQty <= 0
                                      ? 'text-rose-700'
                                      : product.stockQty <= (product.lowStockThreshold ?? 5)
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  المخزون: {product.stockQty}
                                </span>
                              )}
                            </div>

                            <div className="mt-auto space-y-2 pt-1">
                              {!product.inStock ? (
                                <button
                                  type="button"
                                  disabled
                                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-400"
                                >
                                  <span>غير متوفر</span>
                                </button>
                              ) : inCart ? (
                                <div className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-1.5 py-1">
                                  <button
                                    type="button"
                                    onClick={() => updateQty(product.id, 1)}
                                    className="rounded-lg bg-white p-1.5 text-blue-800 shadow-xs hover:bg-blue-100"
                                    aria-label="زيادة الكمية"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="font-mono text-xs font-bold tabular-nums text-blue-900">
                                    {inCart.qty} في السلة
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQty(product.id, -1)}
                                    className="rounded-lg bg-white p-1.5 text-blue-800 shadow-xs hover:bg-blue-100"
                                    aria-label="تقليل الكمية"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (ownSupplier) addToCart(ownSupplier, product);
                                  }}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800"
                                >
                                  <ShoppingBag className="h-3.5 w-3.5" />
                                  <span>إضافة للسلة</span>
                                </button>
                              )}

                              <div className="grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-2">
                                <button
                                  type="button"
                                  onClick={() => startEditProduct(product)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-500 hover:bg-white hover:text-blue-800"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>تعديل</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCatalog}
                                  onClick={() => void handleDeleteProduct(product.id)}
                                  aria-label={`حذف ${product.name}`}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200/80 bg-red-50/50 px-2 py-1.5 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>حذف</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compact Cart Summary Strip for Supplier Preview */}
              {hasCart && ownSupplier && cartSupplierId === ownSupplier.id && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-200 bg-blue-50/80 px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                    <ShoppingBag className="h-4 w-4 text-blue-700" />
                    <span>
                      السلة ({cartItems.reduce((sum, i) => sum + i.qty, 0)} صنف) — الإجمالي:{' '}
                      <span className="font-mono tabular-nums">
                        {cartTotal.toLocaleString('en-US')}
                      </span>{' '}
                      ج.م
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCartItems([]);
                      setCartSupplierId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>تفريغ السلة</span>
                  </button>
                </div>
              )}
            </section>
          )}

          {orderSuccess && !isSupplierOwner && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800">
              <Check className="h-4 w-4 shrink-0" />
              <span>{orderSuccess}</span>
            </div>
          )}

          {!isSupplierOwner && (
          <div className={`grid grid-cols-1 gap-5 ${hasCart ? 'xl:grid-cols-12' : ''}`}>
            {/* Dropdown Companies & Expandable Product Tables */}
            <section
              aria-label="قوائم شركات توريد الخامات"
              className={`clinical-surface overflow-hidden rounded-2xl ${hasCart ? 'xl:col-span-8' : ''}`}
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
                      className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-8 text-xs font-semibold text-slate-800 outline-none transition-colors hover:border-blue-500/60 focus:border-blue-600 focus:bg-white sm:w-56"
                    >
                      <option value="all">كل شركات التوريد ({matchingSuppliers.length})</option>
                      {matchingSuppliers.map((s) => (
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

              {filteredSuppliers.length === 0 ? (
                <div className="flex flex-col items-center gap-3 p-8 text-center text-xs text-slate-500">
                  <p>
                    {suppliers.length === 0
                      ? 'لا توجد شركات توريد مسجلة حالياً.'
                      : matchingSuppliers.length === 0 && selectedSpecialty !== 'all'
                        ? `لا توجد شركات خامات مسجلة حالياً لتخصص "${selectedSpecialty}".`
                        : 'لا توجد شركات مطابقة'}
                  </p>
                  {matchingSuppliers.length === 0 &&
                    suppliers.length > 0 &&
                    selectedSpecialty !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpecialty('all')}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-800 whitespace-nowrap"
                      >
                        عرض شركات جميع التخصصات
                      </button>
                    )}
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
                      effectiveUserId
                    );
                    const isEditingThis = editingSupplierId === supplier.id;
                    const canEditName = Boolean(
                      onRenameSupplier &&
                        (currentUser?.role === 'admin' ||
                          (effectiveUserId && supplier.ownerId === effectiveUserId))
                    );

                    return (
                      <div key={supplier.id} className="bg-white">
                        <button
                          type="button"
                          onClick={() => toggleSupplierDropdown(supplier.id)}
                          aria-expanded={isExpanded}
                          aria-controls={`supplier-dropdown-${supplier.id}`}
                          className={`group flex w-full items-center gap-3 px-4 py-3.5 text-right transition-colors sm:px-5 ${
                            isExpanded ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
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
                                  setFailedSupplierImgs((prev) => ({
                                    ...prev,
                                    [supplier.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <Package className="h-4 w-4 text-blue-700" />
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
                              {supplier.specialties?.[0] ? `${supplier.specialties[0]} · ` : ''}
                              {supplier.city} · {supplier.deliverySpeed} · الحد الأدنى{' '}
                              <span className="font-mono tabular-nums">
                                {supplier.minOrder.toLocaleString('en-US')}
                              </span>{' '}
                              ج.م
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
                                      className="w-full max-w-xs rounded-lg border border-blue-600 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none"
                                    />
                                    <button
                                      type="submit"
                                      disabled={savingName}
                                      className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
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
                                    {canEditName && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNameDraft(supplier.name);
                                            setEditingSupplierId(supplier.id);
                                          }}
                                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700"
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

                            {supplier.catalog.length === 0 ? (
                              <div className="px-4 py-6 text-center text-xs text-slate-500">
                                لم تقم هذه الشركة بإضافة منتجات إلى جدولها بعد.
                              </div>
                            ) : (
                              (() => {
                                const tableFilter =
                                  supplierTableFilters[supplier.id] ?? DEFAULT_PRODUCT_FILTER;
                                const filteredProducts = filterAndSortCatalog(
                                  supplier.catalog,
                                  tableFilter
                                );
                                return (
                                  <>
                                    <ProductTableFilterBar
                                      catalog={supplier.catalog}
                                      filteredCount={filteredProducts.length}
                                      value={tableFilter}
                                      onChange={(next) =>
                                        setSupplierTableFilters((prev) => ({
                                          ...prev,
                                          [supplier.id]: next,
                                        }))
                                      }
                                      onReset={() =>
                                        setSupplierTableFilters((prev) => ({
                                          ...prev,
                                          [supplier.id]: DEFAULT_PRODUCT_FILTER,
                                        }))
                                      }
                                    />
                                    <div className="p-4 sm:p-5">
                                      {filteredProducts.length === 0 ? (
                                        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                                          <p>لا توجد خامات مطابقة للبحث أو الفلترة المختارة.</p>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSupplierTableFilters((prev) => ({
                                                ...prev,
                                                [supplier.id]: DEFAULT_PRODUCT_FILTER,
                                              }))
                                            }
                                            className="mt-1.5 font-semibold text-blue-700 hover:underline"
                                          >
                                            إعادة ضبط الفلاتر
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                          {filteredProducts.map((product) => {
                                            const inCart =
                                              cartSupplierId === supplier.id
                                                ? cartItems.find((i) => i.productId === product.id)
                                                : undefined;
                                            const prodImgSrc = resolveProductImageUrl(
                                              product.imageUrl
                                            );
                                            const prodImgFailed = Boolean(
                                              failedProductImgs[`${supplier.id}_${product.id}`]
                                            );

                                            return (
                                              <article
                                                key={product.id}
                                                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-150 hover:border-blue-300 hover:shadow-md"
                                              >
                                                <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                                                  {prodImgSrc && !prodImgFailed ? (
                                                    <img
                                                      src={prodImgSrc}
                                                      alt={product.name}
                                                      referrerPolicy="no-referrer"
                                                      onError={() =>
                                                        setFailedProductImgs((prev) => ({
                                                          ...prev,
                                                          [`${supplier.id}_${product.id}`]: true,
                                                        }))
                                                      }
                                                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                                                    />
                                                  ) : (
                                                    <div className="flex h-full w-full items-center justify-center">
                                                      <Package className="h-10 w-10 text-blue-600/60" />
                                                    </div>
                                                  )}
                                                  {!product.inStock && (
                                                    <span className="absolute top-2.5 right-2.5 rounded-lg bg-rose-600/90 px-2 py-1 text-[10px] font-bold text-white shadow-xs">
                                                      غير متوفر
                                                    </span>
                                                  )}
                                                </div>

                                                <div className="flex flex-1 flex-col gap-2 p-3">
                                                  <div className="min-h-[2.4rem]">
                                                    <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900 sm:text-sm">
                                                      {product.name}
                                                    </p>
                                                    {(product.brand || product.unit) && (
                                                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                                        {[product.brand, product.unit]
                                                          .filter(Boolean)
                                                          .join(' · ')}
                                                      </p>
                                                    )}
                                                  </div>

                                                  <div className="flex items-center justify-between gap-2">
                                                    <p className="font-mono text-sm font-extrabold tabular-nums text-blue-800 sm:text-base">
                                                      {product.price.toLocaleString('en-US')}{' '}
                                                      <span className="font-sans text-xs font-semibold text-blue-700">
                                                        ج.م
                                                      </span>
                                                    </p>
                                                    {typeof product.stockQty === 'number' && (
                                                      <span
                                                        className={`font-mono text-[11px] font-bold tabular-nums ${
                                                          product.stockQty <= 0
                                                            ? 'text-rose-700'
                                                            : product.stockQty <=
                                                                (product.lowStockThreshold ?? 5)
                                                              ? 'text-amber-700'
                                                              : 'text-slate-500'
                                                        }`}
                                                      >
                                                        {product.stockQty <= 0
                                                          ? 'نفدت الكمية'
                                                          : `متاح: ${product.stockQty}`}
                                                      </span>
                                                    )}
                                                  </div>

                                                  <div className="mt-auto pt-1">
                                                    {!product.inStock ||
                                                    (typeof product.stockQty === 'number' &&
                                                      product.stockQty <= 0) ? (
                                                      <button
                                                        type="button"
                                                        disabled
                                                        className="flex w-full items-center justify-center rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-400"
                                                      >
                                                        {typeof product.stockQty === 'number' &&
                                                        product.stockQty <= 0
                                                          ? 'نفدت الكمية'
                                                          : 'غير متوفر'}
                                                      </button>
                                                    ) : inCart ? (
                                                      <div className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-1.5 py-1">
                                                        <button
                                                          type="button"
                                                          onClick={() => updateQty(product.id, 1)}
                                                          className="rounded-lg bg-white p-1.5 text-blue-800 shadow-xs hover:bg-blue-100"
                                                          aria-label="زيادة الكمية"
                                                        >
                                                          <Plus className="h-3.5 w-3.5" />
                                                        </button>
                                                        <span className="font-mono text-xs font-bold tabular-nums text-blue-900">
                                                          {inCart.qty} في السلة
                                                        </span>
                                                        <button
                                                          type="button"
                                                          onClick={() => updateQty(product.id, -1)}
                                                          className="rounded-lg bg-white p-1.5 text-blue-800 shadow-xs hover:bg-blue-100"
                                                          aria-label="تقليل الكمية"
                                                        >
                                                          <Minus className="h-3.5 w-3.5" />
                                                        </button>
                                                      </div>
                                                    ) : (
                                                      <button
                                                        type="button"
                                                        onClick={() => addToCart(supplier, product)}
                                                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-800"
                                                      >
                                                        <ShoppingBag className="h-3.5 w-3.5" />
                                                        <span>إضافة للسلة</span>
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                              </article>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  </>
                                );
                              })()
                            )}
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
              <div className="xl:col-span-4">
                <form
                  onSubmit={submitOrder}
                  className="clinical-surface sticky top-20 space-y-3 rounded-2xl border-blue-200 p-5"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-blue-700" />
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
                    <span className="font-mono tabular-nums text-blue-700">
                      {cartTotal.toLocaleString('en-US')} ج.م
                    </span>
                  </div>

                  {cartNotice && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                      {cartNotice}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="عنوان التوصيل"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="ملاحظات (اختياري)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                  >
                    {submitting ? 'جاري الإرسال...' : 'إرسال الطلب'}
                  </button>
                </form>
              </div>
            )}
          </div>
          )}
        </>
      )}
        </div>
      </div>

      <ServiceReviewsModal
        target={reviewTarget}
        reviews={reviews}
        currentUserId={effectiveUserId}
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
