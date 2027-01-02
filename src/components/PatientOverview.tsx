import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  CreditCard,
  Download,
  FilePlus2,
  FolderOpen,
  History,
  IdCard,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Scan,
  Search,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  User,
  UserPlus,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PatientPrintModal,
  type PatientPrintTarget,
  type PrintDocumentMode,
} from './PatientPrintModal.tsx';
import { PatientsExportModal } from './PatientsExportModal.tsx';
import { PatientArchiveModal } from './PatientArchiveModal.tsx';
import { resolveXrayUrl } from '../assets/media.ts';
import {
  XRAY_ASSET_PREFIX,
  deleteFirestoreXrayAsset,
  getCachedXrayAssetDataUrl,
  getFirestoreXrayAssetDataUrl,
  saveFirestoreXrayAsset,
} from '../services/firestoreSync.ts';
import { MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import {
  parseNumericValue,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from '../utils/numericInput.ts';
import { normalizeInvitedClinicStaffRole } from '../utils/clinicPermissions.ts';
import type {
  ArchivedPatientSpecialtyFile,
  BloodType,
  BookingStatus,
  ClinicDoctorMember,
  LabOrder,
  PatientBooking,
  PatientGender,
  PatientGeneralProfile,
  PatientSpecialtyFile,
  SpecialtyFileStatus,
  ToothTreatmentRecord,
  XrayImageItem,
} from '../types/dental.ts';
import {
  DEFAULT_TREATMENT_COLOR,
  DentalChartCanvas2D,
  DentalChartPickerModal,
  DentalSketchMini,
  TREATMENT_SITE_COLORS,
  formatTeethToArabicSite,
  getToothNameEn,
  resolveBookingTeeth,
  type ToothChartMeta,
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

const BLOOD_TYPES: BloodType[] = [
  'غير محدد',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

const SPECIALTY_FILE_STATUSES: SpecialtyFileStatus[] = ['نشط', 'متابعة', 'مكتمل'];

const CUSTOM_SPECIALTY_VALUE = '__custom__';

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

function formatSpecialtyCountLabel(count: number): string {
  if (count === 0) return 'لا توجد ملفات تخصص';
  if (count === 1) return 'ملف تخصص واحد';
  if (count === 2) return 'ملفان تخصصيان';
  if (count <= 10) return `${count} ملفات تخصصية`;
  return `${count} ملف تخصصي`;
}

function getSpecialtyFieldHints(specialty: string): {
  metricsLabel: string;
  metricsPlaceholder: string;
  complaintPlaceholder: string;
} {
  const clean = specialty.trim();
  if (clean.includes('رمد') || clean.includes('عيون')) {
    return {
      metricsLabel: 'فحوصات وقياسات الرمد (حدة الإبصار / ضغط العين)',
      metricsPlaceholder: 'مثال: OD 6/9 · OS 6/6 · ضغط العين 15 mmHg · قاع العين سليم',
      complaintPlaceholder: 'مثال: زغللة في الرؤية القريبة، جفاف أو احمرار العين...',
    };
  }
  if (clean.includes('أسنان') || clean.includes('اسنان')) {
    return {
      metricsLabel: 'قياسات وفحص الفم والأسنان',
      metricsPlaceholder: 'مثال: تسوس عميق بالضرس #36، التهاب لثة بسيط، إطباق طبيعي',
      complaintPlaceholder: 'مثال: ألم مستمر مع المشروبات الباردة في الفك السفلي...',
    };
  }
  if (clean.includes('باطنة')) {
    return {
      metricsLabel: 'العلامات الحيوية وقياسات الباطنة',
      metricsPlaceholder: 'مثال: الضغط 125/80 · السكر الصائم 102 · النبض 76 · الحرارة 37',
      complaintPlaceholder: 'مثال: إرهاق عام، آلام بالمعدة أو اضطراب الضغط...',
    };
  }
  if (clean.includes('أطفال')) {
    return {
      metricsLabel: 'قياسات النمو والتطعيمات للأطفال',
      metricsPlaceholder: 'مثال: الوزن 14 كجم · الطول 95 سم · التطعيمات مكتملة',
      complaintPlaceholder: 'مثال: ارتفاع بالحرارة، كحة أو متابعة نمو دورية...',
    };
  }
  if (clean.includes('عظام')) {
    return {
      metricsLabel: 'فحص المفاصل ومدى الحركة والأشعة',
      metricsPlaceholder: 'مثال: محدودية حركة بالكتف الأيمن، أشعة X-Ray سليمة من الكسور',
      complaintPlaceholder: 'مثال: ألم بالركبة اليمنى أو أسفل الظهر عند الحركة...',
    };
  }
  if (clean.includes('قلب')) {
    return {
      metricsLabel: 'قياسات القلب والأوعية الدموية',
      metricsPlaceholder: 'مثال: الضغط 130/85 · النبض 72 منتظم · ECG طبيعي',
      complaintPlaceholder: 'مثال: خفقان متقطع، ضيق تنفس مع المجهود...',
    };
  }
  if (clean.includes('نساء')) {
    return {
      metricsLabel: 'قياسات المتابعة والفحص الدوري',
      metricsPlaceholder: 'مثال: الضغط 115/75 · أسبوع الحمل 24 · السونار مطمئن',
      complaintPlaceholder: 'مثال: متابعة دورية أو فحص بالسونار...',
    };
  }
  return {
    metricsLabel: `قياسات وفحوصات تخصص ${clean || 'الطب'}`,
    metricsPlaceholder: 'سجّل العلامات الحيوية أو نتائج الفحوصات الخاصة بهذا التخصص...',
    complaintPlaceholder: 'وصف الشكوى الرئيسية للمريض عند فتح ملف التخصص...',
  };
}

function isKnownMedicalSpecialty(value?: string): boolean {
  return Boolean(value && (MEDICAL_SPECIALTIES as readonly string[]).includes(value));
}

function isDentalSpecialty(specialty?: string): boolean {
  if (!specialty) return false;
  const norm = normalizeArabicSearch(specialty);
  return norm.includes('اسنان') || norm.includes('dental');
}

function normalizeDoctorNameForMatch(raw?: string): string {
  const base = (raw || '').split('—')[0]?.trim() || '';
  if (!base) return '';
  return normalizeArabicSearch(base)
    .replace(/^(?:ا\.?\s*د\.?|دكتوره|دكتور|د\.|د\/|prof\.?|dr\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveDoctorSpecialty(
  doctorName: string | undefined,
  clinicDoctors: ClinicDoctorMember[],
  currentDoctorName?: string,
  currentDoctorSpecialty?: string
): string | undefined {
  const raw = (doctorName || '').trim();
  if (!raw) return undefined;
  const parts = raw.split('—').map((p) => p.trim());
  if (parts.length > 1 && parts[1]) {
    return parts[1];
  }
  const targetNorm = normalizeDoctorNameForMatch(raw);
  if (!targetNorm) return undefined;
  const matchedMember = clinicDoctors.find(
    (m) =>
      normalizeInvitedClinicStaffRole(m.staffRole) === 'doctor' &&
      normalizeDoctorNameForMatch(m.name) === targetNorm
  );
  if (matchedMember?.specialty?.trim()) {
    return matchedMember.specialty.trim();
  }
  if (
    currentDoctorName &&
    currentDoctorSpecialty?.trim() &&
    normalizeDoctorNameForMatch(currentDoctorName) === targetNorm
  ) {
    return currentDoctorSpecialty.trim();
  }
  return undefined;
}

function inferDentalColorFromProcedure(procedure?: string): string | undefined {
  const norm = normalizeArabicSearch(procedure || '');
  if (!norm) return undefined;
  if (
    /(عصب|جذور|قنوات|لب|اندو|endo|root\s*canal|pulpectomy|pulpotomy)/.test(norm)
  ) {
    return '#7c3aed';
  }
  if (
    /(جراح|خلع|ضرس\s*العقل|ضرس\s*عقل|استئصال|خراج|قطع\s*ذروه|خياطه|شق|extract|surg)/.test(
      norm
    )
  ) {
    return '#dc2626';
  }
  if (
    /(تاج|تركيب|زركون|بورسلين|ايماكس|emax|جسر|كوبري|طقم|فينير|لومينير|قشره|crown|bridge|veneer|prostho|denture)/.test(
      norm
    )
  ) {
    return '#eab308';
  }
  if (/(زراع|غرس|implant)/.test(norm)) {
    return '#2563eb';
  }
  if (/(تقويم|براكتس|مشد|مثبت|انفزلاين|ortho|braces|aligner)/.test(norm)) {
    return '#1e3a8a';
  }
  if (
    /(حشو|كومبوزيت|املغم|تنظيف|تلميع|تبييض|جير|فلوريد|filling|composite|amalgam|clean|scaling|whiten)/.test(
      norm
    )
  ) {
    return '#0284c7';
  }
  return undefined;
}

function getDentalColorShortLabel(hex?: string): string | undefined {
  if (!hex) return undefined;
  const match = TREATMENT_SITE_COLORS.find(
    (s) => s.hex.toLowerCase() === hex.trim().toLowerCase()
  );
  if (!match) return undefined;
  const parts = match.label.split('·');
  return (parts[1] || parts[0]).trim();
}

function extractBookingSpecialty(
  booking: PatientBooking,
  clinicDoctors: ClinicDoctorMember[],
  fallbackDoctorSpecialty?: string,
  currentDoctorName?: string
): string | undefined {
  if (booking.specialty?.trim()) return booking.specialty.trim();
  const resolved = resolveDoctorSpecialty(
    booking.doctorName,
    clinicDoctors,
    currentDoctorName,
    fallbackDoctorSpecialty
  );
  if (resolved) return resolved;
  return fallbackDoctorSpecialty?.trim() || undefined;
}

export interface PatientRecordSummary {
  key: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  primaryDoctor: string;
  generalProfile?: PatientGeneralProfile;
  specialtyFiles: PatientSpecialtyFile[];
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

export interface SavePatientProfilePayload {
  patientKey: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  gender?: PatientGender;
  bloodType?: BloodType;
  allergies?: string;
  chronicDiseases?: string;
  currentMedications?: string;
  emergencyContact?: string;
  generalNotes?: string;
}

export interface SavePatientSpecialtyFilePayload {
  id?: string;
  patientKey: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  fileCode?: string;
  attendingDoctor?: string;
  chiefComplaint?: string;
  diagnosis?: string;
  treatmentPlan?: string;
  prescriptions?: string;
  specialtyMetrics?: string;
  clinicalNotes?: string;
  treatmentSite?: string;
  treatmentTeeth?: number[];
  treatmentColor?: string;
  toothTreatments?: ToothTreatmentRecord[];
  lastVisitDate?: string;
  status: SpecialtyFileStatus;
}

interface PatientOverviewProps {
  bookings: PatientBooking[];
  labOrders: LabOrder[];
  patientProfiles?: PatientGeneralProfile[];
  patientSpecialtyFiles?: PatientSpecialtyFile[];
  clinicDoctors?: ClinicDoctorMember[];
  currentDoctorName?: string;
  currentDoctorSpecialty?: string;
  clinicName?: string;
  clinicPhone?: string;
  clinicAddress?: string;
  isFirebaseSession?: boolean;
  clinicOwnerId?: string;
  searchQuery?: string;
  initialPatientKey?: string | null;
  onBookFollowUp: (prefill: {
    patientName: string;
    patientPhone: string;
    patientNationalId?: string;
    patientAge?: number;
    doctorName: string;
    specialty?: string;
  }) => void;
  onUpdateBookingStatus: (id: string, status: BookingStatus) => Promise<void>;
  onUpdateBookingPayment: (
    id: string,
    payload: { paidAmount: number; treatmentCost?: number; procedure?: string; doctorName?: string }
  ) => Promise<void>;
  onUpdateBookingTreatmentSite: (
    id: string,
    payload: { treatmentSite: string; treatmentTeeth: number[]; treatmentColor: string }
  ) => Promise<void>;
  onUpdateBookingXrays: (id: string, xrayImages: XrayImageItem[]) => Promise<void>;
  onUpdateBookingSpecialty?: (id: string, specialty: string) => Promise<void>;
  onUpdatePatientNationalId: (bookingIds: string[], patientNationalId: string) => Promise<void>;
  onSavePatientProfile?: (payload: SavePatientProfilePayload) => Promise<PatientGeneralProfile>;
  onSavePatientSpecialtyFile?: (
    payload: SavePatientSpecialtyFilePayload
  ) => Promise<PatientSpecialtyFile>;
  onDeletePatientSpecialtyFile?: (
    file: PatientSpecialtyFile,
    archiveReason?: string
  ) => Promise<void>;
  archivedPatientFiles?: ArchivedPatientSpecialtyFile[];
  onRestoreArchivedPatientFile?: (record: ArchivedPatientSpecialtyFile) => Promise<void>;
  onDeleteArchivedPatientFile?: (recordId: string) => Promise<void>;
  onOpenWhatsAppReminder: (booking: PatientBooking, isConfirmation?: boolean) => void;
  canEditPayments?: boolean;
  canEditClinicalRecords?: boolean;
}

const DENTAL_PROCEDURE_SUGGESTIONS = [
  'علاج عصب (جذور)',
  'حشو كومبوزيت',
  'حشو عادي',
  'تاج / تركيبة',
  'خلع',
  'زراعة',
  'تنظيف وتلميع',
  'تقويم أسنان',
  'فحص وتشخيص',
];

function parseProcedureWithSession(raw: string): {
  treatmentType: string;
  sessionNumber: string;
} {
  const clean = (raw || '').trim();
  const dashMatch = clean.match(/^(.*?)\s*[—–-]\s*جلسة\s*(\d{1,2})\s*$/);
  if (dashMatch) {
    return {
      treatmentType: dashMatch[1].trim(),
      sessionNumber: dashMatch[2].trim(),
    };
  }
  const parenMatch = clean.match(/^(.*?)\s*\(\s*جلسة\s*(\d{1,2})\s*\)\s*$/);
  if (parenMatch) {
    return {
      treatmentType: parenMatch[1].trim(),
      sessionNumber: parenMatch[2].trim(),
    };
  }
  return { treatmentType: clean, sessionNumber: '' };
}

function formatProcedureWithSession(treatmentType: string, sessionRaw: string): string {
  const cleanType = treatmentType.trim();
  const cleanSession = sessionRaw.trim();
  if (!cleanType) return '';
  if (!cleanSession) return cleanType.slice(0, 200);
  const suffix = ` — جلسة ${cleanSession}`;
  return `${cleanType.slice(0, Math.max(1, 200 - suffix.length))}${suffix}`;
}

function normalizeSearchDigits(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
}

function resolvePatientLastVisitDate(p: PatientRecordSummary): string {
  const candidates: string[] = [];
  if (p.lastPreviousVisitDate && /^\d{4}-\d{2}-\d{2}$/.test(p.lastPreviousVisitDate)) {
    candidates.push(p.lastPreviousVisitDate);
  }
  for (const file of p.specialtyFiles) {
    if (file.lastVisitDate && /^\d{4}-\d{2}-\d{2}$/.test(file.lastVisitDate)) {
      candidates.push(file.lastVisitDate);
    }
  }
  if (candidates.length === 0) return '';
  candidates.sort();
  return candidates[candidates.length - 1];
}

function buildBookingToothTreatmentId(bookingId: string, fdi: number): string {
  const suffix = `-${fdi}`;
  const maxPrefixLen = 64 - suffix.length;
  return `tt-bk-${bookingId}`.slice(0, maxPrefixLen) + suffix;
}

function isBookingToothTreatmentPrefix(recordId: string, bookingId: string): boolean {
  const rawPrefix = `tt-bk-${bookingId}`.slice(0, 56);
  return recordId.startsWith(`${rawPrefix}-`);
}

function syncBookingToDentalTreatments(
  existing: ToothTreatmentRecord[] | undefined,
  params: {
    bookingId: string;
    teeth: number[];
    procedure: string;
    sessionNumber?: number;
    doctorName: string;
    date: string;
    color?: string;
  }
): ToothTreatmentRecord[] {
  const baseList = Array.isArray(existing) ? existing : [];
  const nextTeethSet = new Set(params.teeth);
  const nowIso = new Date().toISOString();
  const cleanProc = params.procedure.trim().slice(0, 200);
  const cleanDoc = params.doctorName.trim().slice(0, 140) || 'طبيب العيادة';
  const cleanDate = params.date.trim().slice(0, 20) || new Date().toISOString().slice(0, 10);
  const validSession =
    params.sessionNumber &&
    Number.isInteger(params.sessionNumber) &&
    params.sessionNumber >= 1 &&
    params.sessionNumber <= 99
      ? params.sessionNumber
      : undefined;

  const updatedIds = new Set<string>();
  const kept: ToothTreatmentRecord[] = [];
  for (const rec of baseList) {
    if (isBookingToothTreatmentPrefix(rec.id, params.bookingId)) {
      if (!nextTeethSet.has(rec.toothFdi)) {
        continue;
      }
      updatedIds.add(rec.id);
      if (cleanProc) {
        kept.push({
          ...rec,
          procedure: cleanProc,
          doctorName: cleanDoc,
          date: cleanDate,
          sessionNumber: validSession,
          color: params.color || rec.color,
          updatedAt: nowIso,
        });
      } else {
        kept.push(rec);
      }
    } else {
      kept.push(rec);
    }
  }

  const additions: ToothTreatmentRecord[] = [];
  if (cleanProc) {
    for (const fdi of params.teeth) {
      const id = buildBookingToothTreatmentId(params.bookingId, fdi);
      if (updatedIds.has(id)) continue;
      additions.push({
        id,
        toothFdi: fdi,
        procedure: cleanProc,
        doctorName: cleanDoc,
        date: cleanDate,
        sessionNumber: validSession,
        color: params.color,
        updatedAt: nowIso,
      });
    }
  }

  return [...additions, ...kept].slice(0, 100);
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

export function buildPatientKey(
  booking: Pick<PatientBooking, 'patientPhone' | 'patientName'>
): string {
  const phone = booking.patientPhone.trim();
  return phone || booking.patientName.trim();
}

function XrayImage({
  url,
  alt,
  className,
  onClick,
  onError,
}: {
  url: string;
  alt: string;
  className?: string;
  onClick?: () => void;
  onError?: () => void;
}) {
  const assetId = url.startsWith(XRAY_ASSET_PREFIX) ? url.slice(XRAY_ASSET_PREFIX.length) : '';
  const initialSrc = assetId ? getCachedXrayAssetDataUrl(assetId) ?? '' : resolveXrayUrl(url);
  const [src, setSrc] = useState<string>(initialSrc);
  const [loading, setLoading] = useState<boolean>(Boolean(assetId && !initialSrc));

  useEffect(() => {
    if (!assetId) {
      setSrc(resolveXrayUrl(url));
      setLoading(false);
      return;
    }
    const cached = getCachedXrayAssetDataUrl(assetId);
    if (cached) {
      setSrc(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getFirestoreXrayAssetDataUrl(assetId).then((loaded) => {
      if (cancelled) return;
      if (loaded) {
        setSrc(loaded);
        setLoading(false);
      } else {
        setLoading(false);
        onError?.();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, assetId]);

  if (loading || !src) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-900/90 text-blue-400">
        <Scan className="h-4 w-4 animate-pulse opacity-70" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onClick={onClick}
      onError={onError}
      className={className}
    />
  );
}

export function PatientOverview({
  bookings,
  labOrders,
  patientProfiles = [],
  patientSpecialtyFiles = [],
  clinicDoctors = [],
  currentDoctorName = '',
  currentDoctorSpecialty = '',
  clinicName = '',
  clinicPhone = '',
  clinicAddress = '',
  isFirebaseSession = false,
  clinicOwnerId = '',
  searchQuery = '',
  initialPatientKey,
  onBookFollowUp,
  onUpdateBookingStatus,
  onUpdateBookingPayment,
  onUpdateBookingTreatmentSite,
  onUpdateBookingXrays,
  onUpdateBookingSpecialty,
  onUpdatePatientNationalId,
  onSavePatientProfile,
  onSavePatientSpecialtyFile,
  onDeletePatientSpecialtyFile,
  archivedPatientFiles = [],
  onRestoreArchivedPatientFile,
  onDeleteArchivedPatientFile,
  onOpenWhatsAppReminder,
  canEditPayments = true,
  canEditClinicalRecords = true,
}: PatientOverviewProps) {
  const { todayIso } = useCurrentDateIso();
  const [localSearch, setLocalSearch] = useState('');
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [filterPhone, setFilterPhone] = useState('');
  const [filterNationalId, setFilterNationalId] = useState('');
  const [filterLastVisitFrom, setFilterLastVisitFrom] = useState('');
  const [filterLastVisitTo, setFilterLastVisitTo] = useState('');
  const [printModalState, setPrintModalState] = useState<{
    open: boolean;
    mode: PrintDocumentMode;
    target: PatientPrintTarget | null;
  }>({ open: false, mode: 'prescription', target: null });
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiveReasonInput, setArchiveReasonInput] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'repeat' | 'upcoming' | 'balance'>('all');
  const [visitHistoryFilter, setVisitHistoryFilter] = useState<'all' | 'completed' | 'cancelled'>(
    'all'
  );
  const [visitSpecialtyFilter, setVisitSpecialtyFilter] = useState<string>('all');
  const [visitsGroupBySpecialty, setVisitsGroupBySpecialty] = useState<boolean>(true);
  const [updatingVisitSpecialtyId, setUpdatingVisitSpecialtyId] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(initialPatientKey || null);

  // Active section tab within the selected patient file:
  // 'general' | 'visits' | `spec:${specialtyFileId}`
  const [activeFileTab, setActiveFileTab] = useState<string>('general');

  // General profile inline edit state
  const [editingGeneralProfile, setEditingGeneralProfile] = useState(false);
  const [gpName, setGpName] = useState('');
  const [gpPhone, setGpPhone] = useState('');
  const [gpNationalId, setGpNationalId] = useState('');
  const [gpAge, setGpAge] = useState('');
  const [gpGender, setGpGender] = useState<PatientGender | ''>('');
  const [gpBloodType, setGpBloodType] = useState<BloodType>('غير محدد');
  const [gpAllergies, setGpAllergies] = useState('');
  const [gpChronicDiseases, setGpChronicDiseases] = useState('');
  const [gpMedications, setGpMedications] = useState('');
  const [gpEmergencyContact, setGpEmergencyContact] = useState('');
  const [gpNotes, setGpNotes] = useState('');
  const [savingGeneralProfile, setSavingGeneralProfile] = useState(false);
  const [generalProfileError, setGeneralProfileError] = useState('');
  const [generalProfileMessage, setGeneralProfileMessage] = useState('');

  // Create new patient modal state
  const [newPatientModalOpen, setNewPatientModalOpen] = useState(false);
  const [npName, setNpName] = useState('');
  const [npPhone, setNpPhone] = useState('');
  const [npNationalId, setNpNationalId] = useState('');
  const [npAge, setNpAge] = useState('');
  const [npGender, setNpGender] = useState<PatientGender | ''>('');
  const [npBloodType, setNpBloodType] = useState<BloodType>('غير محدد');
  const [npAllergies, setNpAllergies] = useState('');
  const [npChronicDiseases, setNpChronicDiseases] = useState('');
  const [npNotes, setNpNotes] = useState('');
  const [npError, setNpError] = useState('');
  const [savingNewPatient, setSavingNewPatient] = useState(false);

  // Create or edit specialty file modal / form state
  const [specialtyModalOpen, setSpecialtyModalOpen] = useState(false);
  const [editingSpecialtyId, setEditingSpecialtyId] = useState<string | null>(null);
  const [sfSpecialtyChoice, setSfSpecialtyChoice] = useState<string>(
    currentDoctorSpecialty && isKnownMedicalSpecialty(currentDoctorSpecialty)
      ? currentDoctorSpecialty
      : MEDICAL_SPECIALTIES[0]
  );
  const [sfCustomSpecialty, setSfCustomSpecialty] = useState('');
  const [sfAttendingDoctor, setSfAttendingDoctor] = useState('');
  const [sfStatus, setSfStatus] = useState<SpecialtyFileStatus>('نشط');
  const [sfChiefComplaint, setSfChiefComplaint] = useState('');
  const [sfMetrics, setSfMetrics] = useState('');
  const [sfDiagnosis, setSfDiagnosis] = useState('');
  const [sfTreatmentPlan, setSfTreatmentPlan] = useState('');
  const [sfPrescriptions, setSfPrescriptions] = useState('');
  const [sfClinicalNotes, setSfClinicalNotes] = useState('');
  const [sfTreatmentSite, setSfTreatmentSite] = useState('');
  const [sfTreatmentTeeth, setSfTreatmentTeeth] = useState<number[]>([]);
  const [sfTreatmentColor, setSfTreatmentColor] = useState<string>(DEFAULT_TREATMENT_COLOR);
  const [sfModalChartOpen, setSfModalChartOpen] = useState(false);
  const [sfError, setSfError] = useState('');
  const [savingSpecialtyFile, setSavingSpecialtyFile] = useState(false);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const [deletingSpecialtyFileId, setDeletingSpecialtyFileId] = useState<string | null>(null);
  const [specialtyNotice, setSpecialtyNotice] = useState('');
  const [specialtyViewChartOpen, setSpecialtyViewChartOpen] = useState(false);
  const [specialtyChartError, setSpecialtyChartError] = useState('');

  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentInput, setPaymentInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [procedureInput, setProcedureInput] = useState('');
  const [procedureSessionInput, setProcedureSessionInput] = useState('');
  const [paymentDoctorInput, setPaymentDoctorInput] = useState('');
  const [paymentSpecialtyInput, setPaymentSpecialtyInput] = useState('');
  const [paymentEditError, setPaymentEditError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [syncingVisitChartId, setSyncingVisitChartId] = useState<string | null>(null);

  const [editingNationalId, setEditingNationalId] = useState(false);
  const [nationalIdInput, setNationalIdInput] = useState('');
  const [savingNationalId, setSavingNationalId] = useState(false);

  const [chartModalVisitId, setChartModalVisitId] = useState<string | null>(null);
  const [inlineDentition, setInlineDentition] = useState<'permanent' | 'primary'>('permanent');
  const [inspectedToothFdi, setInspectedToothFdi] = useState<number | null>(null);
  const [toothFormOpen, setToothFormOpen] = useState(false);
  const [editingToothTreatmentId, setEditingToothTreatmentId] = useState<string | null>(null);
  const [ttProcedure, setTtProcedure] = useState('');
  const [ttDoctorName, setTtDoctorName] = useState('');
  const [ttDate, setTtDate] = useState('');
  const [ttSessionNumber, setTtSessionNumber] = useState('');
  const [ttColor, setTtColor] = useState<string>(DEFAULT_TREATMENT_COLOR);
  const [ttNotes, setTtNotes] = useState('');
  const [savingToothTreatment, setSavingToothTreatment] = useState(false);
  const [confirmDeleteToothTreatmentId, setConfirmDeleteToothTreatmentId] = useState<string | null>(null);

  const [uploadingBookingId, setUploadingBookingId] = useState<string | null>(null);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [dragOverZoneKey, setDragOverZoneKey] = useState<string | null>(null);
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
    setEditingGeneralProfile(false);
    setGeneralProfileError('');
    setGeneralProfileMessage('');
    setSpecialtyNotice('');
    setSpecialtyChartError('');
    setSpecialtyViewChartOpen(false);
    setConfirmDeleteFileId(null);
    setVisitSpecialtyFilter('all');
    setActiveFileTab('general');
    setInspectedToothFdi(null);
    setToothFormOpen(false);
    setEditingToothTreatmentId(null);
    setConfirmDeleteToothTreatmentId(null);
  }, [selectedKey]);

  useEffect(() => {
    setInspectedToothFdi(null);
    setToothFormOpen(false);
    setEditingToothTreatmentId(null);
    setConfirmDeleteToothTreatmentId(null);
  }, [activeFileTab]);

  useEffect(() => {
    setToothFormOpen(false);
    setEditingToothTreatmentId(null);
    setConfirmDeleteToothTreatmentId(null);
    setSpecialtyChartError('');
  }, [inspectedToothFdi]);

  const doctorNameOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (val?: string) => {
      const clean = val?.trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };
    if (currentDoctorName) {
      add(
        currentDoctorSpecialty
          ? `${currentDoctorName} — ${currentDoctorSpecialty}`
          : currentDoctorName
      );
    }
    for (const member of clinicDoctors) {
      if (normalizeInvitedClinicStaffRole(member.staffRole) !== 'doctor') continue;
      add(member.specialty ? `${member.name} — ${member.specialty}` : member.name);
    }
    return list;
  }, [currentDoctorName, currentDoctorSpecialty, clinicDoctors]);

  const patientSummaries = useMemo<PatientRecordSummary[]>(() => {
    const bookingsByKey = new Map<string, PatientBooking[]>();
    for (const booking of bookings) {
      const key = buildPatientKey(booking);
      if (!key) continue;
      const existing = bookingsByKey.get(key) || [];
      existing.push(booking);
      bookingsByKey.set(key, existing);
    }

    const profilesByKey = new Map<string, PatientGeneralProfile>();
    for (const profile of patientProfiles) {
      if (profile.patientKey) {
        profilesByKey.set(profile.patientKey, profile);
      }
    }

    const specialtyFilesByKey = new Map<string, PatientSpecialtyFile[]>();
    for (const file of patientSpecialtyFiles) {
      if (!file.patientKey) continue;
      const list = specialtyFilesByKey.get(file.patientKey) || [];
      list.push(file);
      specialtyFilesByKey.set(file.patientKey, list);
    }

    const allKeys = new Set<string>([
      ...bookingsByKey.keys(),
      ...profilesByKey.keys(),
      ...specialtyFilesByKey.keys(),
    ]);

    const list: PatientRecordSummary[] = [];
    for (const key of allKeys) {
      const groupBookings = bookingsByKey.get(key) || [];
      const profile = profilesByKey.get(key);
      const specFiles = [...(specialtyFilesByKey.get(key) || [])].sort((a, b) =>
        a.specialty.localeCompare(b.specialty, 'ar')
      );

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

      const resolvedName =
        profile?.patientName?.trim() ||
        latest?.patientName ||
        specFiles[0]?.patientName ||
        key;
      const resolvedPhone =
        profile?.patientPhone?.trim() ||
        latest?.patientPhone ||
        specFiles[0]?.patientPhone ||
        '';
      const matchingLabs = labOrders.filter(
        (l) => l.patientName.trim() === resolvedName.trim()
      );

      const latestBookingNationalId = [...sortedAll]
        .reverse()
        .find((b) => typeof b.patientNationalId === 'string' && b.patientNationalId.trim().length > 0)
        ?.patientNationalId?.trim();
      const resolvedNationalId = profile?.patientNationalId?.trim() || latestBookingNationalId;
      const resolvedAge =
        typeof profile?.patientAge === 'number'
          ? profile.patientAge
          : sortedAll.find((b) => typeof b.patientAge === 'number')?.patientAge;

      const resolvedDoctor =
        latest?.doctorName ||
        specFiles[0]?.attendingDoctor ||
        doctorNameOptions[0] ||
        'طبيب العيادة';

      list.push({
        key,
        patientName: resolvedName,
        patientPhone: resolvedPhone,
        patientNationalId: resolvedNationalId,
        patientAge: resolvedAge,
        primaryDoctor: resolvedDoctor,
        generalProfile: profile,
        specialtyFiles: specFiles,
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
      if (a.specialtyFiles.length !== b.specialtyFiles.length) {
        return b.specialtyFiles.length - a.specialtyFiles.length;
      }
      if (a.completedVisitsCount !== b.completedVisitsCount) {
        return b.completedVisitsCount - a.completedVisitsCount;
      }
      if (a.upcomingVisits.length !== b.upcomingVisits.length) {
        return b.upcomingVisits.length - a.upcomingVisits.length;
      }
      return b.outstandingBalance - a.outstandingBalance;
    });
  }, [bookings, patientProfiles, patientSpecialtyFiles, labOrders, todayIso, doctorNameOptions]);

  const effectiveSearch = normalizeArabicSearch(localSearch || searchQuery);
  const hasSearchQuery = effectiveSearch.length > 0;
  const phoneFilterDigits = normalizeSearchDigits(filterPhone);
  const phoneFilterText = normalizeArabicSearch(filterPhone);
  const nationalIdFilterDigits = normalizeSearchDigits(filterNationalId);
  const nationalIdFilterText = normalizeArabicSearch(filterNationalId);
  const activeAdvancedFilterCount =
    (filterPhone.trim() ? 1 : 0) +
    (filterNationalId.trim() ? 1 : 0) +
    (filterLastVisitFrom || filterLastVisitTo ? 1 : 0);
  const hasAdvancedFilters = activeAdvancedFilterCount > 0;
  const hasAnyPatientFilter = hasSearchQuery || hasAdvancedFilters;

  const filteredPatients = useMemo(() => {
    if (!hasAnyPatientFilter) {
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

      if (hasSearchQuery) {
        const specialtiesText = p.specialtyFiles.map((f) => f.specialty).join(' ');
        const hay = normalizeArabicSearch(
          `${p.patientName} ${p.patientPhone} ${p.patientNationalId ?? ''} ${p.primaryDoctor} ${specialtiesText}`
        );
        const searchDigits = normalizeSearchDigits(localSearch || searchQuery);
        const phoneDigits = normalizeSearchDigits(p.patientPhone);
        const idDigits = normalizeSearchDigits(p.patientNationalId);
        const matchedText = hay.includes(effectiveSearch);
        const matchedDigits =
          searchDigits.length >= 3 &&
          (phoneDigits.includes(searchDigits) || idDigits.includes(searchDigits));
        if (!matchedText && !matchedDigits) return false;
      }

      if (filterPhone.trim()) {
        const pDigits = normalizeSearchDigits(p.patientPhone);
        const pText = normalizeArabicSearch(p.patientPhone);
        const matchedPhone = phoneFilterDigits
          ? pDigits.includes(phoneFilterDigits)
          : pText.includes(phoneFilterText);
        if (!matchedPhone) return false;
      }

      if (filterNationalId.trim()) {
        const allIds = [
          p.patientNationalId ?? '',
          ...p.bookings.map((b) => b.patientNationalId ?? ''),
        ];
        const matchedId = allIds.some((idVal) => {
          if (!idVal.trim()) return false;
          if (nationalIdFilterDigits) {
            return normalizeSearchDigits(idVal).includes(nationalIdFilterDigits);
          }
          return normalizeArabicSearch(idVal).includes(nationalIdFilterText);
        });
        if (!matchedId) return false;
      }

      if (filterLastVisitFrom || filterLastVisitTo) {
        const lastDate = resolvePatientLastVisitDate(p);
        if (!lastDate) return false;
        if (filterLastVisitFrom && lastDate < filterLastVisitFrom) return false;
        if (filterLastVisitTo && lastDate > filterLastVisitTo) return false;
      }

      return true;
    });
  }, [
    patientSummaries,
    listFilter,
    effectiveSearch,
    hasSearchQuery,
    hasAnyPatientFilter,
    selectedKey,
    localSearch,
    searchQuery,
    filterPhone,
    phoneFilterDigits,
    phoneFilterText,
    filterNationalId,
    nationalIdFilterDigits,
    nationalIdFilterText,
    filterLastVisitFrom,
    filterLastVisitTo,
  ]);

  const activePatient = useMemo(() => {
    if (selectedKey) {
      const exact = patientSummaries.find((p) => p.key === selectedKey);
      if (exact && (!hasAnyPatientFilter || filteredPatients.some((p) => p.key === exact.key))) {
        return exact;
      }
    }
    if (!hasAnyPatientFilter) return null;
    return filteredPatients[0] || null;
  }, [selectedKey, patientSummaries, filteredPatients, hasAnyPatientFilter]);

  const activeSpecialtyFile = useMemo(() => {
    if (!activePatient || !activeFileTab.startsWith('spec:')) return null;
    const id = activeFileTab.slice(5);
    return activePatient.specialtyFiles.find((f) => f.id === id) ?? null;
  }, [activePatient, activeFileTab]);

  // If the currently viewed specialty file was deleted, gracefully return to general tab
  useEffect(() => {
    if (activeFileTab.startsWith('spec:') && activePatient && !activeSpecialtyFile) {
      setActiveFileTab('general');
    }
  }, [activeFileTab, activePatient, activeSpecialtyFile]);

  const resolveVisitSpecialtyLabel = (visit: PatientBooking): string => {
    return (
      extractBookingSpecialty(
        visit,
        clinicDoctors,
        currentDoctorSpecialty,
        currentDoctorName
      ) || 'غير محدد التخصص'
    );
  };

  const allSpecialtyVisitGroups = useMemo(() => {
    if (!activePatient) return [];
    const grouped = new Map<
      string,
      {
        specialtyKey: string;
        specialty: string;
        visits: PatientBooking[];
        previousVisits: PatientBooking[];
        upcomingVisits: PatientBooking[];
        totalCost: number;
        totalPaid: number;
        xraysCount: number;
        specialtyFile: PatientSpecialtyFile | null;
      }
    >();

    const fileByNorm = new Map<string, PatientSpecialtyFile>();
    for (const file of activePatient.specialtyFiles) {
      fileByNorm.set(normalizeArabicSearch(file.specialty), file);
    }

    const sortedBookings = [...activePatient.bookings].sort((a, b) =>
      `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`)
    );

    for (const visit of sortedBookings) {
      if (visitHistoryFilter === 'completed' && visit.status === 'ملغي') continue;
      if (visitHistoryFilter === 'cancelled' && visit.status !== 'ملغي') continue;

      const label =
        extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty) ||
        'غير محدد التخصص';
      const normKey =
        label === 'غير محدد التخصص' ? '__unspecified__' : normalizeArabicSearch(label);

      let entry = grouped.get(normKey);
      if (!entry) {
        entry = {
          specialtyKey: normKey,
          specialty: fileByNorm.get(normKey)?.specialty || label,
          visits: [],
          previousVisits: [],
          upcomingVisits: [],
          totalCost: 0,
          totalPaid: 0,
          xraysCount: 0,
          specialtyFile: fileByNorm.get(normKey) ?? null,
        };
        grouped.set(normKey, entry);
      }

      entry.visits.push(visit);
      if (visit.date > todayIso) {
        entry.upcomingVisits.push(visit);
      } else {
        entry.previousVisits.push(visit);
      }
      if (visit.status !== 'ملغي') {
        const cost = inferBookingCost(visit);
        const paid = Math.min(cost, inferBookingPaid(visit, cost));
        entry.totalCost += cost;
        entry.totalPaid += paid;
      }
      entry.xraysCount += visit.xrayImages?.length ?? 0;
    }

    return Array.from(grouped.values()).sort((a, b) => {
      if (a.specialtyKey === '__unspecified__' && b.specialtyKey !== '__unspecified__') return 1;
      if (b.specialtyKey === '__unspecified__' && a.specialtyKey !== '__unspecified__') return -1;
      if (Boolean(a.specialtyFile) !== Boolean(b.specialtyFile)) {
        return a.specialtyFile ? -1 : 1;
      }
      return b.visits.length - a.visits.length;
    });
  }, [
    activePatient,
    visitHistoryFilter,
    clinicDoctors,
    currentDoctorSpecialty,
    todayIso,
  ]);

  useEffect(() => {
    if (
      visitSpecialtyFilter !== 'all' &&
      !allSpecialtyVisitGroups.some((g) => g.specialtyKey === visitSpecialtyFilter)
    ) {
      setVisitSpecialtyFilter('all');
    }
  }, [visitSpecialtyFilter, allSpecialtyVisitGroups]);

  const visibleSpecialtyVisitGroups = useMemo(() => {
    if (visitSpecialtyFilter === 'all') return allSpecialtyVisitGroups;
    return allSpecialtyVisitGroups.filter((g) => g.specialtyKey === visitSpecialtyFilter);
  }, [allSpecialtyVisitGroups, visitSpecialtyFilter]);

  const filteredPreviousVisits = useMemo(() => {
    if (!activePatient) return [];
    return activePatient.previousVisits.filter((visit) => {
      if (visitHistoryFilter === 'completed') return visit.status !== 'ملغي';
      if (visitHistoryFilter === 'cancelled') return visit.status === 'ملغي';
      if (visitSpecialtyFilter !== 'all') {
        const label =
          extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty) ||
          'غير محدد التخصص';
        const normKey =
          label === 'غير محدد التخصص' ? '__unspecified__' : normalizeArabicSearch(label);
        if (normKey !== visitSpecialtyFilter) return false;
      }
      return true;
    });
  }, [
    activePatient,
    visitHistoryFilter,
    visitSpecialtyFilter,
    clinicDoctors,
    currentDoctorSpecialty,
  ]);

  const filteredUpcomingVisits = useMemo(() => {
    if (!activePatient) return [];
    if (visitSpecialtyFilter === 'all') return activePatient.upcomingVisits;
    return activePatient.upcomingVisits.filter((visit) => {
      const label =
        extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty) ||
        'غير محدد التخصص';
      const normKey =
        label === 'غير محدد التخصص' ? '__unspecified__' : normalizeArabicSearch(label);
      return normKey === visitSpecialtyFilter;
    });
  }, [activePatient, visitSpecialtyFilter, clinicDoctors, currentDoctorSpecialty]);

  const visitSpecialtyCountByNorm = useMemo(() => {
    const map = new Map<string, number>();
    if (!activePatient) return map;
    for (const visit of activePatient.bookings) {
      const label = extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty);
      if (!label) continue;
      const key = normalizeArabicSearch(label);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [activePatient, clinicDoctors, currentDoctorSpecialty]);

  const activeSpecialtyVisits = useMemo(() => {
    if (!activePatient || !activeSpecialtyFile) return [];
    const targetSpec = normalizeArabicSearch(activeSpecialtyFile.specialty);
    return [...activePatient.bookings]
      .filter((b) => {
        const bookingSpec = extractBookingSpecialty(b, clinicDoctors, currentDoctorSpecialty);
        return bookingSpec ? normalizeArabicSearch(bookingSpec) === targetSpec : false;
      })
      .sort((a, b) => `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`));
  }, [activePatient, activeSpecialtyFile, clinicDoctors, currentDoctorSpecialty]);

  const dentalVisitsByTooth = useMemo(() => {
    const map = new Map<number, PatientBooking[]>();
    if (!activePatient) return map;
    const sortedDental = [...activePatient.bookings]
      .filter((b) => {
        if (b.status === 'ملغي') return false;
        const spec = extractBookingSpecialty(b, clinicDoctors, currentDoctorSpecialty);
        return isDentalSpecialty(spec);
      })
      .sort((a, b) => `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`));

    for (const visit of sortedDental) {
      const teeth = resolveBookingTeeth(visit.treatmentSite, visit.treatmentTeeth);
      for (const fdi of teeth) {
        const list = map.get(fdi);
        if (list) {
          list.push(visit);
        } else {
          map.set(fdi, [visit]);
        }
      }
    }
    return map;
  }, [activePatient, clinicDoctors, currentDoctorSpecialty]);

  const dentalTreatmentsByTooth = useMemo(() => {
    const map = new Map<number, ToothTreatmentRecord[]>();
    if (!activePatient) return map;
    const allRecords: ToothTreatmentRecord[] = [];
    for (const file of activePatient.specialtyFiles) {
      if (!isDentalSpecialty(file.specialty) || !Array.isArray(file.toothTreatments)) continue;
      for (const rec of file.toothTreatments) {
        allRecords.push(rec);
      }
    }
    allRecords.sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      const sessionDiff = (b.sessionNumber ?? 0) - (a.sessionNumber ?? 0);
      if (sessionDiff !== 0) return sessionDiff;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
    for (const rec of allRecords) {
      const list = map.get(rec.toothFdi);
      if (list) {
        list.push(rec);
      } else {
        map.set(rec.toothFdi, [rec]);
      }
    }
    return map;
  }, [activePatient]);

  const dentalToothMetaByFdi = useMemo(() => {
    const meta: Record<number, ToothChartMeta> = {};
    const allTeeth = new Set<number>([
      ...dentalVisitsByTooth.keys(),
      ...dentalTreatmentsByTooth.keys(),
    ]);
    for (const fdi of allTeeth) {
      const visits = dentalVisitsByTooth.get(fdi) ?? [];
      const treatments = dentalTreatmentsByTooth.get(fdi) ?? [];
      const latestVisit = visits[0];
      const latestTreatment = treatments[0];
      const xrayCount = visits.reduce((sum, v) => sum + (v.xrayImages?.length ?? 0), 0);
      const useTreatmentAsLatest =
        Boolean(latestTreatment) &&
        (!latestVisit || latestTreatment.date >= latestVisit.date);
      const latest = useTreatmentAsLatest ? latestTreatment : latestVisit;
      if (!latest) continue;
      const syncedIds = new Set(treatments.map((t) => t.id));
      const unsyncedVisitsCount = visits.filter(
        (v) => !syncedIds.has(buildBookingToothTreatmentId(v.id, fdi))
      ).length;
      meta[fdi] = {
        color:
          (useTreatmentAsLatest
            ? latestTreatment?.color
            : latestVisit?.treatmentColor) ||
          latestTreatment?.color ||
          latestVisit?.treatmentColor ||
          DEFAULT_TREATMENT_COLOR,
        visitsCount: treatments.length + unsyncedVisitsCount,
        xrayCount,
        latestDoctor: useTreatmentAsLatest
          ? latestTreatment?.doctorName
          : latestVisit?.doctorName,
        latestDate: useTreatmentAsLatest ? latestTreatment?.date : latestVisit?.date,
        latestProcedure: useTreatmentAsLatest
          ? latestTreatment?.procedure
            ? `${latestTreatment.procedure}${
                latestTreatment.sessionNumber
                  ? ` (جلسة ${latestTreatment.sessionNumber})`
                  : ''
              }`
            : undefined
          : latestVisit?.procedure,
      };
    }
    return meta;
  }, [dentalVisitsByTooth, dentalTreatmentsByTooth]);

  useEffect(() => {
    if (!activeSpecialtyFile || !isDentalSpecialty(activeSpecialtyFile.specialty)) return;
    const fileTeeth = resolveBookingTeeth(
      activeSpecialtyFile.treatmentSite,
      activeSpecialtyFile.treatmentTeeth
    );
    const hasPrimary =
      fileTeeth.some((t) => t >= 51) ||
      Array.from(dentalVisitsByTooth.keys()).some((t) => t >= 51) ||
      Array.from(dentalTreatmentsByTooth.keys()).some((t) => t >= 51);
    setInlineDentition(hasPrimary ? 'primary' : 'permanent');
  }, [activeSpecialtyFile, dentalVisitsByTooth, dentalTreatmentsByTooth]);

  function openGeneralProfileEditor(patient: PatientRecordSummary) {
    const gp = patient.generalProfile;
    setGpName(gp?.patientName || patient.patientName);
    setGpPhone(gp?.patientPhone || patient.patientPhone);
    setGpNationalId(gp?.patientNationalId || patient.patientNationalId || '');
    setGpAge(
      typeof gp?.patientAge === 'number'
        ? String(gp.patientAge)
        : typeof patient.patientAge === 'number'
          ? String(patient.patientAge)
          : ''
    );
    setGpGender(gp?.gender || '');
    setGpBloodType(gp?.bloodType || 'غير محدد');
    setGpAllergies(gp?.allergies || '');
    setGpChronicDiseases(gp?.chronicDiseases || '');
    setGpMedications(gp?.currentMedications || '');
    setGpEmergencyContact(gp?.emergencyContact || '');
    setGpNotes(gp?.generalNotes || '');
    setGeneralProfileError('');
    setGeneralProfileMessage('');
    setEditingGeneralProfile(true);
  }

  async function handleSaveGeneralProfileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activePatient || !onSavePatientProfile) return;
    setGeneralProfileError('');
    setGeneralProfileMessage('');
    if (!gpName.trim() || !gpPhone.trim()) {
      setGeneralProfileError('يُرجى إدخال اسم المريض ورقم الهاتف.');
      return;
    }
    const parsedAge = gpAge.trim() ? parseNumericValue(gpAge) : undefined;
    if (
      gpAge.trim() &&
      (parsedAge === undefined || parsedAge < 0 || parsedAge > 120)
    ) {
      setGeneralProfileError('يُرجى إدخال عمر صحيح بين 0 و 120 سنة.');
      return;
    }

    setSavingGeneralProfile(true);
    try {
      await onSavePatientProfile({
        patientKey: activePatient.key,
        patientName: gpName.trim(),
        patientPhone: gpPhone.trim(),
        patientNationalId: gpNationalId.trim() || undefined,
        patientAge: parsedAge,
        gender: gpGender || undefined,
        bloodType: gpBloodType,
        allergies: gpAllergies.trim() || undefined,
        chronicDiseases: gpChronicDiseases.trim() || undefined,
        currentMedications: gpMedications.trim() || undefined,
        emergencyContact: gpEmergencyContact.trim() || undefined,
        generalNotes: gpNotes.trim() || undefined,
      });
      if (
        gpNationalId.trim() !== (activePatient.patientNationalId || '') &&
        activePatient.bookings.length > 0
      ) {
        await onUpdatePatientNationalId(
          activePatient.bookings.map((b) => b.id),
          gpNationalId.trim()
        ).catch(() => undefined);
      }
      setEditingGeneralProfile(false);
      setGeneralProfileMessage('تم حفظ البيانات العامة للمريض بنجاح.');
    } catch (err) {
      setGeneralProfileError(
        err instanceof Error ? err.message : 'تعذر حفظ البيانات العامة للمريض.'
      );
    } finally {
      setSavingGeneralProfile(false);
    }
  }

  function openNewPatientModal() {
    setNpName('');
    setNpPhone('');
    setNpNationalId('');
    setNpAge('');
    setNpGender('');
    setNpBloodType('غير محدد');
    setNpAllergies('');
    setNpChronicDiseases('');
    setNpNotes('');
    setNpError('');
    setNewPatientModalOpen(true);
  }

  async function handleCreateNewPatient(e: FormEvent) {
    e.preventDefault();
    if (!onSavePatientProfile) return;
    setNpError('');
    const cleanName = npName.trim();
    const cleanPhone = npPhone.trim();
    if (!cleanName || !cleanPhone) {
      setNpError('يُرجى إدخال اسم المريض ورقم الهاتف.');
      return;
    }
    const parsedAge = npAge.trim() ? parseNumericValue(npAge) : undefined;
    if (
      npAge.trim() &&
      (parsedAge === undefined || parsedAge < 0 || parsedAge > 120)
    ) {
      setNpError('يُرجى إدخال عمر صحيح بين 0 و 120 سنة.');
      return;
    }
    const patientKey = cleanPhone || cleanName;
    setSavingNewPatient(true);
    try {
      await onSavePatientProfile({
        patientKey,
        patientName: cleanName,
        patientPhone: cleanPhone,
        patientNationalId: npNationalId.trim() || undefined,
        patientAge: parsedAge,
        gender: npGender || undefined,
        bloodType: npBloodType,
        allergies: npAllergies.trim() || undefined,
        chronicDiseases: npChronicDiseases.trim() || undefined,
        generalNotes: npNotes.trim() || undefined,
      });
      setNewPatientModalOpen(false);
      setLocalSearch('');
      setSelectedKey(patientKey);
      setActiveFileTab('general');
      setGeneralProfileMessage('تم إنشاء الملف العام للمريض. يمكنك الآن إضافة ملفات التخصصات الطبية.');
    } catch (err) {
      setNpError(err instanceof Error ? err.message : 'تعذر إنشاء ملف المريض.');
    } finally {
      setSavingNewPatient(false);
    }
  }

  function resolveDoctorForSpecialty(spec: string): string {
    const cleanSpec = normalizeArabicSearch(spec);
    const matchingMember = clinicDoctors.find(
      (m) => normalizeArabicSearch(m.specialty) === cleanSpec
    );
    if (matchingMember) {
      return `${matchingMember.name} — ${matchingMember.specialty}`;
    }
    if (
      currentDoctorSpecialty &&
      normalizeArabicSearch(currentDoctorSpecialty) === cleanSpec &&
      currentDoctorName
    ) {
      return `${currentDoctorName} — ${currentDoctorSpecialty}`;
    }
    return doctorNameOptions[0] || currentDoctorName || '';
  }

  function openCreateSpecialtyModal(preselectedSpecialty?: string) {
    if (!activePatient) return;
    const defaultSpec =
      preselectedSpecialty ||
      (currentDoctorSpecialty && !activePatient.specialtyFiles.some((f) => f.specialty === currentDoctorSpecialty)
        ? currentDoctorSpecialty
        : MEDICAL_SPECIALTIES.find(
            (spec) => !activePatient.specialtyFiles.some((f) => f.specialty === spec)
          ) || MEDICAL_SPECIALTIES[0]);

    setEditingSpecialtyId(null);
    if (isKnownMedicalSpecialty(defaultSpec)) {
      setSfSpecialtyChoice(defaultSpec);
      setSfCustomSpecialty('');
    } else {
      setSfSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
      setSfCustomSpecialty(defaultSpec);
    }
    setSfAttendingDoctor(resolveDoctorForSpecialty(defaultSpec));
    setSfStatus('نشط');
    setSfChiefComplaint('');
    setSfMetrics('');
    setSfDiagnosis('');
    setSfTreatmentPlan('');
    setSfPrescriptions('');
    setSfClinicalNotes('');
    setSfTreatmentSite('');
    setSfTreatmentTeeth([]);
    setSfTreatmentColor(DEFAULT_TREATMENT_COLOR);
    setSfModalChartOpen(false);
    setSfError('');
    setSpecialtyModalOpen(true);
  }

  function openEditSpecialtyModal(file: PatientSpecialtyFile) {
    setEditingSpecialtyId(file.id);
    if (isKnownMedicalSpecialty(file.specialty)) {
      setSfSpecialtyChoice(file.specialty);
      setSfCustomSpecialty('');
    } else {
      setSfSpecialtyChoice(CUSTOM_SPECIALTY_VALUE);
      setSfCustomSpecialty(file.specialty);
    }
    setSfAttendingDoctor(file.attendingDoctor || resolveDoctorForSpecialty(file.specialty));
    setSfStatus(file.status);
    setSfChiefComplaint(file.chiefComplaint || '');
    setSfMetrics(file.specialtyMetrics || '');
    setSfDiagnosis(file.diagnosis || '');
    setSfTreatmentPlan(file.treatmentPlan || '');
    setSfPrescriptions(file.prescriptions || '');
    setSfClinicalNotes(file.clinicalNotes || '');
    setSfTreatmentSite(file.treatmentSite || '');
    setSfTreatmentTeeth(resolveBookingTeeth(file.treatmentSite, file.treatmentTeeth));
    setSfTreatmentColor(file.treatmentColor || DEFAULT_TREATMENT_COLOR);
    setSfModalChartOpen(false);
    setSfError('');
    setSpecialtyModalOpen(true);
  }

  const resolvedModalSpecialty =
    sfSpecialtyChoice === CUSTOM_SPECIALTY_VALUE
      ? sfCustomSpecialty.trim()
      : sfSpecialtyChoice;

  const duplicateSpecialtyFile = useMemo(() => {
    if (!activePatient || !resolvedModalSpecialty) return null;
    const targetNorm = normalizeArabicSearch(resolvedModalSpecialty);
    return (
      activePatient.specialtyFiles.find(
        (f) => f.id !== editingSpecialtyId && normalizeArabicSearch(f.specialty) === targetNorm
      ) ?? null
    );
  }, [activePatient, resolvedModalSpecialty, editingSpecialtyId]);

  const specialtyHints = useMemo(
    () => getSpecialtyFieldHints(resolvedModalSpecialty),
    [resolvedModalSpecialty]
  );

  async function handleSaveSpecialtyFileSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activePatient || !onSavePatientSpecialtyFile) return;
    setSfError('');
    if (!resolvedModalSpecialty) {
      setSfError('يُرجى اختيار التخصص الطبي أو كتابته.');
      return;
    }
    if (duplicateSpecialtyFile) {
      setSfError(
        `يوجد بالفعل ملف خاص لتخصص «${duplicateSpecialtyFile.specialty}» لهذا المريض. يمكنك فتحه أو تعديله مباشرة.`
      );
      return;
    }

    setSavingSpecialtyFile(true);
    try {
      const includeDentalChart = isDentalSpecialty(resolvedModalSpecialty);
      const existingFile = editingSpecialtyId
        ? activePatient.specialtyFiles.find((f) => f.id === editingSpecialtyId)
        : undefined;
      const saved = await onSavePatientSpecialtyFile({
        id: editingSpecialtyId || undefined,
        patientKey: activePatient.key,
        patientName: activePatient.patientName,
        patientPhone: activePatient.patientPhone || activePatient.key,
        specialty: resolvedModalSpecialty,
        attendingDoctor: sfAttendingDoctor.trim() || undefined,
        chiefComplaint: includeDentalChart ? undefined : sfChiefComplaint.trim() || undefined,
        specialtyMetrics: includeDentalChart ? undefined : sfMetrics.trim() || undefined,
        diagnosis: includeDentalChart ? undefined : sfDiagnosis.trim() || undefined,
        treatmentPlan: includeDentalChart ? undefined : sfTreatmentPlan.trim() || undefined,
        prescriptions: includeDentalChart ? undefined : sfPrescriptions.trim() || undefined,
        clinicalNotes: includeDentalChart ? undefined : sfClinicalNotes.trim() || undefined,
        treatmentSite: includeDentalChart ? sfTreatmentSite.trim() : undefined,
        treatmentTeeth: includeDentalChart ? sfTreatmentTeeth : undefined,
        treatmentColor: includeDentalChart ? sfTreatmentColor : undefined,
        toothTreatments: includeDentalChart ? existingFile?.toothTreatments : undefined,
        lastVisitDate: existingFile?.lastVisitDate || activePatient.lastPreviousVisitDate || todayIso,
        status: sfStatus,
      });
      setSpecialtyModalOpen(false);
      setActiveFileTab(`spec:${saved.id}`);
      setSpecialtyNotice(
        editingSpecialtyId
          ? `تم تحديث ملف تخصص «${saved.specialty}» بنجاح.`
          : `تم إنشاء ملف خاص لتخصص «${saved.specialty}» بنجاح.`
      );
    } catch (err) {
      setSfError(err instanceof Error ? err.message : 'تعذر حفظ ملف التخصص.');
    } finally {
      setSavingSpecialtyFile(false);
    }
  }

  async function handleQuickSpecialtyStatusChange(
    file: PatientSpecialtyFile,
    nextStatus: SpecialtyFileStatus
  ) {
    if (!onSavePatientSpecialtyFile) return;
    try {
      await onSavePatientSpecialtyFile({
        id: file.id,
        patientKey: file.patientKey,
        patientName: file.patientName,
        patientPhone: file.patientPhone,
        specialty: file.specialty,
        fileCode: file.fileCode,
        attendingDoctor: file.attendingDoctor,
        chiefComplaint: file.chiefComplaint,
        specialtyMetrics: file.specialtyMetrics,
        diagnosis: file.diagnosis,
        treatmentPlan: file.treatmentPlan,
        prescriptions: file.prescriptions,
        clinicalNotes: file.clinicalNotes,
        treatmentSite: file.treatmentSite,
        treatmentTeeth: file.treatmentTeeth,
        treatmentColor: file.treatmentColor,
        toothTreatments: file.toothTreatments,
        lastVisitDate: file.lastVisitDate,
        status: nextStatus,
      });
      setSpecialtyNotice(`تم تحديث حالة ملف «${file.specialty}» إلى ${nextStatus}.`);
    } catch (err) {
      setSpecialtyNotice(err instanceof Error ? err.message : 'تعذر تحديث حالة الملف.');
    }
  }

  async function handleDeleteSpecialtyFileConfirm(file: PatientSpecialtyFile) {
    if (!onDeletePatientSpecialtyFile) return;
    setDeletingSpecialtyFileId(file.id);
    try {
      const cleanReason = archiveReasonInput.trim() || undefined;
      await onDeletePatientSpecialtyFile(file, cleanReason);
      setConfirmDeleteFileId(null);
      setArchiveReasonInput('');
      setActiveFileTab('general');
      setSpecialtyNotice(`تم حذف ملف تخصص «${file.specialty}» ونقله إلى الأرشيف.`);
    } catch (err) {
      setSpecialtyNotice(err instanceof Error ? err.message : 'تعذر حذف الملف وأرشفته.');
    } finally {
      setDeletingSpecialtyFileId(null);
    }
  }

  function startEditPayment(booking: PatientBooking) {
    if (!canEditPayments) return;
    const cost = inferBookingCost(booking);
    const paid = inferBookingPaid(booking, cost);
    const parsedProc = parseProcedureWithSession(booking.procedure);
    const matchedDocSpec = resolveDoctorSpecialty(
      booking.doctorName,
      clinicDoctors,
      currentDoctorName,
      currentDoctorSpecialty
    );
    setEditingPaymentId(booking.id);
    setCostInput(String(cost));
    setPaymentInput(String(paid));
    setProcedureInput(parsedProc.treatmentType);
    setProcedureSessionInput(parsedProc.sessionNumber);
    setPaymentDoctorInput(booking.doctorName || '');
    setPaymentSpecialtyInput(booking.specialty?.trim() || matchedDocSpec || '');
    setPaymentEditError('');
  }

  async function savePaymentEdit(booking: PatientBooking) {
    if (!canEditPayments) return;
    const cleanType = procedureInput.trim();
    if (!cleanType) {
      setPaymentEditError('يُرجى كتابة نوع العلاج أو الإجراء.');
      return;
    }
    const cleanDoctor = paymentDoctorInput.trim().slice(0, 140);
    if (!cleanDoctor) {
      setPaymentEditError('يُرجى كتابة اسم الطبيب المعالج.');
      return;
    }
    const rawSession = procedureSessionInput.trim();
    let validSession = '';
    let validSessionNum: number | undefined;
    if (rawSession !== '') {
      const parsedSession = Number(rawSession);
      if (!Number.isInteger(parsedSession) || parsedSession < 1 || parsedSession > 99) {
        setPaymentEditError('رقم الجلسة يجب أن يكون رقماً صحيحاً بين 1 و 99.');
        return;
      }
      validSession = String(parsedSession);
      validSessionNum = parsedSession;
    }
    const matchedDoctorSpec = resolveDoctorSpecialty(
      cleanDoctor,
      clinicDoctors,
      currentDoctorName,
      currentDoctorSpecialty
    );
    const resolvedNextSpecialty =
      matchedDoctorSpec ||
      paymentSpecialtyInput.trim() ||
      booking.specialty?.trim() ||
      currentDoctorSpecialty?.trim() ||
      '';
    const isRowDental = isDentalSpecialty(resolvedNextSpecialty) || isDentalVisit(booking);
    const nextProcedure = isRowDental
      ? formatProcedureWithSession(cleanType, validSession)
      : cleanType.slice(0, 200);
    const parsedCost = Math.max(0, parseNumericValue(costInput) ?? 0);
    const parsedPaid = Math.max(0, Math.min(parsedCost, parseNumericValue(paymentInput) ?? 0));
    setPaymentEditError('');
    setSavingPayment(true);
    try {
      await onUpdateBookingPayment(booking.id, {
        treatmentCost: parsedCost,
        paidAmount: parsedPaid,
        ...(nextProcedure !== booking.procedure ? { procedure: nextProcedure } : {}),
        ...(cleanDoctor !== booking.doctorName ? { doctorName: cleanDoctor } : {}),
      });
      if (
        onUpdateBookingSpecialty &&
        booking.status !== 'ملغي' &&
        resolvedNextSpecialty &&
        normalizeArabicSearch(resolvedNextSpecialty) !==
          normalizeArabicSearch(booking.specialty || '')
      ) {
        await onUpdateBookingSpecialty(booking.id, resolvedNextSpecialty);
      }
      setEditingPaymentId(null);
    } catch (err) {
      setPaymentEditError(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
      setSavingPayment(false);
      return;
    }

    if (isRowDental && activePatient) {
      const visitTeeth = resolveBookingTeeth(booking.treatmentSite, booking.treatmentTeeth);
      const inferredColor = inferDentalColorFromProcedure(cleanType);
      const visitSpecNorm = normalizeArabicSearch(resolvedNextSpecialty);
      const targetFile =
        activePatient.specialtyFiles.find(
          (f) =>
            isDentalSpecialty(f.specialty) &&
            visitSpecNorm &&
            normalizeArabicSearch(f.specialty) === visitSpecNorm
        ) || activePatient.specialtyFiles.find((f) => isDentalSpecialty(f.specialty));
      const nextColor =
        inferredColor ||
        booking.treatmentColor ||
        targetFile?.treatmentColor ||
        DEFAULT_TREATMENT_COLOR;

      if (visitTeeth.length > 0 && canEditClinicalRecords && booking.status !== 'ملغي') {
        const nextSite = booking.treatmentSite || formatTeethToArabicSite(visitTeeth);
        if (
          inferredColor &&
          (booking.treatmentColor || '').toLowerCase() !== inferredColor.toLowerCase()
        ) {
          try {
            await onUpdateBookingTreatmentSite(booking.id, {
              treatmentSite: nextSite,
              treatmentTeeth: visitTeeth,
              treatmentColor: inferredColor,
            });
          } catch {
            setPaymentEditError(
              'تم حفظ التعديلات، لكن تعذر تحديث لون موضع العلاج على المخطط تلقائياً.'
            );
          }
        }
      }

      if (visitTeeth.length > 0 && onSavePatientSpecialtyFile && targetFile) {
        const existingTeeth = resolveBookingTeeth(
          targetFile.treatmentSite,
          targetFile.treatmentTeeth
        );
        const mergedTeeth = Array.from(new Set([...existingTeeth, ...visitTeeth]))
          .sort((a, b) => a - b)
          .slice(0, 32);
        const mergedSite = formatTeethToArabicSite(mergedTeeth);
        const nextTreatments = syncBookingToDentalTreatments(targetFile.toothTreatments, {
          bookingId: booking.id,
          teeth: visitTeeth,
          procedure: cleanType,
          sessionNumber: validSessionNum,
          doctorName: cleanDoctor,
          date: booking.date,
          color: nextColor,
        });
        const nextLastVisit =
          !targetFile.lastVisitDate || booking.date >= targetFile.lastVisitDate
            ? booking.date
            : targetFile.lastVisitDate;
        try {
          await onSavePatientSpecialtyFile({
            id: targetFile.id,
            patientKey: targetFile.patientKey,
            patientName: targetFile.patientName,
            patientPhone: targetFile.patientPhone,
            specialty: targetFile.specialty,
            fileCode: targetFile.fileCode,
            attendingDoctor: targetFile.attendingDoctor,
            chiefComplaint: targetFile.chiefComplaint,
            specialtyMetrics: targetFile.specialtyMetrics,
            diagnosis: targetFile.diagnosis,
            treatmentPlan: targetFile.treatmentPlan,
            prescriptions: targetFile.prescriptions,
            clinicalNotes: targetFile.clinicalNotes,
            treatmentSite: mergedSite,
            treatmentTeeth: mergedTeeth,
            treatmentColor: targetFile.treatmentColor || nextColor,
            toothTreatments: nextTreatments,
            lastVisitDate: nextLastVisit,
            status: targetFile.status,
          });
          setSpecialtyNotice(
            'تم حفظ البيانات ومطابقة التخصص للطبيب وربط الإجراء ورقم الجلسة بموضع العلاج على الدنتال شارت.'
          );
        } catch {
          setPaymentEditError(
            'تم حفظ التعديلات في الحساب المالي، لكن تعذر تحديث سجل السن في ملف التخصص تلقائياً.'
          );
        }
      }
    }
    setSavingPayment(false);
  }

  async function handleSyncVisitColorToProcedure(
    visit: PatientBooking,
    targetColor: string
  ) {
    if (!canEditClinicalRecords || visit.status === 'ملغي') return;
    const visitTeeth = resolveBookingTeeth(visit.treatmentSite, visit.treatmentTeeth);
    if (visitTeeth.length === 0) return;
    setSyncingVisitChartId(visit.id);
    setPaymentEditError('');
    try {
      await onUpdateBookingTreatmentSite(visit.id, {
        treatmentSite: visit.treatmentSite || formatTeethToArabicSite(visitTeeth),
        treatmentTeeth: visitTeeth,
        treatmentColor: targetColor,
      });
      if (onSavePatientSpecialtyFile && activePatient) {
        const visitSpecNorm = normalizeArabicSearch(
          extractBookingSpecialty(
            visit,
            clinicDoctors,
            currentDoctorSpecialty,
            currentDoctorName
          ) || ''
        );
        const targetFile =
          activePatient.specialtyFiles.find(
            (f) =>
              isDentalSpecialty(f.specialty) &&
              visitSpecNorm &&
              normalizeArabicSearch(f.specialty) === visitSpecNorm
          ) || activePatient.specialtyFiles.find((f) => isDentalSpecialty(f.specialty));
        if (targetFile) {
          const parsedProc = parseProcedureWithSession(visit.procedure);
          const nextTreatments = syncBookingToDentalTreatments(targetFile.toothTreatments, {
            bookingId: visit.id,
            teeth: visitTeeth,
            procedure: parsedProc.treatmentType || visit.procedure,
            sessionNumber: parsedProc.sessionNumber
              ? Number(parsedProc.sessionNumber)
              : undefined,
            doctorName: visit.doctorName || targetFile.attendingDoctor || 'طبيب العيادة',
            date: visit.date,
            color: targetColor,
          });
          await onSavePatientSpecialtyFile({
            id: targetFile.id,
            patientKey: targetFile.patientKey,
            patientName: targetFile.patientName,
            patientPhone: targetFile.patientPhone,
            specialty: targetFile.specialty,
            fileCode: targetFile.fileCode,
            attendingDoctor: targetFile.attendingDoctor,
            chiefComplaint: targetFile.chiefComplaint,
            specialtyMetrics: targetFile.specialtyMetrics,
            diagnosis: targetFile.diagnosis,
            treatmentPlan: targetFile.treatmentPlan,
            prescriptions: targetFile.prescriptions,
            clinicalNotes: targetFile.clinicalNotes,
            treatmentSite: targetFile.treatmentSite,
            treatmentTeeth: targetFile.treatmentTeeth,
            treatmentColor: targetFile.treatmentColor || targetColor,
            toothTreatments: nextTreatments,
            lastVisitDate: targetFile.lastVisitDate,
            status: targetFile.status,
          });
        }
      }
      setSpecialtyNotice('تمت مطابقة لون موضع العلاج مع نوع الإجراء على الدنتال شارت.');
    } catch (err) {
      setPaymentEditError(
        err instanceof Error ? err.message : 'تعذر مطابقة لون موضع العلاج مع الإجراء.'
      );
    } finally {
      setSyncingVisitChartId(null);
    }
  }

  async function handleSyncVisitProcedureFromChart(
    visit: PatientBooking,
    record: ToothTreatmentRecord
  ) {
    if (!canEditPayments && !canEditClinicalRecords) return;
    setSyncingVisitChartId(visit.id);
    setPaymentEditError('');
    try {
      const nextProcedure = formatProcedureWithSession(
        record.procedure,
        record.sessionNumber ? String(record.sessionNumber) : ''
      );
      if (canEditPayments && nextProcedure && nextProcedure !== visit.procedure) {
        await onUpdateBookingPayment(visit.id, {
          paidAmount: inferBookingPaid(visit, inferBookingCost(visit)),
          treatmentCost: inferBookingCost(visit),
          procedure: nextProcedure,
        });
      }
      const nextColor =
        record.color ||
        inferDentalColorFromProcedure(record.procedure) ||
        visit.treatmentColor ||
        DEFAULT_TREATMENT_COLOR;
      const visitTeeth = resolveBookingTeeth(visit.treatmentSite, visit.treatmentTeeth);
      if (canEditClinicalRecords && visitTeeth.length > 0 && visit.status !== 'ملغي') {
        await onUpdateBookingTreatmentSite(visit.id, {
          treatmentSite: visit.treatmentSite || formatTeethToArabicSite(visitTeeth),
          treatmentTeeth: visitTeeth,
          treatmentColor: nextColor,
        });
      }
      setSpecialtyNotice('تمت مطابقة الإجراء واللون مع موضع العلاج على الدنتال شارت.');
    } catch (err) {
      setPaymentEditError(
        err instanceof Error ? err.message : 'تعذر مطابقة الإجراء مع الدنتال شارت.'
      );
    } finally {
      setSyncingVisitChartId(null);
    }
  }

  async function handleLinkVisitToChartTeeth(
    visit: PatientBooking,
    teeth: number[],
    color: string
  ) {
    if (!canEditClinicalRecords || visit.status === 'ملغي' || teeth.length === 0) return;
    setSyncingVisitChartId(visit.id);
    setPaymentEditError('');
    try {
      const uniqueTeeth = Array.from(new Set(teeth)).sort((a, b) => a - b);
      await onUpdateBookingTreatmentSite(visit.id, {
        treatmentSite: formatTeethToArabicSite(uniqueTeeth),
        treatmentTeeth: uniqueTeeth,
        treatmentColor: color,
      });
      setSpecialtyNotice(
        `تم ربط الإجراء بموضع العلاج على الدنتال شارت (${formatTeethToArabicSite(uniqueTeeth)}).`
      );
    } catch (err) {
      setPaymentEditError(
        err instanceof Error ? err.message : 'تعذر ربط الزيارة بموضع العلاج.'
      );
    } finally {
      setSyncingVisitChartId(null);
    }
  }

  async function settleFullBooking(booking: PatientBooking) {
    if (!canEditPayments) return;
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

  function isAllowedXrayFile(file: File): boolean {
    const allowedTypes = [
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/png',
      'image/x-png',
      'image/webp',
      'image/bmp',
    ];
    const mime = file.type.toLowerCase();
    if (allowedTypes.includes(mime)) return true;
    if (!mime || mime === 'application/octet-stream') {
      return /\.(jpe?g|png|webp|bmp)$/i.test(file.name);
    }
    return false;
  }

  function formatXrayError(err: unknown, fallback: string): string {
    if (!(err instanceof Error)) return fallback;
    const msg = err.message || '';
    if (msg.startsWith('{') && msg.includes('Missing or insufficient permissions')) {
      return 'لا توجد صلاحية لحفظ صور الأشعة على هذه الزيارة. تأكد من تسجيل الدخول بحساب طبيب معتمد أو من أن الزيارة غير ملغاة.';
    }
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
      return 'تعذر الاتصال بالخادم أثناء رفع صورة الأشعة. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.';
    }
    return msg || fallback;
  }

  async function normalizeXrayDataUrl(
    file: File,
    opts?: { maxDim?: number; maxDecodedBytes?: number }
  ): Promise<string> {
    const maxDim = opts?.maxDim ?? 1600;
    const maxDecodedBytes = opts?.maxDecodedBytes ?? 500 * 1024;
    const standardMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    const mime = file.type.toLowerCase();
    const rawDataUrl = await readFileAsDataUrl(file);
    const hasValidHeader = /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawDataUrl);

    if (standardMimes.has(mime) && hasValidHeader && file.size <= maxDecodedBytes) {
      return rawDataUrl;
    }

    // Re-encode large or non-standard MIME images (e.g., dragged OS files, x-png, pjpeg, bmp)
    // so the saved image is sharp, valid, and fits within persistent storage limits.
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('تعذر قراءة بيانات الصورة. تأكد أنها صورة JPG أو PNG أو WebP غير تالفة.'));
      el.src = rawDataUrl;
    });

    const dimensionSteps = [maxDim, Math.min(maxDim, 1280), 960];
    const qualitySteps = [0.82, 0.72, 0.6];

    for (const dim of dimensionSteps) {
      const scale = Math.min(1, dim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return rawDataUrl;
      }
      ctx.drawImage(img, 0, 0, width, height);

      for (const q of qualitySteps) {
        const encoded = canvas.toDataURL('image/jpeg', q);
        const base64Len = encoded.length - encoded.indexOf(',') - 1;
        if (base64Len * 0.75 <= maxDecodedBytes) {
          return encoded;
        }
      }
    }

    const fallbackCanvas = document.createElement('canvas');
    const fbScale = Math.min(1, 800 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    fallbackCanvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * fbScale));
    fallbackCanvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * fbScale));
    const fbCtx = fallbackCanvas.getContext('2d');
    if (fbCtx) {
      fbCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);
      return fallbackCanvas.toDataURL('image/jpeg', 0.52);
    }
    return rawDataUrl;
  }

  async function handleXrayUpload(visit: PatientBooking, input: File | FileList | File[]) {
    setXrayError('');
    const files =
      input instanceof File
        ? [input]
        : Array.from(input);
    if (files.length === 0) return;

    const existingXrays = visit.xrayImages ?? [];
    const remainingSlots = 10 - existingXrays.length;
    if (remainingSlots <= 0) {
      setXrayError('تم بلوغ الحد الأقصى (10 صور أشعة) لهذه الزيارة.');
      return;
    }

    const errors: string[] = [];
    const validFiles: File[] = [];
    for (const file of files) {
      if (!isAllowedXrayFile(file)) {
        errors.push(`«${file.name}»: صيغة غير مدعومة (JPG / PNG / WebP / BMP فقط).`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        errors.push(`«${file.name}»: حجم الملف كبير جداً (الحد الأقصى 10 ميجابايت قبل الضغط).`);
        continue;
      }
      validFiles.push(file);
    }

    const batch = validFiles.slice(0, remainingSlots);
    if (validFiles.length > remainingSlots) {
      errors.push(`تم اختيار ${batch.length} صور فقط لأن الحد الأقصى 10 صور للزيارة.`);
    }

    if (batch.length === 0) {
      if (errors.length > 0) setXrayError(errors[0]);
      return;
    }

    setUploadingBookingId(visit.id);
    const uploadedItems: XrayImageItem[] = [];
    try {
      const targetOwnerId = visit.ownerId || clinicOwnerId;
      for (let i = 0; i < batch.length; i++) {
        const file = batch[i];
        setUploadProgressText(batch.length > 1 ? `${i + 1}/${batch.length}` : '');
        try {
          const cleanName = (file.name.replace(/\.[^.]+$/, '').trim() || 'صورة أشعة').slice(0, 80);
          const xrayId = `xray-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
          let url = '';

          if (isFirebaseSession && targetOwnerId) {
            const dataUrl = await normalizeXrayDataUrl(file, {
              maxDim: 1600,
              maxDecodedBytes: 500 * 1024,
            });
            url = await saveFirestoreXrayAsset({
              id: xrayId,
              ownerId: targetOwnerId,
              bookingId: visit.id,
              title: cleanName,
              dataUrl,
            });
          } else {
            const dataUrl = await normalizeXrayDataUrl(file, {
              maxDim: 2200,
              maxDecodedBytes: 3 * 1024 * 1024,
            });
            const uploadRes = await fetch('/api/uploads/xray', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ dataUrl }),
            });
            if (!uploadRes.ok) {
              const errBody = (await uploadRes.json().catch(() => null)) as { error?: string } | null;
              if (errBody?.error) {
                throw new Error(errBody.error);
              }
              if (uploadRes.status === 413) {
                throw new Error('حجم الصورة كبير جداً على الخادم. يرجى اختيار صورة أصغر.');
              }
              if (uploadRes.status === 404) {
                throw new Error('خدمة رفع صور الأشعة غير متاحة على هذا الرابط حالياً.');
              }
              throw new Error(`تعذر رفع صورة الأشعة (رمز الخطأ ${uploadRes.status}).`);
            }
            const resJson = (await uploadRes.json()) as { url: string };
            url = resJson.url;
          }

          uploadedItems.push({
            id: xrayId,
            title: cleanName,
            url,
            uploadedAt: new Date().toISOString(),
          });
        } catch (fileErr) {
          errors.push(formatXrayError(fileErr, `تعذر رفع «${file.name}».`));
        }
      }

      if (uploadedItems.length > 0) {
        await onUpdateBookingXrays(visit.id, [...existingXrays, ...uploadedItems]);
      }
      if (errors.length > 0) {
        setXrayError(errors[0]);
      }
    } catch (err) {
      setXrayError(formatXrayError(err, 'تعذر حفظ صورة الأشعة في ملف المريض.'));
    } finally {
      setUploadingBookingId(null);
      setUploadProgressText('');
    }
  }

  async function handleDeleteXray(visit: PatientBooking, xrayId: string) {
    if (!canEditClinicalRecords) return;
    setXrayError('');
    setDeletingXrayId(xrayId);
    try {
      const currentXrays = visit.xrayImages ?? [];
      const removed = currentXrays.find((item) => item.id === xrayId);
      const nextXrays = currentXrays.filter((item) => item.id !== xrayId);
      await onUpdateBookingXrays(visit.id, nextXrays);
      if (removed?.url?.startsWith(XRAY_ASSET_PREFIX)) {
        void deleteFirestoreXrayAsset(removed.url.slice(XRAY_ASSET_PREFIX.length));
      }
      setFailedImageKeys((prev) => {
        if (!prev[xrayId]) return prev;
        const copy = { ...prev };
        delete copy[xrayId];
        return copy;
      });
      setLightboxState((prev) => {
        if (!prev || prev.visitId !== visit.id) return prev;
        if (nextXrays.length === 0) return null;
        return {
          ...prev,
          index: Math.min(prev.index, nextXrays.length - 1),
        };
      });
    } catch (err) {
      setXrayError(formatXrayError(err, 'تعذر حذف صورة الأشعة.'));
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

  const specialtySelectChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (val?: string) => {
      const clean = val?.trim();
      if (!clean || clean === 'غير محدد التخصص' || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };
    if (currentDoctorSpecialty) add(currentDoctorSpecialty);
    for (const member of clinicDoctors) {
      if (normalizeInvitedClinicStaffRole(member.staffRole) !== 'doctor') continue;
      add(member.specialty);
    }
    if (activePatient) {
      for (const f of activePatient.specialtyFiles) add(f.specialty);
      for (const b of activePatient.bookings) add(b.specialty);
    }
    for (const s of MEDICAL_SPECIALTIES) add(s);
    return list;
  }, [currentDoctorSpecialty, clinicDoctors, activePatient]);

  async function handleChangeVisitSpecialty(visitId: string, nextSpecialty: string) {
    if (!onUpdateBookingSpecialty) return;
    setUpdatingVisitSpecialtyId(visitId);
    try {
      await onUpdateBookingSpecialty(visitId, nextSpecialty);
      setSpecialtyNotice(
        nextSpecialty
          ? `تم تصنيف الزيارة ضمن تخصص «${nextSpecialty}».`
          : 'تمت إزالة التخصص المخصص للزيارة.'
      );
    } catch (err) {
      setSpecialtyNotice(err instanceof Error ? err.message : 'تعذر تحديث تخصص الزيارة.');
    } finally {
      setUpdatingVisitSpecialtyId(null);
    }
  }

  function isDentalVisit(visit: PatientBooking): boolean {
    const spec = extractBookingSpecialty(
      visit,
      clinicDoctors,
      currentDoctorSpecialty,
      currentDoctorName
    );
    return isDentalSpecialty(spec);
  }

  function renderVisitsTable(
    visits: PatientBooking[],
    options?: { forceDental?: boolean; forceNonDental?: boolean }
  ) {
    const showTreatmentSiteColumn = options?.forceNonDental
      ? false
      : options?.forceDental
        ? true
        : visits.some((visit) => isDentalVisit(visit));

    return (
      <div className="space-y-2">
        {paymentEditError && (
          <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {paymentEditError}
          </div>
        )}
        {/* Mobile Card View (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {visits.map((visit) => {
            const visitNumber = activePatient?.visitSequenceById.get(visit.id);
            const weekday = getArabicWeekday(visit.date);
            const xrays = visit.xrayImages ?? [];
            const isUploading = uploadingBookingId === visit.id;
            const canUpload = canEditClinicalRecords && visit.status !== 'ملغي' && xrays.length < 10;
            const canEditSite = canEditClinicalRecords && visit.status !== 'ملغي';
            const isRowDental = options?.forceDental
              ? true
              : options?.forceNonDental
                ? false
                : isDentalVisit(visit);
            const resolvedTeeth = resolveBookingTeeth(visit.treatmentSite, visit.treatmentTeeth);
            const siteColor = visit.treatmentColor || DEFAULT_TREATMENT_COLOR;
            const isUpcoming = visit.date > todayIso;
            const resolvedSpec = resolveVisitSpecialtyLabel(visit);
            const isUpdatingSpec = updatingVisitSpecialtyId === visit.id;
            const isEditing = editingPaymentId === visit.id;
            const cost = inferBookingCost(visit);
            const paid = Math.min(cost, inferBookingPaid(visit, cost));
            const remaining = visit.status === 'ملغي' ? 0 : Math.max(0, cost - paid);
            const parsedProc = parseProcedureWithSession(visit.procedure);
            const activeProcText = isEditing
              ? procedureInput
              : parsedProc.treatmentType || visit.procedure;
            const activeDoctorText = isEditing ? paymentDoctorInput : visit.doctorName;
            const doctorMatchedSpec = resolveDoctorSpecialty(
              activeDoctorText,
              clinicDoctors,
              currentDoctorName,
              currentDoctorSpecialty
            );
            const isSpecialtyMatchedToDoctor = Boolean(
              doctorMatchedSpec &&
                normalizeArabicSearch(
                  (isEditing ? paymentSpecialtyInput : visit.specialty || resolvedSpec) || ''
                ) === normalizeArabicSearch(doctorMatchedSpec)
            );
            const isSpecialtyMismatched = Boolean(
              doctorMatchedSpec &&
                visit.specialty?.trim() &&
                normalizeArabicSearch(visit.specialty) !==
                  normalizeArabicSearch(doctorMatchedSpec)
            );
            const inferredProcColor = isRowDental
              ? inferDentalColorFromProcedure(activeProcText)
              : undefined;
            const inferredProcColorLabel = getDentalColorShortLabel(inferredProcColor);
            const isColorMismatch = Boolean(
              isRowDental &&
                resolvedTeeth.length > 0 &&
                inferredProcColor &&
                siteColor.toLowerCase() !== inferredProcColor.toLowerCase()
            );
            const isSyncingChart = syncingVisitChartId === visit.id;
            const chartRecordOnTooth = (() => {
              if (!isRowDental || resolvedTeeth.length === 0) return null;
              for (const fdi of resolvedTeeth) {
                const records = dentalTreatmentsByTooth.get(fdi) ?? [];
                const exact = records.find((r) => isBookingToothTreatmentPrefix(r.id, visit.id));
                if (exact) return exact;
              }
              for (const fdi of resolvedTeeth) {
                const records = dentalTreatmentsByTooth.get(fdi) ?? [];
                if (records.length > 0) return records[0];
              }
              return null;
            })();
            const isChartProcDifferent = Boolean(
              chartRecordOnTooth &&
                (normalizeArabicSearch(chartRecordOnTooth.procedure) !==
                  normalizeArabicSearch(parsedProc.treatmentType || visit.procedure) ||
                  String(chartRecordOnTooth.sessionNumber || '') !==
                    (parsedProc.sessionNumber || ''))
            );
            const suggestedChartMatches = (() => {
              if (!isRowDental || resolvedTeeth.length > 0) return null;
              const normProc = normalizeArabicSearch(
                parsedProc.treatmentType || visit.procedure
              );
              if (!normProc || /^(كشف|فحص|متابعه|حجز)/.test(normProc)) return null;
              const matchedTeeth: number[] = [];
              let matchColor: string | undefined;
              for (const [fdi, records] of dentalTreatmentsByTooth.entries()) {
                const hit = records.find((r) => {
                  const rn = normalizeArabicSearch(r.procedure);
                  return (
                    rn && (rn === normProc || rn.includes(normProc) || normProc.includes(rn))
                  );
                });
                if (hit) {
                  matchedTeeth.push(fdi);
                  if (!matchColor && hit.color) matchColor = hit.color;
                }
              }
              if (matchedTeeth.length === 0) return null;
              matchedTeeth.sort((a, b) => a - b);
              return {
                teeth: matchedTeeth,
                label: formatTeethToArabicSite(matchedTeeth),
                color: matchColor || inferredProcColor || DEFAULT_TREATMENT_COLOR,
              };
            })();

            return (
              <div
                key={`mobile-${visit.id}`}
                className={`space-y-3 p-3.5 text-xs ${isEditing ? 'bg-blue-50/40' : 'bg-white'}`}
              >
                {/* Header: Visit #, Date/Time & Status */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold tabular-nums text-blue-800">
                        {visitNumber ? `#${visitNumber}` : isUpcoming ? 'قادمة' : '—'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {visit.date}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {weekday ? `${weekday} · ` : ''}
                      <span className="font-mono tabular-nums">{visit.timeSlot}</span>
                      {' · '}
                      {visit.visitType || 'كشف'} · {visit.source}
                    </div>
                  </div>
                  <StatusText status={visit.status} />
                </div>

                {/* Procedure, Session & Specialty */}
                <div className="space-y-2">
                  {isEditing ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={160}
                          list={isRowDental ? 'ledger-dental-procedures-list' : undefined}
                          value={procedureInput}
                          onChange={(e) => setProcedureInput(e.target.value)}
                          placeholder={
                            isRowDental ? 'نوع العلاج (علاج عصب، حشو...)' : 'نوع الإجراء'
                          }
                          aria-label="تعديل نوع العلاج أو الإجراء"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
                        />
                        {isRowDental && (
                          <input
                            type="number"
                            min={1}
                            max={99}
                            step={1}
                            inputMode="numeric"
                            dir="ltr"
                            value={procedureSessionInput}
                            onChange={(e) => setProcedureSessionInput(e.target.value)}
                            placeholder="جلسة"
                            aria-label="رقم الجلسة"
                            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-2 text-center font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        )}
                      </div>
                      {isRowDental && inferredProcColor && (
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                            style={{ backgroundColor: inferredProcColor }}
                            aria-hidden="true"
                          />
                          <span>
                            لون الدنتال شارت المطابق: {inferredProcColorLabel || 'مخصص'}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <span>{parsedProc.treatmentType || visit.procedure}</span>
                      {parsedProc.sessionNumber && (
                        <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-800 whitespace-nowrap">
                          جلسة {parsedProc.sessionNumber}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Specialty matched to doctor */}
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">التخصص:</span>
                      <select
                        value={paymentSpecialtyInput}
                        onChange={(e) => setPaymentSpecialtyInput(e.target.value)}
                        aria-label={`تخصص زيارة ${visit.date}`}
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-800 outline-none focus:border-blue-600"
                      >
                        <option value="">غير محدد</option>
                        {specialtySelectChoices.map((spec) => (
                          <option key={spec} value={spec}>
                            {spec}
                          </option>
                        ))}
                      </select>
                      {doctorMatchedSpec && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isSpecialtyMatchedToDoctor
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isSpecialtyMatchedToDoctor && <Check className="h-2.5 w-2.5" />}
                          <span>
                            {isSpecialtyMatchedToDoctor
                              ? 'مطابق للطبيب'
                              : `تخصص الطبيب: ${doctorMatchedSpec}`}
                          </span>
                        </span>
                      )}
                    </div>
                  ) : onUpdateBookingSpecialty && visit.status !== 'ملغي' ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">التخصص:</span>
                      <select
                        value={
                          visit.specialty?.trim() ||
                          (resolvedSpec !== 'غير محدد التخصص' ? resolvedSpec : '')
                        }
                        disabled={isUpdatingSpec}
                        onChange={(e) => void handleChangeVisitSpecialty(visit.id, e.target.value)}
                        aria-label={`تحديد التخصص الطبي لزيارة ${visit.date}`}
                        className={`max-w-full rounded-lg border bg-white px-2 py-1 text-xs font-medium outline-none focus:border-blue-600 disabled:opacity-60 ${
                          isSpecialtyMismatched
                            ? 'border-amber-300 text-amber-900'
                            : 'border-slate-200 text-blue-800'
                        }`}
                      >
                        <option value="">غير محدد</option>
                        {specialtySelectChoices.map((spec) => (
                          <option key={spec} value={spec}>
                            {spec}
                          </option>
                        ))}
                      </select>
                      {isSpecialtyMismatched && doctorMatchedSpec ? (
                        <button
                          type="button"
                          disabled={isUpdatingSpec}
                          onClick={() =>
                            void handleChangeVisitSpecialty(visit.id, doctorMatchedSpec)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 disabled:opacity-60"
                        >
                          <span>مطابقة مع الطبيب ({doctorMatchedSpec})</span>
                        </button>
                      ) : (
                        isSpecialtyMatchedToDoctor && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700">
                            <Check className="h-2.5 w-2.5" />
                            <span>مطابق للطبيب</span>
                          </span>
                        )
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] font-medium text-blue-800">
                      التخصص: {resolvedSpec}
                    </div>
                  )}

                  {/* Procedure <-> Dental Chart matching chips */}
                  {!isEditing && isRowDental && visit.status !== 'ملغي' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {resolvedTeeth.length > 0 ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full border border-slate-300"
                              style={{ backgroundColor: siteColor }}
                              aria-hidden="true"
                            />
                            <span className="truncate max-w-[180px]">
                              {visit.treatmentSite || formatTeethToArabicSite(resolvedTeeth)}
                            </span>
                            {!isColorMismatch && !isChartProcDifferent && (
                              <Check className="h-2.5 w-2.5 text-emerald-600" />
                            )}
                          </span>
                          {isColorMismatch && inferredProcColor && canEditClinicalRecords && (
                            <button
                              type="button"
                              disabled={isSyncingChart}
                              onClick={() =>
                                void handleSyncVisitColorToProcedure(visit, inferredProcColor)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800 disabled:opacity-60"
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: inferredProcColor }}
                                aria-hidden="true"
                              />
                              <span>مطابقة اللون ({inferredProcColorLabel || 'الإجراء'})</span>
                            </button>
                          )}
                          {isChartProcDifferent &&
                            chartRecordOnTooth &&
                            (canEditPayments || canEditClinicalRecords) && (
                              <button
                                type="button"
                                disabled={isSyncingChart}
                                onClick={() =>
                                  void handleSyncVisitProcedureFromChart(visit, chartRecordOnTooth)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-800 disabled:opacity-60"
                              >
                                <span>
                                  مطابقة مع المخطط: {chartRecordOnTooth.procedure}
                                  {chartRecordOnTooth.sessionNumber
                                    ? ` (جلسة ${chartRecordOnTooth.sessionNumber})`
                                    : ''}
                                </span>
                              </button>
                            )}
                        </>
                      ) : (
                        suggestedChartMatches &&
                        canEditClinicalRecords && (
                          <button
                            type="button"
                            disabled={isSyncingChart}
                            onClick={() =>
                              void handleLinkVisitToChartTeeth(
                                visit,
                                suggestedChartMatches.teeth,
                                suggestedChartMatches.color
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-800 disabled:opacity-60"
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: suggestedChartMatches.color }}
                              aria-hidden="true"
                            />
                            <span>مطابقة مع {suggestedChartMatches.label}</span>
                          </button>
                        )
                      )}
                    </div>
                  )}

                  {visit.notes && (
                    <p className="text-[11px] leading-relaxed text-slate-600">{visit.notes}</p>
                  )}
                </div>

                {/* Doctor & Dental Chart Mini */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                    <div className="text-[10px] font-medium text-slate-500">الطبيب والعيادة</div>
                    {isEditing ? (
                      <input
                        type="text"
                        maxLength={140}
                        list={doctorNameOptions.length > 0 ? 'ledger-doctors-list' : undefined}
                        value={paymentDoctorInput}
                        onChange={(e) => {
                          const nextDoc = e.target.value;
                          setPaymentDoctorInput(nextDoc);
                          const matchedSpec = resolveDoctorSpecialty(
                            nextDoc,
                            clinicDoctors,
                            currentDoctorName,
                            currentDoctorSpecialty
                          );
                          if (matchedSpec) {
                            setPaymentSpecialtyInput(matchedSpec);
                          }
                        }}
                        placeholder="اسم الطبيب المعالج"
                        aria-label="تعديل اسم الطبيب المعالج"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
                      />
                    ) : (
                      <div className="mt-0.5 font-medium text-slate-900">
                        {visit.doctorName.split('—')[0].trim() || 'غير محدد'}
                      </div>
                    )}
                    <div className="mt-0.5 text-[11px] text-slate-500">{visit.chairNumber}</div>
                  </div>

                  {showTreatmentSiteColumn && isRowDental && (
                    <button
                      type="button"
                      disabled={!canEditSite}
                      onClick={() => canEditSite && setChartModalVisitId(visit.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-right transition-colors ${
                        canEditSite ? 'hover:border-blue-300 hover:bg-blue-50/40' : 'opacity-70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-slate-500">موضع العلاج</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-800">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                            style={{
                              backgroundColor: resolvedTeeth.length > 0 ? siteColor : '#e2e8f0',
                            }}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {visit.treatmentSite || (canEditSite ? 'تحديد على المخطط' : 'غير محدد')}
                          </span>
                        </div>
                      </div>
                      <DentalSketchMini teeth={resolvedTeeth} color={siteColor} />
                    </button>
                  )}
                </div>

                {/* Merged Financial Summary */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2">
                  {visit.status === 'ملغي' ? (
                    <span className="text-[11px] text-slate-400">ملغي — 0 ج.م</span>
                  ) : isEditing ? (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-[11px]">
                        <span className="block text-slate-600">التكلفة:</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          autoComplete="off"
                          value={costInput}
                          onChange={(e) => setCostInput(sanitizeDecimalInput(e.target.value))}
                          aria-label="تعديل تكلفة العلاج"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                        />
                      </label>
                      <label className="space-y-1 text-[11px]">
                        <span className="block text-sky-700">المدفوع:</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          autoComplete="off"
                          value={paymentInput}
                          onChange={(e) => setPaymentInput(sanitizeDecimalInput(e.target.value))}
                          aria-label="تعديل المبلغ المدفوع"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px] tabular-nums">
                      <div>
                        <span className="block font-sans text-[10px] text-slate-500">التكلفة</span>
                        <span className="font-semibold text-slate-900">{formatEgp(cost)}</span>
                      </div>
                      <div>
                        <span className="block font-sans text-[10px] text-slate-500">المدفوع</span>
                        <span className="font-semibold text-sky-700">{formatEgp(paid)}</span>
                      </div>
                      <div>
                        <span className="block font-sans text-[10px] text-slate-500">المتبقي</span>
                        <span
                          className={
                            remaining > 0 ? 'font-bold text-rose-700' : 'font-semibold text-sky-700'
                          }
                        >
                          {formatEgp(remaining)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* X-rays & Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {xrays.map((img, idx) => {
                      const isBroken = Boolean(failedImageKeys[img.id]);
                      return (
                        <button
                          key={`m-${img.id}`}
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
                          className="relative h-10 w-12 overflow-hidden rounded-lg border border-slate-300 bg-slate-950"
                        >
                          {isBroken ? (
                            <div className="flex h-full w-full items-center justify-center bg-slate-900 text-blue-400">
                              <Scan className="h-4 w-4" />
                            </div>
                          ) : (
                            <XrayImage
                              url={img.url}
                              alt={img.title}
                              onError={() =>
                                setFailedImageKeys((prev) => ({
                                  ...prev,
                                  [img.id]: true,
                                }))
                              }
                              className="h-full w-full object-cover"
                            />
                          )}
                        </button>
                      );
                    })}
                    {canUpload && (
                      <label
                        className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 ${
                          isUploading ? 'pointer-events-none opacity-60' : ''
                        }`}
                      >
                        <ImagePlus className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                        <span>
                          {isUploading ? 'جاري الرفع...' : xrays.length === 0 ? 'رفع أشعة' : 'إضافة'}
                        </span>
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
                          disabled={isUploading}
                          className="sr-only"
                          onChange={(e) => {
                            const files = e.target.files;
                            if (files?.length) {
                              void handleXrayUpload(visit, files);
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isUpcoming && (
                      <select
                        value={visit.status}
                        onChange={(e) =>
                          void onUpdateBookingStatus(visit.id, e.target.value as BookingStatus)
                        }
                        aria-label={`تغيير حالة زيارة ${visit.procedure}`}
                        className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-blue-600"
                      >
                        <option value="مؤكد">مؤكد</option>
                        <option value="في الانتظار">في الانتظار</option>
                        <option value="قيد الكشف">قيد الكشف</option>
                        <option value="مكتمل">مكتمل</option>
                        <option value="ملغي">ملغي</option>
                      </select>
                    )}
                    {visit.status !== 'ملغي' &&
                      (isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={savingPayment}
                            onClick={() => void savePaymentEdit(visit)}
                            className="min-h-[38px] rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                          >
                            حفظ
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPaymentId(null);
                              setPaymentEditError('');
                            }}
                            className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600 hover:bg-slate-100"
                          >
                            إلغاء
                          </button>
                        </>
                      ) : (
                        canEditPayments && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditPayment(visit)}
                              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-800"
                            >
                              تعديل
                            </button>
                            {remaining > 0 && (
                              <button
                                type="button"
                                disabled={savingPayment}
                                onClick={() => void settleFullBooking(visit)}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>سداد</span>
                              </button>
                            )}
                          </>
                        )
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table View (md+) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200/80 bg-slate-50/70 font-semibold text-slate-600">
              <tr>
                <th className="px-3.5 py-3 whitespace-nowrap">الزيارة</th>
                <th className="px-3.5 py-3 whitespace-nowrap">التاريخ والوقت</th>
                <th className="px-3.5 py-3 whitespace-nowrap">الإجراء والتخصص</th>
                {showTreatmentSiteColumn && (
                  <th className="px-3.5 py-3 whitespace-nowrap">موضع العلاج</th>
                )}
                <th className="px-3.5 py-3 whitespace-nowrap">الطبيب والعيادة</th>
                <th className="px-3.5 py-3 whitespace-nowrap">صور الأشعة</th>
                <th className="px-3.5 py-3 whitespace-nowrap">الحساب المالي</th>
                <th className="px-3.5 py-3 whitespace-nowrap">الحالة والإجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visits.map((visit) => {
                const visitNumber = activePatient?.visitSequenceById.get(visit.id);
                const weekday = getArabicWeekday(visit.date);
                const xrays = visit.xrayImages ?? [];
                const isUploading = uploadingBookingId === visit.id;
                const canUpload = canEditClinicalRecords && visit.status !== 'ملغي' && xrays.length < 10;
                const canEditSite = canEditClinicalRecords && visit.status !== 'ملغي';
                const isRowDental = options?.forceDental
                  ? true
                  : options?.forceNonDental
                    ? false
                    : isDentalVisit(visit);
                const resolvedTeeth = resolveBookingTeeth(visit.treatmentSite, visit.treatmentTeeth);
                const siteColor = visit.treatmentColor || DEFAULT_TREATMENT_COLOR;
                const isUpcoming = visit.date > todayIso;
                const resolvedSpec = resolveVisitSpecialtyLabel(visit);
                const isUpdatingSpec = updatingVisitSpecialtyId === visit.id;
                const isEditing = editingPaymentId === visit.id;
                const cost = inferBookingCost(visit);
                const paid = Math.min(cost, inferBookingPaid(visit, cost));
                const remaining = visit.status === 'ملغي' ? 0 : Math.max(0, cost - paid);

                return (
                  <tr
                    key={visit.id}
                    className={`transition-colors ${
                      isEditing ? 'bg-blue-50/35' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-3.5 py-3.5 align-top font-mono font-bold tabular-nums text-blue-800 whitespace-nowrap">
                      {visitNumber ? `#${visitNumber}` : isUpcoming ? 'قادمة' : '—'}
                    </td>
                    <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                      <div className="font-mono font-semibold tabular-nums text-slate-900">
                        {visit.date}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {weekday ? `${weekday} · ` : ''}
                        <span className="font-mono tabular-nums">{visit.timeSlot}</span>
                      </div>
                    </td>
                    <td className="px-3.5 py-3.5 align-top">
                      {(() => {
                        const parsedProc = parseProcedureWithSession(visit.procedure);
                        const activeProcText = isEditing
                          ? procedureInput
                          : parsedProc.treatmentType || visit.procedure;
                        const activeDoctorText = isEditing ? paymentDoctorInput : visit.doctorName;
                        const doctorMatchedSpec = resolveDoctorSpecialty(
                          activeDoctorText,
                          clinicDoctors,
                          currentDoctorName,
                          currentDoctorSpecialty
                        );
                        const isSpecialtyMatchedToDoctor = Boolean(
                          doctorMatchedSpec &&
                            normalizeArabicSearch(
                              (isEditing
                                ? paymentSpecialtyInput
                                : visit.specialty || resolvedSpec) || ''
                            ) === normalizeArabicSearch(doctorMatchedSpec)
                        );
                        const isSpecialtyMismatched = Boolean(
                          doctorMatchedSpec &&
                            visit.specialty?.trim() &&
                            normalizeArabicSearch(visit.specialty) !==
                              normalizeArabicSearch(doctorMatchedSpec)
                        );
                        const inferredProcColor = isRowDental
                          ? inferDentalColorFromProcedure(activeProcText)
                          : undefined;
                        const inferredProcColorLabel =
                          getDentalColorShortLabel(inferredProcColor);
                        const isColorMismatch = Boolean(
                          isRowDental &&
                            resolvedTeeth.length > 0 &&
                            inferredProcColor &&
                            siteColor.toLowerCase() !== inferredProcColor.toLowerCase()
                        );
                        const isSyncingChart = syncingVisitChartId === visit.id;

                        const chartRecordOnTooth = (() => {
                          if (!isRowDental || resolvedTeeth.length === 0) return null;
                          for (const fdi of resolvedTeeth) {
                            const records = dentalTreatmentsByTooth.get(fdi) ?? [];
                            const exact = records.find((r) =>
                              isBookingToothTreatmentPrefix(r.id, visit.id)
                            );
                            if (exact) return exact;
                          }
                          for (const fdi of resolvedTeeth) {
                            const records = dentalTreatmentsByTooth.get(fdi) ?? [];
                            if (records.length > 0) return records[0];
                          }
                          return null;
                        })();

                        const isChartProcDifferent = Boolean(
                          chartRecordOnTooth &&
                            (normalizeArabicSearch(chartRecordOnTooth.procedure) !==
                              normalizeArabicSearch(parsedProc.treatmentType || visit.procedure) ||
                              String(chartRecordOnTooth.sessionNumber || '') !==
                                (parsedProc.sessionNumber || ''))
                        );

                        const suggestedChartMatches = (() => {
                          if (!isRowDental || resolvedTeeth.length > 0) return null;
                          const normProc = normalizeArabicSearch(
                            parsedProc.treatmentType || visit.procedure
                          );
                          if (!normProc || /^(كشف|فحص|متابعه|حجز)/.test(normProc)) return null;
                          const matchedTeeth: number[] = [];
                          let matchColor: string | undefined;
                          for (const [fdi, records] of dentalTreatmentsByTooth.entries()) {
                            const hit = records.find((r) => {
                              const rn = normalizeArabicSearch(r.procedure);
                              return rn && (rn === normProc || rn.includes(normProc) || normProc.includes(rn));
                            });
                            if (hit) {
                              matchedTeeth.push(fdi);
                              if (!matchColor && hit.color) matchColor = hit.color;
                            }
                          }
                          if (matchedTeeth.length === 0) return null;
                          matchedTeeth.sort((a, b) => a - b);
                          return {
                            teeth: matchedTeeth,
                            label: formatTeethToArabicSite(matchedTeeth),
                            color: matchColor || inferredProcColor || DEFAULT_TREATMENT_COLOR,
                          };
                        })();

                        return (
                          <>
                            {isEditing ? (
                              <div className="space-y-1.5">
                                <div className="flex min-w-[210px] flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    maxLength={160}
                                    list={
                                      isRowDental ? 'ledger-dental-procedures-list' : undefined
                                    }
                                    value={procedureInput}
                                    onChange={(e) => setProcedureInput(e.target.value)}
                                    placeholder={
                                      isRowDental
                                        ? 'نوع العلاج (علاج عصب، حشو...)'
                                        : 'نوع الإجراء'
                                    }
                                    aria-label="تعديل نوع العلاج أو الإجراء"
                                    className="min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
                                  />
                                  {isRowDental && (
                                    <input
                                      type="number"
                                      min={1}
                                      max={99}
                                      step={1}
                                      inputMode="numeric"
                                      dir="ltr"
                                      value={procedureSessionInput}
                                      onChange={(e) => setProcedureSessionInput(e.target.value)}
                                      placeholder="جلسة"
                                      aria-label="رقم الجلسة"
                                      className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                                    />
                                  )}
                                </div>
                                {isRowDental && inferredProcColor && (
                                  <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                                      style={{ backgroundColor: inferredProcColor }}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      لون الدنتال شارت المطابق:{' '}
                                      {inferredProcColorLabel || 'مخصص'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                                <span>{parsedProc.treatmentType || visit.procedure}</span>
                                {parsedProc.sessionNumber && (
                                  <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-800 whitespace-nowrap">
                                    جلسة {parsedProc.sessionNumber}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {visit.visitType || 'كشف'} · {visit.source}
                            </div>

                            {/* Specialty matched to treating doctor */}
                            {isEditing ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] text-slate-500">التخصص:</span>
                                <select
                                  value={paymentSpecialtyInput}
                                  onChange={(e) => setPaymentSpecialtyInput(e.target.value)}
                                  aria-label={`تخصص زيارة ${visit.date}`}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-800 outline-none focus:border-blue-600"
                                >
                                  <option value="">غير محدد</option>
                                  {specialtySelectChoices.map((spec) => (
                                    <option key={spec} value={spec}>
                                      {spec}
                                    </option>
                                  ))}
                                </select>
                                {doctorMatchedSpec && (
                                  <span
                                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                      isSpecialtyMatchedToDoctor
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    {isSpecialtyMatchedToDoctor && (
                                      <Check className="h-2.5 w-2.5" />
                                    )}
                                    <span>
                                      {isSpecialtyMatchedToDoctor
                                        ? 'مطابق للطبيب'
                                        : `تخصص الطبيب: ${doctorMatchedSpec}`}
                                    </span>
                                  </span>
                                )}
                              </div>
                            ) : onUpdateBookingSpecialty && visit.status !== 'ملغي' ? (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] text-slate-500">التخصص:</span>
                                <select
                                  value={
                                    visit.specialty?.trim() ||
                                    (resolvedSpec !== 'غير محدد التخصص' ? resolvedSpec : '')
                                  }
                                  disabled={isUpdatingSpec}
                                  onChange={(e) =>
                                    void handleChangeVisitSpecialty(visit.id, e.target.value)
                                  }
                                  aria-label={`تحديد التخصص الطبي لزيارة ${visit.date}`}
                                  className={`rounded-lg border bg-white px-2 py-0.5 text-[11px] font-medium outline-none focus:border-blue-600 disabled:opacity-60 ${
                                    isSpecialtyMismatched
                                      ? 'border-amber-300 text-amber-900'
                                      : 'border-slate-200 text-blue-800'
                                  }`}
                                >
                                  <option value="">غير محدد</option>
                                  {specialtySelectChoices.map((spec) => (
                                    <option key={spec} value={spec}>
                                      {spec}
                                    </option>
                                  ))}
                                </select>
                                {isSpecialtyMismatched && doctorMatchedSpec ? (
                                  <button
                                    type="button"
                                    disabled={isUpdatingSpec}
                                    onClick={() =>
                                      void handleChangeVisitSpecialty(visit.id, doctorMatchedSpec)
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap"
                                    title="تحديث تخصص الزيارة ليطابق تخصص الطبيب المعالج"
                                  >
                                    <span>مطابقة مع الطبيب ({doctorMatchedSpec})</span>
                                  </button>
                                ) : (
                                  isSpecialtyMatchedToDoctor && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 whitespace-nowrap">
                                      <Check className="h-2.5 w-2.5" />
                                      <span>مطابق للطبيب</span>
                                    </span>
                                  )
                                )}
                              </div>
                            ) : (
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-blue-800">
                                <span>التخصص: {resolvedSpec}</span>
                                {isSpecialtyMatchedToDoctor && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700">
                                    <Check className="h-2.5 w-2.5" />
                                    <span>مطابق للطبيب</span>
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Procedure <-> Dental Chart site matching indicator */}
                            {!isEditing && isRowDental && visit.status !== 'ملغي' && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {resolvedTeeth.length > 0 ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 whitespace-nowrap">
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-full border border-slate-300"
                                        style={{ backgroundColor: siteColor }}
                                        aria-hidden="true"
                                      />
                                      <span className="max-w-[140px] truncate">
                                        {visit.treatmentSite ||
                                          formatTeethToArabicSite(resolvedTeeth)}
                                      </span>
                                      {!isColorMismatch && !isChartProcDifferent && (
                                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                                      )}
                                    </span>

                                    {isColorMismatch && inferredProcColor && canEditClinicalRecords && (
                                      <button
                                        type="button"
                                        disabled={isSyncingChart}
                                        onClick={() =>
                                          void handleSyncVisitColorToProcedure(
                                            visit,
                                            inferredProcColor
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60 whitespace-nowrap"
                                        title="تحديث لون موضع العلاج ليطابق نوع الإجراء"
                                      >
                                        <span
                                          className="h-2 w-2 shrink-0 rounded-full"
                                          style={{ backgroundColor: inferredProcColor }}
                                          aria-hidden="true"
                                        />
                                        <span>
                                          مطابقة اللون ({inferredProcColorLabel || 'الإجراء'})
                                        </span>
                                      </button>
                                    )}

                                    {isChartProcDifferent &&
                                      chartRecordOnTooth &&
                                      (canEditPayments || canEditClinicalRecords) && (
                                        <button
                                          type="button"
                                          disabled={isSyncingChart}
                                          onClick={() =>
                                            void handleSyncVisitProcedureFromChart(
                                              visit,
                                              chartRecordOnTooth
                                            )
                                          }
                                          className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800 transition-colors hover:bg-violet-100 disabled:opacity-60 whitespace-nowrap"
                                          title="تحديث الإجراء ليتطابق مع المسجل على الدنتال شارت لهذا السن"
                                        >
                                          <span>
                                            مطابقة مع المخطط: {chartRecordOnTooth.procedure}
                                            {chartRecordOnTooth.sessionNumber
                                              ? ` (جلسة ${chartRecordOnTooth.sessionNumber})`
                                              : ''}
                                          </span>
                                        </button>
                                      )}
                                  </>
                                ) : (
                                  suggestedChartMatches &&
                                  canEditClinicalRecords && (
                                    <button
                                      type="button"
                                      disabled={isSyncingChart}
                                      onClick={() =>
                                        void handleLinkVisitToChartTeeth(
                                          visit,
                                          suggestedChartMatches.teeth,
                                          suggestedChartMatches.color
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap"
                                      title="ربط الإجراء بنفس موضع العلاج المطابق في الدنتال شارت"
                                    >
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-full"
                                        style={{ backgroundColor: suggestedChartMatches.color }}
                                        aria-hidden="true"
                                      />
                                      <span>مطابقة مع {suggestedChartMatches.label}</span>
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            {visit.notes && (
                              <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                {visit.notes}
                              </p>
                            )}
                          </>
                        );
                      })()}
                    </td>
                    {showTreatmentSiteColumn && (
                      <td className="px-3.5 py-3.5 align-top">
                        {isRowDental ? (
                          <div className="flex min-w-[132px] flex-col gap-1.5">
                            <button
                              type="button"
                              disabled={!canEditSite}
                              onClick={() => canEditSite && setChartModalVisitId(visit.id)}
                              title={
                                canEditSite
                                  ? 'اضغط لتحديد موضع العلاج على المخطط وربطه بالإجراء ورقم الجلسة'
                                  : !canEditClinicalRecords
                                    ? 'تعديل موضع العلاج متاح لمدير العيادة والطبيب فقط'
                                    : 'زيارة ملغاة'
                              }
                              className={`group flex w-fit flex-col items-start gap-1 rounded-xl border border-transparent p-0.5 text-right transition-colors ${
                                canEditSite
                                  ? 'cursor-pointer hover:border-blue-300 hover:bg-blue-50/40'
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
                                    className={`truncate max-w-[110px] text-[11px] ${
                                      visit.treatmentSite
                                        ? 'font-medium text-slate-800'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {visit.treatmentSite || (canEditSite ? 'تحديد على المخطط' : 'غير محدد')}
                                  </span>
                                </span>
                                {canEditSite && (
                                  <Pencil className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-blue-700" />
                                )}
                              </div>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    )}
                    <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                      {isEditing ? (
                        <input
                          type="text"
                          maxLength={140}
                          list={doctorNameOptions.length > 0 ? 'ledger-doctors-list' : undefined}
                          value={paymentDoctorInput}
                          onChange={(e) => {
                            const nextDoc = e.target.value;
                            setPaymentDoctorInput(nextDoc);
                            const matchedSpec = resolveDoctorSpecialty(
                              nextDoc,
                              clinicDoctors,
                              currentDoctorName,
                              currentDoctorSpecialty
                            );
                            if (matchedSpec) {
                              setPaymentSpecialtyInput(matchedSpec);
                            }
                          }}
                          placeholder="اسم الطبيب المعالج"
                          aria-label="تعديل اسم الطبيب المعالج"
                          className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
                        />
                      ) : (
                        <div className="font-medium text-slate-800">
                          {visit.doctorName.split('—')[0].trim() || 'غير محدد'}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-500">{visit.chairNumber}</div>
                    </td>
                    <td className="px-3.5 py-3.5 align-top">
                      {(() => {
                        const zoneKey = `table-${visit.id}`;
                        const isDragActive = dragOverZoneKey === zoneKey;
                        return (
                          <div
                            onDragEnter={(e) => {
                              if (!canUpload || isUploading) return;
                              e.preventDefault();
                              e.stopPropagation();
                              setDragOverZoneKey(zoneKey);
                            }}
                            onDragOver={(e) => {
                              if (!canUpload || isUploading) return;
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = 'copy';
                              if (dragOverZoneKey !== zoneKey) {
                                setDragOverZoneKey(zoneKey);
                              }
                            }}
                            onDragLeave={(e) => {
                              if (!canUpload) return;
                              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                setDragOverZoneKey((prev) => (prev === zoneKey ? null : prev));
                              }
                            }}
                            onDrop={(e) => {
                              if (!canUpload || isUploading) return;
                              e.preventDefault();
                              e.stopPropagation();
                              setDragOverZoneKey(null);
                              if (e.dataTransfer.files?.length) {
                                void handleXrayUpload(visit, e.dataTransfer.files);
                              }
                            }}
                            className={`flex min-w-[126px] flex-wrap items-center gap-1.5 rounded-xl p-1 -m-1 transition-all ${
                              isDragActive
                                ? 'border-2 border-dashed border-blue-600 bg-blue-50/90 ring-2 ring-blue-600/15'
                                : 'border-2 border-transparent'
                            }`}
                          >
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
                                  className="group relative h-11 w-14 overflow-hidden rounded-lg border border-slate-300 bg-slate-950 shadow-xs transition-all hover:border-blue-600 hover:ring-2 hover:ring-blue-600/20"
                                >
                                  {isBroken ? (
                                    <div className="flex h-full w-full items-center justify-center bg-slate-900 text-blue-400">
                                      <Scan className="h-4 w-4" />
                                    </div>
                                  ) : (
                                    <XrayImage
                                      url={img.url}
                                      alt={img.title}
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
                                title="اضغط لاختيار الصور أو اسحبها وأفلتها هنا"
                                className={`inline-flex h-10 cursor-pointer items-center gap-1 rounded-lg border border-dashed px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  isDragActive
                                    ? 'border-blue-600 bg-white text-blue-800'
                                    : 'border-slate-300 bg-slate-50/80 text-slate-700 hover:border-blue-600 hover:bg-blue-50/70 hover:text-blue-800'
                                } ${isUploading ? 'pointer-events-none opacity-60' : ''}`}
                              >
                                <ImagePlus className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                                <span>
                                  {isUploading
                                    ? uploadProgressText
                                      ? `رفع ${uploadProgressText}...`
                                      : 'جاري الرفع...'
                                    : isDragActive
                                      ? 'أفلت هنا'
                                      : xrays.length === 0
                                        ? 'رفع أشعة'
                                        : 'إضافة'}
                                </span>
                                <input
                                  type="file"
                                  multiple
                                  accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
                                  disabled={isUploading}
                                  className="sr-only"
                                  onChange={(e) => {
                                    const files = e.target.files;
                                    if (files?.length) {
                                      void handleXrayUpload(visit, files);
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            ) : (
                              xrays.length === 0 && (
                                <span className="text-[11px] text-slate-400">لا توجد أشعة</span>
                              )
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                      {visit.status === 'ملغي' ? (
                        <span className="text-[11px] text-slate-400">ملغي — 0 ج.م</span>
                      ) : isEditing ? (
                        <div className="space-y-1.5 text-[11px]">
                          <label className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">التكلفة:</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              dir="ltr"
                              autoComplete="off"
                              value={costInput}
                              onChange={(e) => setCostInput(sanitizeDecimalInput(e.target.value))}
                              aria-label="تعديل تكلفة العلاج"
                              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2">
                            <span className="text-sky-700">المدفوع:</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              dir="ltr"
                              autoComplete="off"
                              value={paymentInput}
                              onChange={(e) => setPaymentInput(sanitizeDecimalInput(e.target.value))}
                              aria-label="تعديل المبلغ المدفوع"
                              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-0.5 text-[11px] font-mono tabular-nums">
                          <div className="text-slate-900">
                            <span className="font-sans text-slate-500">التكلفة: </span>
                            <span className="font-semibold">{formatEgp(cost)}</span>
                          </div>
                          <div className="text-sky-700">
                            <span className="font-sans text-slate-500">المدفوع: </span>
                            <span className="font-semibold">{formatEgp(paid)}</span>
                          </div>
                          <div className={remaining > 0 ? 'font-bold text-rose-700' : 'font-semibold text-sky-700'}>
                            <span className="font-sans text-slate-500">المتبقي: </span>
                            <span>{formatEgp(remaining)}</span>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3.5 align-top whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1.5">
                        <StatusText status={visit.status} />
                        {isUpcoming && (
                          <select
                            value={visit.status}
                            onChange={(e) =>
                              void onUpdateBookingStatus(visit.id, e.target.value as BookingStatus)
                            }
                            aria-label={`تغيير حالة زيارة ${visit.procedure}`}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700 outline-none focus:border-blue-600"
                          >
                            <option value="مؤكد">مؤكد</option>
                            <option value="في الانتظار">في الانتظار</option>
                            <option value="قيد الكشف">قيد الكشف</option>
                            <option value="مكتمل">مكتمل</option>
                            <option value="ملغي">ملغي</option>
                          </select>
                        )}
                        {visit.status !== 'ملغي' && (
                          isEditing ? (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                disabled={savingPayment}
                                onClick={() => void savePaymentEdit(visit)}
                                className="rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                              >
                                حفظ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPaymentId(null);
                                  setPaymentEditError('');
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : canEditPayments ? (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => startEditPayment(visit)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-600 hover:text-blue-800"
                              >
                                تعديل
                              </button>
                              {remaining > 0 && (
                                <button
                                  type="button"
                                  disabled={savingPayment}
                                  onClick={() => void settleFullBooking(visit)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
                                >
                                  <Check className="h-3 w-3" />
                                  <span>سداد</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">عرض فقط</span>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <datalist id="ledger-dental-procedures-list">
        {DENTAL_PROCEDURE_SUGGESTIONS.map((proc) => (
          <option key={proc} value={proc} />
        ))}
      </datalist>
      {doctorNameOptions.length > 0 && (
        <datalist id="ledger-doctors-list">
          {doctorNameOptions.map((docOpt) => (
            <option key={docOpt} value={docOpt} />
          ))}
        </datalist>
      )}
      {/* Patient Directory List */}
      <aside className="clinical-surface overflow-hidden rounded-2xl lg:sticky lg:top-24 lg:col-span-4 xl:col-span-3">
        <div className="space-y-3.5 border-b border-slate-200/80 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">ملفات المرضى</h2>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                {hasAnyPatientFilter || selectedKey
                  ? `${filteredPatients.length} / ${patientSummaries.length} ملف`
                  : `${patientSummaries.length} ملف مسجل`}
              </p>
            </div>
            {onSavePatientProfile && (
              <button
                type="button"
                onClick={openNewPatientModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>مريض جديد</span>
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                const nextValue = e.target.value;
                setLocalSearch(nextValue);
                if (!nextValue.trim() && !searchQuery.trim() && !hasAdvancedFilters) {
                  setSelectedKey(null);
                }
              }}
              placeholder="ابحث بالاسم، الهاتف، البطاقة، أو التخصص..."
              aria-label="البحث عن مريض"
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2.5 pr-9 pl-8 text-xs text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/10"
            />
            {(localSearch || selectedKey || hasAdvancedFilters) && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setFilterPhone('');
                  setFilterNationalId('');
                  setFilterLastVisitFrom('');
                  setFilterLastVisitTo('');
                  setSelectedKey(null);
                  setListFilter('all');
                }}
                aria-label="مسح البحث والفلاتر"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAdvancedFiltersOpen((prev) => !prev)}
              aria-expanded={advancedFiltersOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                advancedFiltersOpen || hasAdvancedFilters
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>فلترة متقدمة</span>
              {activeAdvancedFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-700 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {activeAdvancedFilterCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2">
              {hasAdvancedFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterPhone('');
                    setFilterNationalId('');
                    setFilterLastVisitFrom('');
                    setFilterLastVisitTo('');
                  }}
                  className="text-[11px] font-semibold text-rose-700 hover:text-rose-800"
                >
                  مسح الفلترة
                </button>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                {(onRestoreArchivedPatientFile ||
                  onDeleteArchivedPatientFile ||
                  archivedPatientFiles.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrintModalState((prev) => ({ ...prev, open: false }));
                      setExportModalOpen(false);
                      setArchiveModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>الأرشيف</span>
                    {archivedPatientFiles.length > 0 && (
                      <span className="rounded bg-amber-200/80 px-1 font-mono text-[10px] font-bold tabular-nums text-amber-950">
                        {archivedPatientFiles.length}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  disabled={patientSummaries.length === 0}
                  onClick={() => {
                    setPrintModalState((prev) => ({ ...prev, open: false }));
                    setExportModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تصدير CSV/PDF</span>
                </button>
              </div>
            </div>
          </div>

          {advancedFiltersOpen && (
            <div className="space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  رقم الهاتف
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  inputMode="tel"
                  value={filterPhone}
                  onChange={(e) => setFilterPhone(e.target.value)}
                  placeholder="مثال: 01012345678"
                  aria-label="تصفية برقم الهاتف"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  الرقم القومي
                </label>
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  value={filterNationalId}
                  onChange={(e) => setFilterNationalId(e.target.value)}
                  placeholder="مثال: 29501011234567"
                  aria-label="تصفية بالرقم القومي"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  تاريخ الزيارة الأخيرة
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="mb-0.5 block text-[10px] text-slate-500">من</span>
                    <input
                      type="date"
                      value={filterLastVisitFrom}
                      max={filterLastVisitTo || undefined}
                      onChange={(e) => setFilterLastVisitFrom(e.target.value)}
                      aria-label="تاريخ الزيارة الأخيرة من"
                      className="w-full rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <span className="mb-0.5 block text-[10px] text-slate-500">إلى</span>
                    <input
                      type="date"
                      value={filterLastVisitTo}
                      min={filterLastVisitFrom || undefined}
                      onChange={(e) => setFilterLastVisitTo(e.target.value)}
                      aria-label="تاريخ الزيارة الأخيرة إلى"
                      className="w-full rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {hasAnyPatientFilter && (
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
          <div className="p-6 text-center">
            <User className="mx-auto mb-2.5 h-6 w-6 text-slate-300" />
            <p className="text-xs font-semibold text-slate-800">
              لا توجد ملفات مرضى مسجلة حالياً.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              أنشئ ملف مريض جديد أو أضف حجزاً ليظهر هنا.
            </p>
          </div>
        ) : !hasAnyPatientFilter && !selectedKey ? (
          <div className="px-5 py-6 text-center">
            <Search className="mx-auto mb-2 h-5 w-5 text-blue-600/60" />
            <p className="text-xs font-semibold text-slate-800">ابحث أو استخدم الفلترة المتقدمة</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              الاسم، الهاتف، الرقم القومي، أو تاريخ الزيارة الأخيرة.
            </p>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="p-6 text-center">
            <User className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            <p className="text-xs text-slate-600">لا توجد ملفات مطابقة للبحث أو الفلترة</p>
          </div>
        ) : (
          <div className="max-h-[calc(100vh-14rem)] divide-y divide-slate-100 overflow-y-auto">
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
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-right transition-colors ${
                    isSelected ? 'bg-blue-50/75' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isSelected ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-800'
                      }`}
                    >
                      {getInitials(patient.patientName)}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isSelected ? 'text-blue-950' : 'text-slate-900'
                        }`}
                      >
                        {patient.patientName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        <span className="font-mono tabular-nums">{patient.patientPhone}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums text-blue-800">
                          {patient.specialtyFiles.length > 0
                            ? formatSpecialtyCountLabel(patient.specialtyFiles.length)
                            : formatVisitsLabel(patient.completedVisitsCount)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      patient.outstandingBalance > 0 ? 'text-rose-700' : 'text-sky-700'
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
      <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
        {!activePatient ? (
          <div className="clinical-surface rounded-2xl px-6 py-12 text-center sm:px-10 sm:py-14">
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <Search className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {hasSearchQuery
                ? 'لم يتم العثور على مريض مطابق لنتيجة البحث'
                : 'سجلات المرضى والملفات التخصصية'}
            </h3>
            <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-500">
              {hasSearchQuery
                ? 'تأكد من كتابة الاسم أو رقم الهاتف أو الرقم القومي بشكل صحيح، أو أنشئ ملفاً جديداً للمريض.'
                : 'ابحث عن المريض من القائمة الجانبية لعرض بياناته العامة، ملفات التخصصات الطبية (بما فيها Dental Chart)، سجل الزيارات المقسم بالتخصص، والحساب المالي.'}
            </p>
            {!hasSearchQuery && patientSummaries.length > 0 && (
              <div className="mx-auto mt-6 flex max-w-md flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-200/80 pt-5 text-xs text-slate-600">
                <span>
                  المرضى المسجلون:{' '}
                  <strong className="font-mono font-bold tabular-nums text-slate-900">
                    {patientSummaries.length}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  ملفات التخصصات:{' '}
                  <strong className="font-mono font-bold tabular-nums text-blue-800">
                    {patientSummaries.reduce((sum, p) => sum + p.specialtyFiles.length, 0)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  أرصدة مستحقة:{' '}
                  <strong className="font-mono font-bold tabular-nums text-rose-700">
                    {patientSummaries.filter((p) => p.outstandingBalance > 0).length}
                  </strong>
                </span>
              </div>
            )}
            {onSavePatientProfile && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={openNewPatientModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>إنشاء ملف مريض جديد</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Sticky Patient Workspace Navigation Bar */}
            <nav
              aria-label="أقسام ملف المريض"
              className="sticky top-20 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-md sm:px-5"
            >
              <div
                role="tablist"
                aria-label="أقسام ملف المريض"
                className="flex flex-wrap items-center gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFileTab === 'general'}
                  onClick={() => setActiveFileTab('general')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeFileTab === 'general'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  البيانات العامة والتخصصات
                </button>

                {activePatient.specialtyFiles.map((file) => {
                  const tabKey = `spec:${file.id}`;
                  const isActive = activeFileTab === tabKey;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveFileTab(tabKey)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
                      }`}
                    >
                      ملف {file.specialty}
                    </button>
                  );
                })}

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFileTab === 'visits'}
                  onClick={() => setActiveFileTab('visits')}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeFileTab === 'visits'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  سجل التردد والحساب المالي
                </button>
              </div>

              {onSavePatientSpecialtyFile && (
                <button
                  type="button"
                  onClick={() => openCreateSpecialtyModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>إنشاء ملف تخصص</span>
                </button>
              )}
            </nav>

            {/* Patient Header + Summary Metrics */}
            <section className="clinical-surface overflow-hidden rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-l from-blue-50/40 via-white to-white px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-xs font-bold text-white shadow-xs">
                    {getInitials(activePatient.patientName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900">
                        {activePatient.patientName}
                      </h2>
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">{activePatient.patientPhone}</span>
                        {typeof activePatient.patientAge === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{activePatient.patientAge} سنة</span>
                          </>
                        )}
                        {activePatient.generalProfile?.gender && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{activePatient.generalProfile.gender}</span>
                          </>
                        )}
                        {activePatient.generalProfile?.bloodType &&
                          activePatient.generalProfile.bloodType !== 'غير محدد' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-rose-700">
                                فصيلة {activePatient.generalProfile.bloodType}
                              </span>
                            </>
                          )}
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-800">
                          {formatSpecialtyCountLabel(activePatient.specialtyFiles.length)}
                        </span>
                      </p>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <IdCard className="h-3 w-3 shrink-0 text-blue-700" />
                      <span className="text-slate-500">رقم البطاقة:</span>
                      {editingNationalId ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingNationalId(true);
                            try {
                              if (activePatient.bookings.length > 0) {
                                await onUpdatePatientNationalId(
                                  activePatient.bookings.map((b) => b.id),
                                  nationalIdInput
                                );
                              }
                              if (onSavePatientProfile) {
                                const gp = activePatient.generalProfile;
                                await onSavePatientProfile({
                                  patientKey: activePatient.key,
                                  patientName: gp?.patientName || activePatient.patientName,
                                  patientPhone: gp?.patientPhone || activePatient.patientPhone,
                                  patientNationalId: nationalIdInput.trim() || undefined,
                                  patientAge: gp?.patientAge ?? activePatient.patientAge,
                                  gender: gp?.gender,
                                  bloodType: gp?.bloodType,
                                  allergies: gp?.allergies,
                                  chronicDiseases: gp?.chronicDiseases,
                                  currentMedications: gp?.currentMedications,
                                  emergencyContact: gp?.emergencyContact,
                                  generalNotes: gp?.generalNotes,
                                });
                              }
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
                            className="w-40 rounded-lg border border-blue-500 bg-white px-2 py-0.5 text-right font-mono text-[11px] tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                          <button
                            type="submit"
                            disabled={savingNationalId}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="h-3 w-3" />
                            <span>{savingNationalId ? 'جاري الحفظ...' : 'حفظ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNationalId(false)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                          >
                            إلغاء
                          </button>
                        </form>
                      ) : activePatient.patientNationalId ? (
                        <div className="flex items-center gap-1">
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
                            className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-700"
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
                          className="font-semibold text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap"
                        >
                          + إضافة رقم البطاقة
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activePatient.nextVisit && (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsAppReminder(activePatient.nextVisit!, true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 transition-colors hover:bg-sky-100 whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>واتساب</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPrintModalState({
                        open: true,
                        mode: activeSpecialtyFile
                          ? isDentalSpecialty(activeSpecialtyFile.specialty)
                            ? 'treatment-plan'
                            : 'prescription'
                          : 'prescription',
                        target: {
                          patientName: activePatient.patientName,
                          patientPhone: activePatient.patientPhone,
                          patientAge: activePatient.patientAge,
                          patientNationalId: activePatient.patientNationalId,
                          generalProfile: activePatient.generalProfile,
                          specialtyFile: activeSpecialtyFile || activePatient.specialtyFiles[0],
                          fallbackDoctorName:
                            activeSpecialtyFile?.attendingDoctor ||
                            activePatient.primaryDoctor ||
                            currentDoctorName,
                          fallbackSpecialty:
                            activeSpecialtyFile?.specialty || currentDoctorSpecialty,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 transition-colors hover:border-blue-600 hover:bg-blue-50 whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>طباعة / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onBookFollowUp({
                        patientName: activePatient.patientName,
                        patientPhone: activePatient.patientPhone,
                        patientNationalId: activePatient.patientNationalId,
                        patientAge: activePatient.patientAge,
                        doctorName:
                          activeSpecialtyFile?.attendingDoctor || activePatient.primaryDoctor,
                        specialty: activeSpecialtyFile?.specialty,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {activeSpecialtyFile
                        ? `حجز متابعة (${activeSpecialtyFile.specialty})`
                        : 'حجز متابعة'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 lg:grid-cols-4 sm:divide-y-0 sm:divide-x sm:divide-x-reverse">
                <div className="flex items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">مرات التردد السابقة</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {activePatient.completedVisitsCount}
                      </p>
                      <p className="truncate font-mono text-[10px] tabular-nums text-slate-500">
                        {activePatient.lastPreviousVisitDate
                          ? `آخر زيارة: ${activePatient.lastPreviousVisitDate}`
                          : 'لم يزر العيادة بعد'}
                      </p>
                    </div>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <History className="h-4 w-4" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">الزيارات القادمة</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {activePatient.upcomingVisits.length}
                      </p>
                      <p className="truncate font-mono text-[10px] tabular-nums text-slate-500">
                        {activePatient.nextVisit
                          ? `${activePatient.nextVisit.date} · ${activePatient.nextVisit.timeSlot}`
                          : 'لا توجد زيارات'}
                      </p>
                    </div>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                    <CalendarClock className="h-4 w-4" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">إجمالي تكلفة العلاج</p>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                      <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                        {formatEgp(activePatient.totalTreatmentCost)}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-slate-500">
                        المدفوع: {formatEgp(activePatient.totalPaidAmount)}
                      </p>
                    </div>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Wallet className="h-4 w-4" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-4 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">الرصيد المتبقي</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <p
                        className={`font-mono text-sm font-bold tabular-nums ${
                          activePatient.outstandingBalance > 0 ? 'text-rose-700' : 'text-sky-700'
                        }`}
                      >
                        {formatEgp(activePatient.outstandingBalance)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {activePatient.outstandingBalance > 0 ? 'مستحق السداد' : 'خالص السداد'}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      activePatient.outstandingBalance > 0
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                  </div>
                </div>
              </div>
            </section>

            {(generalProfileMessage || specialtyNotice) && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-5 py-3 text-xs font-semibold text-sky-900">
                <span>{specialtyNotice || generalProfileMessage}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSpecialtyNotice('');
                    setGeneralProfileMessage('');
                  }}
                  aria-label="إغلاق الرسالة"
                  className="rounded p-0.5 text-sky-700 hover:bg-sky-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* TAB 1: General Patient Data + Specialty Directory */}
            {activeFileTab === 'general' && (
              <>
                <section className="clinical-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2">
                    <h3 className="font-display text-xs font-bold text-slate-900">
                      البيانات العامة للمريض والتاريخ الطبي الأساسي
                    </h3>
                    {onSavePatientProfile && !editingGeneralProfile && (
                      <button
                        type="button"
                        onClick={() => openGeneralProfileEditor(activePatient)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>
                          {activePatient.generalProfile
                            ? 'تعديل البيانات العامة'
                            : 'استكمال البيانات العامة'}
                        </span>
                      </button>
                    )}
                  </div>

                  {editingGeneralProfile ? (
                    <form onSubmit={handleSaveGeneralProfileSubmit} className="space-y-4 p-5">
                      {generalProfileError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                          {generalProfileError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            اسم المريض الكامل
                          </label>
                          <input
                            type="text"
                            value={gpName}
                            onChange={(e) => setGpName(e.target.value)}
                            maxLength={120}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            رقم الهاتف
                          </label>
                          <input
                            type="tel"
                            dir="ltr"
                            value={gpPhone}
                            onChange={(e) => setGpPhone(e.target.value)}
                            maxLength={30}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            الرقم القومي / رقم الهوية
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={gpNationalId}
                            onChange={(e) => setGpNationalId(e.target.value)}
                            maxLength={30}
                            placeholder="اختياري"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            السن (سنة)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            autoComplete="off"
                            value={gpAge}
                            onChange={(e) => setGpAge(sanitizeIntegerInput(e.target.value))}
                            placeholder="مثال: 34"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            النوع
                          </label>
                          <select
                            value={gpGender}
                            onChange={(e) => setGpGender(e.target.value as PatientGender | '')}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          >
                            <option value="">غير محدد</option>
                            <option value="ذكر">ذكر</option>
                            <option value="أنثى">أنثى</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            فصيلة الدم
                          </label>
                          <select
                            value={gpBloodType}
                            onChange={(e) => setGpBloodType(e.target.value as BloodType)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          >
                            {BLOOD_TYPES.map((bt) => (
                              <option key={bt} value={bt}>
                                {bt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            الحساسية الدوائية أو الغذائية
                          </label>
                          <input
                            type="text"
                            value={gpAllergies}
                            onChange={(e) => setGpAllergies(e.target.value)}
                            maxLength={400}
                            placeholder="مثال: حساسية البنسلين، السلفا، أو لا توجد"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            الأمراض المزمنة
                          </label>
                          <input
                            type="text"
                            value={gpChronicDiseases}
                            onChange={(e) => setGpChronicDiseases(e.target.value)}
                            maxLength={400}
                            placeholder="مثال: السكري، ارتفاع ضغط الدم، حساسية الصدر..."
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            الأدوية الحالية المستمرة
                          </label>
                          <input
                            type="text"
                            value={gpMedications}
                            onChange={(e) => setGpMedications(e.target.value)}
                            maxLength={400}
                            placeholder="مثال: مسيلات الدم، أنسولين، أدوية ضغط..."
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            جهة اتصال الطوارئ
                          </label>
                          <input
                            type="text"
                            value={gpEmergencyContact}
                            onChange={(e) => setGpEmergencyContact(e.target.value)}
                            maxLength={120}
                            placeholder="الاسم وصلة القرابة ورقم الهاتف"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          ملاحظات عامة على الحالة
                        </label>
                        <textarea
                          rows={2}
                          value={gpNotes}
                          onChange={(e) => setGpNotes(e.target.value)}
                          maxLength={1000}
                          placeholder="أي تنبيهات عامة مهمة لجميع التخصصات..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingGeneralProfile(false)}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={savingGeneralProfile}
                          className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                        >
                          {savingGeneralProfile ? 'جاري الحفظ...' : 'حفظ البيانات العامة'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="px-4 py-2.5 text-[11px] leading-relaxed text-slate-700">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span>
                          <span className="text-slate-500">الاسم: </span>
                          <strong className="font-bold text-slate-900">
                            {activePatient.generalProfile?.patientName || activePatient.patientName}
                          </strong>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">الهاتف: </span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {activePatient.generalProfile?.patientPhone || activePatient.patientPhone}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">السن والنوع: </span>
                          <span className="font-semibold text-slate-800">
                            {typeof activePatient.patientAge === 'number'
                              ? `${activePatient.patientAge} سنة`
                              : 'غير مسجل'}
                            {activePatient.generalProfile?.gender
                              ? ` / ${activePatient.generalProfile.gender}`
                              : ''}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">فصيلة الدم: </span>
                          <span className="font-mono font-bold text-slate-900">
                            {activePatient.generalProfile?.bloodType || 'غير محدد'}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">الرقم القومي: </span>
                          <span className="font-mono tabular-nums text-slate-800">
                            {activePatient.patientNationalId || 'غير مسجل'}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">الطوارئ: </span>
                          <span className="text-slate-800">
                            {activePatient.generalProfile?.emergencyContact || 'غير مسجلة'}
                          </span>
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-100 pt-1.5">
                        <span>
                          <span className="text-slate-500">الحساسية: </span>
                          <span
                            className={
                              activePatient.generalProfile?.allergies
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-600'
                            }
                          >
                            {activePatient.generalProfile?.allergies || 'لا توجد'}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">الأمراض المزمنة: </span>
                          <span className="text-slate-800">
                            {activePatient.generalProfile?.chronicDiseases || 'لا توجد'}
                          </span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span>
                          <span className="text-slate-500">الأدوية المستمرة: </span>
                          <span className="text-slate-800">
                            {activePatient.generalProfile?.currentMedications || 'لا توجد'}
                          </span>
                        </span>
                        {activePatient.generalProfile?.generalNotes && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span>
                              <span className="text-slate-500">ملاحظات: </span>
                              <span className="text-slate-800">
                                {activePatient.generalProfile.generalNotes}
                              </span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* Specialty Medical Files Directory for this Patient */}
                <section className="clinical-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        ملفات التخصصات الطبية الخاصة بالمريض ({activePatient.specialtyFiles.length})
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        ملف مستقل لكل تخصص طبي يضم التشخيص، الفحوصات، الخطة العلاجية، والروشتة
                      </p>
                    </div>
                    {onSavePatientSpecialtyFile && (
                      <button
                        type="button"
                        onClick={() => openCreateSpecialtyModal()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        <span>إنشاء ملف خاص لتخصص</span>
                      </button>
                    )}
                  </div>

                  {activePatient.specialtyFiles.length === 0 ? (
                    <div className="px-6 py-10 text-center">
                      <FolderOpen className="mx-auto mb-2.5 h-7 w-7 text-blue-600/60" />
                      <p className="text-xs font-semibold text-slate-900">
                        لم يتم إنشاء ملفات تخصصات طبية لهذا المريض بعد
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[11px] leading-relaxed text-slate-500">
                        يمكنك إنشاء ملف طبي مستقل لكل تخصص يزوره المريض (مثل الأسنان، الرمد، الباطنة، الأطفال، العظام...) لحفظ تشخيصه وخطته العلاجية بشكل منظم.
                      </p>
                      {onSavePatientSpecialtyFile && (
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                          {(currentDoctorSpecialty
                            ? [
                                currentDoctorSpecialty,
                                ...MEDICAL_SPECIALTIES.filter((s) => s !== currentDoctorSpecialty).slice(0, 3),
                              ]
                            : MEDICAL_SPECIALTIES.slice(0, 4)
                          ).map((spec) => (
                            <button
                              key={spec}
                              type="button"
                              onClick={() => openCreateSpecialtyModal(spec)}
                              className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>إنشاء ملف {spec}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activePatient.specialtyFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/75"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-display text-sm font-bold text-slate-900">
                                ملف {file.specialty}
                              </span>
                              {file.fileCode && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {file.fileCode}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  file.status === 'مكتمل'
                                    ? 'text-sky-700'
                                    : file.status === 'متابعة'
                                      ? 'text-amber-700'
                                      : 'text-blue-700'
                                }`}
                              >
                                {file.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              {file.attendingDoctor
                                ? `الطبيب: ${file.attendingDoctor.split('—')[0].trim()}`
                                : 'لم يُحدد الطبيب'}
                              {file.diagnosis ? ` · التشخيص: ${file.diagnosis}` : ''}
                              {(() => {
                                if (!isDentalSpecialty(file.specialty)) return null;
                                const combined = Array.from(
                                  new Set([
                                    ...resolveBookingTeeth(file.treatmentSite, file.treatmentTeeth),
                                    ...(file.toothTreatments ?? []).map((t) => t.toothFdi),
                                    ...dentalVisitsByTooth.keys(),
                                  ])
                                ).sort((a, b) => a - b);
                                return combined.length > 0
                                  ? ` · Dental Chart: ${combined.map((t) => `#${t}`).join('، ')}`
                                  : '';
                              })()}
                              {file.lastVisitDate ? ` · آخر تحديث: ${file.lastVisitDate}` : ''}
                              {` · ${
                                visitSpecialtyCountByNorm.get(normalizeArabicSearch(file.specialty)) ??
                                0
                              } زيارة`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setActiveFileTab(`spec:${file.id}`)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                              <span>فتح الملف</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {(() => {
                  const dentalFiles = activePatient.specialtyFiles.filter((f) =>
                    isDentalSpecialty(f.specialty)
                  );
                  const primaryDentalFile = dentalFiles[0];
                  const generalTeeth = Array.from(
                    new Set([
                      ...dentalFiles.flatMap((f) => [
                        ...resolveBookingTeeth(f.treatmentSite, f.treatmentTeeth),
                        ...(f.toothTreatments ?? []).map((t) => t.toothFdi),
                      ]),
                      ...dentalVisitsByTooth.keys(),
                      ...dentalTreatmentsByTooth.keys(),
                    ])
                  ).sort((a, b) => a - b);
                  if (generalTeeth.length === 0) return null;
                  const hasPrimaryTeeth = generalTeeth.some((t) => t >= 51);
                  const generalDentition =
                    hasPrimaryTeeth && !generalTeeth.some((t) => t < 51)
                      ? 'primary'
                      : inlineDentition;
                  return (
                    <section className="clinical-surface overflow-hidden rounded-2xl">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            مخطط الأسنان العام للمريض — Dental Chart
                          </h3>
                          <p className="text-xs text-slate-500">
                            {formatTeethToArabicSite(generalTeeth)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
                            <button
                              type="button"
                              onClick={() => setInlineDentition('permanent')}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                generalDentition === 'permanent'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              دائمة (32)
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineDentition('primary')}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                generalDentition === 'primary'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              لبنية (20)
                            </button>
                          </div>
                          {primaryDentalFile && (
                            <button
                              type="button"
                              onClick={() => setActiveFileTab(`spec:${primaryDentalFile.id}`)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-[11px] font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                              <span>فتح ملف الأسنان</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="bg-slate-50/40 px-4 py-4 sm:px-5">
                        <DentalChartCanvas2D
                          dentition={generalDentition}
                          selectedTeeth={generalTeeth}
                          selectedColor={primaryDentalFile?.treatmentColor || DEFAULT_TREATMENT_COLOR}
                          preferMetaColor
                          toothMetaByFdi={dentalToothMetaByFdi}
                          onToothClick={(fdi) => {
                            setInspectedToothFdi(fdi);
                            if (primaryDentalFile) {
                              setActiveFileTab(`spec:${primaryDentalFile.id}`);
                            } else {
                              setActiveFileTab('visits');
                            }
                          }}
                        />
                      </div>
                    </section>
                  );
                })()}
              </>
            )}

            {/* TAB 2+: Dedicated Specialty File View */}
            {activeSpecialtyFile && (
              <>
                <section className="clinical-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-l from-blue-50/45 via-white to-white px-6 py-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-slate-900">
                          الملف الطبي الخاص — {activeSpecialtyFile.specialty}
                        </h3>
                        {activeSpecialtyFile.fileCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-xs text-slate-500">
                              {activeSpecialtyFile.fileCode}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>
                          الطبيب المتابع:{' '}
                          <strong className="font-semibold text-slate-800">
                            {activeSpecialtyFile.attendingDoctor
                              ? activeSpecialtyFile.attendingDoctor.split('—')[0].trim()
                              : 'غير محدد'}
                          </strong>
                        </span>
                        {activeSpecialtyFile.lastVisitDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              آخر متابعة: {activeSpecialtyFile.lastVisitDate}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onSavePatientSpecialtyFile && (
                        <select
                          aria-label={`حالة ملف ${activeSpecialtyFile.specialty}`}
                          value={activeSpecialtyFile.status}
                          onChange={(e) =>
                            void handleQuickSpecialtyStatusChange(
                              activeSpecialtyFile,
                              e.target.value as SpecialtyFileStatus
                            )
                          }
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-600"
                        >
                          {SPECIALTY_FILE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              الحالة: {st}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setPrintModalState({
                            open: true,
                            mode: isDentalSpecialty(activeSpecialtyFile.specialty)
                              ? 'treatment-plan'
                              : 'prescription',
                            target: {
                              patientName: activePatient.patientName,
                              patientPhone: activePatient.patientPhone,
                              patientAge: activePatient.patientAge,
                              patientNationalId: activePatient.patientNationalId,
                              generalProfile: activePatient.generalProfile,
                              specialtyFile: activeSpecialtyFile,
                              fallbackDoctorName:
                                activeSpecialtyFile.attendingDoctor ||
                                activePatient.primaryDoctor ||
                                currentDoctorName,
                              fallbackSpecialty: activeSpecialtyFile.specialty,
                            },
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:border-blue-600 hover:bg-blue-100 whitespace-nowrap"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>طباعة / تصدير PDF</span>
                      </button>

                      {onSavePatientSpecialtyFile && (
                        <button
                          type="button"
                          onClick={() => openEditSpecialtyModal(activeSpecialtyFile)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>تعديل بيانات التخصص</span>
                        </button>
                      )}

                      {onDeletePatientSpecialtyFile && (
                        confirmDeleteFileId === activeSpecialtyFile.id ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={300}
                              value={archiveReasonInput}
                              onChange={(e) => setArchiveReasonInput(e.target.value)}
                              placeholder="سبب الأرشفة (اختياري)"
                              aria-label="سبب حذف الملف وأرشفته"
                              className="w-44 rounded-xl border border-amber-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-amber-600"
                            />
                            <button
                              type="button"
                              disabled={deletingSpecialtyFileId === activeSpecialtyFile.id}
                              onClick={() =>
                                void handleDeleteSpecialtyFileConfirm(activeSpecialtyFile)
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>
                                {deletingSpecialtyFileId === activeSpecialtyFile.id
                                  ? 'جاري الأرشفة...'
                                  : 'حذف ونقل للأرشيف'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteFileId(null);
                                setArchiveReasonInput('');
                              }}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setArchiveReasonInput('');
                              setConfirmDeleteFileId(activeSpecialtyFile.id);
                            }}
                            aria-label={`حذف ملف ${activeSpecialtyFile.specialty} ونقله للأرشيف`}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف ونقل للأرشيف</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Baseline General Medical Alerts Reminder (Clean Single Line) */}
                  {(activePatient.generalProfile?.allergies ||
                    activePatient.generalProfile?.chronicDiseases ||
                    activePatient.generalProfile?.bloodType) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200/80 bg-slate-50/65 px-4 py-1.5 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-900">ملخص البيانات العامة:</span>
                      {activePatient.generalProfile?.bloodType &&
                        activePatient.generalProfile.bloodType !== 'غير محدد' && (
                          <span>فصيلة الدم: {activePatient.generalProfile.bloodType}</span>
                        )}
                      {activePatient.generalProfile?.allergies && (
                        <>
                          {activePatient.generalProfile?.bloodType &&
                            activePatient.generalProfile.bloodType !== 'غير محدد' && (
                              <span className="text-slate-300" aria-hidden="true">·</span>
                            )}
                          <span className="font-semibold text-rose-700">
                            الحساسية: {activePatient.generalProfile.allergies}
                          </span>
                        </>
                      )}
                      {activePatient.generalProfile?.chronicDiseases && (
                        <>
                          {(activePatient.generalProfile?.allergies ||
                            (activePatient.generalProfile?.bloodType &&
                              activePatient.generalProfile.bloodType !== 'غير محدد')) && (
                            <span className="text-slate-300" aria-hidden="true">·</span>
                          )}
                          <span>الأمراض المزمنة: {activePatient.generalProfile.chronicDiseases}</span>
                        </>
                      )}
                    </div>
                  )}

                  {isDentalSpecialty(activeSpecialtyFile.specialty) && (() => {
                    const fileTeeth = resolveBookingTeeth(
                      activeSpecialtyFile.treatmentSite,
                      activeSpecialtyFile.treatmentTeeth
                    );
                    const fileColor =
                      activeSpecialtyFile.treatmentColor || DEFAULT_TREATMENT_COLOR;
                    const existingToothTreatments = activeSpecialtyFile.toothTreatments ?? [];
                    const chartHighlightedTeeth = Array.from(
                      new Set([
                        ...fileTeeth,
                        ...existingToothTreatments.map((t) => t.toothFdi),
                        ...dentalVisitsByTooth.keys(),
                      ])
                    ).sort((a, b) => a - b);
                    const inspectedToothTreatments =
                      inspectedToothFdi !== null
                        ? existingToothTreatments
                            .filter((t) => t.toothFdi === inspectedToothFdi)
                            .sort((a, b) => {
                              const dateDiff = b.date.localeCompare(a.date);
                              if (dateDiff !== 0) return dateDiff;
                              const sessionDiff = (b.sessionNumber ?? 0) - (a.sessionNumber ?? 0);
                              if (sessionDiff !== 0) return sessionDiff;
                              return (b.updatedAt || '').localeCompare(a.updatedAt || '');
                            })
                        : [];
                    const syncedVisitIdsForTooth = new Set(
                      inspectedToothTreatments.map((t) => t.id)
                    );
                    const inspectedVisits =
                      inspectedToothFdi !== null
                        ? (dentalVisitsByTooth.get(inspectedToothFdi) ?? []).filter(
                            (v) =>
                              !syncedVisitIdsForTooth.has(
                                buildBookingToothTreatmentId(v.id, inspectedToothFdi)
                              ) || (v.xrayImages?.length ?? 0) > 0
                          )
                        : [];
                    const isInspectedMarked =
                      inspectedToothFdi !== null &&
                      chartHighlightedTeeth.includes(inspectedToothFdi);
                    const totalToothEntries =
                      inspectedToothTreatments.length +
                      (inspectedToothFdi !== null
                        ? (dentalVisitsByTooth.get(inspectedToothFdi) ?? []).filter(
                            (v) =>
                              !syncedVisitIdsForTooth.has(
                                buildBookingToothTreatmentId(v.id, inspectedToothFdi)
                              )
                          ).length
                        : 0);

                    const openNewToothTreatmentForm = (fdi: number) => {
                      const toothRecords = existingToothTreatments.filter(
                        (t) => t.toothFdi === fdi
                      );
                      const maxExistingSession = toothRecords.reduce(
                        (max, item) =>
                          item.sessionNumber && item.sessionNumber > max
                            ? item.sessionNumber
                            : max,
                        0
                      );
                      const suggestedSession = Math.min(
                        99,
                        Math.max(maxExistingSession, toothRecords.length) + 1
                      );
                      setEditingToothTreatmentId(null);
                      setTtProcedure('');
                      setTtDoctorName(
                        activeSpecialtyFile.attendingDoctor ||
                          doctorNameOptions[0] ||
                          activePatient.primaryDoctor ||
                          ''
                      );
                      setTtDate(todayIso);
                      setTtSessionNumber(String(suggestedSession));
                      setTtColor(dentalToothMetaByFdi[fdi]?.color || fileColor);
                      setTtNotes('');
                      setSpecialtyChartError('');
                      setToothFormOpen(true);
                    };

                    const openEditToothTreatmentForm = (rec: ToothTreatmentRecord) => {
                      setEditingToothTreatmentId(rec.id);
                      setTtProcedure(rec.procedure);
                      setTtDoctorName(rec.doctorName);
                      setTtDate(rec.date || todayIso);
                      setTtSessionNumber(
                        rec.sessionNumber ? String(rec.sessionNumber) : ''
                      );
                      setTtColor(rec.color || fileColor);
                      setTtNotes(rec.notes || '');
                      setSpecialtyChartError('');
                      setConfirmDeleteToothTreatmentId(null);
                      setToothFormOpen(true);
                    };

                    const handleSaveToothTreatment = async (e: FormEvent) => {
                      e.preventDefault();
                      if (!onSavePatientSpecialtyFile || inspectedToothFdi === null) return;
                      const cleanProc = ttProcedure.trim();
                      if (!cleanProc) {
                        setSpecialtyChartError('يُرجى كتابة العلاج أو الإجراء الذي تم في السن.');
                        return;
                      }
                      const cleanDoctor =
                        ttDoctorName.trim() ||
                        activeSpecialtyFile.attendingDoctor ||
                        doctorNameOptions[0] ||
                        'طبيب العيادة';
                      const cleanDate = ttDate.trim() || todayIso;
                      const rawSession = ttSessionNumber.trim();
                      let cleanSessionNumber: number | undefined;
                      if (rawSession !== '') {
                        const parsed = Number(rawSession);
                        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) {
                          setSpecialtyChartError('يُرجى إدخال رقم جلسة صحيح بين 1 و 99.');
                          return;
                        }
                        cleanSessionNumber = parsed;
                      }
                      const nowIso = new Date().toISOString();

                      const nextTreatments: ToothTreatmentRecord[] = editingToothTreatmentId
                        ? existingToothTreatments.map((item) =>
                            item.id === editingToothTreatmentId
                              ? {
                                  ...item,
                                  procedure: cleanProc,
                                  doctorName: cleanDoctor,
                                  date: cleanDate,
                                  sessionNumber: cleanSessionNumber,
                                  color: ttColor,
                                  notes: ttNotes.trim() || undefined,
                                  updatedAt: nowIso,
                                }
                              : item
                          )
                        : [
                            {
                              id: `tt-${inspectedToothFdi}-${Date.now()}`,
                              toothFdi: inspectedToothFdi,
                              procedure: cleanProc,
                              doctorName: cleanDoctor,
                              date: cleanDate,
                              sessionNumber: cleanSessionNumber,
                              color: ttColor,
                              notes: ttNotes.trim() || undefined,
                              updatedAt: nowIso,
                            },
                            ...existingToothTreatments,
                          ];

                      const nextTeeth = fileTeeth.includes(inspectedToothFdi)
                        ? fileTeeth
                        : [...fileTeeth, inspectedToothFdi].sort((a, b) => a - b);
                      const nextLastVisit =
                        !activeSpecialtyFile.lastVisitDate ||
                        cleanDate >= activeSpecialtyFile.lastVisitDate
                          ? cleanDate
                          : activeSpecialtyFile.lastVisitDate;

                      setSavingToothTreatment(true);
                      setSpecialtyChartError('');
                      try {
                        await onSavePatientSpecialtyFile({
                          id: activeSpecialtyFile.id,
                          patientKey: activeSpecialtyFile.patientKey,
                          patientName: activeSpecialtyFile.patientName,
                          patientPhone: activeSpecialtyFile.patientPhone,
                          specialty: activeSpecialtyFile.specialty,
                          fileCode: activeSpecialtyFile.fileCode,
                          attendingDoctor: activeSpecialtyFile.attendingDoctor,
                          treatmentSite: formatTeethToArabicSite(nextTeeth),
                          treatmentTeeth: nextTeeth,
                          treatmentColor: ttColor || fileColor,
                          toothTreatments: nextTreatments,
                          lastVisitDate: nextLastVisit,
                          status: activeSpecialtyFile.status,
                        });
                        setToothFormOpen(false);
                        setEditingToothTreatmentId(null);
                        setSpecialtyNotice(
                          editingToothTreatmentId
                            ? `تم تعديل العلاج المسجل للسن #${inspectedToothFdi} بنجاح.`
                            : `تم تسجيل العلاج للسن #${inspectedToothFdi} بنجاح.`
                        );
                      } catch (err) {
                        setSpecialtyChartError(
                          err instanceof Error ? err.message : 'تعذر حفظ علاج السن.'
                        );
                      } finally {
                        setSavingToothTreatment(false);
                      }
                    };

                    const handleDeleteToothTreatment = async (recordId: string) => {
                      if (!onSavePatientSpecialtyFile || inspectedToothFdi === null) return;
                      const nextTreatments = existingToothTreatments.filter(
                        (item) => item.id !== recordId
                      );
                      setSavingToothTreatment(true);
                      setSpecialtyChartError('');
                      try {
                        await onSavePatientSpecialtyFile({
                          id: activeSpecialtyFile.id,
                          patientKey: activeSpecialtyFile.patientKey,
                          patientName: activeSpecialtyFile.patientName,
                          patientPhone: activeSpecialtyFile.patientPhone,
                          specialty: activeSpecialtyFile.specialty,
                          fileCode: activeSpecialtyFile.fileCode,
                          attendingDoctor: activeSpecialtyFile.attendingDoctor,
                          treatmentSite: formatTeethToArabicSite(fileTeeth),
                          treatmentTeeth: fileTeeth,
                          treatmentColor: fileColor,
                          toothTreatments: nextTreatments,
                          lastVisitDate: activeSpecialtyFile.lastVisitDate,
                          status: activeSpecialtyFile.status,
                        });
                        setConfirmDeleteToothTreatmentId(null);
                        if (editingToothTreatmentId === recordId) {
                          setToothFormOpen(false);
                          setEditingToothTreatmentId(null);
                        }
                        setSpecialtyNotice(`تم حذف سجل العلاج للسن #${inspectedToothFdi}.`);
                      } catch (err) {
                        setSpecialtyChartError(
                          err instanceof Error ? err.message : 'تعذر حذف سجل العلاج.'
                        );
                      } finally {
                        setSavingToothTreatment(false);
                      }
                    };

                    const handleToggleToothMark = async (fdi: number) => {
                      if (!onSavePatientSpecialtyFile) return;
                      const nextTeeth = fileTeeth.includes(fdi)
                        ? fileTeeth.filter((t) => t !== fdi)
                        : [...fileTeeth, fdi].sort((a, b) => a - b);
                      setSpecialtyChartError('');
                      try {
                        await onSavePatientSpecialtyFile({
                          id: activeSpecialtyFile.id,
                          patientKey: activeSpecialtyFile.patientKey,
                          patientName: activeSpecialtyFile.patientName,
                          patientPhone: activeSpecialtyFile.patientPhone,
                          specialty: activeSpecialtyFile.specialty,
                          fileCode: activeSpecialtyFile.fileCode,
                          attendingDoctor: activeSpecialtyFile.attendingDoctor,
                          treatmentSite: formatTeethToArabicSite(nextTeeth),
                          treatmentTeeth: nextTeeth,
                          treatmentColor: fileColor,
                          toothTreatments: existingToothTreatments,
                          lastVisitDate: activeSpecialtyFile.lastVisitDate,
                          status: activeSpecialtyFile.status,
                        });
                        setSpecialtyNotice(
                          fileTeeth.includes(fdi)
                            ? `تمت إزالة السن #${fdi} من مخطط الأسنان.`
                            : `تم تحديد السن #${fdi} على مخطط الأسنان.`
                        );
                      } catch (err) {
                        setSpecialtyChartError(
                          err instanceof Error ? err.message : 'تعذر تحديث مخطط الأسنان.'
                        );
                      }
                    };

                    return (
                      <div className="space-y-4 bg-slate-50/45 px-5 py-5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-display text-sm font-bold text-slate-900">
                                مخطط الأسنان التفاعلي — Dental Chart
                              </h4>
                              {chartHighlightedTeeth.length > 0 && (
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full border border-white shadow-xs"
                                  style={{ backgroundColor: fileColor }}
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {chartHighlightedTeeth.length > 0
                                ? formatTeethToArabicSite(chartHighlightedTeeth)
                                : activeSpecialtyFile.treatmentSite ||
                                  'اضغط على أي سن لتسجيل العلاج الذي تم به أو تعديله ومعاينة الطبيب وتاريخ العلاج والأشعة'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
                              <button
                                type="button"
                                onClick={() => setInlineDentition('permanent')}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  inlineDentition === 'permanent'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                دائمة (32)
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineDentition('primary')}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  inlineDentition === 'primary'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                لبنية (20)
                              </button>
                            </div>

                            {onSavePatientSpecialtyFile && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSpecialtyChartError('');
                                  setSpecialtyViewChartOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                              >
                                <Scan className="h-3.5 w-3.5" />
                                <span>تعديل المخطط والألوان</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {specialtyChartError && (
                          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                            {specialtyChartError}
                          </p>
                        )}

                        <DentalChartCanvas2D
                          dentition={inlineDentition}
                          selectedTeeth={chartHighlightedTeeth}
                          selectedColor={fileColor}
                          preferMetaColor
                          inspectedFdi={inspectedToothFdi}
                          toothMetaByFdi={dentalToothMetaByFdi}
                          onToothClick={(fdi) =>
                            setInspectedToothFdi((prev) => (prev === fdi ? null : fdi))
                          }
                        />

                        {/* Tooth Clinical Details, Treatment Recorder & X-Rays Card */}
                        {inspectedToothFdi !== null && (
                          <div className="rounded-2xl border border-blue-200/90 bg-white p-4 shadow-xs sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-blue-700 px-2 font-mono text-xs font-bold text-white tabular-nums">
                                  #{inspectedToothFdi}
                                </span>
                                <div>
                                  <h5
                                    dir="ltr"
                                    className="text-right font-display text-sm font-bold text-slate-900"
                                  >
                                    {getToothNameEn(inspectedToothFdi)}
                                  </h5>
                                  <p className="text-[11px] text-slate-500">
                                    {totalToothEntries > 0
                                      ? `${totalToothEntries} ${
                                          totalToothEntries === 1 ? 'علاج مسجل' : 'علاجات مسجلة'
                                        }`
                                      : isInspectedMarked
                                        ? 'محدد في خطة علاج ملف الأسنان'
                                        : 'لا توجد علاجات مسجلة لهذا السن حتى الآن'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {onSavePatientSpecialtyFile && (
                                  <button
                                    type="button"
                                    onClick={() => openNewToothTreatmentForm(inspectedToothFdi)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>تسجيل علاج للسن</span>
                                  </button>
                                )}

                                {onSavePatientSpecialtyFile && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleToothMark(inspectedToothFdi)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                      isInspectedMarked
                                        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-800'
                                    }`}
                                  >
                                    <span>
                                      {isInspectedMarked
                                        ? 'إزالة من المخطط'
                                        : 'تحديد السن على المخطط'}
                                    </span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setInspectedToothFdi(null)}
                                  aria-label="إغلاق تفاصيل السن"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </div>

                            {toothFormOpen && onSavePatientSpecialtyFile && (
                              <form
                                onSubmit={handleSaveToothTreatment}
                                className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/35 p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h6 className="text-xs font-bold text-slate-900">
                                    {editingToothTreatmentId
                                      ? `تعديل العلاج المسجل للسن #${inspectedToothFdi}`
                                      : `تسجيل علاج جديد للسن #${inspectedToothFdi}`}
                                  </h6>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setToothFormOpen(false);
                                      setEditingToothTreatmentId(null);
                                    }}
                                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                                  >
                                    إغلاق
                                  </button>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {[
                                    'فحص وتشخيص',
                                    'حشو كومبوزيت',
                                    'علاج عصب (جذور)',
                                    'تاج / تركيبة',
                                    'خلع',
                                    'زراعة',
                                    'تنظيف وتلميع',
                                  ].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => setTtProcedure(preset)}
                                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                        ttProcedure === preset
                                          ? 'border-blue-600 bg-blue-700 text-white'
                                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-800'
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                  <div className="sm:col-span-1">
                                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      العلاج الذي تم في السن *
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      maxLength={200}
                                      value={ttProcedure}
                                      onChange={(e) => setTtProcedure(e.target.value)}
                                      placeholder="مثال: حشو عصب + تركيب دعامة"
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                                    />
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      رقم الجلسة
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={99}
                                      step={1}
                                      inputMode="numeric"
                                      dir="ltr"
                                      value={ttSessionNumber}
                                      onChange={(e) => setTtSessionNumber(e.target.value)}
                                      placeholder="1"
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                                    />
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      الطبيب المعالج
                                    </label>
                                    {doctorNameOptions.length > 0 ? (
                                      <select
                                        value={ttDoctorName}
                                        onChange={(e) => setTtDoctorName(e.target.value)}
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                                      >
                                        {ttDoctorName &&
                                          !doctorNameOptions.includes(ttDoctorName) && (
                                            <option value={ttDoctorName}>{ttDoctorName}</option>
                                          )}
                                        {doctorNameOptions.map((docOpt) => (
                                          <option key={docOpt} value={docOpt}>
                                            {docOpt}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <input
                                        type="text"
                                        maxLength={140}
                                        value={ttDoctorName}
                                        onChange={(e) => setTtDoctorName(e.target.value)}
                                        placeholder="اسم الطبيب"
                                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                                      />
                                    )}
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      تاريخ العلاج
                                    </label>
                                    <input
                                      type="date"
                                      value={ttDate}
                                      onChange={(e) => setTtDate(e.target.value)}
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <span className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      لون التمييز على المخطط
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {TREATMENT_SITE_COLORS.map((swatch) => {
                                        const isPicked = ttColor === swatch.hex;
                                        return (
                                          <button
                                            key={swatch.hex}
                                            type="button"
                                            onClick={() => setTtColor(swatch.hex)}
                                            title={swatch.label}
                                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                                              isPicked
                                                ? 'border-slate-900 bg-slate-900 text-white'
                                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                                            }`}
                                          >
                                            <span
                                              className="h-2.5 w-2.5 rounded-full border border-white/60"
                                              style={{ backgroundColor: swatch.hex }}
                                            />
                                            <span>{swatch.label.split('·')[1]?.trim() || swatch.label}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div>
                                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                      ملاحظات (اختياري)
                                    </label>
                                    <input
                                      type="text"
                                      maxLength={500}
                                      value={ttNotes}
                                      onChange={(e) => setTtNotes(e.target.value)}
                                      placeholder="أي تفاصيل إضافية حول العلاج أو المتابعة..."
                                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setToothFormOpen(false);
                                      setEditingToothTreatmentId(null);
                                    }}
                                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    إلغاء
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={savingToothTreatment}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>
                                      {savingToothTreatment
                                        ? 'جاري الحفظ...'
                                        : editingToothTreatmentId
                                          ? 'حفظ التعديلات'
                                          : 'حفظ العلاج'}
                                    </span>
                                  </button>
                                </div>
                              </form>
                            )}

                            {inspectedToothTreatments.length > 0 && (
                              <div className="mt-4 space-y-2.5">
                                {inspectedToothTreatments.map((rec) => {
                                  const docName = rec.doctorName.split('—')[0].trim() || 'غير محدد';
                                  const weekday = getArabicWeekday(rec.date);
                                  const isConfirmingDel = confirmDeleteToothTreatmentId === rec.id;

                                  return (
                                    <div
                                      key={rec.id}
                                      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/55 px-4 py-3"
                                    >
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                          <span
                                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                            style={{ backgroundColor: rec.color || fileColor }}
                                            aria-hidden="true"
                                          />
                                          <span className="font-bold text-slate-900">
                                            {rec.procedure}
                                          </span>
                                          {rec.sessionNumber ? (
                                            <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-800">
                                              جلسة {rec.sessionNumber}
                                            </span>
                                          ) : null}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                                            <User className="h-3 w-3 text-blue-700" />
                                            <span>الطبيب: {docName}</span>
                                          </span>
                                          <span className="text-slate-300" aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                            <CalendarClock className="h-3 w-3 text-blue-700" />
                                            <span>
                                              {rec.date}
                                              {weekday ? ` (${weekday})` : ''}
                                            </span>
                                          </span>
                                        </div>
                                        {rec.notes && (
                                          <p className="text-[11px] leading-relaxed text-slate-600">
                                            {rec.notes}
                                          </p>
                                        )}
                                      </div>

                                      {onSavePatientSpecialtyFile && (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => openEditToothTreatmentForm(rec)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800"
                                          >
                                            <Pencil className="h-3 w-3" />
                                            <span>تعديل</span>
                                          </button>

                                          {isConfirmingDel ? (
                                            <>
                                              <button
                                                type="button"
                                                disabled={savingToothTreatment}
                                                onClick={() => void handleDeleteToothTreatment(rec.id)}
                                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                                              >
                                                تأكيد
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteToothTreatmentId(null)}
                                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                              >
                                                تراجع
                                              </button>
                                            </>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteToothTreatmentId(rec.id)}
                                              aria-label="حذف سجل العلاج"
                                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-700 transition-colors hover:bg-rose-50"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {inspectedVisits.length > 0 && (
                              <div className="mt-4 space-y-3">
                                {inspectedVisits.map((visit) => {
                                  const doctorDisplay =
                                    visit.doctorName.split('—')[0].trim() || 'غير محدد';
                                  const weekday = getArabicWeekday(visit.date);
                                  const xrays = visit.xrayImages ?? [];
                                  const isUploading = uploadingBookingId === visit.id;
                                  const canUpload =
                                    visit.status !== 'ملغي' && xrays.length < 10;

                                  return (
                                    <div
                                      key={visit.id}
                                      className="rounded-xl border border-slate-200/80 bg-slate-50/55 p-4 space-y-3"
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="space-y-1.5">
                                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                                              <User className="h-3.5 w-3.5 text-blue-700" />
                                              <span>الطبيب المعالج: {doctorDisplay}</span>
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 font-mono text-slate-700 tabular-nums">
                                              <CalendarClock className="h-3.5 w-3.5 text-blue-700" />
                                              <span>
                                                تاريخ العلاج: {visit.date}
                                                {weekday ? ` (${weekday})` : ''} · {visit.timeSlot}
                                              </span>
                                            </span>
                                          </div>
                                          <p className="text-xs text-slate-700">
                                            <span className="font-semibold text-slate-900">
                                              الإجراء: {visit.procedure}
                                            </span>
                                            {visit.treatmentSite && (
                                              <span className="text-slate-500">
                                                {' '}
                                                · {visit.treatmentSite}
                                              </span>
                                            )}
                                          </p>
                                          {visit.notes && (
                                            <p className="text-[11px] leading-relaxed text-slate-600">
                                              {visit.notes}
                                            </p>
                                          )}
                                        </div>

                                        <StatusText status={visit.status} />
                                      </div>

                                      {/* X-Ray Gallery for This Tooth Treatment */}
                                      {(() => {
                                        const zoneKey = `tooth-${visit.id}`;
                                        const isDragActive = dragOverZoneKey === zoneKey;
                                        return (
                                          <div
                                            onDragEnter={(e) => {
                                              if (!canUpload || isUploading) return;
                                              e.preventDefault();
                                              e.stopPropagation();
                                              setDragOverZoneKey(zoneKey);
                                            }}
                                            onDragOver={(e) => {
                                              if (!canUpload || isUploading) return;
                                              e.preventDefault();
                                              e.stopPropagation();
                                              e.dataTransfer.dropEffect = 'copy';
                                              if (dragOverZoneKey !== zoneKey) {
                                                setDragOverZoneKey(zoneKey);
                                              }
                                            }}
                                            onDragLeave={(e) => {
                                              if (!canUpload) return;
                                              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                                setDragOverZoneKey((prev) =>
                                                  prev === zoneKey ? null : prev
                                                );
                                              }
                                            }}
                                            onDrop={(e) => {
                                              if (!canUpload || isUploading) return;
                                              e.preventDefault();
                                              e.stopPropagation();
                                              setDragOverZoneKey(null);
                                              if (e.dataTransfer.files?.length) {
                                                void handleXrayUpload(visit, e.dataTransfer.files);
                                              }
                                            }}
                                            className={`border-t border-slate-200/70 pt-3 rounded-xl transition-all ${
                                              isDragActive
                                                ? 'bg-blue-50/75 ring-2 ring-blue-500/30 px-3 pb-3 -mx-1'
                                                : ''
                                            }`}
                                          >
                                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                                <Scan className="h-3.5 w-3.5 text-sky-700" />
                                                <span>
                                                  صور الأشعة ({xrays.length})
                                                </span>
                                              </span>

                                              {canUpload && (
                                                <label
                                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 transition-colors hover:border-blue-600 hover:bg-blue-50 ${
                                                    isUploading ? 'pointer-events-none opacity-60' : ''
                                                  }`}
                                                >
                                                  <ImagePlus className="h-3.5 w-3.5" />
                                                  <span>
                                                    {isUploading
                                                      ? uploadProgressText
                                                        ? `جاري الرفع ${uploadProgressText}...`
                                                        : 'جاري الرفع...'
                                                      : 'رفع صورة أشعة'}
                                                  </span>
                                                  <input
                                                    type="file"
                                                    multiple
                                                    accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
                                                    disabled={isUploading}
                                                    className="sr-only"
                                                    onChange={(e) => {
                                                      const files = e.target.files;
                                                      if (files?.length) {
                                                        void handleXrayUpload(visit, files);
                                                      }
                                                      e.target.value = '';
                                                    }}
                                                  />
                                                </label>
                                              )}
                                            </div>

                                            {xrayError && (
                                              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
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

                                            {xrays.length === 0 ? (
                                              canUpload ? (
                                                <label
                                                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors ${
                                                    isDragActive
                                                      ? 'border-blue-600 bg-white text-blue-900'
                                                      : 'border-slate-300 bg-slate-50/70 text-slate-600 hover:border-blue-500 hover:bg-blue-50/50'
                                                  } ${isUploading ? 'pointer-events-none opacity-60' : ''}`}
                                                >
                                                  <ImagePlus className="h-5 w-5 text-blue-700" />
                                                  <span className="text-xs font-semibold">
                                                    {isUploading
                                                      ? uploadProgressText
                                                        ? `جاري رفع الصور (${uploadProgressText})...`
                                                        : 'جاري رفع صورة الأشعة...'
                                                      : isDragActive
                                                        ? 'أفلت صور الأشعة هنا للرفع الفوري'
                                                        : 'اسحب وأفلت صور الأشعة هنا أو اضغط للاختيار'}
                                                  </span>
                                                  <span className="text-[10px] text-slate-500">
                                                    JPG · PNG · WebP · BMP — يتم الضغط تلقائياً للصور الكبيرة (حتى 10 صور)
                                                  </span>
                                                  <input
                                                    type="file"
                                                    multiple
                                                    accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
                                                    disabled={isUploading}
                                                    className="sr-only"
                                                    onChange={(e) => {
                                                      const files = e.target.files;
                                                      if (files?.length) {
                                                        void handleXrayUpload(visit, files);
                                                      }
                                                      e.target.value = '';
                                                    }}
                                                  />
                                                </label>
                                              ) : (
                                                <p className="text-[11px] text-slate-400">
                                                  لا توجد صور أشعة مرفقة لهذه الجلسة حتى الآن.
                                                </p>
                                              )
                                            ) : (
                                              <div className="space-y-2.5">
                                                <div className="flex flex-wrap items-center gap-2.5">
                                                  {xrays.map((img, idx) => {
                                                    const isBroken = Boolean(failedImageKeys[img.id]);
                                                    return (
                                                      <button
                                                        key={img.id}
                                                        type="button"
                                                        onClick={() =>
                                                          setLightboxState({
                                                            visitId: visit.id,
                                                            index: idx,
                                                            inverted: false,
                                                            zoomed: false,
                                                          })
                                                        }
                                                        title={`${img.title} — اضغط للتكبير`}
                                                        className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-300 bg-slate-950 text-right shadow-xs transition-all hover:border-blue-600 hover:ring-2 hover:ring-blue-600/20"
                                                      >
                                                        <div className="h-20 w-28 overflow-hidden bg-slate-900">
                                                          {isBroken ? (
                                                            <div className="flex h-full w-full items-center justify-center text-blue-400">
                                                              <Scan className="h-5 w-5" />
                                                            </div>
                                                          ) : (
                                                            <XrayImage
                                                              url={img.url}
                                                              alt={img.title}
                                                              onError={() =>
                                                                setFailedImageKeys((prev) => ({
                                                                  ...prev,
                                                                  [img.id]: true,
                                                                }))
                                                              }
                                                              className="h-full w-full object-cover opacity-90 transition-transform duration-150 group-hover:scale-105 group-hover:opacity-100"
                                                            />
                                                          )}
                                                        </div>
                                                        <span className="max-w-28 truncate px-2 py-1 text-[10px] font-medium text-slate-200">
                                                          {img.title}
                                                        </span>
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                                {canUpload && (
                                                  <div
                                                    className={`rounded-lg border border-dashed px-3 py-1.5 text-center text-[11px] font-medium transition-colors ${
                                                      isDragActive
                                                        ? 'border-blue-600 bg-white text-blue-800'
                                                        : 'border-slate-300/90 bg-slate-50/50 text-slate-500'
                                                    }`}
                                                  >
                                                    {isDragActive
                                                      ? 'أفلت صور الأشعة هنا لإضافتها'
                                                      : 'يمكنك سحب وإفلات صور أشعة إضافية هنا مباشرة'}
                                                  </div>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {inspectedToothTreatments.length === 0 &&
                              inspectedVisits.length === 0 &&
                              !toothFormOpen && (
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3.5 text-xs">
                                  <p className="text-slate-600">
                                    لم يُسجّل أي علاج للسن #{inspectedToothFdi} حتى الآن.
                                  </p>
                                  {onSavePatientSpecialtyFile && (
                                    <button
                                      type="button"
                                      onClick={() => openNewToothTreatmentForm(inspectedToothFdi)}
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>تسجيل علاج للسن</span>
                                    </button>
                                  )}
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {!isDentalSpecialty(activeSpecialtyFile.specialty) && (
                    <div className="grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-2 md:divide-x md:divide-y-0 md:divide-x-reverse">
                      <div className="space-y-5 p-6">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">الشكوى الرئيسية</p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-900">
                            {activeSpecialtyFile.chiefComplaint || 'لم تُسجّل الشكوى الرئيسية بعد.'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            {getSpecialtyFieldHints(activeSpecialtyFile.specialty).metricsLabel}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-900">
                            {activeSpecialtyFile.specialtyMetrics ||
                              'لم تُسجّل قياسات أو فحوصات التخصص بعد.'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">التشخيص الطبي</p>
                          <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-900">
                            {activeSpecialtyFile.diagnosis || 'لم يُسجّل التشخيص بعد.'}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-5 p-6">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-slate-500">الخطة العلاجية</p>
                            <button
                              type="button"
                              onClick={() =>
                                setPrintModalState({
                                  open: true,
                                  mode: 'treatment-plan',
                                  target: {
                                    patientName: activePatient.patientName,
                                    patientPhone: activePatient.patientPhone,
                                    patientAge: activePatient.patientAge,
                                    patientNationalId: activePatient.patientNationalId,
                                    generalProfile: activePatient.generalProfile,
                                    specialtyFile: activeSpecialtyFile,
                                    fallbackDoctorName:
                                      activeSpecialtyFile.attendingDoctor ||
                                      activePatient.primaryDoctor ||
                                      currentDoctorName,
                                    fallbackSpecialty: activeSpecialtyFile.specialty,
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                            >
                              <Printer className="h-3 w-3" />
                              <span>طباعة PDF</span>
                            </button>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-900">
                            {activeSpecialtyFile.treatmentPlan || 'لم تُسجّل الخطة العلاجية بعد.'}
                          </p>
                        </div>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-slate-500">
                              الروشتة والأدوية الموصوفة
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setPrintModalState({
                                  open: true,
                                  mode: 'prescription',
                                  target: {
                                    patientName: activePatient.patientName,
                                    patientPhone: activePatient.patientPhone,
                                    patientAge: activePatient.patientAge,
                                    patientNationalId: activePatient.patientNationalId,
                                    generalProfile: activePatient.generalProfile,
                                    specialtyFile: activeSpecialtyFile,
                                    fallbackDoctorName:
                                      activeSpecialtyFile.attendingDoctor ||
                                      activePatient.primaryDoctor ||
                                      currentDoctorName,
                                    fallbackSpecialty: activeSpecialtyFile.specialty,
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                            >
                              <Printer className="h-3 w-3" />
                              <span>طباعة الروشتة PDF</span>
                            </button>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-900">
                            {activeSpecialtyFile.prescriptions || 'لم تُكتب روشتة دوائية بعد.'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">ملاحظات المتابعة</p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                            {activeSpecialtyFile.clinicalNotes || 'لا توجد ملاحظات إضافية.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Visits & Radiology Linked to This Specialty */}
                <section className="clinical-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        الزيارات والأشعة المرتبطة بتخصص {activeSpecialtyFile.specialty} (
                        {activeSpecialtyVisits.length})
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        جميع المواعيد والفحوصات والصور المسجلة في هذا التخصص
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onBookFollowUp({
                          patientName: activePatient.patientName,
                          patientPhone: activePatient.patientPhone,
                          patientNationalId: activePatient.patientNationalId,
                          patientAge: activePatient.patientAge,
                          doctorName:
                            activeSpecialtyFile.attendingDoctor || activePatient.primaryDoctor,
                          specialty: activeSpecialtyFile.specialty,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>إضافة زيارة للتخصص</span>
                    </button>
                  </div>

                  {activeSpecialtyVisits.length === 0 ? (
                    <div className="px-6 py-10 text-center">
                      <CalendarClock className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                      <p className="text-xs font-medium text-slate-600">
                        لا توجد زيارات محجوزة باسم تخصص «{activeSpecialtyFile.specialty}» حتى الآن.
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        يمكنك حجز زيارة جديدة لهذا التخصص أو عرض كافة زيارات المريض من تبويب «سجل التردد والحساب المالي».
                      </p>
                    </div>
                  ) : (
                    renderVisitsTable(activeSpecialtyVisits, {
                      forceDental: isDentalSpecialty(activeSpecialtyFile.specialty),
                      forceNonDental: !isDentalSpecialty(activeSpecialtyFile.specialty),
                    })
                  )}
                </section>
              </>
            )}

            {/* TAB 3: Visits Divided by Specialty, Upcoming Visits & Financial Ledger */}
            {activeFileTab === 'visits' && (
              <>
                <section className="clinical-surface overflow-hidden rounded-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 px-6 py-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        سجل الزيارات مقسماً حسب التخصص ({activePatient.bookings.length})
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {activePatient.firstVisitDate
                          ? `أول زيارة: ${activePatient.firstVisitDate} · آخر زيارة: ${activePatient.lastPreviousVisitDate}`
                          : 'توزيع زيارات المريض وإجراءاته الطبية حسب كل تخصص'}
                        {totalPreviousXraysCount > 0 && (
                          <span className="font-mono tabular-nums text-blue-800">
                            {' '}
                            · {totalPreviousXraysCount} أشعة محفوظة
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setVisitsGroupBySpecialty(true)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            visitsGroupBySpecialty
                              ? 'bg-white text-blue-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          مقسّمة حسب التخصص
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisitsGroupBySpecialty(false)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            !visitsGroupBySpecialty
                              ? 'bg-white text-blue-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          عرض زمني موحد
                        </button>
                      </div>

                      {activePatient.bookings.length > 0 && (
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
                  </div>

                  {/* Specialty Filter Strip */}
                  {allSpecialtyVisitGroups.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 bg-slate-50/70 px-6 py-3">
                      <span className="ml-1 text-[11px] font-semibold text-slate-500">
                        تصفية بالتخصص:
                      </span>
                      <button
                        type="button"
                        onClick={() => setVisitSpecialtyFilter('all')}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          visitSpecialtyFilter === 'all'
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        كل التخصصات (
                        {allSpecialtyVisitGroups.reduce((s, g) => s + g.visits.length, 0)})
                      </button>
                      {allSpecialtyVisitGroups.map((group) => (
                        <button
                          key={group.specialtyKey}
                          type="button"
                          onClick={() => setVisitSpecialtyFilter(group.specialtyKey)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                            visitSpecialtyFilter === group.specialtyKey
                              ? 'bg-blue-700 text-white shadow-xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {group.specialty} ({group.visits.length})
                        </button>
                      ))}
                    </div>
                  )}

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

                  {visitsGroupBySpecialty ? (
                    visibleSpecialtyVisitGroups.length === 0 ? (
                      <div className="p-8 text-center">
                        <History className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                        <p className="text-xs font-medium text-slate-600">
                          {activePatient.bookings.length === 0
                            ? 'لا توجد زيارات مسجلة لهذا المريض حتى الآن.'
                            : 'لا توجد زيارات مطابقة للتصفية المحددة.'}
                        </p>
                        {activePatient.bookings.length === 0 && (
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
                            className="mt-3 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                          >
                            حجز زيارة جديدة
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200/80">
                        {visibleSpecialtyVisitGroups.map((group) => (
                          <div key={group.specialtyKey} className="bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-blue-50/35 px-6 py-3.5">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-800">
                                  <Stethoscope className="h-4 w-4" />
                                </div>
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="font-display text-sm font-bold text-slate-900">
                                      تخصص {group.specialty}
                                    </h4>
                                    <span className="font-mono text-xs font-semibold tabular-nums text-blue-800">
                                      · {group.visits.length}{' '}
                                      {group.visits.length === 1 ? 'زيارة' : 'زيارات'}
                                    </span>
                                    {group.upcomingVisits.length > 0 && (
                                      <span className="font-mono text-[11px] font-medium tabular-nums text-sky-700">
                                        ({group.upcomingVisits.length} قادمة)
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    إجمالي التكلفة: {formatEgp(group.totalCost)} · المدفوع:{' '}
                                    {formatEgp(group.totalPaid)}
                                    {group.xraysCount > 0 ? ` · ${group.xraysCount} أشعة` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {group.specialtyFile ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveFileTab(`spec:${group.specialtyFile!.id}`)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 whitespace-nowrap"
                                  >
                                    <FolderOpen className="h-3.5 w-3.5" />
                                    <span>فتح ملف {group.specialty}</span>
                                  </button>
                                ) : (
                                  onSavePatientSpecialtyFile &&
                                  group.specialtyKey !== '__unspecified__' && (
                                    <button
                                      type="button"
                                      onClick={() => openCreateSpecialtyModal(group.specialty)}
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
                                    >
                                      <FilePlus2 className="h-3.5 w-3.5" />
                                      <span>إنشاء ملف {group.specialty}</span>
                                    </button>
                                  )
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    onBookFollowUp({
                                      patientName: activePatient.patientName,
                                      patientPhone: activePatient.patientPhone,
                                      patientNationalId: activePatient.patientNationalId,
                                      patientAge: activePatient.patientAge,
                                      doctorName:
                                        group.specialtyFile?.attendingDoctor ||
                                        activePatient.primaryDoctor,
                                      specialty:
                                        group.specialtyKey !== '__unspecified__'
                                          ? group.specialty
                                          : undefined,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>حجز زيارة</span>
                                </button>
                              </div>
                            </div>

                            {renderVisitsTable(group.visits, {
                              forceDental: isDentalSpecialty(group.specialty),
                              forceNonDental: !isDentalSpecialty(group.specialty),
                            })}
                          </div>
                        ))}
                      </div>
                    )
                  ) : filteredPreviousVisits.length === 0 ? (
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
                              patientNationalId: activePatient.patientNationalId,
                              patientAge: activePatient.patientAge,
                              doctorName: activePatient.primaryDoctor,
                            })
                          }
                          className="mt-3 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          حجز زيارة جديدة
                        </button>
                      )}
                    </div>
                  ) : (
                    renderVisitsTable(filteredPreviousVisits)
                  )}
                </section>

                {/* Upcoming Visits (Shown separately in chronological mode with merged financials) */}
                {!visitsGroupBySpecialty && filteredUpcomingVisits.length > 0 && (
                  <section className="clinical-surface overflow-hidden rounded-2xl">
                    <div className="border-b border-slate-200/80 px-5 py-3.5">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        الزيارات القادمة ({filteredUpcomingVisits.length})
                      </h3>
                    </div>
                    {renderVisitsTable(filteredUpcomingVisits)}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Create New Patient General Profile Modal */}
      {newPatientModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-patient-modal-title"
        >
          <div className="fixed inset-0" onClick={() => setNewPatientModalOpen(false)} />
          <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="new-patient-modal-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    إنشاء ملف مريض جديد
                  </h3>
                  <p className="text-xs text-slate-500">
                    تسجيل البيانات العامة للمريض تمهيداً لفتح ملفات التخصصات الطبية
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewPatientModalOpen(false)}
                aria-label="إغلاق"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewPatient} className="max-h-[82dvh] space-y-4 overflow-y-auto p-4 sm:p-5">
              {npError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {npError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    اسم المريض الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    value={npName}
                    onChange={(e) => setNpName(e.target.value)}
                    maxLength={120}
                    placeholder="الاسم الثلاثي"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    رقم الهاتف *
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={npPhone}
                    onChange={(e) => setNpPhone(e.target.value)}
                    maxLength={30}
                    placeholder="010XXXXXXXX"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    الرقم القومي
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={npNationalId}
                    onChange={(e) => setNpNationalId(e.target.value)}
                    maxLength={30}
                    placeholder="اختياري"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">السن</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    autoComplete="off"
                    value={npAge}
                    onChange={(e) => setNpAge(sanitizeIntegerInput(e.target.value))}
                    placeholder="مثال: 32"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">النوع</label>
                  <select
                    value={npGender}
                    onChange={(e) => setNpGender(e.target.value as PatientGender | '')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="">غير محدد</option>
                    <option value="ذكر">ذكر</option>
                    <option value="أنثى">أنثى</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">فصيلة الدم</label>
                  <select
                    value={npBloodType}
                    onChange={(e) => setNpBloodType(e.target.value as BloodType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    الحساسية الدوائية أو الغذائية
                  </label>
                  <input
                    type="text"
                    value={npAllergies}
                    onChange={(e) => setNpAllergies(e.target.value)}
                    maxLength={400}
                    placeholder="اختياري"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    الأمراض المزمنة
                  </label>
                  <input
                    type="text"
                    value={npChronicDiseases}
                    onChange={(e) => setNpChronicDiseases(e.target.value)}
                    maxLength={400}
                    placeholder="اختياري"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ملاحظات عامة
                </label>
                <textarea
                  rows={2}
                  value={npNotes}
                  onChange={(e) => setNpNotes(e.target.value)}
                  maxLength={1000}
                  placeholder="أي تفاصيل عامة أخرى عن المريض..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setNewPatientModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingNewPatient}
                  className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingNewPatient ? 'جاري الإنشاء...' : 'إنشاء الملف العام'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Dedicated Specialty Medical File Modal */}
      {specialtyModalOpen && activePatient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="specialty-file-modal-title"
        >
          <div className="fixed inset-0" onClick={() => setSpecialtyModalOpen(false)} />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Stethoscope className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3
                    id="specialty-file-modal-title"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    {editingSpecialtyId
                      ? `تعديل ملف تخصص — ${resolvedModalSpecialty}`
                      : `إنشاء ملف خاص لتخصص طبي — ${activePatient.patientName}`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    تسجيل الفحص والتشخيص والخطة العلاجية والروشتة الخاصة بهذا التخصص
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSpecialtyModalOpen(false)}
                aria-label="إغلاق"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSpecialtyFileSubmit}
              className="max-h-[82dvh] space-y-4 overflow-y-auto p-4 sm:p-5"
            >
              {sfError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {sfError}
                </div>
              )}

              {duplicateSpecialtyFile && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <span>
                    يوجد بالفعل ملف خاص لتخصص <strong>{duplicateSpecialtyFile.specialty}</strong> لهذا المريض.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSpecialtyModalOpen(false);
                      setActiveFileTab(`spec:${duplicateSpecialtyFile.id}`);
                    }}
                    className="rounded-lg bg-amber-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                  >
                    فتح الملف الموجود
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    التخصص الطبي *
                  </label>
                  <select
                    value={sfSpecialtyChoice}
                    onChange={(e) => {
                      const nextChoice = e.target.value;
                      setSfSpecialtyChoice(nextChoice);
                      if (nextChoice !== CUSTOM_SPECIALTY_VALUE && !editingSpecialtyId) {
                        setSfAttendingDoctor(resolveDoctorForSpecialty(nextChoice));
                      }
                    }}
                    disabled={Boolean(editingSpecialtyId)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600 disabled:bg-slate-100"
                  >
                    {MEDICAL_SPECIALTIES.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                    <option value={CUSTOM_SPECIALTY_VALUE}>تخصص آخر (كتابة يدوية)...</option>
                  </select>
                  {sfSpecialtyChoice === CUSTOM_SPECIALTY_VALUE && !editingSpecialtyId && (
                    <input
                      type="text"
                      value={sfCustomSpecialty}
                      onChange={(e) => setSfCustomSpecialty(e.target.value)}
                      maxLength={100}
                      placeholder="اكتب اسم التخصص الطبي..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    الطبيب المتابع للتخصص
                  </label>
                  <input
                    type="text"
                    list="clinic-doctors-datalist"
                    value={sfAttendingDoctor}
                    onChange={(e) => setSfAttendingDoctor(e.target.value)}
                    maxLength={140}
                    placeholder="اختر أو اكتب اسم الطبيب"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  />
                  <datalist id="clinic-doctors-datalist">
                    {doctorNameOptions.map((docLabel) => (
                      <option key={docLabel} value={docLabel} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    حالة الملف التخصصي
                  </label>
                  <select
                    value={sfStatus}
                    onChange={(e) => setSfStatus(e.target.value as SpecialtyFileStatus)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                  >
                    {SPECIALTY_FILE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isDentalSpecialty(resolvedModalSpecialty) && (
                <div className="rounded-xl border border-blue-200/80 bg-blue-50/35 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <DentalSketchMini teeth={sfTreatmentTeeth} color={sfTreatmentColor} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-display text-xs font-bold text-slate-900">
                          Dental Chart — مخطط الأسنان 2D
                        </p>
                        <p className="truncate text-[11px] text-slate-600">
                          {sfTreatmentSite.trim()
                            ? sfTreatmentSite
                            : sfTreatmentTeeth.length > 0
                              ? `محدد: ${sfTreatmentTeeth.map((t) => `#${t}`).join('، ')}`
                              : 'اضغط لفتح المخطط التفاعلي وتحديد الأسنان المصابة أو المستهدفة'}
                        </p>
                        {sfTreatmentTeeth.length > 0 && (
                          <p className="font-mono text-[11px] font-semibold tabular-nums text-blue-800" dir="ltr">
                            {sfTreatmentTeeth.map((t) => `#${t}`).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSfModalChartOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-800 shadow-xs transition-colors hover:border-blue-600 hover:bg-blue-50 whitespace-nowrap shrink-0"
                    >
                      <Scan className="h-3.5 w-3.5" />
                      <span>
                        {sfTreatmentTeeth.length > 0
                          ? 'تعديل Dental Chart'
                          : 'فتح Dental Chart'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {!isDentalSpecialty(resolvedModalSpecialty) && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      الشكوى الرئيسية
                    </label>
                    <textarea
                      rows={2}
                      value={sfChiefComplaint}
                      onChange={(e) => setSfChiefComplaint(e.target.value)}
                      maxLength={500}
                      placeholder={specialtyHints.complaintPlaceholder}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      {specialtyHints.metricsLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={sfMetrics}
                      onChange={(e) => setSfMetrics(e.target.value)}
                      maxLength={600}
                      placeholder={specialtyHints.metricsPlaceholder}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        التشخيص الطبي
                      </label>
                      <textarea
                        rows={3}
                        value={sfDiagnosis}
                        onChange={(e) => setSfDiagnosis(e.target.value)}
                        maxLength={600}
                        placeholder="التشخيص التفصيلي للحالة في هذا التخصص..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        الخطة العلاجية
                      </label>
                      <textarea
                        rows={3}
                        value={sfTreatmentPlan}
                        onChange={(e) => setSfTreatmentPlan(e.target.value)}
                        maxLength={1000}
                        placeholder="خطوات العلاج والإجراءات المطلوبة..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        الروشتة والأدوية الموصوفة
                      </label>
                      <textarea
                        rows={2}
                        value={sfPrescriptions}
                        onChange={(e) => setSfPrescriptions(e.target.value)}
                        maxLength={800}
                        placeholder="أسماء الأدوية والجرعات ومدة الاستخدام..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        ملاحظات المتابعة الإكلينيكية
                      </label>
                      <textarea
                        rows={2}
                        value={sfClinicalNotes}
                        onChange={(e) => setSfClinicalNotes(e.target.value)}
                        maxLength={1000}
                        placeholder="ملاحظات للزيارة القادمة أو التحاليل المطلوبة..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setSpecialtyModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingSpecialtyFile || Boolean(duplicateSpecialtyFile)}
                  className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {savingSpecialtyFile
                    ? 'جاري الحفظ...'
                    : editingSpecialtyId
                      ? 'حفظ تعديلات ملف التخصص'
                      : 'إنشاء ملف التخصص'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Radiology Lightbox Modal */}
      {lightboxState && activeLightboxVisit && currentLightboxXray && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          onClick={() => setLightboxState(null)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-950 text-blue-300 ring-1 ring-blue-500/30">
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
                        <span className="font-mono tabular-nums text-blue-300">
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
                      ? 'border-blue-500 bg-blue-500/20 text-blue-200'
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
                      ? 'border-blue-500 bg-blue-500/20 text-blue-200'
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

                {canEditClinicalRecords && activeLightboxVisit.status !== 'ملغي' && (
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
                    className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-slate-200 shadow-lg hover:border-blue-500 hover:text-white"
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
                    className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-slate-700 bg-slate-900/90 p-2 text-slate-200 shadow-lg hover:border-blue-500 hover:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                </>
              )}

              {failedImageKeys[currentLightboxXray.id] ? (
                <div className="flex max-w-sm flex-col items-center justify-center gap-2 py-12 text-center text-slate-300">
                  <Scan className="h-10 w-10 text-blue-400" />
                  <p className="text-xs font-medium">تعذر تحميل ملف الأشعة للعرض المباشر.</p>
                  {currentLightboxXray.url.startsWith('/uploads/xrays/') && (
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      هذا الملف رُفع سابقاً على تخزين مؤقت ولم يعد متوفراً على الخادم؛ يرجى حذفه وإعادة رفعه ليُحفظ بشكل دائم.
                    </p>
                  )}
                </div>
              ) : (
                <XrayImage
                  url={currentLightboxXray.url}
                  alt={currentLightboxXray.title}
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
                          ? 'border-blue-400 ring-2 ring-blue-500/40'
                          : 'border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {failedImageKeys[item.id] ? (
                        <div className="flex h-full w-full items-center justify-center bg-slate-900 text-blue-400">
                          <Scan className="h-4 w-4" />
                        </div>
                      ) : (
                        <XrayImage
                          url={item.url}
                          alt={item.title}
                          onError={() =>
                            setFailedImageKeys((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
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

      {/* Interactive Dental Chart Modal (Visit Level - Dental Specialty Only) */}
      {canEditClinicalRecords && activeChartVisit && isDentalVisit(activeChartVisit) && (
        <DentalChartPickerModal
          isOpen={Boolean(activeChartVisit)}
          onClose={() => setChartModalVisitId(null)}
          title={`تحديد موضع العلاج — ${activeChartVisit.procedure}`}
          initialSite={activeChartVisit.treatmentSite}
          initialTeeth={activeChartVisit.treatmentTeeth}
          initialColor={
            activeChartVisit.treatmentColor ||
            inferDentalColorFromProcedure(activeChartVisit.procedure) ||
            DEFAULT_TREATMENT_COLOR
          }
          toothMetaByFdi={dentalToothMetaByFdi}
          onSave={async (payload) => {
            setXrayError('');
            try {
              await onUpdateBookingTreatmentSite(activeChartVisit.id, payload);
            } catch (err) {
              setXrayError(err instanceof Error ? err.message : 'تعذر حفظ موضع العلاج.');
              throw err;
            }
            if (onSavePatientSpecialtyFile && activePatient) {
              const visitSpecNorm = normalizeArabicSearch(
                extractBookingSpecialty(activeChartVisit, clinicDoctors, currentDoctorSpecialty) ||
                  ''
              );
              const targetFile =
                activePatient.specialtyFiles.find(
                  (f) =>
                    isDentalSpecialty(f.specialty) &&
                    visitSpecNorm &&
                    normalizeArabicSearch(f.specialty) === visitSpecNorm
                ) || activePatient.specialtyFiles.find((f) => isDentalSpecialty(f.specialty));
              if (targetFile) {
                const existingTeeth = resolveBookingTeeth(
                  targetFile.treatmentSite,
                  targetFile.treatmentTeeth
                );
                const mergedTeeth = Array.from(
                  new Set([...existingTeeth, ...payload.treatmentTeeth])
                )
                  .sort((a, b) => a - b)
                  .slice(0, 32);
                const mergedSite = formatTeethToArabicSite(mergedTeeth);
                const parsedProc = parseProcedureWithSession(activeChartVisit.procedure);
                const parsedSessionNum = parsedProc.sessionNumber
                  ? Number(parsedProc.sessionNumber)
                  : undefined;
                const nextTreatments = syncBookingToDentalTreatments(targetFile.toothTreatments, {
                  bookingId: activeChartVisit.id,
                  teeth: payload.treatmentTeeth,
                  procedure: parsedProc.treatmentType || activeChartVisit.procedure,
                  sessionNumber: parsedSessionNum,
                  doctorName: activeChartVisit.doctorName || targetFile.attendingDoctor || 'طبيب العيادة',
                  date: activeChartVisit.date,
                  color: payload.treatmentColor || targetFile.treatmentColor || DEFAULT_TREATMENT_COLOR,
                });
                const nextLastVisit =
                  !targetFile.lastVisitDate || activeChartVisit.date >= targetFile.lastVisitDate
                    ? activeChartVisit.date
                    : targetFile.lastVisitDate;
                try {
                  await onSavePatientSpecialtyFile({
                    id: targetFile.id,
                    patientKey: targetFile.patientKey,
                    patientName: targetFile.patientName,
                    patientPhone: targetFile.patientPhone,
                    specialty: targetFile.specialty,
                    fileCode: targetFile.fileCode,
                    attendingDoctor: targetFile.attendingDoctor,
                    chiefComplaint: targetFile.chiefComplaint,
                    specialtyMetrics: targetFile.specialtyMetrics,
                    diagnosis: targetFile.diagnosis,
                    treatmentPlan: targetFile.treatmentPlan,
                    prescriptions: targetFile.prescriptions,
                    clinicalNotes: targetFile.clinicalNotes,
                    treatmentSite: mergedSite,
                    treatmentTeeth: mergedTeeth,
                    treatmentColor: targetFile.treatmentColor || payload.treatmentColor,
                    toothTreatments: nextTreatments,
                    lastVisitDate: nextLastVisit,
                    status: targetFile.status,
                  });
                  setSpecialtyNotice(
                    payload.treatmentTeeth.length > 0
                      ? 'تم حفظ موضع العلاج وربط الإجراء ورقم الجلسة بمخطط الأسنان العام للمريض.'
                      : 'تم تحديث موضع العلاج في الزيارة وملف الأسنان.'
                  );
                } catch {
                  setXrayError(
                    'تم حفظ موضع العلاج في الزيارة، لكن تعذر تحديث ملف الأسنان تلقائياً.'
                  );
                }
              }
            }
          }}
        />
      )}

      {/* Interactive Dental Chart Modal (Dental Specialty File Direct View) */}
      {specialtyViewChartOpen && activeSpecialtyFile && onSavePatientSpecialtyFile && (
        <DentalChartPickerModal
          isOpen={specialtyViewChartOpen}
          onClose={() => setSpecialtyViewChartOpen(false)}
          title={`Dental Chart — ملف ${activeSpecialtyFile.specialty} (${activeSpecialtyFile.patientName})`}
          initialSite={activeSpecialtyFile.treatmentSite}
          initialTeeth={activeSpecialtyFile.treatmentTeeth}
          initialColor={activeSpecialtyFile.treatmentColor}
          toothMetaByFdi={dentalToothMetaByFdi}
          onSave={async (payload) => {
            setSpecialtyChartError('');
            try {
              await onSavePatientSpecialtyFile({
                id: activeSpecialtyFile.id,
                patientKey: activeSpecialtyFile.patientKey,
                patientName: activeSpecialtyFile.patientName,
                patientPhone: activeSpecialtyFile.patientPhone,
                specialty: activeSpecialtyFile.specialty,
                fileCode: activeSpecialtyFile.fileCode,
                attendingDoctor: activeSpecialtyFile.attendingDoctor,
                chiefComplaint: activeSpecialtyFile.chiefComplaint,
                specialtyMetrics: activeSpecialtyFile.specialtyMetrics,
                diagnosis: activeSpecialtyFile.diagnosis,
                treatmentPlan: activeSpecialtyFile.treatmentPlan,
                prescriptions: activeSpecialtyFile.prescriptions,
                clinicalNotes: activeSpecialtyFile.clinicalNotes,
                treatmentSite: payload.treatmentSite,
                treatmentTeeth: payload.treatmentTeeth,
                treatmentColor: payload.treatmentColor,
                toothTreatments: activeSpecialtyFile.toothTreatments,
                lastVisitDate: activeSpecialtyFile.lastVisitDate,
                status: activeSpecialtyFile.status,
              });
              setSpecialtyNotice('تم تحديث مخطط الأسنان (Dental Chart) في ملف التخصص بنجاح.');
            } catch (err) {
              setSpecialtyChartError(
                err instanceof Error ? err.message : 'تعذر حفظ مخطط الأسنان.'
              );
              throw err;
            }
          }}
        />
      )}

      {/* Interactive Dental Chart Modal (Create/Edit Dental Specialty File Modal) */}
      {sfModalChartOpen && (
        <DentalChartPickerModal
          isOpen={sfModalChartOpen}
          onClose={() => setSfModalChartOpen(false)}
          title={`Dental Chart — ${resolvedModalSpecialty || 'الأسنان'}`}
          initialSite={sfTreatmentSite}
          initialTeeth={sfTreatmentTeeth}
          initialColor={sfTreatmentColor}
          toothMetaByFdi={dentalToothMetaByFdi}
          onSave={async (payload) => {
            setSfTreatmentSite(payload.treatmentSite);
            setSfTreatmentTeeth(payload.treatmentTeeth);
            setSfTreatmentColor(payload.treatmentColor);
            setSfModalChartOpen(false);
          }}
        />
      )}

      <PatientPrintModal
        isOpen={printModalState.open}
        onClose={() => setPrintModalState((prev) => ({ ...prev, open: false }))}
        target={printModalState.target}
        initialMode={printModalState.mode}
        clinicName={clinicName}
        clinicPhone={clinicPhone}
        clinicAddress={clinicAddress}
      />

      <PatientsExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        allPatients={patientSummaries}
        filteredPatients={filteredPatients}
        activePatient={activePatient}
        hasActiveFilters={hasAnyPatientFilter}
        todayIso={todayIso}
        clinicName={clinicName}
        clinicPhone={clinicPhone}
        clinicAddress={clinicAddress}
      />

      <PatientArchiveModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        archivedFiles={archivedPatientFiles}
        onRestore={onRestoreArchivedPatientFile}
        onDeletePermanent={onDeleteArchivedPatientFile}
      />
    </div>
  );
}
