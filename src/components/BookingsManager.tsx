import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Globe,
  GripVertical,
  MessageCircle,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getTodayIso, useCurrentDateIso } from '../utils/dateSync.ts';
import type {
  BookingStatus,
  ClinicDoctorMember,
  PatientBooking,
} from '../types/dental.ts';

const ALL_BOOKING_STATUSES: BookingStatus[] = [
  'في الانتظار',
  'مؤكد',
  'قيد الكشف',
  'مكتمل',
  'ملغي',
];

function normalizeFilterKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseBookingDoctorParts(doctorName: string): {
  name: string;
  specialty: string;
} {
  const parts = doctorName.split('—').map((part) => part.trim());
  return {
    name: parts[0] || '',
    specialty: parts.slice(1).join(' — ').trim(),
  };
}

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
  clinicDoctors?: ClinicDoctorMember[];
  currentDoctorName?: string;
  currentDoctorSpecialty?: string;
  searchQuery: string;
  onOpenNewBooking: () => void;
  onSelectPatient?: (patientKey: string) => void;
  onUpdateBookingStatus?: (id: string, status: BookingStatus) => Promise<void>;
  onRescheduleBooking: (id: string, payload: { date: string; timeSlot?: string }) => Promise<void>;
  onDeleteBooking: (id: string) => Promise<void>;
  onOpenWhatsAppReminder: (booking: PatientBooking, isConfirmation?: boolean) => void;
  canDeleteBookings?: boolean;
  hasMoreBookings?: boolean;
  loadingMoreBookings?: boolean;
  onLoadMoreBookings?: () => Promise<void>;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onTestSound?: () => void;
  highlightedBookingId?: string | null;
}

export function BookingsManager({
  bookings,
  clinicDoctors = [],
  currentDoctorName,
  currentDoctorSpecialty,
  searchQuery,
  onOpenNewBooking,
  onSelectPatient,
  onUpdateBookingStatus,
  onRescheduleBooking,
  onDeleteBooking,
  onOpenWhatsAppReminder,
  canDeleteBookings = true,
  hasMoreBookings = false,
  loadingMoreBookings = false,
  onLoadMoreBookings,
  soundEnabled = true,
  onToggleSound,
  onTestSound,
  highlightedBookingId = null,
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

  const [selectedSpecialtyFilter, setSelectedSpecialtyFilter] = useState<string>('all');
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | BookingStatus>('all');
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<
    'all' | 'حجز إلكتروني' | 'استقبال العيادة'
  >('all');
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const effectiveSearch = searchQuery.trim().toLowerCase();

  const doctorSpecialtyMap = useMemo(() => {
    const map = new Map<string, string>();
    if (currentDoctorName?.trim() && currentDoctorSpecialty?.trim()) {
      map.set(normalizeFilterKey(currentDoctorName), currentDoctorSpecialty.trim());
    }
    for (const member of clinicDoctors) {
      if (member.name?.trim() && member.specialty?.trim()) {
        map.set(normalizeFilterKey(member.name), member.specialty.trim());
      }
    }
    return map;
  }, [clinicDoctors, currentDoctorName, currentDoctorSpecialty]);

  const getBookingDoctorMeta = useMemo(() => {
    return (booking: PatientBooking) => {
      const parsed = parseBookingDoctorParts(booking.doctorName || '');
      const doctorLabel = parsed.name || 'غير محدد';
      const doctorKey = normalizeFilterKey(doctorLabel);
      const specialtyLabel =
        booking.specialty?.trim() ||
        parsed.specialty ||
        doctorSpecialtyMap.get(doctorKey) ||
        '';
      const specialtyKey = specialtyLabel ? normalizeFilterKey(specialtyLabel) : '';
      return { doctorLabel, doctorKey, specialtyLabel, specialtyKey };
    };
  }, [doctorSpecialtyMap]);

  const weekCells = useMemo(() => buildWeekCells(weekStartIso, todayIso), [weekStartIso, todayIso]);

  const searchFilteredBookings = useMemo(() => {
    if (!effectiveSearch) return bookings;
    return bookings.filter((b) => {
      const meta = getBookingDoctorMeta(b);
      const hay = `${b.patientName} ${b.patientPhone} ${b.procedure} ${b.timeSlot} ${b.doctorName} ${b.chairNumber} ${meta.specialtyLabel}`.toLowerCase();
      return hay.includes(effectiveSearch);
    });
  }, [bookings, effectiveSearch, getBookingDoctorMeta]);

  const activeWindowDateSet = useMemo(() => {
    if (scheduleDisplay === 'daily') {
      return new Set([selectedDayIso]);
    }
    return new Set(weekCells.map((cell) => cell.iso));
  }, [scheduleDisplay, selectedDayIso, weekCells]);

  const windowBookings = useMemo(() => {
    return searchFilteredBookings.filter((b) => activeWindowDateSet.has(b.date));
  }, [searchFilteredBookings, activeWindowDateSet]);

  const specialtyOptions = useMemo(() => {
    const labelsByKey = new Map<string, string>();
    const addLabel = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean) return;
      const key = normalizeFilterKey(clean);
      if (!labelsByKey.has(key)) labelsByKey.set(key, clean);
    };

    if (currentDoctorSpecialty?.trim()) addLabel(currentDoctorSpecialty);
    for (const member of clinicDoctors) addLabel(member.specialty);
    for (const b of bookings) {
      addLabel(getBookingDoctorMeta(b).specialtyLabel);
    }

    const counts = new Map<string, number>();
    let totalMatchingDoctor = 0;
    for (const b of windowBookings) {
      if (scheduleDisplay === 'weekly' && b.status === 'ملغي') continue;
      const meta = getBookingDoctorMeta(b);
      if (selectedDoctorFilter !== 'all' && meta.doctorKey !== selectedDoctorFilter) {
        continue;
      }
      totalMatchingDoctor += 1;
      if (meta.specialtyKey) {
        counts.set(meta.specialtyKey, (counts.get(meta.specialtyKey) ?? 0) + 1);
      }
    }

    const items = Array.from(labelsByKey.entries()).map(([key, label]) => ({
      key,
      label,
      count: counts.get(key) ?? 0,
    }));

    return { items, totalCount: totalMatchingDoctor };
  }, [
    bookings,
    clinicDoctors,
    currentDoctorSpecialty,
    getBookingDoctorMeta,
    scheduleDisplay,
    selectedDoctorFilter,
    windowBookings,
  ]);

  const doctorOptions = useMemo(() => {
    const infoByKey = new Map<string, { label: string; specialty: string; specialtyKey: string }>();
    const addDoctor = (rawName?: string, rawSpecialty?: string) => {
      const cleanName = rawName?.trim();
      if (!cleanName) return;
      const key = normalizeFilterKey(cleanName);
      const cleanSpec = rawSpecialty?.trim() || doctorSpecialtyMap.get(key) || '';
      const existing = infoByKey.get(key);
      if (!existing) {
        infoByKey.set(key, {
          label: cleanName,
          specialty: cleanSpec,
          specialtyKey: cleanSpec ? normalizeFilterKey(cleanSpec) : '',
        });
      } else if (!existing.specialty && cleanSpec) {
        infoByKey.set(key, {
          ...existing,
          specialty: cleanSpec,
          specialtyKey: normalizeFilterKey(cleanSpec),
        });
      }
    };

    if (currentDoctorName?.trim()) addDoctor(currentDoctorName, currentDoctorSpecialty);
    for (const member of clinicDoctors) addDoctor(member.name, member.specialty);
    for (const b of bookings) {
      const meta = getBookingDoctorMeta(b);
      if (meta.doctorLabel !== 'غير محدد') {
        addDoctor(meta.doctorLabel, meta.specialtyLabel);
      }
    }

    const counts = new Map<string, number>();
    let totalMatchingSpecialty = 0;
    for (const b of windowBookings) {
      if (scheduleDisplay === 'weekly' && b.status === 'ملغي') continue;
      const meta = getBookingDoctorMeta(b);
      if (selectedSpecialtyFilter !== 'all' && meta.specialtyKey !== selectedSpecialtyFilter) {
        continue;
      }
      totalMatchingSpecialty += 1;
      counts.set(meta.doctorKey, (counts.get(meta.doctorKey) ?? 0) + 1);
    }

    const items = Array.from(infoByKey.entries())
      .map(([key, info]) => ({
        key,
        label: info.label,
        specialty: info.specialty,
        specialtyKey: info.specialtyKey,
        count: counts.get(key) ?? 0,
      }))
      .filter((item) => {
        if (selectedSpecialtyFilter === 'all') return true;
        return item.specialtyKey === selectedSpecialtyFilter || item.count > 0 || item.key === selectedDoctorFilter;
      });

    return { items, totalCount: totalMatchingSpecialty };
  }, [
    bookings,
    clinicDoctors,
    currentDoctorName,
    currentDoctorSpecialty,
    doctorSpecialtyMap,
    getBookingDoctorMeta,
    scheduleDisplay,
    selectedDoctorFilter,
    selectedSpecialtyFilter,
    windowBookings,
  ]);

  const pendingOnlineBookings = useMemo(() => {
    return bookings
      .filter((b) => b.source === 'حجز إلكتروني' && b.status === 'في الانتظار')
      .sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
  }, [bookings]);

  const selectedDayOnlineBookings = useMemo(() => {
    return bookings
      .filter(
        (b) => b.date === selectedDayIso && b.source === 'حجز إلكتروني' && b.status !== 'ملغي'
      )
      .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
  }, [bookings, selectedDayIso]);

  const selectedDayOnlineCount = selectedDayOnlineBookings.length;

  const upcomingOtherDayOnlineBookings = useMemo(() => {
    return bookings
      .filter(
        (b) =>
          b.source === 'حجز إلكتروني' &&
          b.status !== 'ملغي' &&
          b.date >= todayIso &&
          b.date !== selectedDayIso
      )
      .sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
  }, [bookings, selectedDayIso, todayIso]);

  const statusCounts = useMemo(() => {
    const counts = new Map<BookingStatus, number>();
    let total = 0;
    for (const b of windowBookings) {
      const meta = getBookingDoctorMeta(b);
      if (selectedSpecialtyFilter !== 'all' && meta.specialtyKey !== selectedSpecialtyFilter) continue;
      if (selectedDoctorFilter !== 'all' && meta.doctorKey !== selectedDoctorFilter) continue;
      if (selectedSourceFilter !== 'all' && b.source !== selectedSourceFilter) continue;
      total += 1;
      counts.set(b.status, (counts.get(b.status) ?? 0) + 1);
    }
    return { total, counts };
  }, [
    getBookingDoctorMeta,
    selectedDoctorFilter,
    selectedSourceFilter,
    selectedSpecialtyFilter,
    windowBookings,
  ]);

  const sourceCounts = useMemo(() => {
    let total = 0;
    let online = 0;
    let reception = 0;
    for (const b of windowBookings) {
      const meta = getBookingDoctorMeta(b);
      if (selectedSpecialtyFilter !== 'all' && meta.specialtyKey !== selectedSpecialtyFilter) continue;
      if (selectedDoctorFilter !== 'all' && meta.doctorKey !== selectedDoctorFilter) continue;
      if (selectedStatusFilter !== 'all' && b.status !== selectedStatusFilter) continue;
      total += 1;
      if (b.source === 'حجز إلكتروني') online += 1;
      else reception += 1;
    }
    return { total, online, reception };
  }, [
    getBookingDoctorMeta,
    selectedDoctorFilter,
    selectedSpecialtyFilter,
    selectedStatusFilter,
    windowBookings,
  ]);

  const hasActiveQuickFilter =
    selectedSpecialtyFilter !== 'all' ||
    selectedDoctorFilter !== 'all' ||
    selectedStatusFilter !== 'all' ||
    selectedSourceFilter !== 'all';

  function resetAllQuickFilters() {
    setSelectedSpecialtyFilter('all');
    setSelectedDoctorFilter('all');
    setSelectedStatusFilter('all');
    setSelectedSourceFilter('all');
  }

  async function handleQuickStatusChange(booking: PatientBooking, nextStatus: BookingStatus) {
    if (!onUpdateBookingStatus || booking.status === nextStatus) return;
    setUpdatingStatusId(booking.id);
    setCalendarFeedback(null);
    try {
      await onUpdateBookingStatus(booking.id, nextStatus);
      setCalendarFeedback({
        type: 'success',
        message:
          nextStatus === 'مؤكد' && booking.status === 'في الانتظار'
            ? `تم تأكيد حجز «${booking.patientName}» (${booking.date} · ${booking.timeSlot}) وتحديث حالة المتابعة للمريض.`
            : `تم تغيير حالة حجز «${booking.patientName}» إلى «${nextStatus}».`,
      });
    } catch (err) {
      setCalendarFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تحديث حالة الحجز.',
      });
    } finally {
      setUpdatingStatusId(null);
    }
  }

  const baseFilteredBookings = useMemo(() => {
    if (!hasActiveQuickFilter) return searchFilteredBookings;
    return searchFilteredBookings.filter((b) => {
      const meta = getBookingDoctorMeta(b);
      if (selectedSpecialtyFilter !== 'all' && meta.specialtyKey !== selectedSpecialtyFilter) {
        return false;
      }
      if (selectedDoctorFilter !== 'all' && meta.doctorKey !== selectedDoctorFilter) {
        return false;
      }
      if (selectedStatusFilter !== 'all' && b.status !== selectedStatusFilter) {
        return false;
      }
      if (selectedSourceFilter !== 'all' && b.source !== selectedSourceFilter) {
        return false;
      }
      return true;
    });
  }, [
    getBookingDoctorMeta,
    hasActiveQuickFilter,
    searchFilteredBookings,
    selectedDoctorFilter,
    selectedSourceFilter,
    selectedSpecialtyFilter,
    selectedStatusFilter,
  ]);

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

          {onToggleSound && (
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={soundEnabled}
                title={soundEnabled ? 'كتم تنبيه الحجوزات الصوتية' : 'تفعيل تنبيه الحجوزات الصوتية'}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  soundEnabled
                    ? 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {soundEnabled ? 'التنبيه الصوتي' : 'صامت'}
                </span>
              </button>
              {onTestSound && soundEnabled && (
                <button
                  type="button"
                  onClick={onTestSound}
                  title="تجربة صوت التنبيه"
                  aria-label="تجربة صوت التنبيه"
                  className="border-r border-slate-200 px-2.5 py-2 text-blue-700 transition-colors hover:bg-blue-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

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

      {/* New / Pending Online Bookings Alert Banner (Shows Every Request By Patient Name) */}
      {(pendingOnlineBookings.length > 0 ||
        selectedDayOnlineCount > 0 ||
        upcomingOtherDayOnlineBookings.length > 0) && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border px-4 py-3 text-xs ${
            pendingOnlineBookings.length > 0
              ? 'border-amber-300 bg-amber-50/90 text-amber-950'
              : 'border-sky-200 bg-sky-50/75 text-sky-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  pendingOnlineBookings.length > 0
                    ? 'bg-amber-500/20 text-amber-800'
                    : 'bg-sky-500/15 text-sky-800'
                }`}
              >
                {pendingOnlineBookings.length > 0 ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <Globe className="h-4 w-4" />
                )}
              </div>
              <div>
                {pendingOnlineBookings.length > 0 ? (
                  <p className="font-bold">
                    يوجد {pendingOnlineBookings.length}{' '}
                    {pendingOnlineBookings.length === 1
                      ? 'طلب حجز إلكتروني بانتظار موافقة العيادة'
                      : 'طلبات حجز إلكترونية بانتظار موافقة العيادة'}
                  </p>
                ) : selectedDayOnlineCount > 0 ? (
                  <p className="font-semibold">
                    يوجد {selectedDayOnlineCount}{' '}
                    {selectedDayOnlineCount === 1
                      ? 'حجز إلكتروني عبر الموقع'
                      : 'حجوزات إلكترونية عبر الموقع'}{' '}
                    ضمن مواعيد هذا اليوم
                  </p>
                ) : (
                  <>
                    <p className="font-semibold">
                      يوجد {upcomingOtherDayOnlineBookings.length}{' '}
                      {upcomingOtherDayOnlineBookings.length === 1
                        ? 'حجز إلكتروني قادم في تاريخ آخر'
                        : 'حجوزات إلكترونية قادمة في تواريخ أخرى'}
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-85">
                      أقرب حجز: «{upcomingOtherDayOnlineBookings[0].patientName}» ·{' '}
                      {upcomingOtherDayOnlineBookings[0].date} (
                      {upcomingOtherDayOnlineBookings[0].timeSlot})
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pendingOnlineBookings.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setScheduleDisplay('daily');
                    setSelectedDayIso(pendingOnlineBookings[0].date);
                    setSelectedSourceFilter('حجز إلكتروني');
                    setSelectedStatusFilter('في الانتظار');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>عرض كل الطلبات</span>
                </button>
              ) : selectedDayOnlineCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setScheduleDisplay('daily');
                    setSelectedSourceFilter((prev) =>
                      prev === 'حجز إلكتروني' ? 'all' : 'حجز إلكتروني'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100/60 whitespace-nowrap"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>
                    {selectedSourceFilter === 'حجز إلكتروني'
                      ? 'عرض كل المصادر'
                      : 'عرض حجوزات الموقع'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setScheduleDisplay('daily');
                    setSelectedDayIso(upcomingOtherDayOnlineBookings[0].date);
                    setSelectedSourceFilter('حجز إلكتروني');
                    setSelectedStatusFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100/60 whitespace-nowrap"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>الانتقال إلى {upcomingOtherDayOnlineBookings[0].date}</span>
                </button>
              )}
            </div>
          </div>

          {pendingOnlineBookings.length > 0 && (
            <ul className="mt-3 divide-y divide-amber-200/70 overflow-hidden rounded-xl border border-amber-200 bg-white/90">
              {pendingOnlineBookings.slice(0, 6).map((req) => {
                const isNewHighlight = highlightedBookingId === req.id;
                return (
                  <li
                    key={`pending-req-${req.id}`}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                      isNewHighlight ? 'bg-blue-50/90 ring-2 ring-inset ring-blue-400' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{req.patientName}</span>
                        {req.trackingCode && (
                          <span className="font-mono text-[10px] font-semibold text-slate-500">
                            {req.trackingCode}
                          </span>
                        )}
                        {req.date === todayIso && (
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                            اليوم
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        <span className="font-mono font-semibold tabular-nums">
                          {req.date} · {req.timeSlot}
                        </span>{' '}
                        · {req.doctorName.split('—')[0].trim()}
                        {req.patientPhone ? (
                          <>
                            {' · '}
                            <span dir="ltr" className="font-mono tabular-nums">
                              {req.patientPhone}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onUpdateBookingStatus && (
                        <button
                          type="button"
                          disabled={updatingStatusId === req.id}
                          onClick={() => void handleQuickStatusChange(req, 'مؤكد')}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                        >
                          <Check className="h-3 w-3" />
                          <span>تأكيد</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleDisplay('daily');
                          setSelectedDayIso(req.date);
                          setSelectedSourceFilter('all');
                          setSelectedStatusFilter('all');
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                      >
                        عرض بالجدول
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWhatsAppReminder(req, false)}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                      >
                        واتساب
                      </button>
                    </div>
                  </li>
                );
              })}
              {pendingOnlineBookings.length > 6 && (
                <li className="px-3 py-1.5 text-center text-[11px] text-amber-900">
                  وعدد {pendingOnlineBookings.length - 6} طلبات أخرى بانتظار المراجعة
                </li>
              )}
            </ul>
          )}

          {pendingOnlineBookings.length === 0 && selectedDayOnlineBookings.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {selectedDayOnlineBookings.slice(0, 5).map((b) => (
                <button
                  key={`today-online-${b.id}`}
                  type="button"
                  onClick={() =>
                    onSelectPatient
                      ? onSelectPatient(b.patientPhone.trim() || b.patientName.trim())
                      : openCalendarBookingDetails(b)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    highlightedBookingId === b.id
                      ? 'border-blue-600 bg-blue-100 text-blue-950'
                      : 'border-sky-200 bg-white text-sky-950 hover:bg-sky-100/70'
                  }`}
                >
                  <span>{b.patientName}</span>
                  <span className="font-mono text-[10px] opacity-75 tabular-nums">
                    {b.timeSlot}
                  </span>
                </button>
              ))}
              {selectedDayOnlineBookings.length > 5 && (
                <span className="text-[11px] text-sky-800">
                  +{selectedDayOnlineBookings.length - 5} آخرين
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Specialty, Dentist, Status & Source Filter Bar */}
      <section
        aria-label="تصفية سريعة لحجوزات العيادة حسب التخصص والطبيب والحالة والمصدر"
        className="clinical-surface rounded-2xl px-4 py-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-700" />
            <span>تصفية سريعة للمواعيد</span>
          </div>
          {hasActiveQuickFilter && (
            <button
              type="button"
              onClick={resetAllQuickFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 whitespace-nowrap"
            >
              <X className="h-3 w-3" />
              <span>مسح التصفية</span>
            </button>
          )}
        </div>

        {/* Status & Source Quick Filters */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="ml-0.5 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              الحالة:
            </span>
            <button
              type="button"
              onClick={() => setSelectedStatusFilter('all')}
              aria-pressed={selectedStatusFilter === 'all'}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                selectedStatusFilter === 'all'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>الكل</span>
              <span className="font-mono text-[10px] opacity-75 tabular-nums">
                {statusCounts.total}
              </span>
            </button>
            {ALL_BOOKING_STATUSES.map((st) => {
              const isActive = selectedStatusFilter === st;
              const cnt = statusCounts.counts.get(st) ?? 0;
              const meta = getStatusBadgeMeta(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedStatusFilter(isActive ? 'all' : st)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                      : cnt > 0
                        ? `${meta.badgeClass} hover:opacity-90`
                        : 'border-slate-200 bg-slate-50/50 text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {!isActive && (
                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                  )}
                  <span>{st}</span>
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">{cnt}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-slate-200 lg:border-r lg:pr-4">
            <span className="ml-0.5 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              المصدر:
            </span>
            <button
              type="button"
              onClick={() => setSelectedSourceFilter('all')}
              aria-pressed={selectedSourceFilter === 'all'}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                selectedSourceFilter === 'all'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>الكل</span>
              <span className="font-mono text-[10px] opacity-75 tabular-nums">
                {sourceCounts.total}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedSourceFilter((prev) =>
                  prev === 'حجز إلكتروني' ? 'all' : 'حجز إلكتروني'
                )
              }
              aria-pressed={selectedSourceFilter === 'حجز إلكتروني'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                selectedSourceFilter === 'حجز إلكتروني'
                  ? 'border-sky-700 bg-sky-700 text-white shadow-xs'
                  : 'border-sky-200 bg-sky-50/70 text-sky-900 hover:bg-sky-100/70'
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>حجز إلكتروني</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {sourceCounts.online}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedSourceFilter((prev) =>
                  prev === 'استقبال العيادة' ? 'all' : 'استقبال العيادة'
                )
              }
              aria-pressed={selectedSourceFilter === 'استقبال العيادة'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                selectedSourceFilter === 'استقبال العيادة'
                  ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>استقبال</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {sourceCounts.reception}
              </span>
            </button>
          </div>
        </div>

        {specialtyOptions.items.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              <Stethoscope className="h-3.5 w-3.5 text-slate-400" />
              <span>التخصص:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedSpecialtyFilter('all')}
              aria-pressed={selectedSpecialtyFilter === 'all'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedSpecialtyFilter === 'all'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800'
              }`}
            >
              <span>جميع التخصصات</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  selectedSpecialtyFilter === 'all' ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                {specialtyOptions.totalCount}
              </span>
            </button>
            {specialtyOptions.items.map((spec) => {
              const isActive = selectedSpecialtyFilter === spec.key;
              return (
                <button
                  key={spec.key}
                  type="button"
                  onClick={() => setSelectedSpecialtyFilter(isActive ? 'all' : spec.key)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'border border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800'
                  }`}
                >
                  <span>{spec.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {spec.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {doctorOptions.items.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              <UserRound className="h-3.5 w-3.5 text-slate-400" />
              <span>طبيب الأسنان:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedDoctorFilter('all')}
              aria-pressed={selectedDoctorFilter === 'all'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedDoctorFilter === 'all'
                  ? 'bg-sky-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-800'
              }`}
            >
              <span>كل الأطباء</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  selectedDoctorFilter === 'all' ? 'text-sky-100' : 'text-slate-400'
                }`}
              >
                {doctorOptions.totalCount}
              </span>
            </button>
            {doctorOptions.items.map((doc) => {
              const isActive = selectedDoctorFilter === doc.key;
              return (
                <button
                  key={doc.key}
                  type="button"
                  onClick={() => setSelectedDoctorFilter(isActive ? 'all' : doc.key)}
                  aria-pressed={isActive}
                  title={doc.specialty ? `${doc.label} — ${doc.specialty}` : doc.label}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-sky-700 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-800'
                  }`}
                >
                  <span>{doc.label}</span>
                  {doc.specialty && selectedSpecialtyFilter === 'all' && (
                    <span
                      className={`hidden text-[10px] font-medium sm:inline ${
                        isActive ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    >
                      · {doc.specialty}
                    </span>
                  )}
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      isActive ? 'text-sky-100' : 'text-slate-400'
                    }`}
                  >
                    {doc.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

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
              {/* Daily Schedule: Balanced Desktop Table + Clean Mobile Cards */}
              <div className="clinical-surface overflow-hidden rounded-2xl">
                {dailyBookings.length === 0 ? (
                  <div className="p-10 text-center">
                    <CalendarDays className="mx-auto mb-2.5 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-semibold text-slate-800">
                      {hasActiveQuickFilter
                        ? 'لا توجد حجوزات مطابقة للتصفية المحددة في هذا اليوم'
                        : 'لا توجد حجوزات مسجلة في هذا اليوم'}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      {hasActiveQuickFilter && (
                        <button
                          type="button"
                          onClick={resetAllQuickFilters}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          عرض كل المواعيد
                        </button>
                      )}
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
                  <>
                    {/* Clean Mobile Cards (< md) */}
                    <div className="divide-y divide-slate-100 md:hidden">
                      {dailyBookings.map((booking) => {
                        const statusMeta = getStatusBadgeMeta(booking.status);
                        const meta = getBookingDoctorMeta(booking);
                        const isOnline = booking.source === 'حجز إلكتروني';
                        const isPendingOnline = isOnline && booking.status === 'في الانتظار';
                        const isBusyStatus = updatingStatusId === booking.id;

                        return (
                          <div
                            key={`mob-${booking.id}`}
                            className={`space-y-3 p-4 transition-colors ${
                              highlightedBookingId === booking.id
                                ? 'bg-blue-50/75 ring-2 ring-inset ring-blue-500'
                                : isPendingOnline
                                  ? 'bg-amber-50/45'
                                  : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-900">
                                    {booking.timeSlot}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                                      isOnline
                                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                                        : 'border-slate-200 bg-slate-50 text-slate-600'
                                    }`}
                                  >
                                    {isOnline && <Globe className="h-2.5 w-2.5" />}
                                    <span>{isOnline ? 'حجز إلكتروني' : 'استقبال'}</span>
                                  </span>
                                  {booking.trackingCode && (
                                    <span
                                      dir="ltr"
                                      className="font-mono text-[10px] font-semibold text-blue-800"
                                    >
                                      {booking.trackingCode}
                                    </span>
                                  )}
                                </div>
                                {onSelectPatient ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectPatient(
                                        booking.patientPhone.trim() || booking.patientName.trim()
                                      )
                                    }
                                    className="block text-right text-sm font-bold text-slate-900 hover:text-blue-700"
                                  >
                                    {booking.patientName}
                                  </button>
                                ) : (
                                  <p className="text-sm font-bold text-slate-900">
                                    {booking.patientName}
                                  </p>
                                )}
                                <p className="font-mono text-xs tabular-nums text-slate-500">
                                  {booking.patientPhone}
                                </p>
                              </div>

                              {onUpdateBookingStatus && booking.status !== 'ملغي' ? (
                                <select
                                  aria-label={`تغيير حالة حجز ${booking.patientName}`}
                                  value={booking.status}
                                  disabled={isBusyStatus}
                                  onChange={(e) =>
                                    void handleQuickStatusChange(
                                      booking,
                                      e.target.value as BookingStatus
                                    )
                                  }
                                  className={`rounded-lg border px-2 py-1 text-[11px] font-bold outline-none disabled:opacity-60 ${statusMeta.badgeClass}`}
                                >
                                  {ALL_BOOKING_STATUSES.map((st) => (
                                    <option key={st} value={st} className="bg-white text-slate-900">
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                                  <span>{booking.status}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="font-semibold text-slate-800">{meta.doctorLabel}</span>
                              {meta.specialtyLabel && <span>{meta.specialtyLabel}</span>}
                              <span>· {booking.chairNumber || 'عيادة 1'}</span>
                              <span>· {booking.procedure}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {isPendingOnline && onUpdateBookingStatus && (
                                <button
                                  type="button"
                                  disabled={isBusyStatus}
                                  onClick={() => void handleQuickStatusChange(booking, 'مؤكد')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>تأكيد الحجز</span>
                                </button>
                              )}

                              {booking.status !== 'ملغي' && (
                                <button
                                  type="button"
                                  onClick={() => openCalendarBookingDetails(booking)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-800 whitespace-nowrap"
                                >
                                  <CalendarClock className="h-3.5 w-3.5" />
                                  <span>تعديل الموعد</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWhatsAppReminder(booking, booking.status === 'مؤكد')
                                }
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                                  booking.whatsappReminderSent
                                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-sky-600 hover:text-sky-800'
                                }`}
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>{booking.whatsappReminderSent ? 'تم' : 'واتساب'}</span>
                              </button>

                              {canDeleteBookings &&
                                (confirmDeleteId === booking.id ? (
                                  <div className="mr-auto flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteBooking(booking.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                                    >
                                      حذف
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(booking.id)}
                                    className="mr-auto rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    aria-label="حذف الحجز"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Balanced Desktop Table (>= md) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-right text-sm">
                        <thead className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3.5 whitespace-nowrap">الموعد</th>
                            <th className="px-4 py-3.5 whitespace-nowrap">المريض والمصدر</th>
                            <th className="px-4 py-3.5 whitespace-nowrap">الطبيب والتخصص</th>
                            <th className="px-4 py-3.5 whitespace-nowrap">الإجراء والعيادة</th>
                            <th className="px-4 py-3.5 whitespace-nowrap">الحالة</th>
                            <th className="px-4 py-3.5 whitespace-nowrap">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dailyBookings.map((booking) => {
                            const statusMeta = getStatusBadgeMeta(booking.status);
                            const meta = getBookingDoctorMeta(booking);
                            const isOnline = booking.source === 'حجز إلكتروني';
                            const isPendingOnline = isOnline && booking.status === 'في الانتظار';
                            const isBusyStatus = updatingStatusId === booking.id;

                            return (
                              <tr
                                key={booking.id}
                                className={`transition-colors ${
                                  highlightedBookingId === booking.id
                                    ? 'bg-blue-50/80 ring-2 ring-inset ring-blue-500'
                                    : isPendingOnline
                                      ? 'bg-amber-50/45 hover:bg-amber-50/75'
                                      : 'hover:bg-slate-50/80'
                                }`}
                              >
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
                                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                                        isOnline
                                          ? 'border-sky-200 bg-sky-50 text-sky-800'
                                          : 'border-slate-200 bg-slate-50 text-slate-600'
                                      }`}
                                    >
                                      {isOnline && <Globe className="h-2.5 w-2.5" />}
                                      <span>{isOnline ? 'حجز إلكتروني' : 'استقبال'}</span>
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-500">
                                    <span>{booking.patientPhone}</span>
                                    {booking.trackingCode && (
                                      <span
                                        dir="ltr"
                                        className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800"
                                      >
                                        {booking.trackingCode}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                                  <div className="text-xs font-semibold text-slate-900">
                                    {meta.doctorLabel}
                                  </div>
                                  {meta.specialtyLabel && (
                                    <div className="mt-0.5 text-[11px] text-slate-500">
                                      {meta.specialtyLabel}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 align-middle text-xs">
                                  <div className="font-medium text-slate-800">
                                    {booking.procedure}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {booking.chairNumber || 'عيادة 1'}
                                    {booking.visitType && booking.visitType !== booking.procedure
                                      ? ` · ${booking.visitType}`
                                      : ''}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    {onUpdateBookingStatus && booking.status !== 'ملغي' ? (
                                      <select
                                        aria-label={`تغيير حالة حجز ${booking.patientName}`}
                                        value={booking.status}
                                        disabled={isBusyStatus}
                                        onChange={(e) =>
                                          void handleQuickStatusChange(
                                            booking,
                                            e.target.value as BookingStatus
                                          )
                                        }
                                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold outline-none transition-colors focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 ${statusMeta.badgeClass}`}
                                      >
                                        {ALL_BOOKING_STATUSES.map((st) => (
                                          <option key={st} value={st} className="bg-white text-slate-900">
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span
                                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                        />
                                        <span>{booking.status}</span>
                                      </span>
                                    )}

                                    {isPendingOnline && onUpdateBookingStatus && (
                                      <button
                                        type="button"
                                        disabled={isBusyStatus}
                                        onClick={() => void handleQuickStatusChange(booking, 'مؤكد')}
                                        title="تأكيد الحجز الإلكتروني فوراً"
                                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                                      >
                                        <Check className="h-3 w-3" />
                                        <span>تأكيد</span>
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    {booking.status !== 'ملغي' && (
                                      <button
                                        type="button"
                                        onClick={() => openCalendarBookingDetails(booking)}
                                        aria-label={`تعديل موعد ${booking.patientName}`}
                                        title="تعديل التاريخ أو الساعة"
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-800 whitespace-nowrap"
                                      >
                                        <CalendarClock className="h-3.5 w-3.5" />
                                        <span>تعديل</span>
                                      </button>
                                    )}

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

                                    {canDeleteBookings &&
                                      (confirmDeleteId === booking.id ? (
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
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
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

                {canDeleteBookings &&
                  (confirmDeleteId === activeCalendarBooking.id ? (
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
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
