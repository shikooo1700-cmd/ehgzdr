import { useMemo } from 'react';
import {
  Bell,
  CalendarClock,
  Package,
  TrendingUp,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import { getClinicPermissions } from '../utils/clinicPermissions.ts';
import type { AuthUser, NavSection, WorkspaceData } from '../types/dental.ts';

interface BottomClinicDockProps {
  workspace: WorkspaceData;
  currentUser: AuthUser;
  activeSection: NavSection;
  alertCount?: number;
  clinicDoctorsCount?: number;
  pendingStaffRequestsCount?: number;
  onNavigate: (section: NavSection) => void;
  onOpenProfile: () => void;
  onOpenUpgrade: () => void;
}

export function BottomClinicDock({
  workspace,
  currentUser,
  activeSection,
  alertCount = 0,
  clinicDoctorsCount = 0,
  pendingStaffRequestsCount = 0,
  onNavigate,
  onOpenProfile,
  onOpenUpgrade,
}: BottomClinicDockProps) {
  const { todayIso } = useCurrentDateIso();
  const clinicPermissions = useMemo(() => getClinicPermissions(currentUser), [currentUser]);

  const counts = useMemo(() => {
    const todayBookings = workspace.bookings.filter(
      (b) => b.date === todayIso && b.status !== 'ملغي'
    ).length;

    const patientKeys = new Set<string>();
    for (const b of workspace.bookings) {
      const key = b.patientPhone.trim() || b.patientName.trim();
      if (key) patientKeys.add(key);
    }

    return {
      todayBookings,
      patientsCount: patientKeys.size,
      supplyOrdersCount: workspace.supplyOrders.length,
    };
  }, [workspace.bookings, workspace.supplyOrders.length, todayIso]);

  const isPolyclinic = currentUser.clinicType === 'polyclinic';

  const sideItemsRight = [
    {
      id: 'patient-files',
      title: 'ملفات المرضى',
      subtitle: `${counts.patientsCount} ملف مريض`,
      icon: UserRound,
      active: activeSection === 'patients',
      badgeCount: 0,
      onClick: () => onNavigate('patients'),
    },
    ...(clinicPermissions.canManageSuppliesAndOrders
      ? [
          {
            id: 'clinic-supplies',
            title: 'توريدات العيادة',
            subtitle:
              alertCount > 0
                ? `${counts.supplyOrdersCount} طلب · ${alertCount} تنبيه`
                : `${counts.supplyOrdersCount} طلب توريد`,
            icon: Package,
            active: activeSection === 'suppliers',
            badgeCount: alertCount,
            onClick: () => onNavigate('suppliers'),
          },
        ]
      : []),
  ];

  const totalClinicDoctors = clinicDoctorsCount + 1;
  const sideItemsLeft = [
    {
      id: 'clinic-profile',
      title: clinicPermissions.isManager ? 'ملف العيادة' : clinicPermissions.roleLabel,
      subtitle: clinicPermissions.isManager
        ? pendingStaffRequestsCount > 0
          ? `${pendingStaffRequestsCount} طلب انضمام بانتظارك`
          : clinicDoctorsCount > 0
            ? `${currentUser.entityName} · ${totalClinicDoctors} أعضاء`
            : currentUser.entityName || currentUser.fullName
        : currentUser.invitedClinicName || currentUser.entityName || currentUser.fullName,
      icon: UserCheck,
      active: false,
      badgeCount: clinicPermissions.isManager ? pendingStaffRequestsCount : 0,
      onClick: onOpenProfile,
    },
    ...(clinicPermissions.canAccessDevelopment
      ? [
          {
            id: 'clinic-upgrade',
            title: 'متابعة وتطوير',
            subtitle: isPolyclinic ? 'بولي كلينيك مفعّل' : 'متابعة وتطوير العيادة',
            icon: TrendingUp,
            active: activeSection === 'development',
            badgeCount: 0,
            onClick: onOpenUpgrade,
          },
        ]
      : []),
  ];

  const bookingsActive = activeSection === 'bookings';
  const totalSlots = sideItemsRight.length + 1 + sideItemsLeft.length;
  const gridColsClass =
    totalSlots === 5
      ? 'grid-cols-5'
      : totalSlots === 4
        ? 'grid-cols-4'
        : 'grid-cols-3';

  return (
    <nav
      aria-label="شريط اختصارات العيادة السريع"
      className="sticky bottom-0 z-30 mt-6 border-t border-blue-600/80 bg-blue-700 pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-6px_24px_rgba(29,78,216,0.24)]"
    >
      <div
        className={`mx-auto grid max-w-[1440px] ${gridColsClass} items-center gap-0.5 px-1.5 py-1.5 min-[380px]:gap-1 min-[380px]:px-2 sm:gap-2 sm:px-6 sm:py-2 lg:px-8`}
      >
        {sideItemsRight.map((item) => {
          const Icon = item.icon;
          const hasAlerts = item.badgeCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={
                hasAlerts ? `${item.title} — ${item.badgeCount} تنبيهات نشطة` : item.title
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
                      title={`${item.badgeCount} تنبيهات نشطة`}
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

        {/* Center Yellow Circular Button: Today's Bookings */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            aria-label={`حجوزات اليوم (${counts.todayBookings})`}
            aria-pressed={bookingsActive}
            className={`-mt-5 flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-blue-700 bg-yellow-400 px-0.5 text-slate-950 transition-transform duration-150 hover:scale-[1.03] hover:bg-yellow-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 min-[380px]:-mt-6 min-[380px]:h-[72px] min-[380px]:w-[72px] min-[380px]:border-4 min-[380px]:px-1 sm:-mt-7 sm:h-[84px] sm:w-[84px] ${
              bookingsActive
                ? 'ring-2 ring-yellow-200 shadow-[0_6px_20px_rgba(250,204,21,0.45)]'
                : 'shadow-lg'
            }`}
          >
            <CalendarClock className="h-4 w-4 text-slate-950 sm:h-5 sm:w-5" />
            <span className="whitespace-nowrap text-[9.5px] font-extrabold leading-tight text-slate-950 sm:text-[10.5px]">
              حجوزات اليوم
            </span>
            <span className="text-[10px] font-bold leading-none tabular-nums text-slate-900 sm:text-[11px]">
              {counts.todayBookings}
            </span>
          </button>
        </div>

        {sideItemsLeft.map((item) => {
          const Icon = item.icon;
          const hasPending = item.badgeCount > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={
                hasPending ? `${item.title} — ${item.badgeCount} طلب انضمام بانتظار موافقتك` : item.title
              }
              className={`group flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:py-2 sm:text-right ${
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
                {hasPending && (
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
                  {hasPending && (
                    <span
                      title={`${item.badgeCount} طلب انضمام بانتظار موافقتك`}
                      className="hidden shrink-0 items-center gap-0.5 rounded-full bg-yellow-400 px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums text-slate-950 sm:inline-flex"
                    >
                      <span>{item.badgeCount}</span>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 hidden truncate text-[11px] font-medium text-blue-100/85 sm:block">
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
