import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FlaskConical,
  Package,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { formatLocalIsoDate } from '../utils/dateSync.ts';
import { AdminPlatformStats } from './AdminPlatformStats.tsx';
import type {
  AccountApprovalStatus,
  ArchivedDoctorRecord,
  AuthUser,
  DentalLab,
  MaintenanceCompany,
  PatientBooking,
  PlatformAggregateCounts,
  SupplierCompany,
  UserRole,
} from '../types/dental.ts';

export type AdminViewMode = 'approvals' | 'directory' | 'archive' | 'stats';
type ApprovalFilter = 'all' | AccountApprovalStatus;
type CategoryFilter = 'all' | 'doctors' | 'suppliers' | 'labs' | 'maintenance';

interface AdminApprovalsProps {
  registrations: AuthUser[];
  archivedDoctors?: ArchivedDoctorRecord[];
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
  onArchiveDoctor?: (doctor: AuthUser, reason?: string) => Promise<void>;
  onRestoreArchivedDoctor?: (record: ArchivedDoctorRecord) => Promise<void>;
  onDeleteArchivedDoctor?: (recordId: string) => Promise<void>;
  onCleanupUnregisteredCompanies?: () => Promise<{ deletedCount: number }>;
  onDeleteDirectoryCompany?: (
    collectionName: 'suppliers' | 'labs' | 'maintenanceCompanies',
    companyId: string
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
  rawEntityId?: string;
  entityCollection?: 'suppliers' | 'labs' | 'maintenanceCompanies';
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
  archivedDoctors = [],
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
  onArchiveDoctor,
  onRestoreArchivedDoctor,
  onDeleteArchivedDoctor,
  onCleanupUnregisteredCompanies,
  onDeleteDirectoryCompany,
}: AdminApprovalsProps) {
  const [viewMode, setViewMode] = useState<AdminViewMode>(initialMode);
  const [filter, setFilter] = useState<ApprovalFilter>('pending');
  const [roleFilter, setRoleFilter] = useState<CategoryFilter>('all');
  const [directoryCategory, setDirectoryCategory] = useState<CategoryFilter>('all');
  const [directoryStatusFilter, setDirectoryStatusFilter] = useState<ApprovalFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [cleaningUnregistered, setCleaningUnregistered] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [confirmDeleteArchiveId, setConfirmDeleteArchiveId] = useState<string | null>(null);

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
      all: registrations.length,
      pending,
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
        rawEntityId: sup.id,
        entityCollection: 'suppliers',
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
        rawEntityId: lab.id,
        entityCollection: 'labs',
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
        rawEntityId: comp.id,
        entityCollection: 'maintenanceCompanies',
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

  const filteredArchivedDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return archivedDoctors.filter((item) => {
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.entityName.toLowerCase().includes(q) ||
        (item.specialty || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.phone || '').toLowerCase().includes(q) ||
        (item.archiveReason || '').toLowerCase().includes(q) ||
        (item.rejectionReason || '').toLowerCase().includes(q)
      );
    });
  }, [archivedDoctors, search]);

  async function handleAction(userId: string, action: 'approve' | 'reject', reason?: string) {
    setActionError('');
    setActionSuccess('');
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

  async function handleArchive(doctor: AuthUser) {
    if (!onArchiveDoctor) return;
    setActionError('');
    setActionSuccess('');
    setBusyId(doctor.id);
    try {
      await onArchiveDoctor(doctor, archiveReason);
      setArchivingId(null);
      setArchiveReason('');
      setActionSuccess(`تم حذف د. ${doctor.fullName.replace(/^د\.?\s*/, '')} ونقله إلى أرشيف الأطباء.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حذف الطبيب وأرشفته.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(record: ArchivedDoctorRecord) {
    if (!onRestoreArchivedDoctor) return;
    setActionError('');
    setActionSuccess('');
    setBusyId(record.id);
    try {
      await onRestoreArchivedDoctor(record);
      setActionSuccess(`تمت استعادة ${record.fullName} إلى طلبات التسجيل (بانتظار الموافقة).`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر استعادة الطبيب من الأرشيف.');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePermanentDelete(recordId: string) {
    if (!onDeleteArchivedDoctor) return;
    setActionError('');
    setActionSuccess('');
    setBusyId(recordId);
    try {
      await onDeleteArchivedDoctor(recordId);
      setConfirmDeleteArchiveId(null);
      setActionSuccess('تم حذف سجل الطبيب من الأرشيف نهائياً.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حذف السجل من الأرشيف.');
    } finally {
      setBusyId(null);
    }
  }

  function handleExportArchiveCsv() {
    const safeCell = (val?: string | number | null): string => {
      const str = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const statusLabel = (st: AccountApprovalStatus) =>
      st === 'approved' ? 'مفعّل' : st === 'pending' ? 'بانتظار الموافقة' : 'مرفوض';

    const headers = [
      'معرف الطبيب',
      'الاسم',
      'العيادة / المركز',
      'التخصص',
      'البريد الإلكتروني',
      'الهاتف',
      'العنوان',
      'قيمة الكشف',
      'الحالة السابقة',
      'سبب الأرشفة',
      'سبب الرفض السابق',
      'تاريخ الأرشفة',
      'تاريخ التسجيل الأصلي',
    ];
    const rows = filteredArchivedDoctors.map((r) => [
      safeCell(r.originalUid),
      safeCell(r.fullName),
      safeCell(r.entityName),
      safeCell(r.specialty || ''),
      safeCell(r.email || ''),
      safeCell(r.phone || ''),
      safeCell(r.clinicAddress || ''),
      safeCell(r.consultationFee ?? ''),
      safeCell(statusLabel(r.previousStatus)),
      safeCell(r.archiveReason || ''),
      safeCell(r.rejectionReason || ''),
      safeCell(formatIsoDate(r.archivedAt)),
      safeCell(r.originalCreatedAt ? formatIsoDate(r.originalCreatedAt) : ''),
    ]);

    const csvContent = `\uFEFF${[headers.map(safeCell).join(','), ...rows.map((row) => row.join(','))].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `archived-doctors-${formatLocalIsoDate(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
              ) : viewMode === 'archive' ? (
                <Archive className="h-5 w-5" />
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
                  : viewMode === 'archive'
                    ? 'أرشيف الأطباء المحذوفين'
                    : viewMode === 'directory'
                      ? 'جميع الأطباء المسجلين والشركات والمعامل'
                      : 'مراجعة واعتماد الحسابات الجديدة'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {viewMode === 'stats'
                  ? 'رسوم بيانية تفاعلية لمتابعة إجمالي المستخدمين، الحجوزات النشطة اليومية، وتوزيع الموردين حسب الفئات.'
                  : viewMode === 'archive'
                    ? 'ملف أرشيف محفوظ لجميع الأطباء الذين تم حذفهم من المنصة، مع إمكانية تصدير الملف بصيغة CSV أو استعادة أي حساب للمراجعة.'
                    : viewMode === 'directory'
                      ? 'استعراض شامل لجميع الأطباء المسجلين وشركات الصيانة والتوريد والمعامل الفنية على المنصة مع متابعة حالة التفعيل.'
                      : 'يشترط موافقة الأدمن لمدير العيادة أو شركة الخامات أو شركة الصيانة أو المعمل فقط. أما التمريض والريسبشن فلا يشترط لهما موافقة الأدمن ويُرسل طلبهما مباشرة للعيادة المختارة.'}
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
            aria-selected={viewMode === 'archive'}
            onClick={() => handleSwitchMode('archive')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'archive'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="h-3.5 w-3.5 text-slate-600" />
            <span>أرشيف الأطباء</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              ({archivedDoctors.length})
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

      {actionSuccess && viewMode !== 'stats' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-800">
          <span>{actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            aria-label="إغلاق التنبيه"
            className="text-sky-600 hover:text-sky-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
      ) : viewMode === 'archive' ? (
        <section className="clinical-surface rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث في أرشيف الأطباء..."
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

            <button
              type="button"
              onClick={handleExportArchiveCsv}
              disabled={filteredArchivedDoctors.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-blue-700" />
              <span>تحميل ملف الأرشيف (CSV)</span>
            </button>
          </div>

          {(error || actionError) && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {actionError || error}
            </div>
          )}

          {filteredArchivedDoctors.length === 0 ? (
            <div className="py-12 text-center">
              <Archive className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                {archivedDoctors.length === 0
                  ? 'لا توجد سجلات أطباء في الأرشيف حالياً.'
                  : 'لا توجد نتائج مطابقة للبحث في الأرشيف.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                عند حذف أي طبيب من قسم الموافقات أو دليل الأطباء سيتم حفظ بياناته تلقائياً هنا.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 border-t border-slate-200/80">
              {filteredArchivedDoctors.map((record) => {
                const isBusy = busyId === record.id;
                const isConfirmingDelete = confirmDeleteArchiveId === record.id;
                const prevStatusLabel =
                  record.previousStatus === 'approved'
                    ? 'كان مفعّلاً'
                    : record.previousStatus === 'pending'
                      ? 'كان معلقاً'
                      : 'كان مرفوضاً';

                return (
                  <div key={record.id} className="py-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                          <Archive className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <h3 className="text-sm font-bold text-slate-900">{record.fullName}</h3>
                            {record.specialty && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-xs font-semibold text-blue-800">
                                  {record.specialty}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs font-medium text-slate-600">
                              {prevStatusLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            {record.entityName && <span>{record.entityName}</span>}
                            {record.email && (
                              <>
                                {record.entityName && (
                                  <span aria-hidden="true" className="text-slate-300">
                                    ·
                                  </span>
                                )}
                                <span className="font-mono text-[11px] text-slate-600" dir="ltr">
                                  {record.email}
                                </span>
                              </>
                            )}
                            {record.phone && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-slate-600"
                                  dir="ltr"
                                >
                                  <Phone className="h-3 w-3 text-slate-400" />
                                  {record.phone}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-500">
                              تاريخ الأرشفة: {formatIsoDate(record.archivedAt)}
                            </span>
                          </div>

                          {record.archiveReason && (
                            <p className="text-xs text-slate-700">
                              سبب الأرشفة: {record.archiveReason}
                            </p>
                          )}
                          {record.rejectionReason && (
                            <p className="text-xs text-rose-700">
                              سبب الرفض السابق: {record.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onRestoreArchivedDoctor && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestore(record)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{isBusy ? 'جاري التنفيذ...' : 'استعادة للمراجعة'}</span>
                          </button>
                        )}
                        {onDeleteArchivedDoctor && !isConfirmingDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmDeleteArchiveId(record.id);
                              setActionError('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف نهائي</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isConfirmingDelete && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                        <p className="text-xs font-medium text-rose-800">
                          هل تريد حذف سجل {record.fullName} من ملف الأرشيف نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePermanentDelete(record.id)}
                            className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isBusy ? 'جاري الحذف...' : 'تأكيد الحذف النهائي'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteArchiveId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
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
                                setArchivingId(null);
                                setRejectionReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{status === 'approved' ? 'إيقاف / رفض' : 'رفض الطلب'}</span>
                            </button>
                          )}

                          {user.role === 'doctor' && onArchiveDoctor && archivingId !== user.id && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setArchivingId(user.id);
                                setRejectingId(null);
                                setArchiveReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>حذف وأرشفة</span>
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

                      {user.role === 'doctor' && archivingId === user.id && (
                        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                          <p className="text-xs font-medium text-amber-900">
                            سيتم حذف {user.fullName} من قائمة الأطباء ودليل الحجز العام ونقل بياناته إلى ملف أرشيف الأطباء.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={archiveReason}
                              onChange={(e) => setArchiveReason(e.target.value)}
                              placeholder="سبب الحذف والأرشفة (اختياري)..."
                              className="min-w-[200px] flex-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleArchive(user)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>{isBusy ? 'جاري الأرشفة...' : 'تأكيد الحذف والأرشفة'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setArchivingId(null);
                                setArchiveReason('');
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              إلغاء
                            </button>
                          </div>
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

                {onCleanupUnregisteredCompanies && (
                  <button
                    type="button"
                    disabled={cleaningUnregistered}
                    onClick={() => {
                      setActionError('');
                      setActionSuccess('');
                      setCleaningUnregistered(true);
                      void onCleanupUnregisteredCompanies()
                        .then(({ deletedCount }) => {
                          setActionSuccess(
                            deletedCount > 0
                              ? `تم مسح ${deletedCount} شركة/معمل غير مسجل بحساب إيميل.`
                              : 'لا توجد شركات أو معامل غير مسجلة بالإيميل حالياً.'
                          );
                        })
                        .catch((err) => {
                          setActionError(
                            err instanceof Error
                              ? err.message
                              : 'تعذر مسح الشركات غير المسجلة بالإيميل.'
                          );
                        })
                        .finally(() => setCleaningUnregistered(false));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {cleaningUnregistered
                        ? 'جاري المسح...'
                        : 'مسح الشركات غير المسجلة بالإيميل'}
                    </span>
                  </button>
                )}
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

            {actionSuccess && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
                {actionSuccess}
              </div>
            )}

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
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                    item.isRegisteredAccount ? 'text-sky-700' : 'text-amber-700'
                                  }`}
                                >
                                  {item.isRegisteredAccount ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  ) : (
                                    <Clock className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {item.isRegisteredAccount ? 'حساب مفعّل' : 'غير مرتبط بإيميل'}
                                  </span>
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
                                  setArchivingId(null);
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

                            {regUser.role === 'doctor' &&
                              onArchiveDoctor &&
                              archivingId !== regUser.id && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setArchivingId(regUser.id);
                                    setRejectingId(null);
                                    setArchiveReason('');
                                    setActionError('');
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>حذف وأرشفة</span>
                                </button>
                              )}
                          </div>
                        )}
                        {!regUser &&
                          !item.isRegisteredAccount &&
                          onDeleteDirectoryCompany &&
                          item.rawEntityId &&
                          item.entityCollection && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => {
                                  const col = item.entityCollection!;
                                  const rawId = item.rawEntityId!;
                                  setActionError('');
                                  setActionSuccess('');
                                  setBusyId(item.id);
                                  void onDeleteDirectoryCompany(col, rawId)
                                    .then(() => {
                                      setActionSuccess(`تم حذف "${item.name}" نهائياً.`);
                                    })
                                    .catch((err) => {
                                      setActionError(
                                        err instanceof Error ? err.message : 'تعذر حذف الشركة.'
                                      );
                                    })
                                    .finally(() => setBusyId(null));
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{busyId === item.id ? 'جاري الحذف...' : 'حذف الشركة'}</span>
                              </button>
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

                      {regUser && regUser.role === 'doctor' && archivingId === regUser.id && (
                        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                          <p className="text-xs font-medium text-amber-900">
                            سيتم حذف {regUser.fullName} من قائمة الأطباء ودليل الحجز العام ونقل بياناته إلى ملف أرشيف الأطباء.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={archiveReason}
                              onChange={(e) => setArchiveReason(e.target.value)}
                              placeholder="سبب الحذف والأرشفة (اختياري)..."
                              className="min-w-[200px] flex-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleArchive(regUser)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>{isBusy ? 'جاري الأرشفة...' : 'تأكيد الحذف والأرشفة'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setArchivingId(null);
                                setArchiveReason('');
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              إلغاء
                            </button>
                          </div>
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
