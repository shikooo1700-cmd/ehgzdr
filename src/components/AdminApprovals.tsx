import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FlaskConical,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { formatLocalIsoDate } from '../utils/dateSync.ts';
import { AdminPlatformStats } from './AdminPlatformStats.tsx';
import type {
  AccountApprovalStatus,
  AuthUser,
  DentalLab,
  MaintenanceCompany,
  PatientBooking,
  PlatformAggregateCounts,
  SupplierCompany,
  UserRole,
} from '../types/dental.ts';

export type AdminViewMode = 'approvals' | 'directory' | 'stats';
type ApprovalFilter = 'all' | AccountApprovalStatus;
type CategoryFilter = 'all' | 'doctors' | 'suppliers' | 'labs' | 'maintenance';

interface AdminApprovalsProps {
  registrations: AuthUser[];
  currentAdmin?: AuthUser | null;
  bookings?: PatientBooking[];
  suppliers?: SupplierCompany[];
  maintenanceCompanies?: MaintenanceCompany[];
  labs?: DentalLab[];
  platformCounts?: PlatformAggregateCounts | null;
  hasMoreUsers?: boolean;
  loadingMoreUsers?: boolean;
  onLoadMoreUsers?: () => Promise<void>;
  hasMoreBookings?: boolean;
  loadingMoreBookings?: boolean;
  onLoadMoreBookings?: () => Promise<void>;
  initialMode?: AdminViewMode;
  onModeChange?: (mode: AdminViewMode) => void;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onReviewRegistration: (
    userId: string,
    action: 'approve' | 'reject',
    rejectionReason?: string
  ) => Promise<void>;
}

interface UnifiedEntityItem {
  id: string;
  category: 'doctors' | 'suppliers' | 'labs' | 'maintenance';
  roleLabel: string;
  name: string;
  subtitle: string;
  locationOrEntity: string;
  phone: string;
  email?: string;
  metaText?: string;
  approvalStatus: AccountApprovalStatus;
  isRegisteredAccount: boolean;
  registeredUser?: AuthUser;
  createdAt?: string;
}

function getClinicTypeLabel(user: AuthUser): string | null {
  if (user.role !== 'doctor' || !user.clinicType) return null;
  return user.clinicType === 'polyclinic'
    ? 'مجموعة عيادات (بولي كلينيك)'
    : 'عيادة شخصية (طبيب واحد)';
}

function getRoleLabel(user: AuthUser): string {
  if (user.role === 'doctor') {
    const parts = ['طبيب'];
    if (user.specialty) parts.push(user.specialty);
    const clinicLabel = getClinicTypeLabel(user);
    if (clinicLabel) parts.push(clinicLabel);
    return parts.join(' · ');
  }
  const base: Record<UserRole, string> = {
    doctor: 'طبيب',
    supplier: 'شركة خامات',
    lab: 'معمل فني',
    maintenance: 'شركة صيانة',
    company: user.companyType === 'lab' ? 'معمل فني' : 'شركة صيانة',
    admin: 'أدمن',
  };
  const roleTitle = base[user.role] || 'مستخدم';
  return user.targetSpecialty ? `${roleTitle} · مستهدف: ${user.targetSpecialty}` : roleTitle;
}

function getUserCategory(
  user: AuthUser
): 'doctors' | 'suppliers' | 'labs' | 'maintenance' {
  if (user.role === 'doctor') return 'doctors';
  if (user.role === 'supplier') return 'suppliers';
  if (user.role === 'lab' || (user.role === 'company' && user.companyType === 'lab')) {
    return 'labs';
  }
  return 'maintenance';
}

function formatIsoDate(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return formatLocalIsoDate(parsed);
}

function normalizeText(value: string): string {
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

export function AdminApprovals({
  registrations,
  currentAdmin,
  bookings = [],
  suppliers = [],
  maintenanceCompanies = [],
  labs = [],
  platformCounts,
  hasMoreUsers = false,
  loadingMoreUsers = false,
  onLoadMoreUsers,
  hasMoreBookings = false,
  loadingMoreBookings = false,
  onLoadMoreBookings,
  initialMode = 'approvals',
  onModeChange,
  loading,
  error,
  onRefresh,
  onReviewRegistration,
}: AdminApprovalsProps) {
  const [viewMode, setViewMode] = useState<AdminViewMode>(initialMode);
  const [filter, setFilter] = useState<ApprovalFilter>('pending');
  const [roleFilter, setRoleFilter] = useState<CategoryFilter>('all');
  const [directoryCategory, setDirectoryCategory] = useState<CategoryFilter>('all');
  const [directoryStatusFilter, setDirectoryStatusFilter] = useState<ApprovalFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  function handleSwitchMode(next: AdminViewMode) {
    setViewMode(next);
    onModeChange?.(next);
  }

  const approvalCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const u of registrations) {
      const st = u.approvalStatus || 'approved';
      if (st === 'pending') pending += 1;
      else if (st === 'approved') approved += 1;
      else if (st === 'rejected') rejected += 1;
    }
    const adminOffset = currentAdmin ? 1 : 0;
    return {
      all: platformCounts
        ? Math.max(registrations.length, platformCounts.totalUsers - adminOffset)
        : registrations.length,
      pending: platformCounts ? Math.max(pending, platformCounts.pendingUsers) : pending,
      approved: platformCounts
        ? Math.max(approved, platformCounts.approvedUsers - adminOffset)
        : approved,
      rejected: platformCounts ? Math.max(rejected, platformCounts.rejectedUsers) : rejected,
    };
  }, [registrations, platformCounts, currentAdmin]);

  const filteredRegistrations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((u) => {
      const status = u.approvalStatus || 'approved';
      if (filter !== 'all' && status !== filter) return false;
      if (roleFilter !== 'all' && getUserCategory(u) !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.entityName.toLowerCase().includes(q) ||
        (u.specialty || '').toLowerCase().includes(q) ||
        (u.targetSpecialty || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        getRoleLabel(u).toLowerCase().includes(q)
      );
    });
  }, [registrations, filter, roleFilter, search]);

  const unifiedDirectory = useMemo<UnifiedEntityItem[]>(() => {
    const items: UnifiedEntityItem[] = [];
    const seenSupplierNames = new Set<string>();
    const seenMaintenanceNames = new Set<string>();
    const seenLabNames = new Set<string>();

    for (const user of registrations) {
      const cat = getUserCategory(user);
      const status = user.approvalStatus || 'approved';
      const normName = normalizeText(user.fullName);
      const normEntity = normalizeText(user.entityName);

      if (cat === 'doctors') {
        const clinicLabel = getClinicTypeLabel(user);
        const roleParts = ['طبيب'];
        if (user.specialty) roleParts.push(user.specialty);
        if (clinicLabel) roleParts.push(clinicLabel);
        items.push({
          id: `usr-${user.id}`,
          category: 'doctors',
          roleLabel: roleParts.join(' · '),
          name: user.fullName,
          subtitle: user.entityName,
          locationOrEntity: user.entityName,
          phone: user.phone || '',
          email: user.email || undefined,
          metaText: `مسجّل بتاريخ ${formatIsoDate(user.createdAt)}`,
          approvalStatus: status,
          isRegisteredAccount: true,
          registeredUser: user,
          createdAt: user.createdAt,
        });
      } else if (cat === 'suppliers') {
        seenSupplierNames.add(normEntity || normName);
        items.push({
          id: `usr-${user.id}`,
          category: 'suppliers',
          roleLabel: user.targetSpecialty
            ? `شركة خامات · مستهدف: ${user.targetSpecialty}`
            : 'شركة خامات',
          name: user.entityName || user.fullName,
          subtitle: `المسؤول: ${user.fullName}`,
          locationOrEntity: user.entityName,
          phone: user.phone,
          email: user.email || undefined,
          metaText: `مسجّل بتاريخ ${formatIsoDate(user.createdAt)}`,
          approvalStatus: status,
          isRegisteredAccount: true,
          registeredUser: user,
          createdAt: user.createdAt,
        });
      } else if (cat === 'labs') {
        seenLabNames.add(normEntity || normName);
        items.push({
          id: `usr-${user.id}`,
          category: 'labs',
          roleLabel: user.targetSpecialty
            ? `معمل فني · مستهدف: ${user.targetSpecialty}`
            : 'معمل فني',
          name: user.entityName || user.fullName,
          subtitle: `المسؤول: ${user.fullName}`,
          locationOrEntity: user.entityName,
          phone: user.phone,
          email: user.email || undefined,
          metaText: `مسجّل بتاريخ ${formatIsoDate(user.createdAt)}`,
          approvalStatus: status,
          isRegisteredAccount: true,
          registeredUser: user,
          createdAt: user.createdAt,
        });
      } else {
        seenMaintenanceNames.add(normEntity || normName);
        items.push({
          id: `usr-${user.id}`,
          category: 'maintenance',
          roleLabel: user.targetSpecialty
            ? `شركة صيانة · مستهدف: ${user.targetSpecialty}`
            : 'شركة صيانة',
          name: user.entityName || user.fullName,
          subtitle: `المسؤول: ${user.fullName}`,
          locationOrEntity: user.entityName,
          phone: user.phone,
          email: user.email || undefined,
          metaText: `مسجّل بتاريخ ${formatIsoDate(user.createdAt)}`,
          approvalStatus: status,
          isRegisteredAccount: true,
          registeredUser: user,
          createdAt: user.createdAt,
        });
      }
    }

    for (const sup of suppliers) {
      const normName = normalizeText(sup.name);
      if (seenSupplierNames.has(normName)) continue;
      seenSupplierNames.add(normName);
      items.push({
        id: `dir-sup-${sup.id}`,
        category: 'suppliers',
        roleLabel: 'شركة خامات',
        name: sup.name,
        subtitle: sup.description,
        locationOrEntity: `${sup.city} — ${sup.area}`,
        phone: sup.phone,
        metaText: `${sup.deliverySpeed} · حد أدنى ${sup.minOrder} ج.م`,
        approvalStatus: 'approved',
        isRegisteredAccount: false,
      });
    }

    for (const lab of labs) {
      const normName = normalizeText(lab.name);
      if (seenLabNames.has(normName)) continue;
      seenLabNames.add(normName);
      items.push({
        id: `dir-lab-${lab.id}`,
        category: 'labs',
        roleLabel: 'معمل فني',
        name: lab.name,
        subtitle: lab.description,
        locationOrEntity: lab.city,
        phone: lab.phone,
        metaText: `التسليم خلال ${lab.turnaroundDays} أيام${lab.digitalScanSupport ? ' · دعم STL رقمي' : ''}`,
        approvalStatus: 'approved',
        isRegisteredAccount: false,
      });
    }

    for (const comp of maintenanceCompanies) {
      const normName = normalizeText(comp.name);
      if (seenMaintenanceNames.has(normName)) continue;
      seenMaintenanceNames.add(normName);
      items.push({
        id: `dir-mnt-${comp.id}`,
        category: 'maintenance',
        roleLabel: 'شركة صيانة',
        name: comp.name,
        subtitle: comp.description,
        locationOrEntity: comp.city,
        phone: comp.phone,
        metaText: `${comp.responseTime} · ضمان ${comp.warrantyMonths} أشهر`,
        approvalStatus: 'approved',
        isRegisteredAccount: false,
      });
    }

    return items;
  }, [registrations, maintenanceCompanies, suppliers, labs]);

  const directoryCounts = useMemo(() => {
    let doctors = 0;
    let suppliersCount = 0;
    let labsCount = 0;
    let maintenanceCount = 0;
    for (const item of unifiedDirectory) {
      if (item.category === 'doctors') doctors += 1;
      else if (item.category === 'suppliers') suppliersCount += 1;
      else if (item.category === 'labs') labsCount += 1;
      else if (item.category === 'maintenance') maintenanceCount += 1;
    }
    return {
      all: unifiedDirectory.length,
      doctors,
      suppliers: suppliersCount,
      labs: labsCount,
      maintenance: maintenanceCount,
    };
  }, [unifiedDirectory]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedDirectory.filter((item) => {
      if (directoryCategory !== 'all' && item.category !== directoryCategory) return false;
      if (directoryStatusFilter !== 'all' && item.approvalStatus !== directoryStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.roleLabel.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.locationOrEntity.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedDirectory, directoryCategory, directoryStatusFilter, search]);

  async function handleAction(userId: string, action: 'approve' | 'reject', reason?: string) {
    setActionError('');
    setBusyId(userId);
    try {
      await onReviewRegistration(userId, action, reason);
      if (rejectingId === userId) {
        setRejectingId(null);
        setRejectionReason('');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تنفيذ القرار.');
    } finally {
      setBusyId(null);
    }
  }

  const filterTabs: Array<{ id: ApprovalFilter; label: string; count: number }> = [
    { id: 'pending', label: 'بانتظار الموافقة', count: approvalCounts.pending },
    { id: 'all', label: 'الكل', count: approvalCounts.all },
    { id: 'approved', label: 'مفعّل', count: approvalCounts.approved },
    { id: 'rejected', label: 'مرفوض', count: approvalCounts.rejected },
  ];

  const categoryTabs: Array<{ id: CategoryFilter; label: string; count?: number }> = [
    { id: 'all', label: 'الكل', count: viewMode === 'directory' ? directoryCounts.all : undefined },
    {
      id: 'doctors',
      label: 'الأطباء',
      count: viewMode === 'directory' ? directoryCounts.doctors : undefined,
    },
    {
      id: 'suppliers',
      label: 'شركات الخامات',
      count: viewMode === 'directory' ? directoryCounts.suppliers : undefined,
    },
    {
      id: 'labs',
      label: 'المعامل الفنية',
      count: viewMode === 'directory' ? directoryCounts.labs : undefined,
    },
    {
      id: 'maintenance',
      label: 'شركات الصيانة',
      count: viewMode === 'directory' ? directoryCounts.maintenance : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner + Mode Switcher */}
      <section className="clinical-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              {viewMode === 'stats' ? (
                <BarChart3 className="h-5 w-5" />
              ) : viewMode === 'directory' ? (
                <Users className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {viewMode === 'stats'
                  ? 'إحصائيات المنصة'
                  : viewMode === 'directory'
                    ? 'جميع الأطباء المسجلين والشركات والمعامل'
                    : 'مراجعة واعتماد الحسابات الجديدة'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {viewMode === 'stats'
                  ? 'رسوم بيانية تفاعلية لمتابعة إجمالي المستخدمين، الحجوزات النشطة اليومية، وتوزيع الموردين حسب الفئات.'
                  : viewMode === 'directory'
                    ? 'استعراض شامل لجميع الأطباء المسجلين وشركات الصيانة والتوريد والمعامل الفنية على المنصة مع متابعة حالة التفعيل.'
                    : 'أي حساب جديد يتم تسجيله (طبيب، شركة صيانة، معمل، أو مورد) يظل معلقاً حتى يتم تفعيله بموافقة الأدمن.'}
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
            <span>تحديث البيانات</span>
          </button>
        </div>

        {/* Top-Level Switcher under موافقات التسجيل */}
        <div
          className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="أقسام إدارة المنصة"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'approvals'}
            onClick={() => handleSwitchMode('approvals')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'approvals'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
            <span>طلبات التسجيل والموافقات</span>
            <span className="font-mono text-[11px] tabular-nums text-amber-700">
              ({approvalCounts.pending})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'directory'}
            onClick={() => handleSwitchMode('directory')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'directory'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-blue-700" />
            <span>جميع الأطباء المسجلين والشركات والمعامل</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              ({directoryCounts.all})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'stats'}
            onClick={() => handleSwitchMode('stats')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'stats'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 text-blue-700" />
            <span>إحصائيات المنصة</span>
          </button>
        </div>
      </section>

      {viewMode === 'stats' ? (
        <AdminPlatformStats
          embedded
          registrations={registrations}
          currentAdmin={currentAdmin}
          bookings={bookings}
          suppliers={suppliers}
          maintenanceCompanies={maintenanceCompanies}
          labs={labs}
          platformCounts={platformCounts}
          hasMoreBookings={hasMoreBookings}
          loadingMoreBookings={loadingMoreBookings}
          onLoadMoreBookings={onLoadMoreBookings}
          loading={loading}
          error={error}
          onRefresh={onRefresh}
        />
      ) : viewMode === 'approvals' ? (
        <>
          {/* 4-Metric Summary Strip */}
          <section className="clinical-surface grid grid-cols-2 divide-y divide-slate-200/80 overflow-hidden rounded-2xl sm:grid-cols-4 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">إجمالي الطلبات</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {approvalCounts.all}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-amber-700">بانتظار الموافقة</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-700">
                {approvalCounts.pending}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-sky-700">حسابات مفعّلة</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-sky-700">
                {approvalCounts.approved}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-rose-700">طلبات مرفوضة</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-rose-700">
                {approvalCounts.rejected}
              </p>
            </div>
          </section>

          {/* Filter & Search Toolbar */}
          <section className="clinical-surface rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                  role="tablist"
                  aria-label="تصفية حسب حالة الطلب"
                >
                  {filterTabs.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          ({tab.count})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/70 p-1"
                  role="tablist"
                  aria-label="تصفية حسب نوع الحساب"
                >
                  {categoryTabs.map((tab) => {
                    const active = roleFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRoleFilter(tab.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالاسم أو البريد أو العيادة..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-9 pl-8 text-xs text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="مسح البحث"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {(error || actionError) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {actionError || error}
              </div>
            )}

            {loading && registrations.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              </div>
            ) : filteredRegistrations.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  {filter === 'pending'
                    ? 'لا توجد طلبات تسجيل معلقة حالياً.'
                    : 'لا توجد حسابات مطابقة للبحث أو التصفية.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  عند تسجيل أي طبيب أو شركة أو معمل جديد سيظهر هنا للموافقة قبل تفعيل الحساب.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 border-t border-slate-200/80">
                {filteredRegistrations.map((user) => {
                  const status = user.approvalStatus || 'approved';
                  const isBusy = busyId === user.id;
                  const isRejecting = rejectingId === user.id;

                  return (
                    <div key={user.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <h3 className="text-sm font-bold text-slate-900">{user.fullName}</h3>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-semibold text-blue-800">
                              {getRoleLabel(user)}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            {status === 'pending' && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                                <Clock className="h-3.5 w-3.5" />
                                <span>بانتظار الموافقة</span>
                              </span>
                            )}
                            {status === 'approved' && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>مفعّل</span>
                              </span>
                            )}
                            {status === 'rejected' && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                                <XCircle className="h-3.5 w-3.5" />
                                <span>مرفوض</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                            <span>{user.entityName}</span>
                            {user.email && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="font-mono text-[11px]" dir="ltr">
                                  {user.email}
                                </span>
                              </>
                            )}
                            {user.phone && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="font-mono tabular-nums text-[11px]" dir="ltr">
                                  {user.phone}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-500">
                              تاريخ الطلب: {formatIsoDate(user.createdAt)}
                            </span>
                          </div>

                          {status === 'rejected' && user.rejectionReason && (
                            <p className="text-xs text-rose-700">
                              سبب الرفض: {user.rejectionReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {status !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAction(user.id, 'approve')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isBusy ? 'جاري التنفيذ...' : 'موافقة وتفعيل'}</span>
                            </button>
                          )}

                          {status !== 'rejected' && !isRejecting && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectingId(user.id);
                                setRejectionReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{status === 'approved' ? 'إيقاف / رفض' : 'رفض الطلب'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isRejecting && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                          <input
                            type="text"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="سبب الرفض (اختياري)..."
                            className="min-w-[200px] flex-1 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(user.id, 'reject', rejectionReason)}
                            className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isBusy ? 'جاري الرفض...' : 'تأكيد الرفض'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(null);
                              setRejectionReason('');
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            إلغاء
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {hasMoreUsers && onLoadMoreUsers && (
              <div className="flex justify-center border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => void onLoadMoreUsers()}
                  disabled={loadingMoreUsers}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  {loadingMoreUsers ? 'جاري تحميل المزيد...' : 'تحميل المزيد من الحسابات'}
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* 5-Metric Directory Summary Strip */}
          <section className="clinical-surface grid grid-cols-2 divide-y divide-slate-200/80 overflow-hidden rounded-2xl sm:grid-cols-5 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">الإجمالي المسجّل</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {directoryCounts.all}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-blue-700">الأطباء المسجلين</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-blue-800">
                {directoryCounts.doctors}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-sky-700">شركات الخامات</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-sky-800">
                {directoryCounts.suppliers}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-rose-700">المعامل الفنية</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-rose-700">
                {directoryCounts.labs}
              </p>
            </div>
            <div className="col-span-2 p-4 sm:col-span-1 sm:p-5">
              <p className="text-xs font-medium text-amber-700">شركات الصيانة</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-700">
                {directoryCounts.maintenance}
              </p>
            </div>
          </section>

          {/* Directory Category Filter + Search */}
          <section className="clinical-surface rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                  role="tablist"
                  aria-label="اختيار الفئة"
                >
                  {categoryTabs.map((tab) => {
                    const active = directoryCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDirectoryCategory(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {typeof tab.count === 'number' && (
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            ({tab.count})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <select
                  aria-label="تصفية حسب حالة الحساب"
                  value={directoryStatusFilter}
                  onChange={(e) => setDirectoryStatusFilter(e.target.value as ApprovalFilter)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-600"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="approved">المفعّل فقط</option>
                  <option value="pending">بانتظار الموافقة</option>
                  <option value="rejected">المرفوض</option>
                </select>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث باسم الطبيب أو الشركة أو المعمل..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-9 pl-8 text-xs text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="مسح البحث"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {(error || actionError) && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {actionError || error}
              </div>
            )}

            {filteredDirectory.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  لا توجد نتائج مطابقة للبحث أو التصنيف المحدد.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 border-t border-slate-200/80">
                {filteredDirectory.map((item) => {
                  const regUser = item.registeredUser;
                  const isBusy = regUser ? busyId === regUser.id : false;
                  const isRejecting = regUser ? rejectingId === regUser.id : false;
                  const CategoryIcon =
                    item.category === 'doctors'
                      ? Stethoscope
                      : item.category === 'suppliers'
                        ? Package
                        : item.category === 'labs'
                          ? FlaskConical
                          : Wrench;

                  return (
                    <div key={item.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-blue-700">
                            <CategoryIcon className="h-4 w-4" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-xs font-semibold text-blue-800">
                                {item.roleLabel}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              {item.approvalStatus === 'pending' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>بانتظار الموافقة</span>
                                </span>
                              )}
                              {item.approvalStatus === 'approved' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{item.isRegisteredAccount ? 'حساب مفعّل' : 'مسجّل بالمنصة'}</span>
                                </span>
                              )}
                              {item.approvalStatus === 'rejected' && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>مرفوض</span>
                                </span>
                              )}
                            </div>

                            {item.subtitle && (
                              <p className="line-clamp-1 text-xs text-slate-600">{item.subtitle}</p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                              <span>{item.locationOrEntity}</span>
                              {item.phone && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span
                                    className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-slate-600"
                                    dir="ltr"
                                  >
                                    <Phone className="h-3 w-3 text-slate-400" />
                                    {item.phone}
                                  </span>
                                </>
                              )}
                              {item.email && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-600" dir="ltr">
                                    {item.email}
                                  </span>
                                </>
                              )}
                              {item.metaText && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                  <span className="tabular-nums text-[11px] text-slate-500">
                                    {item.metaText}
                                  </span>
                                </>
                              )}
                            </div>

                            {regUser &&
                              item.approvalStatus === 'rejected' &&
                              regUser.rejectionReason && (
                                <p className="text-xs text-rose-700">
                                  سبب الرفض: {regUser.rejectionReason}
                                </p>
                              )}
                          </div>
                        </div>

                        {regUser && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {item.approvalStatus !== 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAction(regUser.id, 'approve')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isBusy ? 'جاري التنفيذ...' : 'موافقة وتفعيل'}</span>
                              </button>
                            )}

                            {item.approvalStatus !== 'rejected' && !isRejecting && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectingId(regUser.id);
                                  setRejectionReason('');
                                  setActionError('');
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>
                                  {item.approvalStatus === 'approved' ? 'إيقاف / رفض' : 'رفض الطلب'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {regUser && isRejecting && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                          <input
                            type="text"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="سبب الرفض (اختياري)..."
                            className="min-w-[200px] flex-1 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(regUser.id, 'reject', rejectionReason)}
                            className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isBusy ? 'جاري الرفض...' : 'تأكيد الرفض'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(null);
                              setRejectionReason('');
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            إلغاء
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {hasMoreUsers && onLoadMoreUsers && (
              <div className="flex justify-center border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => void onLoadMoreUsers()}
                  disabled={loadingMoreUsers}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  {loadingMoreUsers ? 'جاري تحميل المزيد...' : 'تحميل المزيد من الحسابات'}
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
