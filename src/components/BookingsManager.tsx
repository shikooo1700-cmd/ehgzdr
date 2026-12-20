import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  MessageCircle,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getTodayIso, useCurrentDateIso } from '../utils/dateSync.ts';
import type { BookingStatus, PatientBooking } from '../types/dental.ts';

const ALL_TIME_SLOTS = Array.from({ length: 32 }, (_, idx) => {
  const totalMinutes = 8 * 60 + idx * 30;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

const SATURDAY_FIRST_WEEKDAYS = [
  'السبت',
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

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

function formatArabicDateLabel(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const weekday = ARABIC_WEEKDAYS[d.getUTCDay()] ?? '';
  const monthName = ARABIC_MONTHS[d.getUTCMonth()] ?? '';
  return `${weekday} ${d.getUTCDate()} ${monthName} ${d.getUTCFullYear()}`;
}

function shiftIsoDays(isoDate: string, deltaDays: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? new Date(`${isoDate}T12:00:00Z`)
    : new Date(`${getTodayIso()}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  const yyyy = base.getUTCFullYear();
  const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(base.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getSaturdayStartOfWeek(isoDate: string): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? new Date(`${isoDate}T12:00:00Z`)
    : new Date(`${getTodayIso()}T12:00:00Z`);
  const offsetFromSaturday = (base.getUTCDay() + 1) % 7;
  return shiftIsoDays(isoDate, -offsetFromSaturday);
}

function getArabicWeekdayLabel(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return ARABIC_WEEKDAYS[d.getUTCDay()] ?? isoDate;
}

interface WeekCalendarCell {
  iso: string;
  dayNumber: number;
  isToday: boolean;
  weekday: string;
}

function buildWeekCells(weekStartIso: string, todayIso: string): WeekCalendarCell[] {
  return Array.from({ length: 7 }, (_, idx) => {
    const iso = shiftIsoDays(weekStartIso, idx);
    const d = new Date(`${iso}T12:00:00Z`);
    return {
      iso,
      dayNumber: d.getUTCDate(),
      isToday: iso === todayIso,
      weekday: SATURDAY_FIRST_WEEKDAYS[idx] ?? ARABIC_WEEKDAYS[d.getUTCDay()] ?? '',
    };
  });
}

function getStatusBadgeMeta(status: BookingStatus): {
  badgeClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'مؤكد':
      return {
        badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
        dotClass: 'bg-blue-600',
      };
    case 'في الانتظار':
      return {
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        dotClass: 'bg-amber-500',
      };
    case 'ملغي':
      return {
        badgeClass: 'border-red-200 bg-red-50 text-red-800',
        dotClass: 'bg-red-600',
      };
    case 'قيد الكشف':
      return {
        badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
        dotClass: 'bg-sky-500',
      };
    case 'مكتمل':
    default:
      return {
        badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
        dotClass: 'bg-indigo-600',
      };
  }
}

interface BookingsManagerProps {
  bookings: PatientBooking[];
  searchQuery: string;
  onOpenNewBooking: () => void;
  onSelectPatient?: (patientKey: string) => void;
  onRescheduleBooking: (id: string, payload: { date: string; timeSlot?: string }) => Promise<void>;
  onDeleteBooking: (id: string) => Promise<void>;
  onOpenWhatsAppReminder: (booking: PatientBooking, isConfirmation?: boolean) => void;
  hasMoreBookings?: boolean;
  loadingMoreBookings?: boolean;
  onLoadMoreBookings?: () => Promise<void>;
}

export function BookingsManager({
  bookings,
  searchQuery,
  onOpenNewBooking,
  onSelectPatient,
  onRescheduleBooking,
  onDeleteBooking,
  onOpenWhatsAppReminder,
  hasMoreBookings = false,
  loadingMoreBookings = false,
  onLoadMoreBookings,
}: BookingsManagerProps) {
  const { todayIso } = useCurrentDateIso();
  const prevTodayRef = useRef(todayIso);
  const [scheduleDisplay, setScheduleDisplay] = useState<'daily' | 'weekly'>('daily');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const defaultWeekStartIso = getSaturdayStartOfWeek(todayIso);
  const [selectedDayIso, setSelectedDayIso] = useState<string>(() => todayIso);
  const [weekStartIso, setWeekStartIso] = useState<string>(() => getSaturdayStartOfWeek(todayIso));

  useEffect(() => {
    const prevToday = prevTodayRef.current;
    if (prevToday === todayIso) return;
    prevTodayRef.current = todayIso;
    setSelectedDayIso((curr) => (curr === prevToday ? todayIso : curr));
    const prevDefaultWeek = getSaturdayStartOfWeek(prevToday);
    setWeekStartIso((curr) => (curr === prevDefaultWeek ? getSaturdayStartOfWeek(todayIso) : curr));
  }, [todayIso]);

  const [draggingBookingId, setDraggingBookingId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [calendarFeedback, setCalendarFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    undo?: { bookingId: string; prevDate: string; prevTimeSlot: string };
  } | null>(null);

  const [selectedCalendarBookingId, setSelectedCalendarBookingId] = useState<string | null>(null);
  const [modalEditDate, setModalEditDate] = useState<string>('');
  const [modalEditTimeSlot, setModalEditTimeSlot] = useState<string>('');
  const [modalSavingSchedule, setModalSavingSchedule] = useState(false);

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const baseFilteredBookings = useMemo(() => {
    if (!effectiveSearch) return bookings;
    return bookings.filter((b) => {
      const hay = `${b.patientName} ${b.patientPhone} ${b.procedure} ${b.timeSlot} ${b.doctorName} ${b.chairNumber} ${b.specialty ?? ''}`.toLowerCase();
      return hay.includes(effectiveSearch);
    });
  }, [bookings, effectiveSearch]);

  const weekCells = useMemo(() => buildWeekCells(weekStartIso, todayIso), [weekStartIso, todayIso]);

  const dailyBookings = useMemo(() => {
    return baseFilteredBookings
      .filter((b) => b.date === selectedDayIso)
      .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
  }, [baseFilteredBookings, selectedDayIso]);

  const calendarBookingsByDate = useMemo(() => {
    const grouped = new Map<string, PatientBooking[]>();
    for (const b of baseFilteredBookings) {
      const list = grouped.get(b.date);
      if (list) {
        list.push(b);
      } else {
        grouped.set(b.date, [b]);
      }
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
    }
    return grouped;
  }, [baseFilteredBookings]);

  const activeCalendarBooking = useMemo(
    () => bookings.find((b) => b.id === selectedCalendarBookingId) ?? null,
    [bookings, selectedCalendarBookingId]
  );

  const modalScheduleConflicts = useMemo(() => {
    if (!activeCalendarBooking || !modalEditDate || !modalEditTimeSlot) return [];
    if (activeCalendarBooking.status === 'ملغي') return [];
    return bookings.filter(
      (b) =>
        b.id !== activeCalendarBooking.id &&
        b.status !== 'ملغي' &&
        b.date === modalEditDate &&
        b.timeSlot === modalEditTimeSlot &&
        (b.doctorName === activeCalendarBooking.doctorName ||
          (Boolean(activeCalendarBooking.chairNumber) &&
            b.chairNumber === activeCalendarBooking.chairNumber))
    );
  }, [activeCalendarBooking, bookings, modalEditDate, modalEditTimeSlot]);

  function openCalendarBookingDetails(booking: PatientBooking) {
    setSelectedCalendarBookingId(booking.id);
    setModalEditDate(booking.date);
    setModalEditTimeSlot(booking.timeSlot);
    setConfirmDeleteId(null);
  }

  function shiftSelectedDay(deltaDays: number) {
    setSelectedDayIso((prev) => shiftIsoDays(prev, deltaDays));
  }

  function shiftWeek(deltaWeeks: number) {
    setWeekStartIso((prev) => shiftIsoDays(prev, deltaWeeks * 7));
  }

  async function handleDropBookingOnDate(bookingId: string, targetIso: string) {
    const targetBooking = bookings.find((b) => b.id === bookingId);
    if (!targetBooking) return;
    if (targetBooking.status === 'ملغي') {
      setCalendarFeedback({
        type: 'error',
        message: 'لا يمكن تغيير موعد حجز ملغي.',
      });
      return;
    }
    if (targetBooking.date === targetIso) return;

    const dropConflicts = bookings.filter(
      (b) =>
        b.id !== bookingId &&
        b.status !== 'ملغي' &&
        b.date === targetIso &&
        b.timeSlot === targetBooking.timeSlot &&
        (b.doctorName === targetBooking.doctorName ||
          (Boolean(targetBooking.chairNumber) && b.chairNumber === targetBooking.chairNumber))
    );
    const prevDate = targetBooking.date;
    const prevTimeSlot = targetBooking.timeSlot;
    setReschedulingId(bookingId);
    setCalendarFeedback(null);
    try {
      await onRescheduleBooking(bookingId, { date: targetIso });
      const conflictHint =
        dropConflicts.length > 0
          ? ` — تحذير: يوجد تعارض في نفس التوقيت (${targetBooking.timeSlot}) لنفس الطبيب أو كرسي العيادة (${dropConflicts[0].patientName}).`
          : '';
      setCalendarFeedback({
        type: 'success',
        message: `تم نقل موعد «${targetBooking.patientName}» إلى ${formatArabicDateLabel(targetIso)} (${targetBooking.timeSlot}).${conflictHint}`,
        undo: {
          bookingId,
          prevDate,
          prevTimeSlot,
        },
      });
    } catch (err) {
      setCalendarFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر نقل الموعد إلى اليوم المحدد.',
      });
    } finally {
      setReschedulingId(null);
    }
  }

  async function handleUndoReschedule() {
    const undo = calendarFeedback?.undo;
    if (!undo) return;
    setReschedulingId(undo.bookingId);
    try {
      await onRescheduleBooking(undo.bookingId, {
        date: undo.prevDate,
        timeSlot: undo.prevTimeSlot,
      });
      setCalendarFeedback({
        type: 'success',
        message: `تمت استعادة الموعد إلى ${formatArabicDateLabel(undo.prevDate)} (${undo.prevTimeSlot}).`,
      });
    } catch (err) {
      setCalendarFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر التراجع عن تغيير الموعد.',
      });
    } finally {
      setReschedulingId(null);
    }
  }

  async function handleModalSaveSchedule(e: FormEvent) {
    e.preventDefault();
    if (!activeCalendarBooking || !modalEditDate) return;
    if (activeCalendarBooking.status === 'ملغي') return;
    if (
      modalEditDate === activeCalendarBooking.date &&
      modalEditTimeSlot === activeCalendarBooking.timeSlot
    ) {
      setSelectedCalendarBookingId(null);
      return;
    }
    const prevDate = activeCalendarBooking.date;
    const prevTimeSlot = activeCalendarBooking.timeSlot;
    setModalSavingSchedule(true);
    try {
      await onRescheduleBooking(activeCalendarBooking.id, {
        date: modalEditDate,
        timeSlot: modalEditTimeSlot || activeCalendarBooking.timeSlot,
      });
      setCalendarFeedback({
        type: 'success',
        message: `تم تحديث موعد «${activeCalendarBooking.patientName}» إلى ${formatArabicDateLabel(modalEditDate)} (${modalEditTimeSlot}).`,
        undo: {
          bookingId: activeCalendarBooking.id,
          prevDate,
          prevTimeSlot,
        },
      });
      setSelectedCalendarBookingId(null);
    } catch (err) {
      setCalendarFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تحديث الموعد.',
      });
    } finally {
      setModalSavingSchedule(false);
    }
  }

  const selectedDayWeekday = getArabicWeekdayLabel(selectedDayIso);
  const isSelectedToday = selectedDayIso === todayIso;
  const isCurrentWeek = weekStartIso === defaultWeekStartIso;
  const weekActiveCount = weekCells.reduce((sum, cell) => {
    const dayItems = calendarBookingsByDate.get(cell.iso) ?? [];
    return sum + dayItems.filter((b) => b.status !== 'ملغي').length;
  }, 0);

  return (
    <div className="space-y-5">
      {/* Schedule Header & Display Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-sm font-bold text-blue-900 whitespace-nowrap">
            جدول المواعيد
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1"
            role="group"
            aria-label="طريقة عرض المواعيد"
          >
            <button
              type="button"
              onClick={() => setScheduleDisplay('daily')}
              aria-pressed={scheduleDisplay === 'daily'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                scheduleDisplay === 'daily'
                  ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>يومي</span>
            </button>
            <button
              type="button"
              onClick={() => setScheduleDisplay('weekly')}
              aria-pressed={scheduleDisplay === 'weekly'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                scheduleDisplay === 'weekly'
                  ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              <span>أسبوعي</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNewBooking}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>حجز جديد</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
          {/* Top Navigation Row (Daily / Weekly) */}
          {scheduleDisplay === 'daily' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(-1)}
                    aria-label="اليوم السابق"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                    <span>السابق</span>
                  </button>
                  <span className="min-w-[110px] px-3 text-center font-display text-sm font-bold text-slate-900">
                    {isSelectedToday ? `اليوم (${selectedDayWeekday})` : selectedDayWeekday}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftSelectedDay(1)}
                    aria-label="اليوم التالي"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <span>التالي</span>
                    <ChevronLeft className="h-4 w-4 text-slate-500" />
                  </button>
                </div>

                {!isSelectedToday && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayIso(todayIso)}
                    className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
                  >
                    اليوم
                  </button>
                )}

                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                  {dailyBookings.length} {dailyBookings.length === 1 ? 'موعد' : 'مواعيد'}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => shiftWeek(-1)}
                    aria-label="الأسبوع السابق"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                    <span>السابق</span>
                  </button>
                  <span className="min-w-[120px] px-3 text-center font-display text-sm font-bold text-slate-900">
                    {isCurrentWeek ? 'هذا الأسبوع' : 'جدول الأسبوع'}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftWeek(1)}
                    aria-label="الأسبوع التالي"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <span>التالي</span>
                    <ChevronLeft className="h-4 w-4 text-slate-500" />
                  </button>
                </div>

                {!isCurrentWeek && (
                  <button
                    type="button"
                    onClick={() => setWeekStartIso(defaultWeekStartIso)}
                    className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
                  >
                    هذا الأسبوع
                  </button>
                )}

                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                  {weekActiveCount} {weekActiveCount === 1 ? 'موعد' : 'مواعيد'}
                </span>

                <span className="text-xs text-slate-500">
                  اسحب أي حجز وأفلته في يوم آخر لتغيير موعده مباشرة
                </span>
              </div>
            </div>
          )}

          {/* Drag-and-drop Feedback Banner */}
          {calendarFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
                calendarFeedback.type === 'success'
                  ? 'border-sky-200 bg-sky-50 text-sky-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {calendarFeedback.type === 'success' ? (
                  <Check className="h-4 w-4 shrink-0 text-sky-700" />
                ) : (
                  <X className="h-4 w-4 shrink-0 text-rose-700" />
                )}
                <span>{calendarFeedback.message}</span>
              </div>
              <div className="flex items-center gap-2">
                {calendarFeedback.undo && (
                  <button
                    type="button"
                    onClick={() => void handleUndoReschedule()}
                    disabled={Boolean(reschedulingId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100/60 disabled:opacity-60 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>تراجع</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCalendarFeedback(null)}
                  aria-label="إغلاق التنبيه"
                  className="rounded-lg p-1 text-slate-500 hover:bg-white/70 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {scheduleDisplay === 'weekly' ? (
            /* Weekly 7-Day Drag-and-Drop Grid */
            <div className="clinical-surface overflow-hidden rounded-2xl">
              <div className="overflow-x-auto">
                <div className="min-w-[840px]">
                  {/* Weekday Header */}
                  <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/90">
                    {weekCells.map((cell) => (
                      <div
                        key={cell.iso}
                        className={`border-l border-slate-200/70 px-3 py-2.5 text-center text-xs font-bold last:border-l-0 ${
                          cell.isToday ? 'bg-blue-50/70 text-blue-900' : 'text-slate-700'
                        }`}
                      >
                        {cell.weekday}
                        {cell.isToday ? ' (اليوم)' : ''}
                      </div>
                    ))}
                  </div>

                  {/* Weekly Day Columns */}
                  <div className="grid grid-cols-7 divide-x divide-x-reverse divide-slate-200/70">
                    {weekCells.map((cell) => {
                      const dayBookings = calendarBookingsByDate.get(cell.iso) ?? [];
                      const isDropTarget = dragOverDate === cell.iso && draggingBookingId !== null;
                      const activeCount = dayBookings.filter((b) => b.status !== 'ملغي').length;

                      return (
                        <div
                          key={cell.iso}
                          onDragOver={(e) => {
                            if (!draggingBookingId) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverDate !== cell.iso) {
                              setDragOverDate(cell.iso);
                            }
                          }}
                          onDragLeave={(e) => {
                            if (
                              !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                              dragOverDate === cell.iso
                            ) {
                              setDragOverDate(null);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const droppedId =
                              e.dataTransfer.getData('text/plain') || draggingBookingId;
                            setDraggingBookingId(null);
                            setDragOverDate(null);
                            if (droppedId) {
                              void handleDropBookingOnDate(droppedId, cell.iso);
                            }
                          }}
                          className={`flex min-h-[260px] flex-col p-2 transition-colors ${
                            isDropTarget
                              ? 'bg-blue-50/80 ring-2 ring-inset ring-blue-600'
                              : cell.isToday
                                ? 'bg-blue-50/30'
                                : 'bg-white'
                          }`}
                        >
                          {/* Day Column Header */}
                          <div className="mb-2 flex items-center justify-between gap-1 px-0.5">
                            <span
                              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-bold tabular-nums ${
                                cell.isToday
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {cell.dayNumber}
                            </span>

                            {activeCount > 0 && (
                              <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-500">
                                {activeCount} {activeCount === 1 ? 'موعد' : 'مواعيد'}
                              </span>
                            )}
                          </div>

                          {/* Draggable Appointment Cards */}
                          <div className="flex-1 space-y-1.5">
                            {dayBookings.map((booking) => {
                              const isCancelled = booking.status === 'ملغي';
                              const isDragging = draggingBookingId === booking.id;
                              const isBusy = reschedulingId === booking.id;
                              const canDrag = !isCancelled && !isBusy;
                              const statusMeta = getStatusBadgeMeta(booking.status);

                              return (
                                <div
                                  key={booking.id}
                                  draggable={canDrag}
                                  onDragStart={(e) => {
                                    if (!canDrag) {
                                      e.preventDefault();
                                      return;
                                    }
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', booking.id);
                                    setDraggingBookingId(booking.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingBookingId(null);
                                    setDragOverDate(null);
                                  }}
                                  onClick={() => openCalendarBookingDetails(booking)}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openCalendarBookingDetails(booking);
                                    }
                                  }}
                                  title={
                                    isCancelled
                                      ? `${booking.patientName} (${booking.timeSlot}) — ${booking.status}`
                                      : `${booking.patientName} (${booking.status}) · ${booking.timeSlot} · اسحب للنقل ليوم آخر أو اضغط للتفاصيل`
                                  }
                                  className={`group rounded-lg border px-2 py-1.5 text-right transition-all ${
                                    isCancelled
                                      ? 'border-rose-200/70 bg-rose-50/40 text-slate-500 opacity-85'
                                      : 'border-slate-200/90 bg-white text-slate-900 hover:border-blue-400'
                                  } ${
                                    canDrag
                                      ? 'cursor-grab active:cursor-grabbing'
                                      : 'cursor-pointer'
                                  } ${isDragging ? 'opacity-45 ring-2 ring-blue-600' : ''} ${
                                    isBusy ? 'opacity-60' : ''
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono text-[11px] font-bold tabular-nums text-slate-800">
                                      {booking.timeSlot}
                                    </span>
                                    {canDrag && (
                                      <GripVertical className="h-3 w-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100" />
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                                    <p
                                      className={`min-w-0 truncate text-xs font-semibold ${
                                        isCancelled ? 'line-through text-slate-500' : 'text-slate-900'
                                      }`}
                                    >
                                      {booking.patientName}
                                    </p>
                                    <span
                                      className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold leading-none whitespace-nowrap ${statusMeta.badgeClass}`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                      />
                                      <span>{booking.status}</span>
                                    </span>
                                  </div>
                                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                                    {booking.procedure}
                                  </p>
                                </div>
                              );
                            })}

                            {isDropTarget && dayBookings.length === 0 && (
                              <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-blue-500 bg-white/70 text-[11px] font-semibold text-blue-800">
                                أفلت الموعد هنا
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Daily Schedule Table */}
              <div className="clinical-surface overflow-hidden rounded-2xl">
                {dailyBookings.length === 0 ? (
                  <div className="p-10 text-center">
                    <CalendarDays className="mx-auto mb-2.5 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-semibold text-slate-800">
                      لا توجد حجوزات مسجلة في هذا اليوم
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={onOpenNewBooking}
                        className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        حجز موعد جديد
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-sm">
                      <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3.5 whitespace-nowrap">الموعد</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">المريض</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">الطبيب المعالج</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">العيادة</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">الإجراء</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dailyBookings.map((booking) => {
                          const statusMeta = getStatusBadgeMeta(booking.status);
                          const [rawDoctorName, rawDoctorSpecialty] = booking.doctorName
                            .split('—')
                            .map((part) => part.trim());
                          const doctorDisplay = rawDoctorName || 'غير محدد';
                          const specialtyDisplay =
                            booking.specialty?.trim() || rawDoctorSpecialty || '';
                          return (
                          <tr key={booking.id} className="transition-colors hover:bg-slate-50/80">
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-900">
                                {booking.timeSlot}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex flex-wrap items-center gap-2">
                                {onSelectPatient ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectPatient(
                                        booking.patientPhone.trim() || booking.patientName.trim()
                                      )
                                    }
                                    className="text-right text-sm font-semibold text-slate-900 underline-offset-4 hover:text-blue-700 hover:underline"
                                  >
                                    {booking.patientName}
                                  </button>
                                ) : (
                                  <span className="font-semibold text-slate-900">
                                    {booking.patientName}
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                  />
                                  <span>{booking.status}</span>
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                                {booking.patientPhone}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <div className="text-xs font-semibold text-slate-900">
                                {doctorDisplay}
                              </div>
                              {specialtyDisplay && (
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {specialtyDisplay}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-middle text-xs font-medium text-slate-700 whitespace-nowrap">
                              {booking.chairNumber || 'عيادة 1'}
                            </td>
                            <td className="px-4 py-3.5 align-middle text-xs font-medium text-slate-800">
                              <div>{booking.procedure}</div>
                              {booking.visitType && booking.visitType !== booking.procedure && (
                                <span className="mt-0.5 block text-[11px] font-medium text-blue-700">
                                  {booking.visitType}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenWhatsAppReminder(booking, booking.status === 'مؤكد')
                                  }
                                  aria-label={`تذكير واتساب ${booking.patientName}`}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                    booking.whatsappReminderSent
                                      ? 'border-sky-200 bg-sky-50 text-sky-800'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-800'
                                  }`}
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>{booking.whatsappReminderSent ? 'تم' : 'واتساب'}</span>
                                </button>

                                  {confirmDeleteId === booking.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onDeleteBooking(booking.id);
                                          setConfirmDeleteId(null);
                                        }}
                                        className="rounded-lg bg-rose-600 px-2 py-1 text-xs font-medium text-white hover:bg-rose-700"
                                      >
                                        حذف
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                                      >
                                        إلغاء
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(booking.id)}
                                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                                      aria-label="حذف الحجز"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {hasMoreBookings && onLoadMoreBookings && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => void onLoadMoreBookings()}
                disabled={loadingMoreBookings}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                {loadingMoreBookings ? 'جاري تحميل مواعيد أقدم...' : 'تحميل مواعيد أقدم'}
              </button>
            </div>
          )}
        </div>

      {/* Booking Quick Details & Manual Reschedule Modal (opened from Calendar View) */}
      {activeCalendarBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setSelectedCalendarBookingId(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {onSelectPatient ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCalendarBookingId(null);
                        onSelectPatient(
                          activeCalendarBooking.patientPhone.trim() ||
                            activeCalendarBooking.patientName.trim()
                        );
                      }}
                      className="text-right font-display text-base font-bold text-slate-900 underline-offset-4 hover:text-blue-700 hover:underline"
                    >
                      {activeCalendarBooking.patientName}
                    </button>
                  ) : (
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {activeCalendarBooking.patientName}
                    </h3>
                  )}
                </div>
                <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                  {activeCalendarBooking.patientPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCalendarBookingId(null)}
                aria-label="إغلاق تفاصيل الموعد"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">{activeCalendarBooking.procedure}</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  {activeCalendarBooking.doctorName.split('—')[0].trim()}
                  <span aria-hidden="true"> · </span>
                  {activeCalendarBooking.chairNumber || 'عيادة 1'}
                </p>
                {activeCalendarBooking.notes && (
                  <p className="mt-1 text-slate-500">{activeCalendarBooking.notes}</p>
                )}
              </div>

              {activeCalendarBooking.status !== 'ملغي' ? (
                <form onSubmit={handleModalSaveSchedule} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        تاريخ الموعد
                      </label>
                      <input
                        type="date"
                        required
                        value={modalEditDate}
                        onChange={(e) => setModalEditDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        الساعة
                      </label>
                      <select
                        value={modalEditTimeSlot}
                        onChange={(e) => setModalEditTimeSlot(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                      >
                        {!ALL_TIME_SLOTS.includes(modalEditTimeSlot) && modalEditTimeSlot && (
                          <option value={modalEditTimeSlot}>{modalEditTimeSlot}</option>
                        )}
                        {ALL_TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {modalScheduleConflicts.length > 0 && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3 py-2.5 text-xs text-amber-950"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div className="min-w-0 space-y-1">
                        <p className="font-bold">
                          تحذير: يوجد تعارض في هذا التوقيت للطبيب أو على كرسي العيادة
                        </p>
                        {modalScheduleConflicts.map((c) => (
                          <p key={c.id} className="text-[11px] text-amber-900">
                            حجز مسبق للمريض «{c.patientName}» · {c.doctorName.split('—')[0].trim()} ·{' '}
                            {c.chairNumber}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenWhatsAppReminder(
                          activeCalendarBooking,
                          activeCalendarBooking.status === 'مؤكد'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-600 hover:text-sky-800 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>واتساب</span>
                    </button>

                    <button
                      type="submit"
                      disabled={modalSavingSchedule}
                      className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                    >
                      {modalSavingSchedule ? 'جاري الحفظ...' : 'حفظ الموعد'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
                  هذا الحجز ملغي ولا يمكن تعديل تاريخه.
                </p>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                {onSelectPatient ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCalendarBookingId(null);
                      onSelectPatient(
                        activeCalendarBooking.patientPhone.trim() ||
                          activeCalendarBooking.patientName.trim()
                      );
                    }}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    فتح ملف المريض الكامل
                  </button>
                ) : (
                  <span />
                )}

                {confirmDeleteId === activeCalendarBooking.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteBooking(activeCalendarBooking.id);
                        setConfirmDeleteId(null);
                        setSelectedCalendarBookingId(null);
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      تأكيد الحذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                    >
                      تراجع
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeCalendarBooking.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف الحجز</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
