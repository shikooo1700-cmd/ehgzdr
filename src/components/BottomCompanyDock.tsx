import { useMemo } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  Clock,
  FlaskConical,
  Headphones,
  Package,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { AuthUser, NavSection, WorkspaceData } from '../types/dental.ts';
import type { RequestsTab } from './RequestsTracker.tsx';

interface BottomCompanyDockProps {
  workspace: WorkspaceData;
  currentUser: AuthUser;
  activeSection: NavSection;
  supplierView?: 'catalog' | 'inventory' | 'analytics';
  onNavigate: (section: NavSection) => void;
  onOpenNewOrders: (tab: RequestsTab) => void;
  onOpenSupplierInventory?: () => void;
  onOpenSupplierAnalytics: () => void;
  onOpenAccountSettings: () => void;
  onOpenSupport?: () => void;
}

export function BottomCompanyDock({
  workspace,
  currentUser,
  activeSection,
  supplierView = 'catalog',
  onNavigate,
  onOpenNewOrders,
  onOpenSupplierInventory,
  onOpenSupplierAnalytics,
  onOpenAccountSettings,
  onOpenSupport,
}: BottomCompanyDockProps) {
  const isSupplier = currentUser.role === 'supplier';
  const isLab =
    currentUser.role === 'lab' ||
    (currentUser.role === 'company' && currentUser.companyType === 'lab');

  const metrics = useMemo(() => {
    if (isSupplier) {
      const ownSupplier = workspace.suppliers.find(
        (s) => s.ownerId === currentUser.id || s.id === `sup_${currentUser.id}`
      );
      const matchingOrders = workspace.supplyOrders.filter(
        (o) =>
          o.supplierOwnerId === currentUser.id ||
          (ownSupplier ? o.supplierId === ownSupplier.id : false)
      );
      const scopedOrders =
        matchingOrders.length > 0 || ownSupplier ? matchingOrders : workspace.supplyOrders;
      const newOrdersCount = scopedOrders.filter((o) => o.status === 'جديد').length;

      const ownCatalog = ownSupplier?.catalog ?? [];
      const lowStockCount = ownCatalog.filter((p) => {
        if (typeof p.stockQty === 'number') {
          const thr = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 5;
          return p.stockQty <= thr;
        }
        return !p.inStock;
      }).length;

      return {
        catalogCount: ownCatalog.filter((p) => p.inStock).length,
        totalOrdersCount: scopedOrders.length,
        newOrdersCount,
        lowStockCount,
        activeProgressCount: 0,
        defaultRequestsTab: 'supplies' as RequestsTab,
      };
    }

    if (isLab) {
      const newLabOrdersCount = workspace.labOrders.filter(
        (l) => l.status === 'مرسل للمعمل'
      ).length;
      const activeLabOrdersCount = workspace.labOrders.filter(
        (l) => l.status === 'قيد التصنيع' || l.status === 'جاهز للتسليم'
      ).length;
      return {
        catalogCount: workspace.labs.length,
        totalOrdersCount: workspace.labOrders.length,
        newOrdersCount: newLabOrdersCount,
        activeProgressCount: activeLabOrdersCount,
        defaultRequestsTab: 'labs' as RequestsTab,
      };
    }

    const openMaintenanceCount = workspace.maintenanceTickets.filter(
      (t) => t.status === 'مفتوح'
    ).length;
    const activeMaintenanceCount = workspace.maintenanceTickets.filter(
      (t) => t.status === 'تم تعيين مهندس' || t.status === 'جاري الإصلاح'
    ).length;

    return {
      catalogCount: workspace.maintenanceCompanies.length,
      totalOrdersCount: workspace.maintenanceTickets.length,
      newOrdersCount: openMaintenanceCount,
      activeProgressCount: activeMaintenanceCount,
      defaultRequestsTab: 'maintenance' as RequestsTab,
    };
  }, [
    isSupplier,
    isLab,
    workspace.suppliers,
    workspace.supplyOrders,
    workspace.maintenanceTickets,
    workspace.labOrders,
    workspace.labs.length,
    workspace.maintenanceCompanies.length,
    currentUser.id,
  ]);

  const sideItemsRight = isSupplier
    ? [
        {
          id: 'supplier-catalog',
          title: 'جدول الخامات',
          subtitle: `${metrics.catalogCount} منتج متاح`,
          icon: Package,
          active: activeSection === 'suppliers' && supplierView === 'catalog',
          badgeCount: 0,
          onClick: () => onNavigate('suppliers'),
        },
        {
          id: 'supplier-inventory',
          title: 'المخزون',
          subtitle:
            (metrics.lowStockCount ?? 0) > 0
              ? `${metrics.lowStockCount} تنبيه نقص`
              : 'مربوط بالطلبات',
          icon: Boxes,
          active: activeSection === 'suppliers' && supplierView === 'inventory',
          badgeCount: metrics.lowStockCount ?? 0,
          onClick: () => onOpenSupplierInventory?.(),
        },
      ]
    : isLab
      ? [
          {
            id: 'lab-directory',
            title: 'دليل المعامل',
            subtitle: `${metrics.catalogCount} معمل مسجل`,
            icon: FlaskConical,
            active: activeSection === 'labs',
            badgeCount: 0,
            onClick: () => onNavigate('labs'),
          },
          {
            id: 'lab-in-progress',
            title: 'قيد التصنيع',
            subtitle:
              metrics.activeProgressCount > 0
                ? `${metrics.activeProgressCount} حالة جارية`
                : `${metrics.totalOrdersCount} إجمالي الحالات`,
            icon: Clock,
            active: activeSection === 'requests',
            badgeCount: metrics.activeProgressCount,
            onClick: () => onOpenNewOrders('labs'),
          },
        ]
      : [
          {
            id: 'maintenance-directory',
            title: 'دليل الصيانة',
            subtitle: `${metrics.catalogCount} شركة صيانة`,
            icon: Wrench,
            active: activeSection === 'maintenance',
            badgeCount: 0,
            onClick: () => onNavigate('maintenance'),
          },
          {
            id: 'maintenance-in-progress',
            title: 'قيد الإصلاح',
            subtitle:
              metrics.activeProgressCount > 0
                ? `${metrics.activeProgressCount} بلاغ جاري`
                : `${metrics.totalOrdersCount} إجمالي البلاغات`,
            icon: Clock,
            active: activeSection === 'requests',
            badgeCount: metrics.activeProgressCount,
            onClick: () => onOpenNewOrders('maintenance'),
          },
        ];

  const sideItemsLeft = isSupplier
    ? [
        {
          id: 'orders-history',
          title: 'سجل الطلبات',
          subtitle: `${metrics.totalOrdersCount} طلب توريد`,
          icon: ClipboardList,
          active: activeSection === 'requests',
          onClick: () => onOpenNewOrders('supplies'),
        },
        {
          id: 'supplier-analytics',
          title: 'إحصائيات الأرباح',
          subtitle: 'المبيعات الشهرية',
          icon: BarChart3,
          active: activeSection === 'suppliers' && supplierView === 'analytics',
          onClick: onOpenSupplierAnalytics,
        },
      ]
    : [
        {
          id: 'support-admin',
          title: 'تواصل مع الإدارة',
          subtitle: 'الدعم الفني والمساعدة',
          icon: Headphones,
          active: false,
          onClick: () => onOpenSupport?.(),
        },
        {
          id: 'account-settings',
          title: 'إعدادات الحساب',
          subtitle: currentUser.entityName || currentUser.fullName,
          icon: UserCheck,
          active: false,
          onClick: onOpenAccountSettings,
        },
      ];

  const requestsActive = activeSection === 'requests';

  return (
    <nav
      aria-label={
        isSupplier
          ? 'شريط اختصارات شركة الخامات السريع'
          : isLab
            ? 'شريط اختصارات المعمل الفني السريع'
            : 'شريط اختصارات شركة الصيانة السريع'
      }
      className="sticky bottom-0 z-30 mt-6 border-t border-blue-600/80 bg-blue-700 pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-6px_24px_rgba(29,78,216,0.24)]"
    >
      <div className="mx-auto grid max-w-[1440px] grid-cols-5 items-center gap-0.5 px-1.5 py-1.5 min-[380px]:gap-1 min-[380px]:px-2 sm:gap-2 sm:px-6 sm:py-2 lg:px-8">
        {sideItemsRight.map((item) => {
          const Icon = item.icon;
          const hasAlerts = item.badgeCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={
                hasAlerts ? `${item.title} — ${item.badgeCount} طلب جديد` : item.title
              }
              className={`group relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:py-2 sm:text-right ${
                item.active
                  ? 'bg-blue-800/95 text-white ring-1 ring-blue-300/45 shadow-xs'
                  : 'text-blue-50 hover:bg-blue-600/65 hover:text-white'
              }`}
            >
              <div
                className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors sm:h-8 sm:w-8 ${
                  item.active
                    ? 'bg-white text-blue-800'
                    : 'bg-blue-800/70 text-blue-100 group-hover:bg-blue-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {hasAlerts && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -left-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-blue-700 bg-yellow-400 px-1 text-[9px] font-extrabold leading-none tabular-nums text-slate-950 shadow-xs sm:hidden"
                  >
                    {item.badgeCount}
                  </span>
                )}
              </div>
              <div className="min-w-0 w-full sm:flex-1">
                <div className="flex items-center justify-center gap-1 sm:justify-start">
                  <p className="truncate text-[10px] font-bold leading-tight text-white sm:text-xs sm:leading-snug">
                    {item.title}
                  </p>
                  {hasAlerts && (
                    <span
                      title={`${item.badgeCount} طلب جديد`}
                      className="hidden shrink-0 items-center gap-0.5 rounded-full bg-yellow-400 px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums text-slate-950 sm:inline-flex"
                    >
                      <Bell className="h-2.5 w-2.5" />
                      <span>{item.badgeCount}</span>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 hidden truncate text-[11px] font-medium text-blue-100/85 tabular-nums sm:block">
                  {item.subtitle}
                </p>
              </div>
            </button>
          );
        })}

        {/* Center Yellow Circular Button: New Orders */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onOpenNewOrders(metrics.defaultRequestsTab)}
            aria-label={`طلبات جديدة (${metrics.newOrdersCount})`}
            aria-pressed={requestsActive}
            className={`-mt-5 flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-blue-700 bg-yellow-400 px-0.5 text-slate-950 transition-transform duration-150 hover:scale-[1.03] hover:bg-yellow-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 min-[380px]:-mt-6 min-[380px]:h-[72px] min-[380px]:w-[72px] min-[380px]:border-4 min-[380px]:px-1 sm:-mt-7 sm:h-[84px] sm:w-[84px] ${
              requestsActive
                ? 'ring-2 ring-yellow-200 shadow-[0_6px_20px_rgba(250,204,21,0.45)]'
                : 'shadow-lg'
            }`}
          >
            <Bell className="h-4 w-4 text-slate-950 sm:h-5 sm:w-5" />
            <span className="whitespace-nowrap text-[9.5px] font-extrabold leading-tight text-slate-950 sm:text-[10.5px]">
              طلبات جديدة
            </span>
            <span className="text-[10px] font-bold leading-none tabular-nums text-slate-900 sm:text-[11px]">
              {metrics.newOrdersCount}
            </span>
          </button>
        </div>

        {sideItemsLeft.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`group flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:py-2 sm:text-right ${
                item.active
                  ? 'bg-blue-800/95 text-white ring-1 ring-blue-300/45 shadow-xs'
                  : 'text-blue-50 hover:bg-blue-600/65 hover:text-white'
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors sm:h-8 sm:w-8 ${
                  item.active
                    ? 'bg-white text-blue-800'
                    : 'bg-blue-800/70 text-blue-100 group-hover:bg-blue-800'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 w-full sm:flex-1">
                <p className="truncate text-[10px] font-bold leading-tight text-white sm:text-xs sm:leading-snug">
                  {item.title}
                </p>
                <p className="mt-0.5 hidden truncate text-[11px] font-medium text-blue-100/85 tabular-nums sm:block">
                  {item.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
