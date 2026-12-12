import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  Package,
  RotateCcw,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { TODAY_ISO } from '../data/seedData.ts';
import type { NavSection, WorkspaceData } from '../types/dental.ts';
import type { RequestsTab } from './RequestsTracker.tsx';

export type AlertTone = 'critical' | 'warning' | 'info' | 'teal';

export type ClinicAlertAction =
  | { kind: 'navigate'; section: NavSection }
  | { kind: 'requests'; tab: RequestsTab }
  | { kind: 'patient'; patientKey: string };

export interface ClinicAlertItem {
  id: string;
  tone: AlertTone;
  category: string;
  title: string;
  subtitle: string;
  meta: string;
  actionLabel: string;
  action: ClinicAlertAction;
  dismissible: boolean;
}

interface ClinicAlertsSectionProps {
  alerts: ClinicAlertItem[];
  hasDismissedAlerts: boolean;
  onDismissAlert: (id: string) => void;
  onRestoreAlerts: () => void;
  onExecuteAction: (action: ClinicAlertAction) => void;
}

const TONE_CARD_STYLES: Record<AlertTone, string> = {
  critical: 'border-rose-200/90 bg-rose-50/45 hover:border-rose-300',
  warning: 'border-amber-200/90 bg-amber-50/45 hover:border-amber-300',
  info: 'border-sky-200/85 bg-sky-50/40 hover:border-sky-300',
  teal: 'border-teal-200/85 bg-teal-50/40 hover:border-teal-300',
};

const TONE_ICON_STYLES: Record<AlertTone, string> = {
  critical: 'bg-rose-100/90 text-rose-700',
  warning: 'bg-amber-100/90 text-amber-800',
  info: 'bg-sky-100/90 text-sky-700',
  teal: 'bg-teal-100/90 text-teal-800',
};

const TONE_LABEL_STYLES: Record<AlertTone, string> = {
  critical: 'text-rose-800',
  warning: 'text-amber-900',
  info: 'text-sky-800',
  teal: 'text-teal-900',
};

function getAlertIcon(id: string) {
  if (id === 'offline') return WifiOff;
  if (id.startsWith('mnt-')) return Wrench;
  if (id.startsWith('bk-')) return CalendarClock;
  if (id.startsWith('lab-')) return FlaskConical;
  if (id.startsWith('sup-')) return Package;
  return AlertTriangle;
}

function getLocalTodayIso(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeClinicAlerts(
  workspace: WorkspaceData,
  isOnline: boolean
): ClinicAlertItem[] {
  const items: ClinicAlertItem[] = [];
  const localTodayIso = getLocalTodayIso();

  if (!isOnline) {
    items.push({
      id: 'offline',
      tone: 'warning',
      category: 'الاتصال',
      title: 'وضع عدم الاتصال',
      subtitle: 'تُعرض البيانات المخزنة مؤقتاً حتى عودة الشبكة.',
      meta: 'مزامنة متوقفة',
      actionLabel: 'المواعيد',
      action: { kind: 'navigate', section: 'bookings' },
      dismissible: false,
    });
  }

  const urgencyRank: Record<string, number> = {
    'طارئ': 0,
    'عاجل': 1,
    'صيانة دورية': 2,
  };

  const openTickets = [...workspace.maintenanceTickets]
    .filter((t) => t.status !== 'مكتمل')
    .sort((a, b) => (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9));

  for (const ticket of openTickets.slice(0, 2)) {
    items.push({
      id: `mnt-${ticket.id}`,
      tone: ticket.urgency === 'طارئ' ? 'critical' : 'warning',
      category: `صيانة · ${ticket.urgency}`,
      title: ticket.equipmentType,
      subtitle: ticket.companyName,
      meta: `${ticket.preferredDate} · ${ticket.status}`,
      actionLabel: 'متابعة',
      action: { kind: 'requests', tab: 'maintenance' },
      dismissible: true,
    });
  }

  const waitingToday = workspace.bookings
    .filter(
      (b) =>
        (b.date === TODAY_ISO || b.date === localTodayIso) && b.status === 'في الانتظار'
    )
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  for (const booking of waitingToday.slice(0, 2)) {
    items.push({
      id: `bk-${booking.id}`,
      tone: 'teal',
      category: 'في الانتظار',
      title: booking.patientName,
      subtitle: `${booking.chairNumber} · ${booking.procedure}`,
      meta: `اليوم ${booking.timeSlot}`,
      actionLabel: 'الملف',
      action: {
        kind: 'patient',
        patientKey: booking.patientPhone.trim() || booking.patientName.trim(),
      },
      dismissible: true,
    });
  }

  const activeLabs = workspace.labOrders.filter((l) => l.status !== 'تم الاستلام');
  for (const order of activeLabs.slice(0, 1)) {
    items.push({
      id: `lab-${order.id}`,
      tone: 'info',
      category: 'طلب معمل',
      title: order.patientName,
      subtitle: order.labName,
      meta: `تسليم ${order.dueDate} · ${order.status}`,
      actionLabel: 'المعامل',
      action: { kind: 'requests', tab: 'labs' },
      dismissible: true,
    });
  }

  const activeSupplies = workspace.supplyOrders.filter((o) => o.status !== 'تم التسليم');
  for (const order of activeSupplies.slice(0, 1)) {
    items.push({
      id: `sup-${order.id}`,
      tone: 'info',
      category: 'توريد خامات',
      title: order.supplierName,
      subtitle: `${order.items.length} أصناف · ${order.totalAmount.toLocaleString('en-US')} ج.م`,
      meta: order.status,
      actionLabel: 'الطلبات',
      action: { kind: 'requests', tab: 'supplies' },
      dismissible: true,
    });
  }

  return items;
}

export function ClinicAlertsSection({
  alerts,
  hasDismissedAlerts,
  onDismissAlert,
  onRestoreAlerts,
  onExecuteAction,
}: ClinicAlertsSectionProps) {
  return (
    <section
      aria-label="التنبيهات السريعة"
      className="clinical-surface overflow-hidden rounded-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              alerts.length > 0
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {alerts.length > 0 ? (
              <Bell className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              تنبيهات العيادة والمتابعة
            </h2>
            <p className="text-[11px] text-slate-500">
              {alerts.length > 0
                ? `${alerts.length} تنبيهات نشطة تتطلب المتابعة`
                : 'لا توجد تنبيهات نشطة — جميع الطلبات والمهام مستقرة'}
            </p>
          </div>
        </div>

        {hasDismissedAlerts && (
          <button
            type="button"
            onClick={onRestoreAlerts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:border-teal-500/50 hover:bg-teal-50/60 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إظهار كل التنبيهات</span>
          </button>
        )}
      </div>

      {alerts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
          {alerts.map((alert) => {
            const Icon = getAlertIcon(alert.id);
            return (
              <div
                key={alert.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${TONE_CARD_STYLES[alert.tone]}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${TONE_ICON_STYLES[alert.tone]}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className={`truncate text-[11px] font-bold ${TONE_LABEL_STYLES[alert.tone]}`}
                      >
                        {alert.category}
                      </span>
                    </div>

                    {alert.dismissible && (
                      <button
                        type="button"
                        onClick={() => onDismissAlert(alert.id)}
                        aria-label={`إغلاق تنبيه ${alert.title}`}
                        className="shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-white/80 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <p
                    className="mt-2 truncate text-xs font-bold text-slate-900"
                    title={alert.title}
                  >
                    {alert.title}
                  </p>
                  <p
                    className="mt-0.5 truncate text-[11px] text-slate-600"
                    title={alert.subtitle}
                  >
                    {alert.subtitle}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-900/5 pt-2">
                  <span className="truncate font-mono text-[10px] font-medium tabular-nums text-slate-500">
                    {alert.meta}
                  </span>
                  <button
                    type="button"
                    onClick={() => onExecuteAction(alert.action)}
                    className="shrink-0 text-[11px] font-bold text-teal-800 hover:text-teal-950 hover:underline whitespace-nowrap"
                  >
                    {alert.actionLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
