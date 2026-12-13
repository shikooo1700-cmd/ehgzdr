import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  CreditCard,
  History,
  IdCard,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Scan,
  Search,
  Trash2,
  User,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveXrayUrl } from '../assets/media.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import type {
  BookingStatus,
  LabOrder,
  PatientBooking,
  XrayImageItem,
} from '../types/dental.ts';
import {
  DEFAULT_TREATMENT_COLOR,
  DentalChartPickerModal,
  DentalSketchMini,
  resolveBookingTeeth,
} from './DentalChartPicker.tsx';
import { StatusText } from './StatusText.tsx';

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

function getArabicWeekday(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return ARABIC_WEEKDAYS[d.getUTCDay()] ?? '';
}

function formatVisitsLabel(count: number): string {
  if (count === 0) return 'زيارة جديدة';
  if (count === 1) return 'زيارة سابقة واحدة';
  if (count === 2) return 'زيارتان سابقتان';
  if (count <= 10) return `${count} زيارات سابقة`;
  return `${count} زيارة سابقة`;
}

export interface PatientRecordSummary {
  key: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  primaryDoctor: string;
  bookings: PatientBooking[];
  upcomingVisits: PatientBooking[];
  previousVisits: PatientBooking[];
  visitSequenceById: Map<string, number>;
  completedVisitsCount: number;
  firstVisitDate: string | null;
  lastPreviousVisitDate: string | null;
  labOrders: LabOrder[];
  totalTreatmentCost: number;
  totalPaidAmount: number;
  outstandingBalance: number;
  nextVisit: PatientBooking | null;
}

interface PatientOverviewProps {
  bookings: PatientBooking[];
  labOrders: LabOrder[];
  searchQuery?: string;
  initialPatientKey?: string | null;
  onBookFollowUp: (prefill: {
    patientName: string;
    patientPhone: string;
    patientNationalId?: string;
    patientAge?: number;
    doctorName: string;
  }) => void;
  onUpdateBookingStatus: (id: string, status: BookingStatus) => Promise<void>;
  onUpdateBookingPayment: (
    id: string,
    payload: { paidAmount: number; treatmentCost?: number }
  ) => Promise<void>;
  onUpdateBookingTreatmentSite: (
    id: string,
    payload: { treatmentSite: string; treatmentTeeth: number[]; treatmentColor: string }
  ) => Promise<void>;
  onUpdateBookingXrays: (id: string, xrayImages: XrayImageItem[]) => Promise<void>;
  onUpdatePatientNationalId: (bookingIds: string[], patientNationalId: string) => Promise<void>;
  onOpenWhatsAppReminder: (booking: PatientBooking, isConfirmation?: boolean) => void;
}

function formatEgp(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} ج.م`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
}

function inferBookingCost(booking: PatientBooking): number {
  if (typeof booking.treatmentCost === 'number') return booking.treatmentCost;
  const p = booking.procedure.toLowerCase();
  if (p.includes('زراعة')) return 9500;
  if (p.includes('زيركونيا') || p.includes('تاج') || p.includes('تركيب')) return 4200;
  if (p.includes('جذور') || p.includes('عصب')) return 2600;
  if (p.includes('تقويم')) return 1200;
  if (p.includes('تنظيف') || p.includes('تبييض')) return 1800;
  if (p.includes('حشو')) return 950;
  return 500;
}

function inferBookingPaid(booking: PatientBooking, cost: number): number {
  if (typeof booking.paidAmount === 'number') return booking.paidAmount;
  return booking.status === 'مكتمل' ? cost : 0;
}

function normalizeArabicSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPatientKey(booking: Pick<PatientBooking, 'patientPhone' | 'patientName'>): string {
  const phone = booking.patientPhone.trim();
  return phone || booking.patientName.trim();
}

export function PatientOverview({
  bookings,
  labOrders,
  searchQuery = '',
  initialPatientKey,
  onBookFollowUp,
  onUpdateBookingStatus,
  onUpdateBookingPayment,
  onUpdateBookingTreatmentSite,
  onUpdateBookingXrays,
  onUpdatePatientNationalId,
  onOpenWhatsAppReminder,
}: PatientOverviewProps) {
  const { todayIso } = useCurrentDateIso();
  const [localSearch, setLocalSearch] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'repeat' | 'upcoming' | 'balance'>('all');
  const [visitHistoryFilter, setVisitHistoryFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(initialPatientKey || null);

  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentInput, setPaymentInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const [editingNationalId, setEditingNationalId] = useState(false);
  const [nationalIdInput, setNationalIdInput] = useState('');
  const [savingNationalId, setSavingNationalId] = useState(false);

  const [chartModalVisitId, setChartModalVisitId] = useState<string | null>(null);

  const [uploadingBookingId, setUploadingBookingId] = useState<string | null>(null);
  const [deletingXrayId, setDeletingXrayId] = useState<string | null>(null);
  const [xrayError, setXrayError] = useState('');
  const [failedImageKeys, setFailedImageKeys] = useState<Record<string, boolean>>({});
  const [lightboxState, setLightboxState] = useState<{
    visitId: string;
    index: number;
    inverted: boolean;
    zoomed: boolean;
  } | null>(null);

  useEffect(() => {
    setSelectedKey(initialPatientKey || null);
  }, [initialPatientKey]);

  useEffect(() => {
    setEditingNationalId(false);
  }, [selectedKey]);

  const patientSummaries = useMemo<PatientRecordSummary[]>(() => {
    const groups = new Map<string, PatientBooking[]>();
    for (const booking of bookings) {
      const key = buildPatientKey(booking);
      const existing = groups.get(key) || [];
      existing.push(booking);
      groups.set(key, existing);
    }

    const list: PatientRecordSummary[] = [];
    for (const [key, groupBookings] of groups.entries()) {
      const sortedAll = [...groupBookings].sort((a, b) =>
        `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`)
      );
      const latest = sortedAll[sortedAll.length - 1];
      const activeBookings = sortedAll.filter((b) => b.status !== 'ملغي');

      const upcomingVisits = activeBookings.filter(
        (b) => b.status !== 'مكتمل' && b.date >= todayIso
      );
      const upcomingIds = new Set(upcomingVisits.map((b) => b.id));

      const previousVisitsAsc = sortedAll.filter((b) => !upcomingIds.has(b.id));
      const visitSequenceById = new Map<string, number>();
      let seq = 0;
      for (const v of previousVisitsAsc) {
        if (v.status !== 'ملغي') {
          seq += 1;
          visitSequenceById.set(v.id, seq);
        }
      }

      const previousVisits = [...previousVisitsAsc].sort((a, b) =>
        `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`)
      );
      const validPreviousAsc = previousVisitsAsc.filter((v) => v.status !== 'ملغي');

      let totalTreatmentCost = 0;
      let totalPaidAmount = 0;
      for (const b of activeBookings) {
        const cost = inferBookingCost(b);
        const paid = Math.min(cost, inferBookingPaid(b, cost));
        totalTreatmentCost += cost;
        totalPaidAmount += paid;
      }

      const matchingLabs = labOrders.filter(
        (l) => l.patientName.trim() === latest.patientName.trim()
      );

      const latestNationalId = [...sortedAll]
        .reverse()
        .find((b) => typeof b.patientNationalId === 'string' && b.patientNationalId.trim().length > 0)
        ?.patientNationalId?.trim();

      list.push({
        key,
        patientName: latest.patientName,
        patientPhone: latest.patientPhone,
        patientNationalId: latestNationalId,
        patientAge: sortedAll.find((b) => typeof b.patientAge === 'number')?.patientAge,
        primaryDoctor: latest.doctorName,
        bookings: sortedAll,
        upcomingVisits,
        previousVisits,
        visitSequenceById,
        completedVisitsCount: validPreviousAsc.length,
        firstVisitDate: validPreviousAsc[0]?.date ?? null,
        lastPreviousVisitDate:
          validPreviousAsc.length > 0 ? validPreviousAsc[validPreviousAsc.length - 1].date : null,
        labOrders: matchingLabs,
        totalTreatmentCost,
        totalPaidAmount,
        outstandingBalance: Math.max(0, totalTreatmentCost - totalPaidAmount),
        nextVisit: upcomingVisits[0] || null,
      });
    }

    return list.sort((a, b) => {
      if (a.completedVisitsCount !== b.completedVisitsCount) {
        return b.completedVisitsCount - a.completedVisitsCount;
      }
      if (a.upcomingVisits.length !== b.upcomingVisits.length) {
        return b.upcomingVisits.length - a.upcomingVisits.length;
      }
      return b.outstandingBalance - a.outstandingBalance;
    });
  }, [bookings, labOrders, todayIso]);

  const effectiveSearch = normalizeArabicSearch(localSearch || searchQuery);
  const hasSearchQuery = effectiveSearch.length > 0;

  const filteredPatients = useMemo(() => {
    if (!hasSearchQuery) {
      if (selectedKey) {
        const directMatch = patientSummaries.find((p) => p.key === selectedKey);
        return directMatch ? [directMatch] : [];
      }
      return [];
    }
    return patientSummaries.filter((p) => {
      if (listFilter === 'repeat' && p.completedVisitsCount < 1) return false;
      if (listFilter === 'balance' && p.outstandingBalance <= 0) return false;
      if (listFilter === 'upcoming' && p.upcomingVisits.length === 0) return false;
      const hay = normalizeArabicSearch(
        `${p.patientName} ${p.patientPhone} ${p.patientNationalId ?? ''} ${p.primaryDoctor}`
      );
      return hay.includes(effectiveSearch);
    });
  }, [patientSummaries, listFilter, effectiveSearch, hasSearchQuery, selectedKey]);

  const activePatient = useMemo(() => {
    if (selectedKey) {
      const exact = patientSummaries.find((p) => p.key === selectedKey);
      if (exact && (!hasSearchQuery || filteredPatients.some((p) => p.key === exact.key))) {
        return exact;
      }
    }
    if (!hasSearchQuery) return null;
    return filteredPatients[0] || null;
  }, [selectedKey, patientSummaries, filteredPatients, hasSearchQuery]);

  const filteredPreviousVisits = useMemo(() => {
    if (!activePatient) return [];
    return activePatient.previousVisits.filter((visit) => {
      if (visitHistoryFilter === 'completed') return visit.status !== 'ملغي';
      if (visitHistoryFilter === 'cancelled') return visit.status === 'ملغي';
      return true;
    });
  }, [activePatient, visitHistoryFilter]);

  function startEditPayment(booking: PatientBooking) {
    const cost = inferBookingCost(booking);
    const paid = inferBookingPaid(booking, cost);
    setEditingPaymentId(booking.id);
    setCostInput(String(cost));
    setPaymentInput(String(paid));
  }

  async function savePaymentEdit(booking: PatientBooking) {
    const parsedCost = Math.max(0, Number(costInput) || 0);
    const parsedPaid = Math.max(0, Math.min(parsedCost, Number(paymentInput) || 0));
    setSavingPayment(true);
    try {
      await onUpdateBookingPayment(booking.id, {
        treatmentCost: parsedCost,
        paidAmount: parsedPaid,
      });
      setEditingPaymentId(null);
    } finally {
      setSavingPayment(false);
    }
  }

  async function settleFullBooking(booking: PatientBooking) {
    const cost = inferBookingCost(booking);
    setSavingPayment(true);
    try {
      await onUpdateBookingPayment(booking.id, {
        treatmentCost: cost,
        paidAmount: cost,
      });
      if (editingPaymentId === booking.id) {
        setEditingPaymentId(null);
      }
    } finally {
      setSavingPayment(false);
    }
  }

  const activeChartVisit = useMemo(() => {
    if (!chartModalVisitId || !activePatient) return null;
    return activePatient.bookings.find((b) => b.id === chartModalVisitId) ?? null;
  }, [chartModalVisitId, activePatient]);

  function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('تعذر قراءة ملف الصورة.'));
        }
      };
      reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleXrayUpload(visit: PatientBooking, file: File) {
    setXrayError('');
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setXrayError('يُسمح فقط برفع صور الأشعة بصيغة JPG أو PNG أو WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setXrayError('الحد الأقصى لحجم صورة الأشعة هو 5 ميجابايت.');
      return;
    }
    const existingXrays = visit.xrayImages ?? [];
    if (existingXrays.length >= 10) {
      setXrayError('تم بلوغ الحد الأقصى (10 صور أشعة) لهذه الزيارة.');
      return;
    }

    setUploadingBookingId(visit.id);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploadRes = await fetch('/api/uploads/xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      if (!uploadRes.ok) {
        const errBody = (await uploadRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || 'تعذر رفع صورة الأشعة.');
      }
      const { url } = (await uploadRes.json()) as { url: string };
      const cleanName = file.name.replace(/\.[^.]+$/, '').trim();
      const newItem: XrayImageItem = {
        id: `xray-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: (cleanName || 'صورة أشعة').slice(0, 80),
        url,
        uploadedAt: new Date().toISOString(),
      };
      await onUpdateBookingXrays(visit.id, [...existingXrays, newItem]);
    } catch (err) {
      setXrayError(err instanceof Error ? err.message : 'تعذر رفع صورة الأشعة.');
    } finally {
      setUploadingBookingId(null);
    }
  }

  async function handleDeleteXray(visit: PatientBooking, xrayId: string) {
    setXrayError('');
    setDeletingXrayId(xrayId);
    try {
      const currentXrays = visit.xrayImages ?? [];
      const nextXrays = currentXrays.filter((item) => item.id !== xrayId);
      await onUpdateBookingXrays(visit.id, nextXrays);
      setLightboxState((prev) => {
        if (!prev || prev.visitId !== visit.id) return prev;
        if (nextXrays.length === 0) return null;
        return {
          ...prev,
          index: Math.min(prev.index, nextXrays.length - 1),
        };
      });
    } catch (err) {
      setXrayError(err instanceof Error ? err.message : 'تعذر حذف صورة الأشعة.');
    } finally {
      setDeletingXrayId(null);
    }
  }

  const activeLightboxVisit = useMemo(() => {
    if (!lightboxState || !activePatient) return null;
    return activePatient.bookings.find((b) => b.id === lightboxState.visitId) ?? null;
  }, [lightboxState, activePatient]);

  const activeLightboxXrays = activeLightboxVisit?.xrayImages ?? [];
  const currentLightboxXray =
    lightboxState && activeLightboxXrays.length > 0
      ? activeLightboxXrays[Math.min(lightboxState.index, activeLightboxXrays.length - 1)]
      : null;

  const totalPreviousXraysCount = useMemo(() => {
    if (!activePatient) return 0;
    return activePatient.previousVisits.reduce(
      (sum, visit) => sum + (visit.xrayImages?.length ?? 0),
      0
    );
  }, [activePatient]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Patient Directory List */}
      <aside className="clinical-surface overflow-hidden rounded-2xl xl:col-span-4">
        <div className="space-y-3 border-b border-slate-200/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">ملفات المرضى</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {hasSearchQuery || selectedKey
                ? `${filteredPatients.length} / ${patientSummaries.length}`
                : `${patientSummaries.length} ملف`}
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                const nextValue = e.target.value;
                setLocalSearch(nextValue);
                if (!nextValue.trim() && !searchQuery.trim()) {
                  setSelectedKey(null);
                }
              }}
              placeholder="ابحث بالاسم، الهاتف، أو رقم البطاقة..."
              aria-label="البحث عن مريض"
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2 pr-9 pl-8 text-xs text-slate-900 outline-none transition-all focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/10"
            />
            {(localSearch || selectedKey) && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setSelectedKey(null);
                  setListFilter('all');
                }}
                aria-label="مسح البحث"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hasSearchQuery && (
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100/90 p-1">
              <button
                type="button"
                onClick={() => setListFilter('all')}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  listFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setListFilter('repeat')}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  listFilter === 'repeat'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                التردد
              </button>
              <button
                type="button"
                onClick={() => setListFilter('upcoming')}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  listFilter === 'upcoming'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                قادمة
              </button>
              <button
                type="button"
                onClick={() => setListFilter('balance')}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  listFilter === 'balance'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                مستحق
              </button>
            </div>
          )}
        </div>

        {patientSummaries.length === 0 && !selectedKey ? (
          <div className="p-8 text-center">
            <User className="mx-auto mb-2.5 h-6 w-6 text-slate-300" />
            <p className="text-xs font-semibold text-slate-800">
              لا توجد ملفات مرضى مسجلة حالياً.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              يمكنك إضافة حجز جديد للمريض ليظهر ملفه الطبي والمالي هنا.
            </p>
          </div>
        ) : !hasSearchQuery && !selectedKey ? (
          <div className="p-8 text-center">
            <Search className="mx-auto mb-2.5 h-6 w-6 text-teal-600/60" />
            <p className="text-xs font-semibold text-slate-800">
              ابحث عن المريض لإظهار ملفه
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              اكتب اسم المريض أو رقم الهاتف أو رقم البطاقة في خانة البحث أعلاه.
            </p>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="p-8 text-center">
            <User className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            <p className="text-xs text-slate-600">لا توجد ملفات مطابقة للبحث</p>
          </div>
        ) : (
          <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto">
            {filteredPatients.map((patient) => {
              const isSelected = activePatient?.key === patient.key;
              return (
                <button
                  key={patient.key}
                  type="button"
                  onClick={() => {
                    setSelectedKey(patient.key);
                    setEditingPaymentId(null);
                    setChartModalVisitId(null);
                    setVisitHistoryFilter('all');
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-right transition-colors ${
                    isSelected ? 'bg-teal-50/75' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isSelected ? 'bg-teal-700 text-white' : 'bg-teal-50 text-teal-800'
                      }`}
                    >
                      {getInitials(patient.patientName)}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isSelected ? 'text-teal-950' : 'text-slate-900'
                        }`}
                      >
                        {patient.patientName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{patient.patientPhone}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums text-teal-800">
                          {formatVisitsLabel(patient.completedVisitsCount)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      patient.outstandingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {patient.outstandingBalance > 0
                      ? formatEgp(patient.outstandingBalance)
                      : 'خالص'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Selected Patient Details */}
      <div className="space-y-5 xl:col-span-8">
        {!activePatient ? (
          <div className="clinical-surface rounded-2xl p-10 text-center">
            <Search className="mx-auto mb-3 h-7 w-7 text-teal-600/60" />
            <p className="text-sm font-semibold text-slate-900">
              {hasSearchQuery
                ? 'لم يتم العثور على مريض مطابق لنتيجة البحث'
                : 'ابحث عن المريض لعرض ملفه الطبي والمالي'}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              {hasSearchQuery
                ? 'تأكد من كتابة الاسم أو رقم الهاتف أو رقم البطاقة بشكل صحيح.'
                : 'تظهر ملفات المرضى فور إدخال الاسم أو رقم الهاتف أو رقم البطاقة في البحث.'}
            </p>
          </div>
        ) : (
          <>
            {/* Patient Header + Summary Metrics */}
            <section className="clinical-surface overflow-hidden rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-gradient-to-l from-teal-50/40 via-white to-white p-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-sm font-bold text-white shadow-xs">
                    {getInitials(activePatient.patientName)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-bold text-slate-900">
                      {activePatient.patientName}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{activePatient.patientPhone}</span>
                      {typeof activePatient.patientAge === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{activePatient.patientAge} سنة</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{activePatient.primaryDoctor.split('—')[0].trim()}</span>
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <IdCard className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                      <span className="text-slate-500">رقم البطاقة:</span>
                      {editingNationalId ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingNationalId(true);
                            try {
                              await onUpdatePatientNationalId(
                                activePatient.bookings.map((b) => b.id),
                                nationalIdInput
                              );
                              setEditingNationalId(false);
                            } finally {
                              setSavingNationalId(false);
                            }
                          }}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <input
                            type="text"
                            dir="ltr"
                            maxLength={30}
                            autoFocus
                            value={nationalIdInput}
                            onChange={(e) => setNationalIdInput(e.target.value)}
                            placeholder="أدخل رقم البطاقة (١٤ رقم)"
                            className="w-44 rounded-lg border border-teal-500 bg-white px-2.5 py-1 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-teal-600/15"
                          />
                          <button
                            type="submit"
                            disabled={savingNationalId}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="h-3 w-3" />
                            <span>{savingNationalId ? 'جاري الحفظ...' : 'حفظ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNationalId(false)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                          >
                            إلغاء
                          </button>
                        </form>
                      ) : activePatient.patientNationalId ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {activePatient.patientNationalId}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setNationalIdInput(activePatient.patientNationalId ?? '');
                              setEditingNationalId(true);
                            }}
                            aria-label="تعديل رقم البطاقة"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-teal-700"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setNationalIdInput('');
                            setEditingNationalId(true);
                          }}
                          className="font-semibold text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                        >
                          + إضافة رقم البطاقة
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activePatient.nextVisit && (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsAppReminder(activePatient.nextVisit!, true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>واتساب</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onBookFollowUp({
                        patientName: activePatient.patientName,
                        patientPhone: activePatient.patientPhone,
                        patientNationalId: activePatient.patientNationalId,
                        patientAge: activePatient.patientAge,
                        doctorName: activePatient.primaryDoctor,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>حجز متابعة</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 lg:grid-cols-4 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
                <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">مرات التردد السابقة</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                      {activePatient.completedVisitsCount}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500">
                      {activePatient.lastPreviousVisitDate
                        ? `آخر زيارة: ${activePatient.lastPreviousVisitDate}`
                        : 'لم يزر العيادة بعد'}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <History className="h-5 w-5" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">الزيارات القادمة</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                      {activePatient.upcomingVisits.length}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500">
                      {activePatient.nextVisit
                        ? `${activePatient.nextVisit.date} · ${activePatient.nextVisit.timeSlot}`
                        : 'لا توجد زيارات'}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <CalendarClock className="h-5 w-5" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">إجمالي تكلفة العلاج</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
                      {formatEgp(activePatient.totalTreatmentCost)}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                      المدفوع: {formatEgp(activePatient.totalPaidAmount)}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <Wallet className="h-5 w-5" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">الرصيد المتبقي</p>
                    <p
                      className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                        activePatient.outstandingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatEgp(activePatient.outstandingBalance)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {activePatient.outstandingBalance > 0 ? 'مستحق السداد' : 'خالص السداد'}
                    </p>
                  </div>
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      activePatient.outstandingBalance > 0
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    <CreditCard className="h-5 w-5" />
                  </div>
                </div>
              </div>
            </section>

            {/* Attendance & Previous Visits Log (سجل التردد بالزيارات السابقة) */}
            <section className="clinical-surface overflow-hidden rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    سجل التردد والزيارات السابقة ({activePatient.completedVisitsCount})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {activePatient.firstVisitDate
                      ? `أول زيارة: ${activePatient.firstVisitDate} · آخر زيارة: ${activePatient.lastPreviousVisitDate}`
                      : 'توثيق كامل لتردد المريض على العيادة والإجراءات المنفذة'}
                    {totalPreviousXraysCount > 0 && (
                      <span className="font-mono tabular-nums text-teal-800">
                        {' '}
                        · {totalPreviousXraysCount} أشعة محفوظة
                      </span>
                    )}
                  </p>
                </div>

                {activePatient.previousVisits.length > 0 && (
                  <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setVisitHistoryFilter('all')}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        visitHistoryFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisitHistoryFilter('completed')}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        visitHistoryFilter === 'completed'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      حضور فعلي
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisitHistoryFilter('cancelled')}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        visitHistoryFilter === 'cancelled'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ملغاة
                    </button>
                  </div>
                )}
              </div>

              {xrayError && (
                <div className="flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-5 py-2.5 text-xs text-rose-800">
                  <span>{xrayError}</span>
                  <button
                    type="button"
                    onClick={() => setXrayError('')}
                    aria-label="إغلاق التنبيه"
                    className="rounded p-0.5 text-rose-600 hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {filteredPreviousVisits.length === 0 ? (
                <div className="p-8 text-center">
                  <History className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">
                    {activePatient.previousVisits.length === 0
                      ? 'لا توجد زيارات سابقة مسجلة لهذا المريض حتى الآن.'
                      : 'لا توجد زيارات مطابقة للتصفية المحددة.'}
                  </p>
                  {activePatient.previousVisits.length === 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onBookFollowUp({
                          patientName: activePatient.patientName,
                          patientPhone: activePatient.patientPhone,
                          patientAge: activePatient.patientAge,
                          doctorName: activePatient.primaryDoctor,
                        })
                      }
                      className="mt-3 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      حجز زيارة جديدة
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200/80 bg-slate-50/70 font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">الزيارة</th>
                        <th className="px-4 py-3 whitespace-nowrap">التاريخ والوقت</th>
                        <th className="px-4 py-3 whitespace-nowrap">الإجراء والملاحظات</th>
                        <th className="px-4 py-3 whitespace-nowrap">موضع العلاج</th>
                        <th className="px-4 py-3 whitespace-nowrap">الطبيب والعيادة</th>
                        <th className="px-4 py-3 whitespace-nowrap">صور الأشعة</th>
                        <th className="px-4 py-3 whitespace-nowrap">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPreviousVisits.map((visit) => {
                        const visitNumber = activePatient.visitSequenceById.get(visit.id);
                        const weekday = getArabicWeekday(visit.date);
                        const xrays = visit.xrayImages ?? [];
                        const isUploading = uploadingBookingId === visit.id;
                        const canUpload = visit.status !== 'ملغي' && xrays.length < 10;
                        const canEditSite = visit.status !== 'ملغي';
                        const resolvedTeeth = resolveBookingTeeth(
                          visit.treatmentSite,
                          visit.treatmentTeeth
                        );
                        const siteColor = visit.treatmentColor || DEFAULT_TREATMENT_COLOR;

                        return (
                          <tr key={visit.id} className="transition-colors hover:bg-slate-50/70">
                            <td className="px-4 py-3.5 align-top font-mono font-bold tabular-nums text-teal-800 whitespace-nowrap">
                              {visitNumber ? `#${visitNumber}` : '—'}
                            </td>
                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <div className="font-mono font-semibold tabular-nums text-slate-900">
                                {visit.date}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {weekday ? `${weekday} · ` : ''}
                                <span className="font-mono tabular-nums">{visit.timeSlot}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <div className="font-semibold text-slate-900">{visit.procedure}</div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {visit.visitType || 'كشف'} · {visit.source}
                              </div>
                              {visit.notes && (
                                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                  {visit.notes}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex min-w-[155px] flex-col gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canEditSite}
                                  onClick={() => canEditSite && setChartModalVisitId(visit.id)}
                                  title={
                                    canEditSite
                                      ? 'اضغط لتحديد موضع العلاج على dental chart'
                                      : 'زيارة ملغاة'
                                  }
                                  className={`group flex w-fit flex-col items-start gap-1 rounded-xl border border-transparent p-0.5 text-right transition-colors ${
                                    canEditSite
                                      ? 'cursor-pointer hover:border-teal-300 hover:bg-teal-50/40'
                                      : 'cursor-default opacity-70'
                                  }`}
                                >
                                  <DentalSketchMini teeth={resolvedTeeth} color={siteColor} />
                                  <div className="flex w-full items-center justify-between gap-1.5 px-1">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                                        style={{
                                          backgroundColor:
                                            resolvedTeeth.length > 0 ? siteColor : '#e2e8f0',
                                        }}
                                        aria-hidden="true"
                                      />
                                      <span
                                        className={`truncate max-w-[125px] text-[11px] ${
                                          visit.treatmentSite
                                            ? 'font-medium text-slate-800'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {visit.treatmentSite || 'تحديد على dental chart'}
                                      </span>
                                    </span>
                                    {canEditSite && (
                                      <Pencil className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-teal-700" />
                                    )}
                                  </div>
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <div className="font-medium text-slate-800">
                                {visit.doctorName.split('—')[0].trim()}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {visit.chairNumber}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex min-w-[140px] flex-wrap items-center gap-1.5">
                                {xrays.map((img, idx) => {
                                  const isBroken = Boolean(failedImageKeys[img.id]);
                                  return (
                                    <button
                                      key={img.id}
                                      type="button"
                                      title={img.title}
                                      onClick={() =>
                                        setLightboxState({
                                          visitId: visit.id,
                                          index: idx,
                                          inverted: false,
                                          zoomed: false,
                                        })
                                      }
                                      className="group relative h-11 w-14 overflow-hidden rounded-lg border border-slate-300 bg-slate-950 shadow-xs transition-all hover:border-teal-600 hover:ring-2 hover:ring-teal-600/20"
                                    >
                                      {isBroken ? (
                                        <div className="flex h-full w-full items-center justify-center bg-slate-900 text-teal-400">
                                          <Scan className="h-4 w-4" />
                                        </div>
                                      ) : (
                                        <img
                                          src={resolveXrayUrl(img.url)}
                                          alt={img.title}
                                          referrerPolicy="no-referrer"
                                          onError={() =>
                                            setFailedImageKeys((prev) => ({
                                              ...prev,
                                              [img.id]: true,
                                            }))
                                          }
                                          className="h-full w-full object-cover opacity-90 transition-transform duration-150 group-hover:scale-105 group-hover:opacity-100"
                                        />
                                      )}
                                      <span className="sr-only">{img.title}</span>
                                    </button>
                                  );
                                })}

                                {canUpload ? (
                                  <label
                                    className={`inline-flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-teal-600 hover:bg-teal-50/70 hover:text-teal-800 whitespace-nowrap ${
                                      isUploading ? 'pointer-events-none opacity-60' : ''
                                    }`}
                                  >
                                    <ImagePlus className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                                    <span>
                                      {isUploading
                                        ? 'جاري الرفع...'
                                        : xrays.length === 0
                                          ? 'رفع أشعة'
                                          : 'إضافة'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      disabled={isUploading}
                                      className="sr-only"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (file) {
                                          void handleXrayUpload(visit, file);
                                        }
                                      }}
                                    />
                                  </label>
                                ) : (
                                  xrays.length === 0 && (
                                    <span className="text-[11px] text-slate-400">لا توجد أشعة</span>
                                  )
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <StatusText status={visit.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Upcoming Visits */}
            {activePatient.upcomingVisits.length > 0 && (
              <section className="clinical-surface overflow-hidden rounded-2xl">
                <div className="border-b border-slate-200/80 px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    الزيارات القادمة ({activePatient.upcomingVisits.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {activePatient.upcomingVisits.map((visit) => (
                    <div
                      key={visit.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                          <span className="ml-2 rounded-md bg-teal-50 px-2 py-0.5 font-mono text-xs tabular-nums text-teal-800">
                            {visit.date} · {visit.timeSlot}
                          </span>
                          {visit.procedure}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <StatusText status={visit.status} />
                        <select
                          value={visit.status}
                          onChange={(e) =>
                            onUpdateBookingStatus(visit.id, e.target.value as BookingStatus)
                          }
                          aria-label={`تغيير حالة زيارة ${visit.procedure}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-teal-600"
                        >
                          <option value="مؤكد">مؤكد</option>
                          <option value="في الانتظار">في الانتظار</option>
                          <option value="قيد الكشف">قيد الكشف</option>
                          <option value="مكتمل">مكتمل</option>
                          <option value="ملغي">ملغي</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Treatment Cost & Balance Ledger */}
            <section className="clinical-surface overflow-hidden rounded-2xl">
              <div className="border-b border-slate-200/80 px-5 py-3.5">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  الحساب المالي والعلاج
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200/80 bg-slate-50/70 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">التاريخ</th>
                      <th className="px-4 py-3 whitespace-nowrap">الإجراء</th>
                      <th className="px-4 py-3 whitespace-nowrap">التكلفة</th>
                      <th className="px-4 py-3 whitespace-nowrap">المدفوع</th>
                      <th className="px-4 py-3 whitespace-nowrap">المتبقي</th>
                      <th className="px-4 py-3 whitespace-nowrap">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePatient.bookings.map((item) => {
                      const cost = inferBookingCost(item);
                      const paid = Math.min(cost, inferBookingPaid(item, cost));
                      const remaining = item.status === 'ملغي' ? 0 : Math.max(0, cost - paid);
                      const isEditing = editingPaymentId === item.id;

                      return (
                        <tr key={item.id} className="transition-colors hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {item.date}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {item.procedure}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                value={costInput}
                                onChange={(e) => setCostInput(e.target.value)}
                                aria-label="تعديل تكلفة العلاج"
                                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums outline-none focus:border-teal-600"
                              />
                            ) : (
                              formatEgp(item.status === 'ملغي' ? 0 : cost)
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                value={paymentInput}
                                onChange={(e) => setPaymentInput(e.target.value)}
                                aria-label="تعديل المبلغ المدفوع"
                                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums outline-none focus:border-teal-600"
                              />
                            ) : (
                              formatEgp(item.status === 'ملغي' ? 0 : paid)
                            )}
                          </td>
                          <td
                            className={`px-4 py-3 font-mono font-bold tabular-nums whitespace-nowrap ${
                              remaining > 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatEgp(remaining)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.status === 'ملغي' ? (
                              <span className="text-slate-400">ملغي</span>
                            ) : isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingPayment}
                                  onClick={() => savePaymentEdit(item)}
                                  className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPaymentId(null)}
                                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditPayment(item)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800"
                                >
                                  تعديل
                                </button>
                                {remaining > 0 && (
                                  <button
                                    type="button"
                                    disabled={savingPayment}
                                    onClick={() => settleFullBooking(item)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>سداد</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Radiology Lightbox Modal */}
      {lightboxState && activeLightboxVisit && currentLightboxXray && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          onClick={() => setLightboxState(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-950 text-teal-300 ring-1 ring-teal-500/30">
                  <Scan className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="truncate font-display text-sm font-bold text-white">
                    {currentLightboxXray.title}
                  </h4>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    <span>{activeLightboxVisit.procedure}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{activeLightboxVisit.date}</span>
                    {activeLightboxXrays.length > 1 && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums text-teal-300">
                          {lightboxState.index + 1} / {activeLightboxXrays.length}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxState((prev) =>
                      prev ? { ...prev, inverted: !prev.inverted } : prev
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    lightboxState.inverted
                      ? 'border-teal-500 bg-teal-500/20 text-teal-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Contrast className="h-3.5 w-3.5" />
                  <span>عكس التباين</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setLightboxState((prev) => (prev ? { ...prev, zoomed: !prev.zoomed } : prev))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    lightboxState.zoomed
                      ? 'border-teal-500 bg-teal-500/20 text-teal-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {lightboxState.zoomed ? (
                    <ZoomOut className="h-3.5 w-3.5" />
                  ) : (
                    <ZoomIn className="h-3.5 w-3.5" />
                  )}
                  <span>{lightboxState.zoomed ? 'تصغير' : 'تكبير'}</span>
                </button>

                {activeLightboxVisit.status !== 'ملغي' && (
                  <button
                    type="button"
                    disabled={deletingXrayId === currentLightboxXray.id}
                    onClick={() =>
                      void handleDeleteXray(activeLightboxVisit, currentLightboxXray.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-800/80 bg-rose-950/60 px-2.5 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-900/70 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {deletingXrayId === currentLightboxXray.id ? 'جاري الحذف...' : 'حذف'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setLightboxState(null)}
                  aria-label="إغلاق عارض الأشعة"
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Viewer Frame */}
            <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-auto bg-black p-4">
              {activeLightboxXrays.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="الصورة السابقة"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev
                          ? {
                              ...prev,
                              index:
                                (prev.index - 1 + activeLightboxXrays.length) %
                                activeLightboxXrays.length,
                            }
                          : prev
                      )
                    }
                    className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-slate-200 shadow-lg hover:border-teal-500 hover:text-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="الصورة التالية"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % activeLightboxXrays.length,
                            }
                          : prev
                      )
                    }
                    className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-slate-200 shadow-lg hover:border-teal-500 hover:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                </>
              )}

              {failedImageKeys[currentLightboxXray.id] ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-400">
                  <Scan className="h-10 w-10 text-teal-400" />
                  <p className="text-xs">تعذر تحميل ملف الأشعة للعرض المباشر.</p>
                </div>
              ) : (
                <img
                  src={resolveXrayUrl(currentLightboxXray.url)}
                  alt={currentLightboxXray.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImageKeys((prev) => ({
                      ...prev,
                      [currentLightboxXray.id]: true,
                    }))
                  }
                  className={`max-h-[68vh] rounded-lg object-contain transition-transform duration-200 ${
                    lightboxState.inverted ? 'invert' : ''
                  } ${lightboxState.zoomed ? 'scale-125 cursor-zoom-out' : 'cursor-zoom-in'}`}
                  onClick={() =>
                    setLightboxState((prev) => (prev ? { ...prev, zoomed: !prev.zoomed } : prev))
                  }
                />
              )}
            </div>

            {/* Thumbnail Strip */}
            {activeLightboxXrays.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-800 bg-slate-950 px-5 py-3">
                {activeLightboxXrays.map((item, idx) => {
                  const isActive = idx === lightboxState.index;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setLightboxState((prev) => (prev ? { ...prev, index: idx } : prev))
                      }
                      className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg border transition-all ${
                        isActive
                          ? 'border-teal-400 ring-2 ring-teal-500/40'
                          : 'border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {failedImageKeys[item.id] ? (
                        <div className="flex h-full w-full items-center justify-center bg-slate-900 text-teal-400">
                          <Scan className="h-4 w-4" />
                        </div>
                      ) : (
                        <img
                          src={resolveXrayUrl(item.url)}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Interactive Dental Chart Modal */}
      {activeChartVisit && (
        <DentalChartPickerModal
          isOpen={Boolean(activeChartVisit)}
          onClose={() => setChartModalVisitId(null)}
          title={`تحديد موضع العلاج — ${activeChartVisit.procedure}`}
          initialSite={activeChartVisit.treatmentSite}
          initialTeeth={activeChartVisit.treatmentTeeth}
          initialColor={activeChartVisit.treatmentColor}
          onSave={async (payload) => {
            setXrayError('');
            try {
              await onUpdateBookingTreatmentSite(activeChartVisit.id, payload);
            } catch (err) {
              setXrayError(err instanceof Error ? err.message : 'تعذر حفظ موضع العلاج.');
              throw err;
            }
          }}
        />
      )}
    </div>
  );
}
