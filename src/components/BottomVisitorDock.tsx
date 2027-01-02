import {
  CalendarCheck2,
  CalendarClock,
  Headphones,
  Search,
  UserCheck,
} from 'lucide-react';

interface BottomVisitorDockProps {
  specialtiesCount: number;
  showingResults: boolean;
  trackerOpen?: boolean;
  onFocusSearch: () => void;
  onOpenBookingTracker: () => void;
  onQuickBook: () => void;
  onOpenAccountAuth: () => void;
  onOpenContact: () => void;
}

export function BottomVisitorDock({
  specialtiesCount,
  showingResults,
  trackerOpen = false,
  onFocusSearch,
  onOpenBookingTracker,
  onQuickBook,
  onOpenAccountAuth,
  onOpenContact,
}: BottomVisitorDockProps) {
  const sideItemsRight = [
    {
      id: 'visitor-search',
      title: 'البحث عن طبيب',
      subtitle: `${specialtiesCount} قسماً وتخصصاً`,
      icon: Search,
      active: !showingResults && !trackerOpen,
      onClick: onFocusSearch,
    },
    {
      id: 'visitor-track-bookings',
      title: 'متابعة حجوزاتي',
      subtitle: 'استعلام برمز الحجز',
      icon: CalendarCheck2,
      active: trackerOpen,
      onClick: onOpenBookingTracker,
    },
  ];

  const sideItemsLeft = [
    {
      id: 'visitor-auth',
      title: 'دخول الأطباء',
      subtitle: 'والشركات والمعامل',
      icon: UserCheck,
      active: false,
      onClick: onOpenAccountAuth,
    },
    {
      id: 'visitor-contact',
      title: 'تواصل معنا',
      subtitle: 'الدعم والاستفسارات',
      icon: Headphones,
      active: false,
      onClick: onOpenContact,
    },
  ];

  return (
    <nav
      aria-label="شريط اختصارات البحث والحجز السريع"
      className="sticky bottom-0 z-30 mt-6 border-t border-blue-600/80 bg-blue-700 pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-6px_24px_rgba(29,78,216,0.24)]"
    >
      <div className="mx-auto grid max-w-[1440px] grid-cols-5 items-center gap-0.5 px-1.5 py-1.5 min-[380px]:gap-1 min-[380px]:px-2 sm:gap-2 sm:px-6 sm:py-2 lg:px-8">
        {sideItemsRight.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-pressed={item.active}
              className={`group relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:py-2 sm:text-right ${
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

        {/* Center Yellow Circular Button: Instant Booking */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onQuickBook}
            aria-label="حجز موعد فوري"
            className="-mt-5 flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border-[3px] border-blue-700 bg-yellow-400 px-0.5 text-slate-950 shadow-lg transition-transform duration-150 hover:scale-[1.03] hover:bg-yellow-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 min-[380px]:-mt-6 min-[380px]:h-[72px] min-[380px]:w-[72px] min-[380px]:border-4 min-[380px]:px-1 sm:-mt-7 sm:h-[84px] sm:w-[84px]"
          >
            <CalendarClock className="h-4 w-4 text-slate-950 sm:h-5 sm:w-5" />
            <span className="whitespace-nowrap text-[9.5px] font-extrabold leading-tight text-slate-950 sm:text-[10.5px]">
              حجز موعد
            </span>
            <span className="text-[9.5px] font-bold leading-none text-slate-900 sm:text-[10px]">
              فوري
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
              className="group flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center text-blue-50 transition-colors duration-150 hover:bg-blue-600/65 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:py-2 sm:text-right"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-800/70 text-blue-100 transition-colors group-hover:bg-blue-800 sm:h-8 sm:w-8">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 w-full sm:flex-1">
                <p className="truncate text-[10px] font-bold leading-tight text-white sm:text-xs sm:leading-snug">
                  {item.title}
                </p>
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
