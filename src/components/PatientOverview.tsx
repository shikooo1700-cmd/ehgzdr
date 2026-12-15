import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  CreditCard,
  FilePlus2,
  FolderOpen,
  History,
  IdCard,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Scan,
  Search,
  Stethoscope,
  Trash2,
  User,
  UserPlus,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveXrayUrl } from '../assets/media.ts';
import { MEDICAL_SPECIALTIES } from '../data/seedData.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import type {
  BloodType,
  BookingStatus,
  ClinicDoctorMember,
  LabOrder,
  PatientBooking,
  PatientGender,
  PatientGeneralProfile,
  PatientSpecialtyFile,
  SpecialtyFileStatus,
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

function extractBookingSpecialty(
  booking: PatientBooking,
  clinicDoctors: ClinicDoctorMember[],
  fallbackDoctorSpecialty?: string
): string | undefined {
  if (booking.specialty?.trim()) return booking.specialty.trim();
  const parts = booking.doctorName.split('—').map((p) => p.trim());
  if (parts.length > 1 && parts[1]) {
    return parts[1];
  }
  const baseDoctor = parts[0]?.toLowerCase() || '';
  const matchedMember = clinicDoctors.find(
    (m) => m.name.trim().toLowerCase() === baseDoctor
  );
  if (matchedMember?.specialty) return matchedMember.specialty;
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
    payload: { paidAmount: number; treatmentCost?: number }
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
  onDeletePatientSpecialtyFile?: (file: PatientSpecialtyFile) => Promise<void>;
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

export function buildPatientKey(
  booking: Pick<PatientBooking, 'patientPhone' | 'patientName'>
): string {
  const phone = booking.patientPhone.trim();
  return phone || booking.patientName.trim();
}

export function PatientOverview({
  bookings,
  labOrders,
  patientProfiles = [],
  patientSpecialtyFiles = [],
  clinicDoctors = [],
  currentDoctorName = '',
  currentDoctorSpecialty = '',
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
  onOpenWhatsAppReminder,
}: PatientOverviewProps) {
  const { todayIso } = useCurrentDateIso();
  const [localSearch, setLocalSearch] = useState('');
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
    setEditingGeneralProfile(false);
    setGeneralProfileError('');
    setGeneralProfileMessage('');
    setSpecialtyNotice('');
    setSpecialtyChartError('');
    setSpecialtyViewChartOpen(false);
    setConfirmDeleteFileId(null);
    setVisitSpecialtyFilter('all');
    setActiveFileTab('general');
  }, [selectedKey]);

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
      const specialtiesText = p.specialtyFiles.map((f) => f.specialty).join(' ');
      const hay = normalizeArabicSearch(
        `${p.patientName} ${p.patientPhone} ${p.patientNationalId ?? ''} ${p.primaryDoctor} ${specialtiesText}`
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
      extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty) ||
      'غير محدد التخصص'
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

  const filteredFinancialBookings = useMemo(() => {
    if (!activePatient) return [];
    if (visitSpecialtyFilter === 'all') return activePatient.bookings;
    return activePatient.bookings.filter((visit) => {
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
    const parsedAge = gpAge.trim() ? Number(gpAge.trim()) : undefined;
    if (
      parsedAge !== undefined &&
      (Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120)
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
    const parsedAge = npAge.trim() ? Number(npAge.trim()) : undefined;
    if (
      parsedAge !== undefined &&
      (Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120)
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
      const saved = await onSavePatientSpecialtyFile({
        id: editingSpecialtyId || undefined,
        patientKey: activePatient.key,
        patientName: activePatient.patientName,
        patientPhone: activePatient.patientPhone || activePatient.key,
        specialty: resolvedModalSpecialty,
        attendingDoctor: sfAttendingDoctor.trim() || undefined,
        chiefComplaint: sfChiefComplaint.trim() || undefined,
        specialtyMetrics: sfMetrics.trim() || undefined,
        diagnosis: sfDiagnosis.trim() || undefined,
        treatmentPlan: sfTreatmentPlan.trim() || undefined,
        prescriptions: sfPrescriptions.trim() || undefined,
        clinicalNotes: sfClinicalNotes.trim() || undefined,
        treatmentSite: includeDentalChart ? sfTreatmentSite.trim() : undefined,
        treatmentTeeth: includeDentalChart ? sfTreatmentTeeth : undefined,
        treatmentColor: includeDentalChart ? sfTreatmentColor : undefined,
        lastVisitDate: activePatient.lastPreviousVisitDate || todayIso,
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
      await onDeletePatientSpecialtyFile(file);
      setConfirmDeleteFileId(null);
      setActiveFileTab('general');
      setSpecialtyNotice(`تم حذف ملف تخصص «${file.specialty}».`);
    } finally {
      setDeletingSpecialtyFileId(null);
    }
  }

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
    if (activePatient) {
      for (const f of activePatient.specialtyFiles) add(f.specialty);
      for (const b of activePatient.bookings) add(b.specialty);
    }
    for (const s of MEDICAL_SPECIALTIES) add(s);
    return list;
  }, [currentDoctorSpecialty, activePatient]);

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
    const spec = extractBookingSpecialty(visit, clinicDoctors, currentDoctorSpecialty);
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
      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="border-b border-slate-200/80 bg-slate-50/70 font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">الزيارة</th>
              <th className="px-4 py-3 whitespace-nowrap">التاريخ والوقت</th>
              <th className="px-4 py-3 whitespace-nowrap">الإجراء والتخصص</th>
              {showTreatmentSiteColumn && (
                <th className="px-4 py-3 whitespace-nowrap">موضع العلاج</th>
              )}
              <th className="px-4 py-3 whitespace-nowrap">الطبيب والعيادة</th>
              <th className="px-4 py-3 whitespace-nowrap">صور الأشعة</th>
              <th className="px-4 py-3 whitespace-nowrap">الحالة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visits.map((visit) => {
              const visitNumber = activePatient?.visitSequenceById.get(visit.id);
              const weekday = getArabicWeekday(visit.date);
              const xrays = visit.xrayImages ?? [];
              const isUploading = uploadingBookingId === visit.id;
              const canUpload = visit.status !== 'ملغي' && xrays.length < 10;
              const canEditSite = visit.status !== 'ملغي';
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

              return (
                <tr key={visit.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-4 py-3.5 align-top font-mono font-bold tabular-nums text-blue-800 whitespace-nowrap">
                    {visitNumber ? `#${visitNumber}` : isUpcoming ? 'قادمة' : '—'}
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
                    {onUpdateBookingSpecialty && visit.status !== 'ملغي' ? (
                      <div className="mt-1.5 flex items-center gap-1.5">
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
                          className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-800 outline-none focus:border-blue-600 disabled:opacity-60"
                        >
                          <option value="">غير محدد</option>
                          {specialtySelectChoices.map((spec) => (
                            <option key={spec} value={spec}>
                              {spec}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[11px] font-medium text-blue-800">
                        التخصص: {resolvedSpec}
                      </div>
                    )}
                    {visit.notes && (
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{visit.notes}</p>
                    )}
                  </td>
                  {showTreatmentSiteColumn && (
                    <td className="px-4 py-4 align-top">
                      {isRowDental ? (
                        <div className="flex min-w-[138px] flex-col gap-1.5">
                          <button
                            type="button"
                            disabled={!canEditSite}
                            onClick={() => canEditSite && setChartModalVisitId(visit.id)}
                            title={
                              canEditSite
                                ? 'اضغط لتحديد موضع العلاج على المخطط'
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
                                  className={`truncate max-w-[115px] text-[11px] ${
                                    visit.treatmentSite
                                      ? 'font-medium text-slate-800'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {visit.treatmentSite || 'تحديد على المخطط'}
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
                  <td className="px-4 py-4 align-top whitespace-nowrap">
                    <div className="font-medium text-slate-800">
                      {visit.doctorName.split('—')[0].trim()}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{visit.chairNumber}</div>
                  </td>
                  <td className="px-4 py-4 align-top">
                    <div className="flex min-w-[132px] flex-wrap items-center gap-1.5">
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
                          className={`inline-flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-600 hover:bg-blue-50/70 hover:text-blue-800 whitespace-nowrap ${
                            isUploading ? 'pointer-events-none opacity-60' : ''
                          }`}
                        >
                          <ImagePlus className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                          <span>
                            {isUploading ? 'جاري الرفع...' : xrays.length === 0 ? 'رفع أشعة' : 'إضافة'}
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
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Patient Directory List */}
      <aside className="clinical-surface overflow-hidden rounded-2xl lg:sticky lg:top-24 lg:col-span-4 xl:col-span-3">
        <div className="space-y-3.5 border-b border-slate-200/80 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">ملفات المرضى</h2>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                {hasSearchQuery || selectedKey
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
                if (!nextValue.trim() && !searchQuery.trim()) {
                  setSelectedKey(null);
                }
              }}
              placeholder="ابحث بالاسم، الهاتف، البطاقة، أو التخصص..."
              aria-label="البحث عن مريض"
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2.5 pr-9 pl-8 text-xs text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/10"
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
          <div className="p-6 text-center">
            <User className="mx-auto mb-2.5 h-6 w-6 text-slate-300" />
            <p className="text-xs font-semibold text-slate-800">
              لا توجد ملفات مرضى مسجلة حالياً.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              أنشئ ملف مريض جديد أو أضف حجزاً ليظهر هنا.
            </p>
          </div>
        ) : !hasSearchQuery && !selectedKey ? (
          <div className="px-5 py-6 text-center">
            <Search className="mx-auto mb-2 h-5 w-5 text-blue-600/60" />
            <p className="text-xs font-semibold text-slate-800">ابحث لفتح ملف المريض</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              الاسم، الهاتف، الرقم القومي، أو التخصص.
            </p>
          </div>
        ) : filteredPatients.length === 0 ? (
          <div className="p-6 text-center">
            <User className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            <p className="text-xs text-slate-600">لا توجد ملفات مطابقة للبحث</p>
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
            {/* Patient Header + Summary Metrics + Workspace Tabs */}
            <section className="clinical-surface overflow-hidden rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-gradient-to-l from-blue-50/40 via-white to-white px-6 py-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-700 text-sm font-bold text-white shadow-xs">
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

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <IdCard className="h-3.5 w-3.5 shrink-0 text-blue-700" />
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
                            className="w-44 rounded-lg border border-blue-500 bg-white px-2.5 py-1 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:ring-2 focus:ring-blue-600/15"
                          />
                          <button
                            type="submit"
                            disabled={savingNationalId}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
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
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-700"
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

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activePatient.nextVisit && (
                    <button
                      type="button"
                      onClick={() => onOpenWhatsAppReminder(activePatient.nextVisit!, true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 whitespace-nowrap"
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
                        doctorName:
                          activeSpecialtyFile?.attendingDoctor || activePatient.primaryDoctor,
                        specialty: activeSpecialtyFile?.specialty,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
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
                <div className="flex items-center justify-between gap-3 px-6 py-4">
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
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <History className="h-5 w-5" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 px-6 py-4">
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

                <div className="flex items-center justify-between gap-3 px-6 py-4">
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

                <div className="flex items-center justify-between gap-3 px-6 py-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">الرصيد المتبقي</p>
                    <p
                      className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                        activePatient.outstandingBalance > 0 ? 'text-rose-700' : 'text-sky-700'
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
                        : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    <CreditCard className="h-5 w-5" />
                  </div>
                </div>
              </div>

              {/* Integrated Workspace Tabs Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/75 px-6 py-3">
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
                        : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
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
                            : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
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
                        : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-100'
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
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        البيانات العامة للمريض والتاريخ الطبي الأساسي
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        البيانات المشتركة التي يطلع عليها كل تخصص طبي قبل بدء الكشف
                      </p>
                    </div>
                    {onSavePatientProfile && !editingGeneralProfile && (
                      <button
                        type="button"
                        onClick={() => openGeneralProfileEditor(activePatient)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
                      >
                        <Pencil className="h-3.5 w-3.5" />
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
                            type="number"
                            min={0}
                            max={120}
                            value={gpAge}
                            onChange={(e) => setGpAge(e.target.value)}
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
                    <div className="divide-y divide-slate-200/80">
                      <div className="grid grid-cols-1 gap-x-8 gap-y-5 px-6 py-5 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">الاسم الكامل</p>
                          <p className="mt-1.5 text-xs font-bold text-slate-900">
                            {activePatient.generalProfile?.patientName || activePatient.patientName}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">رقم الهاتف</p>
                          <p className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                            {activePatient.generalProfile?.patientPhone || activePatient.patientPhone}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">السن والنوع</p>
                          <p className="mt-1.5 text-xs font-semibold text-slate-800">
                            {typeof activePatient.patientAge === 'number'
                              ? `${activePatient.patientAge} سنة`
                              : 'غير مسجل'}
                            {activePatient.generalProfile?.gender
                              ? ` · ${activePatient.generalProfile.gender}`
                              : ''}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">فصيلة الدم</p>
                          <p className="mt-1.5 font-mono text-xs font-bold text-slate-900">
                            {activePatient.generalProfile?.bloodType || 'غير محدد'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">الرقم القومي</p>
                          <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-800">
                            {activePatient.patientNationalId || 'غير مسجل'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">جهة الطوارئ</p>
                          <p className="mt-1.5 text-xs text-slate-800">
                            {activePatient.generalProfile?.emergencyContact || 'غير مسجلة'}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-x-8 gap-y-5 px-6 py-5 md:grid-cols-3">
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            الحساسية الدوائية / الغذائية
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                            {activePatient.generalProfile?.allergies || 'لا توجد بيانات مسجلة'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">الأمراض المزمنة</p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                            {activePatient.generalProfile?.chronicDiseases || 'لا توجد بيانات مسجلة'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-500">
                            الأدوية الحالية المستمرة
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                            {activePatient.generalProfile?.currentMedications ||
                              'لا توجد أدوية مسجلة'}
                          </p>
                        </div>
                      </div>

                      {activePatient.generalProfile?.generalNotes && (
                        <div className="px-6 py-4 text-xs leading-relaxed text-slate-700">
                          <span className="font-semibold text-slate-900">ملاحظات عامة: </span>
                          {activePatient.generalProfile.generalNotes}
                        </div>
                      )}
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
                              {isDentalSpecialty(file.specialty) &&
                              resolveBookingTeeth(file.treatmentSite, file.treatmentTeeth).length >
                                0
                                ? ` · Dental Chart: ${resolveBookingTeeth(
                                    file.treatmentSite,
                                    file.treatmentTeeth
                                  )
                                    .map((t) => `#${t}`)
                                    .join('، ')}`
                                : ''}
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
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingSpecialtyFileId === activeSpecialtyFile.id}
                              onClick={() =>
                                void handleDeleteSpecialtyFileConfirm(activeSpecialtyFile)
                              }
                              className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap"
                            >
                              {deletingSpecialtyFileId === activeSpecialtyFile.id
                                ? 'جاري الحذف...'
                                : 'تأكيد الحذف'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFileId(null)}
                              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFileId(activeSpecialtyFile.id)}
                            aria-label={`حذف ملف ${activeSpecialtyFile.specialty}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف الملف</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Baseline General Medical Alerts Reminder (Clean Single Line) */}
                  {(activePatient.generalProfile?.allergies ||
                    activePatient.generalProfile?.chronicDiseases ||
                    activePatient.generalProfile?.bloodType) && (
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-b border-slate-200/80 bg-slate-50/65 px-6 py-3 text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">ملخص البيانات العامة:</span>
                      {activePatient.generalProfile?.bloodType &&
                        activePatient.generalProfile.bloodType !== 'غير محدد' && (
                          <span>فصيلة الدم: {activePatient.generalProfile.bloodType}</span>
                        )}
                      {activePatient.generalProfile?.allergies && (
                        <span className="text-rose-700">
                          الحساسية: {activePatient.generalProfile.allergies}
                        </span>
                      )}
                      {activePatient.generalProfile?.chronicDiseases && (
                        <span>الأمراض المزمنة: {activePatient.generalProfile.chronicDiseases}</span>
                      )}
                    </div>
                  )}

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
                        <p className="text-[11px] font-semibold text-slate-500">الخطة العلاجية</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-900">
                          {activeSpecialtyFile.treatmentPlan || 'لم تُسجّل الخطة العلاجية بعد.'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          الروشتة والأدوية الموصوفة
                        </p>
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

                  {isDentalSpecialty(activeSpecialtyFile.specialty) && (() => {
                    const fileTeeth = resolveBookingTeeth(
                      activeSpecialtyFile.treatmentSite,
                      activeSpecialtyFile.treatmentTeeth
                    );
                    const fileColor =
                      activeSpecialtyFile.treatmentColor || DEFAULT_TREATMENT_COLOR;
                    return (
                      <div className="border-t border-slate-200/80 bg-slate-50/55 px-6 py-5">
                        <div className="flex flex-wrap items-center justify-between gap-5">
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-4">
                            <DentalSketchMini teeth={fileTeeth} color={fileColor} />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-display text-xs font-bold uppercase tracking-wide text-slate-900">
                                  Dental Chart — مخطط الأسنان التفاعلي
                                </h4>
                                {fileTeeth.length > 0 && (
                                  <span
                                    className="inline-block h-2.5 w-2.5 rounded-full border border-white shadow-xs"
                                    style={{ backgroundColor: fileColor }}
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <p className="text-xs leading-relaxed text-slate-700">
                                {activeSpecialtyFile.treatmentSite
                                  ? activeSpecialtyFile.treatmentSite
                                  : fileTeeth.length > 0
                                    ? `تم تحديد ${fileTeeth.length} سن على المخطط`
                                    : 'لم يتم تحديد أسنان أو مواضع علاج على مخطط الأسنان بعد.'}
                              </p>
                              {fileTeeth.length > 0 && (
                                <p className="font-mono text-[11px] font-semibold tabular-nums text-blue-800" dir="ltr">
                                  FDI: {fileTeeth.map((t) => `#${t}`).join('  ')}
                                </p>
                              )}
                              {specialtyChartError && (
                                <p className="text-[11px] font-medium text-rose-700">
                                  {specialtyChartError}
                                </p>
                              )}
                            </div>
                          </div>

                          {onSavePatientSpecialtyFile && (
                            <button
                              type="button"
                              onClick={() => {
                                setSpecialtyChartError('');
                                setSpecialtyViewChartOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                            >
                              <Scan className="h-3.5 w-3.5" />
                              <span>
                                {fileTeeth.length > 0
                                  ? 'تعديل Dental Chart'
                                  : 'تحديد على Dental Chart'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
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

                {/* Upcoming Visits (Shown separately in chronological mode) */}
                {!visitsGroupBySpecialty && filteredUpcomingVisits.length > 0 && (
                  <section className="clinical-surface overflow-hidden rounded-2xl">
                    <div className="border-b border-slate-200/80 px-5 py-3.5">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        الزيارات القادمة ({filteredUpcomingVisits.length})
                      </h3>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {filteredUpcomingVisits.map((visit) => (
                        <div
                          key={visit.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 sm:text-sm">
                              <span className="ml-2 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs tabular-nums text-blue-800">
                                {visit.date} · {visit.timeSlot}
                              </span>
                              {visit.procedure} ({resolveVisitSpecialtyLabel(visit)})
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
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-600"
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
                  <div className="border-b border-slate-200/80 px-6 py-4">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      الحساب المالي والعلاج
                      {visitSpecialtyFilter !== 'all' &&
                        visibleSpecialtyVisitGroups[0] &&
                        ` — ${visibleSpecialtyVisitGroups[0].specialty}`}
                    </h3>
                  </div>

                  {filteredFinancialBookings.length === 0 ? (
                    <div className="px-6 py-10 text-center text-xs text-slate-500">
                      لا توجد معاملات مالية مسجلة لهذا المريض في التصفية الحالية.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="border-b border-slate-200/80 bg-slate-50/70 font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3 whitespace-nowrap">التاريخ</th>
                            <th className="px-4 py-3 whitespace-nowrap">التخصص</th>
                            <th className="px-4 py-3 whitespace-nowrap">الإجراء</th>
                            <th className="px-4 py-3 whitespace-nowrap">التكلفة</th>
                            <th className="px-4 py-3 whitespace-nowrap">المدفوع</th>
                            <th className="px-4 py-3 whitespace-nowrap">المتبقي</th>
                            <th className="px-4 py-3 whitespace-nowrap">إجراء</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredFinancialBookings.map((item) => {
                            const cost = inferBookingCost(item);
                            const paid = Math.min(cost, inferBookingPaid(item, cost));
                            const remaining = item.status === 'ملغي' ? 0 : Math.max(0, cost - paid);
                            const isEditing = editingPaymentId === item.id;

                            return (
                              <tr key={item.id} className="transition-colors hover:bg-slate-50/70">
                                <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                  {item.date}
                                </td>
                                <td className="px-4 py-3 font-medium text-blue-800 whitespace-nowrap">
                                  {resolveVisitSpecialtyLabel(item)}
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
                                      className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                                    />
                                  ) : (
                                    formatEgp(item.status === 'ملغي' ? 0 : cost)
                                  )}
                                </td>
                                <td className="px-4 py-3 font-mono tabular-nums text-sky-700 whitespace-nowrap">
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      min={0}
                                      value={paymentInput}
                                      onChange={(e) => setPaymentInput(e.target.value)}
                                      aria-label="تعديل المبلغ المدفوع"
                                      className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs tabular-nums outline-none focus:border-blue-600"
                                    />
                                  ) : (
                                    formatEgp(item.status === 'ملغي' ? 0 : paid)
                                  )}
                                </td>
                                <td
                                  className={`px-4 py-3 font-mono font-bold tabular-nums whitespace-nowrap ${
                                    remaining > 0 ? 'text-rose-700' : 'text-sky-700'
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
                                        className="rounded-lg bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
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
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-600 hover:text-blue-800"
                                      >
                                        تعديل
                                      </button>
                                      {remaining > 0 && (
                                        <button
                                          type="button"
                                          disabled={savingPayment}
                                          onClick={() => settleFullBooking(item)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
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
                  )}
                </section>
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

            <form onSubmit={handleCreateNewPatient} className="max-h-[80vh] space-y-4 overflow-y-auto p-5">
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
                    type="number"
                    min={0}
                    max={120}
                    value={npAge}
                    onChange={(e) => setNpAge(e.target.value)}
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
              className="max-h-[80vh] space-y-4 overflow-y-auto p-5"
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
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl"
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
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-400">
                  <Scan className="h-10 w-10 text-blue-400" />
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
                          ? 'border-blue-400 ring-2 ring-blue-500/40'
                          : 'border-slate-700 opacity-65 hover:opacity-100'
                      }`}
                    >
                      {failedImageKeys[item.id] ? (
                        <div className="flex h-full w-full items-center justify-center bg-slate-900 text-blue-400">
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

      {/* Interactive Dental Chart Modal (Visit Level - Dental Specialty Only) */}
      {activeChartVisit && isDentalVisit(activeChartVisit) && (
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

      {/* Interactive Dental Chart Modal (Dental Specialty File Direct View) */}
      {specialtyViewChartOpen && activeSpecialtyFile && onSavePatientSpecialtyFile && (
        <DentalChartPickerModal
          isOpen={specialtyViewChartOpen}
          onClose={() => setSpecialtyViewChartOpen(false)}
          title={`Dental Chart — ملف ${activeSpecialtyFile.specialty} (${activeSpecialtyFile.patientName})`}
          initialSite={activeSpecialtyFile.treatmentSite}
          initialTeeth={activeSpecialtyFile.treatmentTeeth}
          initialColor={activeSpecialtyFile.treatmentColor}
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
          onSave={async (payload) => {
            setSfTreatmentSite(payload.treatmentSite);
            setSfTreatmentTeeth(payload.treatmentTeeth);
            setSfTreatmentColor(payload.treatmentColor);
            setSfModalChartOpen(false);
          }}
        />
      )}
    </div>
  );
}
