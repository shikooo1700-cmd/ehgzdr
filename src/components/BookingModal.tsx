import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  FileText,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  Stethoscope,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CHAIRS_LIST,
  DOCTORS_DIRECTORY,
  DOCTORS_LIST,
  MEDICAL_SPECIALTIES,
} from '../data/seedData.ts';
import { useCurrentDateIso } from '../utils/dateSync.ts';
import { normalizeInvitedClinicStaffRole } from '../utils/clinicPermissions.ts';
import type {
  BookedSlotEntry,
  ClinicDoctorMember,
  DoctorProfile,
  PatientBooking,
  VisitType,
} from '../types/dental.ts';
import {
  formatTimeArabic12h,
  getDayScheduleForDate,
  getSlotsForDate,
  getUpcomingWorkingDays,
  resolveEffectiveWorkingSchedule,
} from '../utils/workingSchedule.ts';
import { extractPhoneLast4 } from '../services/firestoreSync.ts';
import { saveRecentTrackingHint } from './BookingTrackerModal.tsx';

const TIME_SLOTS = [
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
];

function normalizeSearchArabic(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

interface PatientFileSummary {
  key: string;
  patientName: string;
  patientPhone: string;
  patientNationalId?: string;
  patientAge?: number;
  lastDoctorName: string;
  lastChairNumber: string;
  lastDate: string;
  lastProcedure: string;
  visitsCount: number;
}

function inferSpecialtyFromDoctor(
  docLabel: string,
  clinicDocs: ClinicDoctorMember[],
  registeredDocs: DoctorProfile[],
  fallback?: string
): string {
  const clean = docLabel.trim();
  if (!clean) return fallback?.trim() || '';
  const found =
    DOCTORS_DIRECTORY.find((d) => d.fullLabel === clean || d.name === clean) ||
    registeredDocs.find((d) => d.fullLabel === clean || d.name === clean);
  if (found?.specialty) return found.specialty;
  const member = clinicDocs.find((m) => {
    const label = m.specialty ? `${m.name} — ${m.specialty}` : m.name;
    return label === clean || m.name === clean;
  });
  if (member?.specialty) return member.specialty;
  if (clean.includes('—')) {
    const part = clean.split('—')[1]?.trim();
    if (part) return part;
  }
  return fallback?.trim() || '';
}

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingBookings: PatientBooking[];
  bookedSlots?: BookedSlotEntry[];
  prefillPatient?: {
    patientName: string;
    patientPhone: string;
    patientNationalId?: string;
    patientAge?: number;
    doctorName: string;
    specialty?: string;
  } | null;
  prefillDoctor?: {
    doctorName: string;
    date?: string;
    timeSlot?: string;
    chairNumber?: string;
    consultationFee?: number;
    source?: 'استقبال العيادة' | 'حجز إلكتروني';
    clinicProfile?: DoctorProfile;
  } | null;
  patientMode?: boolean;
  onSubmit: (payload: {
    targetOwnerId?: string;
    patientName: string;
    patientPhone: string;
    patientNationalId?: string;
    patientAge?: number;
    doctorName: string;
    specialty?: string;
    chairNumber: string;
    date: string;
    timeSlot: string;
    visitType?: VisitType;
    procedure: string;
    treatmentSite?: string;
    treatmentTeeth?: number[];
    treatmentColor?: string;
    treatmentCost?: number;
    paidAmount?: number;
    source: 'استقبال العيادة' | 'حجز إلكتروني';
    notes?: string;
    autoConfirmOnline?: boolean;
    clinicName?: string;
  }) => Promise<PatientBooking>;
  onTriggerWhatsAppReminder?: (booking: PatientBooking) => void;
  onOpenTracking?: (trackingCode: string, phoneLast4: string) => void;
  defaultDate?: string;
  defaultDoctorName?: string;
  defaultDoctorSpecialty?: string;
  clinicDoctors?: ClinicDoctorMember[];
  registeredDoctors?: DoctorProfile[];
}

export function BookingModal({
  isOpen,
  onClose,
  existingBookings,
  bookedSlots = [],
  prefillPatient,
  prefillDoctor,
  patientMode = false,
  onSubmit,
  onTriggerWhatsAppReminder,
  onOpenTracking,
  defaultDate,
  defaultDoctorName,
  defaultDoctorSpecialty,
  clinicDoctors = [],
  registeredDoctors = [],
}: BookingModalProps) {
  const { todayIso, tomorrowIso } = useCurrentDateIso();
  const effectiveDefaultDate = defaultDate || todayIso;
  const isPatientBooking = patientMode || Boolean(prefillDoctor);

  const doctorMembersOnly = useMemo(
    () => clinicDoctors.filter((m) => normalizeInvitedClinicStaffRole(m.staffRole) === 'doctor'),
    [clinicDoctors]
  );

  const nonDoctorNames = useMemo(() => {
    const set = new Set<string>();
    for (const m of clinicDoctors) {
      if (normalizeInvitedClinicStaffRole(m.staffRole) !== 'doctor') {
        if (m.name?.trim()) set.add(m.name.trim().toLowerCase());
        const fullLabel = m.specialty ? `${m.name} — ${m.specialty}` : m.name;
        if (fullLabel?.trim()) set.add(fullLabel.trim().toLowerCase());
      }
    }
    return set;
  }, [clinicDoctors]);

  const availableDoctors = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addDoc = (raw?: string) => {
      const clean = raw?.trim();
      if (!clean || seen.has(clean)) return;
      const lower = clean.toLowerCase();
      const baseName = clean.split('—')[0]?.trim().toLowerCase() || '';
      if (nonDoctorNames.has(lower) || (baseName && nonDoctorNames.has(baseName))) return;
      seen.add(clean);
      list.push(clean);
    };
    if (isPatientBooking) {
      addDoc(prefillDoctor?.doctorName);
      for (const regDoc of registeredDoctors) {
        if (regDoc.ownerId) addDoc(regDoc.fullLabel);
      }
      for (const regDoc of registeredDoctors) {
        addDoc(regDoc.fullLabel);
      }
      return list;
    }
    addDoc(defaultDoctorName);
    for (const member of doctorMembersOnly) {
      const label = member.specialty
        ? `${member.name} — ${member.specialty}`
        : member.name;
      addDoc(label);
    }
    for (const regDoc of registeredDoctors) {
      addDoc(regDoc.fullLabel);
    }
    for (const d of DOCTORS_LIST) addDoc(d);
    for (const b of existingBookings) addDoc(b.doctorName);
    return list;
  }, [
    isPatientBooking,
    prefillDoctor?.doctorName,
    defaultDoctorName,
    doctorMembersOnly,
    nonDoctorNames,
    registeredDoctors,
    existingBookings,
  ]);

  const [bookingChannel, setBookingChannel] = useState<'website' | 'clinic'>('website');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientNationalId, setPatientNationalId] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [doctorName, setDoctorName] = useState(
    () =>
      prefillDoctor?.doctorName ||
      prefillPatient?.doctorName ||
      defaultDoctorName ||
      (doctorMembersOnly[0]
        ? doctorMembersOnly[0].specialty
          ? `${doctorMembersOnly[0].name} — ${doctorMembersOnly[0].specialty}`
          : doctorMembersOnly[0].name
        : '') ||
      registeredDoctors[0]?.fullLabel ||
      DOCTORS_LIST[0] ||
      ''
  );
  const [specialty, setSpecialty] = useState(
    () => prefillPatient?.specialty || prefillDoctor?.clinicProfile?.specialty || defaultDoctorSpecialty || ''
  );
  const [chairNumber, setChairNumber] = useState(CHAIRS_LIST[0]);
  const [date, setDate] = useState(effectiveDefaultDate);
  const [timeSlot, setTimeSlot] = useState('16:00');
  const [visitType, setVisitType] = useState<VisitType>('كشف جديد');
  const [treatmentCost, setTreatmentCost] = useState('500');
  const [paidAmount, setPaidAmount] = useState('0');
  const [sendWhatsAppAuto, setSendWhatsAppAuto] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [linkedPatientKey, setLinkedPatientKey] = useState<string | null>(null);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(false);
  const [allowConflictOverride, setAllowConflictOverride] = useState(false);
  const [onlineReceipt, setOnlineReceipt] = useState<{
    booking: PatientBooking;
    clinicName: string;
    phoneLast4: string;
  } | null>(null);
  const [copiedTrackingCode, setCopiedTrackingCode] = useState(false);

  const [autoShiftedFromToday, setAutoShiftedFromToday] = useState(false);

  const patientFiles = useMemo<PatientFileSummary[]>(() => {
    if (isPatientBooking) return [];
    const sorted = [...existingBookings].sort((a, b) =>
      `${b.date} ${b.timeSlot}`.localeCompare(`${a.date} ${a.timeSlot}`)
    );
    const map = new Map<string, PatientFileSummary>();
    for (const b of sorted) {
      const phone = b.patientPhone.trim();
      const name = b.patientName.trim();
      const key = phone || name;
      if (!key) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          patientName: name || phone,
          patientPhone: phone,
          patientNationalId: b.patientNationalId?.trim() || undefined,
          patientAge: typeof b.patientAge === 'number' ? b.patientAge : undefined,
          lastDoctorName: b.doctorName,
          lastChairNumber: b.chairNumber,
          lastDate: b.date,
          lastProcedure: b.procedure,
          visitsCount: 1,
        });
      } else {
        existing.visitsCount += 1;
        if (!existing.patientNationalId && b.patientNationalId?.trim()) {
          existing.patientNationalId = b.patientNationalId.trim();
        }
        if (existing.patientAge === undefined && typeof b.patientAge === 'number') {
          existing.patientAge = b.patientAge;
        }
      }
    }
    return Array.from(map.values());
  }, [existingBookings, isPatientBooking]);

  const linkedPatientFile = useMemo(
    () => (linkedPatientKey ? patientFiles.find((p) => p.key === linkedPatientKey) ?? null : null),
    [linkedPatientKey, patientFiles]
  );

  const hasSearchInput =
    !isPatientBooking &&
    !prefillPatient &&
    !linkedPatientFile &&
    !dismissedSuggestions &&
    (normalizeSearchArabic(patientName).length >= 2 ||
      patientPhone.replace(/\D/g, '').length >= 2 ||
      patientPhone.trim().length >= 2);

  const matchedPatientFiles = useMemo<PatientFileSummary[]>(() => {
    if (!hasSearchInput) return [];
    const nameTokens = normalizeSearchArabic(patientName).split(' ').filter(Boolean);
    const rawPhoneDigits = patientPhone.replace(/\D/g, '');
    const rawPhoneText = patientPhone.trim().toLowerCase();

    return patientFiles
      .filter((p) => {
        const normName = normalizeSearchArabic(p.patientName);
        const normPhoneDigits = p.patientPhone.replace(/\D/g, '');
        const normPhoneText = p.patientPhone.toLowerCase();
        const normNationalId = (p.patientNationalId || '').toLowerCase();

        const matchesName =
          nameTokens.length > 0 && nameTokens.every((token) => normName.includes(token));
        const matchesPhone =
          (rawPhoneDigits.length >= 2 && normPhoneDigits.includes(rawPhoneDigits)) ||
          (rawPhoneText.length >= 2 &&
            (normPhoneText.includes(rawPhoneText) || normNationalId.includes(rawPhoneText)));

        if (nameTokens.length >= 1 && patientName.trim().length >= 2 && rawPhoneText.length >= 2) {
          return matchesName || matchesPhone;
        }
        if (patientName.trim().length >= 2) return matchesName;
        return matchesPhone;
      })
      .slice(0, 6);
  }, [hasSearchInput, patientFiles, patientName, patientPhone]);

  const selectedClinicInfo = useMemo(() => {
    const normDoc = doctorName.trim().toLowerCase();
    const matchDoctor = (d: DoctorProfile) => {
      const full = d.fullLabel.trim().toLowerCase();
      const name = d.name.trim().toLowerCase();
      return Boolean(normDoc) && (full === normDoc || name === normDoc);
    };
    const matched =
      (prefillDoctor?.clinicProfile?.ownerId &&
      prefillDoctor.clinicProfile.fullLabel.trim().toLowerCase() === normDoc
        ? prefillDoctor.clinicProfile
        : undefined) ||
      registeredDoctors.find((d) => Boolean(d.ownerId) && matchDoctor(d)) ||
      (prefillDoctor?.clinicProfile?.fullLabel.trim().toLowerCase() === normDoc
        ? prefillDoctor.clinicProfile
        : undefined) ||
      registeredDoctors.find(matchDoctor) ||
      DOCTORS_DIRECTORY.find(matchDoctor);

    const safeDoctorName = doctorName || '';
    const [fallbackName, fallbackSpec] = safeDoctorName.split('—').map((s) => s.trim());
    return {
      ownerId: matched?.ownerId,
      clinicName: matched?.clinicName || matched?.name || fallbackName || safeDoctorName,
      autoConfirmOnlineBookings: matched?.autoConfirmOnlineBookings !== false,
      name: matched?.name || fallbackName || safeDoctorName,
      title: matched?.title || (fallbackSpec ? `طبيب ${fallbackSpec}` : 'عيادة تخصصية'),
      specialty: matched?.specialty || fallbackSpec || 'طب عام وتخصصي',
      city: matched?.city || 'القاهرة',
      area: matched?.clinicAddress || matched?.area || 'العيادة الرئيسية',
      chairNumber: matched?.chairNumber || chairNumber || 'عيادة 1',
      phone: matched?.phone || '',
      workingDays: matched?.workingDays || 'السبت — الخميس',
      workingHours: matched?.workingHours || '10:00 ص — 08:00 م',
      workingSchedule: resolveEffectiveWorkingSchedule(
        matched?.workingSchedule,
        matched?.workingDays,
        matched?.workingHours
      ),
      consultationFee: matched?.consultationFee ?? (Number(treatmentCost) || 400),
    };
  }, [doctorName, prefillDoctor, registeredDoctors, chairNumber, treatmentCost]);

  const slotConflictsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        doctor: PatientBooking[];
        chair: PatientBooking[];
        all: PatientBooking[];
      }
    >();
    const seenBookingIds = new Set<string>();
    for (const b of existingBookings) {
      if (b.date !== date || b.status === 'ملغي') continue;
      const isDoctorConflict = b.doctorName === doctorName;
      const isChairConflict = Boolean(chairNumber) && b.chairNumber === chairNumber;
      if (!isDoctorConflict && !isChairConflict) continue;

      seenBookingIds.add(b.id);
      let entry = map.get(b.timeSlot);
      if (!entry) {
        entry = { doctor: [], chair: [], all: [] };
        map.set(b.timeSlot, entry);
      }
      if (isDoctorConflict) entry.doctor.push(b);
      if (isChairConflict) entry.chair.push(b);
      entry.all.push(b);
    }

    for (const s of bookedSlots) {
      if (s.date !== date || seenBookingIds.has(s.id)) continue;
      if (selectedClinicInfo.ownerId && s.ownerId !== selectedClinicInfo.ownerId) continue;
      const isDoctorConflict = s.doctorName === doctorName;
      const isChairConflict = Boolean(chairNumber) && s.chairNumber === chairNumber;
      if (!isDoctorConflict && !isChairConflict) continue;

      const placeholderBooking: PatientBooking = {
        id: s.id,
        patientName: 'موعد محجوز مسبقاً',
        patientPhone: '',
        doctorName: s.doctorName,
        chairNumber: s.chairNumber,
        date: s.date,
        timeSlot: s.timeSlot,
        procedure: 'محجوز',
        treatmentCost: 0,
        paidAmount: 0,
        status: 'مؤكد',
        source: 'حجز إلكتروني',
        createdAt: '',
      };

      let entry = map.get(s.timeSlot);
      if (!entry) {
        entry = { doctor: [], chair: [], all: [] };
        map.set(s.timeSlot, entry);
      }
      if (isDoctorConflict) entry.doctor.push(placeholderBooking);
      if (isChairConflict) entry.chair.push(placeholderBooking);
      entry.all.push(placeholderBooking);
    }
    return map;
  }, [existingBookings, bookedSlots, date, doctorName, chairNumber, selectedClinicInfo.ownerId]);

  const takenSlots = useMemo(() => new Set(slotConflictsMap.keys()), [slotConflictsMap]);

  const selectedConflicts = useMemo(
    () => slotConflictsMap.get(timeSlot) ?? { doctor: [], chair: [], all: [] },
    [slotConflictsMap, timeSlot]
  );

  const upcomingWorkingDays = useMemo(
    () =>
      getUpcomingWorkingDays(
        todayIso,
        tomorrowIso,
        selectedClinicInfo.workingSchedule,
        5,
        14
      ),
    [todayIso, tomorrowIso, selectedClinicInfo.workingSchedule]
  );

  const selectedDaySchedule = useMemo(
    () => getDayScheduleForDate(date, selectedClinicInfo.workingSchedule),
    [date, selectedClinicInfo.workingSchedule]
  );

  const dayWorkingSlots = useMemo(
    () => getSlotsForDate(date, selectedClinicInfo.workingSchedule),
    [date, selectedClinicInfo.workingSchedule]
  );

  const isSelectedDayClosed = dayWorkingSlots.length === 0;

  const displayedSlots = useMemo(() => {
    if (isPatientBooking) return dayWorkingSlots;
    return dayWorkingSlots.length > 0 ? dayWorkingSlots : TIME_SLOTS;
  }, [isPatientBooking, dayWorkingSlots]);

  const hasConflict = selectedConflicts.all.length > 0;
  const firstAvailableSlot = useMemo(
    () => displayedSlots.find((slot) => !takenSlots.has(slot)) ?? null,
    [displayedSlots, takenSlots]
  );

  const availableCount =
    isPatientBooking && isSelectedDayClosed
      ? 0
      : displayedSlots.filter((slot) => !takenSlots.has(slot)).length;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setBookingChannel('website');
    setCopiedPhone(false);
    setDismissedSuggestions(false);
    setAllowConflictOverride(false);
    setAutoShiftedFromToday(false);

    let initialDoctor = doctorName;
    let initialChair = chairNumber;
    let initialDate = effectiveDefaultDate;

    if (prefillPatient) {
      setPatientName(prefillPatient.patientName);
      setPatientPhone(prefillPatient.patientPhone);
      setPatientNationalId(prefillPatient.patientNationalId ?? '');
      setPatientAge(
        typeof prefillPatient.patientAge === 'number' ? String(prefillPatient.patientAge) : ''
      );
      setLinkedPatientKey(prefillPatient.patientPhone.trim() || prefillPatient.patientName.trim());
      if (prefillPatient.doctorName?.trim()) {
        setDoctorName(prefillPatient.doctorName);
        initialDoctor = prefillPatient.doctorName;
      }
      setSpecialty(
        prefillPatient.specialty?.trim() ||
          inferSpecialtyFromDoctor(
            prefillPatient.doctorName || initialDoctor,
            clinicDoctors,
            registeredDoctors,
            defaultDoctorSpecialty
          )
      );
      setDate(effectiveDefaultDate);
      setVisitType('متابعة');
      setTreatmentCost('800');
      setPaidAmount('0');
    } else if (prefillDoctor) {
      setPatientName('');
      setPatientPhone('');
      setPatientNationalId('');
      setPatientAge('');
      setLinkedPatientKey(null);
      setDoctorName(prefillDoctor.doctorName);
      initialDoctor = prefillDoctor.doctorName;
      setSpecialty(
        prefillDoctor.clinicProfile?.specialty?.trim() ||
          inferSpecialtyFromDoctor(
            prefillDoctor.doctorName,
            clinicDoctors,
            registeredDoctors,
            defaultDoctorSpecialty
          )
      );
      if (prefillDoctor.chairNumber && CHAIRS_LIST.includes(prefillDoctor.chairNumber)) {
        setChairNumber(prefillDoctor.chairNumber);
        initialChair = prefillDoctor.chairNumber;
      }
      initialDate = prefillDoctor.date || effectiveDefaultDate;
      setDate(initialDate);
      if (prefillDoctor.timeSlot) {
        setTimeSlot(prefillDoctor.timeSlot);
      }
      setVisitType('كشف جديد');
      setTreatmentCost(String(prefillDoctor.consultationFee ?? 500));
      setPaidAmount('0');
    } else {
      setPatientName('');
      setPatientPhone('');
      setPatientAge('');
      setLinkedPatientKey(null);
      const preferredRegistered = isPatientBooking
        ? registeredDoctors.find((d) => Boolean(d.ownerId)) || registeredDoctors[0]
        : undefined;
      const currentMatchesValidOnline =
        !isPatientBooking ||
        registeredDoctors.some(
          (d) =>
            Boolean(d.ownerId) &&
            (d.fullLabel.trim() === doctorName.trim() || d.name.trim() === doctorName.trim())
        );
      const fallbackDoc = isPatientBooking
        ? preferredRegistered?.fullLabel || availableDoctors[0] || ''
        : defaultDoctorName || availableDoctors[0] || '';
      if ((!doctorName || !currentMatchesValidOnline) && fallbackDoc) {
        setDoctorName(fallbackDoc);
        initialDoctor = fallbackDoc;
      }
      if (isPatientBooking && preferredRegistered && (!doctorName || !currentMatchesValidOnline)) {
        if (preferredRegistered.chairNumber && CHAIRS_LIST.includes(preferredRegistered.chairNumber)) {
          setChairNumber(preferredRegistered.chairNumber);
          initialChair = preferredRegistered.chairNumber;
        }
        setTreatmentCost(String(preferredRegistered.consultationFee ?? 350));
      } else {
        setTreatmentCost('500');
      }
      setSpecialty(
        inferSpecialtyFromDoctor(
          initialDoctor || fallbackDoc,
          clinicDoctors,
          registeredDoctors,
          defaultDoctorSpecialty
        )
      );
      setDate(effectiveDefaultDate);
      setPatientNationalId('');
      setVisitType('كشف جديد');
      setPaidAmount('0');
    }

    const matchedForInitial =
      (prefillDoctor?.clinicProfile?.fullLabel === initialDoctor
        ? prefillDoctor.clinicProfile
        : undefined) ||
      registeredDoctors.find((d) => d.fullLabel === initialDoctor || d.name === initialDoctor) ||
      DOCTORS_DIRECTORY.find((d) => d.fullLabel === initialDoctor || d.name === initialDoctor);
    const initialSchedule = resolveEffectiveWorkingSchedule(
      matchedForInitial?.workingSchedule,
      matchedForInitial?.workingDays,
      matchedForInitial?.workingHours
    );
    let initialSlots = getSlotsForDate(initialDate, initialSchedule);

    if (isPatientBooking && initialSlots.length === 0) {
      const nextDays = getUpcomingWorkingDays(todayIso, tomorrowIso, initialSchedule, 1, 14);
      if (nextDays[0]) {
        if (initialDate === todayIso && nextDays[0].iso !== todayIso) {
          setAutoShiftedFromToday(true);
        }
        initialDate = nextDays[0].iso;
        setDate(initialDate);
        initialSlots = nextDays[0].slots;
      }
    }

    const effectiveInitialSlots =
      initialSlots.length > 0 ? initialSlots : isPatientBooking ? [] : TIME_SLOTS;

    if (!prefillDoctor?.timeSlot || !effectiveInitialSlots.includes(prefillDoctor.timeSlot)) {
      const initialTaken = new Set(
        existingBookings
          .filter(
            (b) =>
              b.date === initialDate &&
              b.status !== 'ملغي' &&
              (b.doctorName === initialDoctor ||
                (Boolean(initialChair) && b.chairNumber === initialChair))
          )
          .map((b) => b.timeSlot)
      );
      if (effectiveInitialSlots.length === 0) {
        setTimeSlot('');
      } else if (
        effectiveInitialSlots.includes('16:00') &&
        !initialTaken.has('16:00')
      ) {
        setTimeSlot('16:00');
      } else {
        const firstOpen =
          effectiveInitialSlots.find((slot) => !initialTaken.has(slot)) ||
          effectiveInitialSlots[0];
        setTimeSlot(firstOpen);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, prefillPatient, prefillDoctor, effectiveDefaultDate]);

  useEffect(() => {
    setAllowConflictOverride(false);
  }, [doctorName, chairNumber, date, timeSlot]);

  useEffect(() => {
    if (!isOpen) return;
    if (displayedSlots.length === 0) {
      if (isPatientBooking && timeSlot !== '') {
        setTimeSlot('');
      }
      return;
    }
    if (!displayedSlots.includes(timeSlot)) {
      const firstOpen = displayedSlots.find((slot) => !takenSlots.has(slot)) || displayedSlots[0];
      setTimeSlot(firstOpen);
    }
  }, [isOpen, isPatientBooking, displayedSlots, takenSlots, timeSlot]);

  useEffect(() => {
    if (!isOpen || !isPatientBooking || prefillDoctor) return;
    if (registeredDoctors.length === 0) return;
    const currentHasOwner = registeredDoctors.some(
      (d) =>
        Boolean(d.ownerId) &&
        (d.fullLabel.trim().toLowerCase() === doctorName.trim().toLowerCase() ||
          d.name.trim().toLowerCase() === doctorName.trim().toLowerCase())
    );
    if (currentHasOwner) return;
    const firstValid = registeredDoctors.find((d) => Boolean(d.ownerId)) || registeredDoctors[0];
    if (!firstValid) return;
    setDoctorName(firstValid.fullLabel);
    setSpecialty(firstValid.specialty || '');
    if (firstValid.chairNumber && CHAIRS_LIST.includes(firstValid.chairNumber)) {
      setChairNumber(firstValid.chairNumber);
    }
    setTreatmentCost(String(firstValid.consultationFee ?? 350));
  }, [isOpen, isPatientBooking, prefillDoctor, registeredDoctors, doctorName]);

  function handleSelectPatientFile(patient: PatientFileSummary) {
    setPatientName(patient.patientName);
    setPatientPhone(patient.patientPhone);
    setPatientNationalId(patient.patientNationalId ?? '');
    setPatientAge(typeof patient.patientAge === 'number' ? String(patient.patientAge) : '');
    if (patient.lastDoctorName?.trim()) {
      setDoctorName(patient.lastDoctorName);
    }
    if (CHAIRS_LIST.includes(patient.lastChairNumber)) {
      setChairNumber(patient.lastChairNumber);
    }
    setVisitType('متابعة');
    if (treatmentCost === '500') {
      setTreatmentCost('200');
    }
    setLinkedPatientKey(patient.key);
    setDismissedSuggestions(false);
  }

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!patientName.trim() || !patientPhone.trim() || !doctorName.trim()) {
      setError('يرجى إدخال اسم المريض ورقم الهاتف والطبيب المعالج.');
      return;
    }
    if (isPatientBooking && !selectedClinicInfo.ownerId?.trim()) {
      setError('يرجى اختيار طبيب وعيادة مسجّلة ومفعّلة حتى يصل الحجز مباشرة إلى جدول العيادة.');
      return;
    }
    if (isPatientBooking && (isSelectedDayClosed || !dayWorkingSlots.includes(timeSlot))) {
      setError(
        isSelectedDayClosed
          ? 'اليوم المختار إجازة للعيادة، يرجى اختيار يوم عمل متاح من الجدول.'
          : 'الساعة المختارة خارج مواعيد عمل العيادة، يرجى اختيار ساعة متاحة.'
      );
      return;
    }
    if (hasConflict && (isPatientBooking || !allowConflictOverride)) {
      const hasDoc = selectedConflicts.doctor.length > 0;
      const hasChair = selectedConflicts.chair.length > 0;
      const conflictReason =
        hasDoc && hasChair
          ? 'هذا التوقيت محجوز مسبقاً لنفس الطبيب وعلى نفس كرسي العيادة'
          : hasDoc
            ? 'هذا التوقيت محجوز مسبقاً لنفس الطبيب المختار'
            : `كرسي العيادة (${chairNumber}) محجوز مسبقاً في هذا التوقيت`;
      setError(
        isPatientBooking
          ? `${conflictReason}، يرجى اختيار ساعة أخرى متاحة.`
          : `${conflictReason}. يرجى اختيار توقيت آخر متاح أو تفعيل خيار «تأكيد الحجز رغم التعارض».`
      );
      return;
    }

    setSubmitting(true);
    try {
      const resolvedSpecialty =
        specialty.trim() ||
        inferSpecialtyFromDoctor(
          doctorName,
          clinicDoctors,
          registeredDoctors,
          defaultDoctorSpecialty
        ) ||
        undefined;
      const submittedPhone = patientPhone.trim();
      const created = await onSubmit({
        targetOwnerId: isPatientBooking ? selectedClinicInfo.ownerId : undefined,
        patientName: patientName.trim(),
        patientPhone: submittedPhone,
        patientNationalId: patientNationalId.trim() || undefined,
        patientAge: patientAge ? Number(patientAge) : undefined,
        doctorName,
        specialty: resolvedSpecialty,
        chairNumber,
        date,
        timeSlot,
        visitType,
        procedure: visitType,
        treatmentCost: treatmentCost !== '' ? Number(treatmentCost) : undefined,
        paidAmount: isPatientBooking ? 0 : paidAmount !== '' ? Number(paidAmount) : 0,
        source: prefillDoctor?.source || (isPatientBooking ? 'حجز إلكتروني' : 'استقبال العيادة'),
        autoConfirmOnline: isPatientBooking ? selectedClinicInfo.autoConfirmOnlineBookings : undefined,
        clinicName: isPatientBooking ? selectedClinicInfo.clinicName : undefined,
      });
      setPatientName('');
      setPatientPhone('');
      setPatientNationalId('');
      setPatientAge('');
      setSpecialty(defaultDoctorSpecialty || '');
      setVisitType('كشف جديد');
      setTreatmentCost('500');
      setPaidAmount('0');

      if (isPatientBooking && created.trackingCode) {
        const last4 = extractPhoneLast4(submittedPhone);
        saveRecentTrackingHint({
          trackingCode: created.trackingCode,
          phoneLast4: last4,
          clinicName: selectedClinicInfo.clinicName,
          date: created.date,
          timeSlot: created.timeSlot,
        });
        setCopiedTrackingCode(false);
        setOnlineReceipt({
          booking: created,
          clinicName: selectedClinicInfo.clinicName,
          phoneLast4: last4,
        });
        return;
      }

      onClose();
      if (sendWhatsAppAuto && onTriggerWhatsAppReminder) {
        onTriggerWhatsAppReminder(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الحجز، يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseModal() {
    setOnlineReceipt(null);
    setCopiedTrackingCode(false);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseModal();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
        {/* Refined Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-l from-blue-50/75 via-white to-white px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
              {onlineReceipt ? <Check className="h-5 w-5" /> : <CalendarPlus className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="booking-modal-title" className="font-display text-base font-bold text-slate-900 sm:text-lg">
                {onlineReceipt
                  ? onlineReceipt.booking.status === 'في الانتظار'
                    ? 'تم استلام طلب حجزك'
                    : 'تم تأكيد حجزك بنجاح'
                  : 'حجز موعد جديد'}
              </h2>
              <p className="text-xs text-slate-500">
                {onlineReceipt
                  ? 'احتفظ برمز المتابعة لمعرفة حالة الحجز أو أي تعديل في الموعد'
                  : 'أدخل بيانات المريض واختر التوقيت المناسب للطبيب'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {onlineReceipt ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
            <div
              className={`rounded-2xl border p-4 text-center ${
                onlineReceipt.booking.status === 'في الانتظار'
                  ? 'border-amber-200 bg-amber-50/80'
                  : 'border-sky-200 bg-sky-50/70'
              }`}
            >
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  onlineReceipt.booking.status === 'في الانتظار'
                    ? 'border-amber-300 bg-white text-amber-900'
                    : 'border-blue-200 bg-white text-blue-900'
                }`}
              >
                {onlineReceipt.booking.status === 'في الانتظار'
                  ? 'بانتظار موافقة استقبال العيادة'
                  : 'حجز مؤكد في جدول العيادة'}
              </span>

              <p className="mt-3 text-[11px] font-semibold text-slate-600">
                رمز متابعة الحجز الخاص بك
              </p>
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                <span
                  dir="ltr"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-mono text-xl font-extrabold tracking-widest text-blue-900 shadow-xs select-all"
                >
                  {onlineReceipt.booking.trackingCode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const code = onlineReceipt.booking.trackingCode || '';
                    void navigator.clipboard?.writeText(code).then(() => {
                      setCopiedTrackingCode(true);
                      window.setTimeout(() => setCopiedTrackingCode(false), 2000);
                    });
                  }}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-blue-300 hover:text-blue-800"
                >
                  {copiedTrackingCode ? (
                    <>
                      <Check className="h-4 w-4 text-sky-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-slate-500" />
                      <span>نسخ</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
                يمكنك متابعة حالة الحجز لاحقاً من زر «متابعة حجزي» باستخدام هذا الرمز وآخر 4 أرقام من هاتفك ({onlineReceipt.phoneLast4}).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="block text-[10px] text-slate-500">العيادة والطبيب</span>
                <span className="mt-0.5 block font-bold text-slate-900">
                  {onlineReceipt.clinicName}
                </span>
                <span className="block text-[11px] text-slate-600">
                  {onlineReceipt.booking.doctorName.split('—')[0].trim()}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500">الموعد</span>
                <span className="mt-0.5 block font-mono font-bold tabular-nums text-slate-900">
                  {onlineReceipt.booking.date} · {onlineReceipt.booking.timeSlot}
                </span>
                <span className="block text-[11px] text-slate-600">
                  {onlineReceipt.booking.chairNumber}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/80 pt-4">
              {onOpenTracking && onlineReceipt.booking.trackingCode && (
                <button
                  type="button"
                  onClick={() => {
                    const code = onlineReceipt.booking.trackingCode!;
                    const last4 = onlineReceipt.phoneLast4;
                    handleCloseModal();
                    onOpenTracking(code, last4);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>متابعة الحجز الآن</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                تم
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {/* Clinic Info & Booking Channel Switch (Patient Mode) */}
          {isPatientBooking && (
            <div className="space-y-4">
              {/* Clinic Details Card */}
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/45 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-blue-200/60 pb-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
                      <Stethoscope className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-blue-800">بيانات العيادة والطبيب</p>
                      <h3 className="truncate font-display text-sm font-bold text-slate-900">
                        {selectedClinicInfo.name}
                      </h3>
                      <p className="truncate text-xs text-slate-600">{selectedClinicInfo.title}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums text-blue-800 whitespace-nowrap shrink-0">
                    الكشف: {selectedClinicInfo.consultationFee} ج.م
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs text-slate-700 sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span>
                      {selectedClinicInfo.area}، {selectedClinicInfo.city} ·{' '}
                      <span className="font-semibold text-slate-900">
                        {selectedClinicInfo.chairNumber}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span className="tabular-nums">
                      {selectedClinicInfo.workingDays} ({selectedClinicInfo.workingHours})
                    </span>
                  </div>
                  {selectedClinicInfo.phone && (
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                      <span>هاتف العيادة:</span>
                      <a
                        href={`tel:${selectedClinicInfo.phone}`}
                        dir="ltr"
                        className="font-mono font-bold tabular-nums text-blue-800 hover:underline"
                      >
                        {selectedClinicInfo.phone}
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Booking Method Selector: Website vs Direct Clinic */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  اختر طريقة الحجز المتاحة
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setBookingChannel('website')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-right transition-all duration-150 ${
                      bookingChannel === 'website'
                        ? 'border-blue-700 bg-blue-50/75 ring-1 ring-blue-700/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <Globe
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        bookingChannel === 'website' ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">الحجز من خلال الموقع</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        تأكيد فوري للموعد إلكترونياً حسب الساعات المتاحة
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingChannel('clinic')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-right transition-all duration-150 ${
                      bookingChannel === 'clinic'
                        ? 'border-blue-700 bg-blue-50/75 ring-1 ring-blue-700/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <Building2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        bookingChannel === 'clinic' ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">الحجز من خلال العيادة مباشرة</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        الاتصال بالاستقبال أو التوجه لمقر العيادة في مواعيد العمل
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {isPatientBooking && bookingChannel === 'clinic' ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
              <div className="space-y-1">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  الحجز المباشر عبر استقبال العيادة
                </h4>
                <p className="text-xs leading-relaxed text-slate-600">
                  يمكنك تأكيد موعدك مباشرة من خلال الاتصال برقم العيادة أو الحضور إلى العنوان الموضح
                  خلال ساعات العمل الرسمية:
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white text-xs">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-slate-500">الطبيب المعالج</span>
                  <span className="font-semibold text-slate-900">{selectedClinicInfo.name}</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-slate-500">عنوان العيادة</span>
                  <span className="font-semibold text-slate-900">
                    {selectedClinicInfo.area}، {selectedClinicInfo.city} ·{' '}
                    {selectedClinicInfo.chairNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-slate-500">مواعيد العمل</span>
                  <span className="font-mono font-medium tabular-nums text-slate-800">
                    {selectedClinicInfo.workingDays} · {selectedClinicInfo.workingHours}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-slate-500">قيمة الكشف</span>
                  <span className="font-mono font-bold tabular-nums text-blue-800">
                    {selectedClinicInfo.consultationFee} ج.م
                  </span>
                </div>
                {selectedClinicInfo.phone && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-slate-500">رقم هاتف الاستقبال</span>
                    <span dir="ltr" className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {selectedClinicInfo.phone}
                    </span>
                  </div>
                )}
              </div>

              {date && timeSlot && (
                <p className="text-xs text-blue-800">
                  الموعد المقترح عند التواصل مع العيادة:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {date} الساعة {timeSlot}
                  </span>
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {selectedClinicInfo.phone ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`tel:${selectedClinicInfo.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>اتصال مباشر بالعيادة</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedClinicInfo.phone).catch(() => undefined);
                        setCopiedPhone(true);
                        setTimeout(() => setCopiedPhone(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      {copiedPhone ? (
                        <Check className="h-3.5 w-3.5 text-sky-700" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      <span>{copiedPhone ? 'تم النسخ' : 'نسخ الرقم'}</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-slate-600">
                    التوجه مباشرة لمقر العيادة خلال مواعيد العمل أو الحجز عبر الموقع.
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingChannel('website')}
                    className="rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0"
                  >
                    الحجز عبر الموقع
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>

          {/* Visit Type Segmented Choice: كشف جديد | متابعة */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              نوع الزيارة
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-slate-100/75 p-1">
              <button
                type="button"
                onClick={() => {
                  setVisitType('كشف جديد');
                  if (treatmentCost === '0' || treatmentCost === '200') {
                    setTreatmentCost('500');
                  }
                }}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  visitType === 'كشف جديد'
                    ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>كشف جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setVisitType('متابعة');
                  if (treatmentCost === '500') {
                    setTreatmentCost('200');
                  }
                }}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  visitType === 'متابعة'
                    ? 'bg-white text-blue-800 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>متابعة</span>
              </button>
            </div>
          </div>

          {/* Essential Patient Info + Live Patient File Search */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  اسم المريض
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={patientName}
                  onChange={(e) => {
                    setPatientName(e.target.value);
                    if (linkedPatientKey) setLinkedPatientKey(null);
                    if (dismissedSuggestions) setDismissedSuggestions(false);
                  }}
                  placeholder="مثال: عبد الرحمن سامي"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  رقم الهاتف
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={patientPhone}
                  onChange={(e) => {
                    setPatientPhone(e.target.value);
                    if (linkedPatientKey) setLinkedPatientKey(null);
                    if (dismissedSuggestions) setDismissedSuggestions(false);
                  }}
                  placeholder="010XXXXXXXX"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-right font-mono text-sm tabular-nums text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            {/* Linked Existing Patient File Confirmation */}
            {!isPatientBooking && linkedPatientFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2 text-blue-900">
                  <UserCheck className="h-4 w-4 shrink-0 text-blue-700" />
                  <span>
                    ملف مريض مسجل:{' '}
                    <strong className="font-semibold">{linkedPatientFile.patientName}</strong> ·{' '}
                    <span className="font-mono tabular-nums">
                      {linkedPatientFile.visitsCount}{' '}
                      {linkedPatientFile.visitsCount === 1 ? 'زيارة' : 'زيارات'}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLinkedPatientKey(null);
                    setPatientName('');
                    setPatientPhone('');
                    setPatientNationalId('');
                    setPatientAge('');
                  }}
                  className="text-[11px] font-semibold text-blue-800 hover:underline whitespace-nowrap"
                >
                  تغيير المريض
                </button>
              </div>
            )}

            {/* Live Search Results from Existing Patient Files */}
            {hasSearchInput && matchedPatientFiles.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-blue-200/90 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 bg-blue-50/50 px-3.5 py-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900">
                    <Search className="h-3.5 w-3.5 text-blue-700" />
                    <span>
                      نتائج البحث في ملفات المرضى ({matchedPatientFiles.length})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissedSuggestions(true)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    إخفاء
                  </button>
                </div>
                <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
                  {matchedPatientFiles.map((patient) => (
                    <button
                      key={patient.key}
                      type="button"
                      onClick={() => handleSelectPatientFile(patient)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right transition-colors hover:bg-blue-50/50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                          <span className="truncate text-xs font-bold text-slate-900">
                            {patient.patientName}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-slate-600">
                            {patient.patientPhone}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate pr-5 text-[11px] text-slate-500">
                          آخر زيارة:{' '}
                          <span className="font-mono tabular-nums">{patient.lastDate}</span> ·{' '}
                          {patient.lastDoctorName.split('—')[0].trim()} ·{' '}
                          <span className="font-mono tabular-nums">
                            {patient.visitsCount}{' '}
                            {patient.visitsCount === 1 ? 'زيارة' : 'زيارات'}
                          </span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-blue-800 whitespace-nowrap">
                        اختيار الملف
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hasSearchInput &&
              matchedPatientFiles.length === 0 &&
              (normalizeSearchArabic(patientName).length >= 3 ||
                patientPhone.replace(/\D/g, '').length >= 4) && (
                <p className="px-1 text-[11px] text-slate-500">
                  لا يوجد ملف مسجل مطابق في العيادة — سيتم إنشاء ملف جديد عند تأكيد الحجز.
                </p>
              )}
          </div>

          {/* Doctor & Clinic Room Selection */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                الطبيب المعالج
              </label>
              {isPatientBooking && availableDoctors.length > 0 ? (
                <select
                  value={doctorName}
                  onChange={(e) => {
                    const nextDoc = e.target.value;
                    setDoctorName(nextDoc);
                    const inferredSpec = inferSpecialtyFromDoctor(
                      nextDoc,
                      doctorMembersOnly,
                      registeredDoctors,
                      defaultDoctorSpecialty
                    );
                    if (inferredSpec && !prefillPatient?.specialty) {
                      setSpecialty(inferredSpec);
                    }
                    const found =
                      registeredDoctors.find((d) => d.fullLabel === nextDoc || d.name === nextDoc) ||
                      DOCTORS_DIRECTORY.find((d) => d.fullLabel === nextDoc);
                    if (found) {
                      if (CHAIRS_LIST.includes(found.chairNumber)) {
                        setChairNumber(found.chairNumber);
                      }
                      setTreatmentCost(String(found.consultationFee));
                      return;
                    }
                    const clinicMember = doctorMembersOnly.find((m) => {
                      const label = m.specialty ? `${m.name} — ${m.specialty}` : m.name;
                      return label === nextDoc || m.name === nextDoc;
                    });
                    if (clinicMember?.chairNumber && CHAIRS_LIST.includes(clinicMember.chairNumber)) {
                      setChairNumber(clinicMember.chairNumber);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                >
                  {(doctorName && !availableDoctors.includes(doctorName)
                    ? [doctorName, ...availableDoctors]
                    : availableDoctors
                  ).map((doc) => (
                    <option key={doc} value={doc}>
                      {doc}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    list={availableDoctors.length > 0 ? 'booking-clinic-doctors-list' : undefined}
                    value={doctorName}
                    onChange={(e) => {
                      const nextDoc = e.target.value;
                      setDoctorName(nextDoc);
                      const inferredSpec = inferSpecialtyFromDoctor(
                        nextDoc,
                        doctorMembersOnly,
                        registeredDoctors,
                        defaultDoctorSpecialty
                      );
                      if (inferredSpec && !prefillPatient?.specialty) {
                        setSpecialty(inferredSpec);
                      }
                      const found =
                        registeredDoctors.find((d) => d.fullLabel === nextDoc || d.name === nextDoc) ||
                        DOCTORS_DIRECTORY.find((d) => d.fullLabel === nextDoc);
                      if (found) {
                        if (CHAIRS_LIST.includes(found.chairNumber)) {
                          setChairNumber(found.chairNumber);
                        }
                        setTreatmentCost(String(found.consultationFee));
                        return;
                      }
                      const clinicMember = doctorMembersOnly.find((m) => {
                        const label = m.specialty ? `${m.name} — ${m.specialty}` : m.name;
                        return label === nextDoc || m.name === nextDoc;
                      });
                      if (clinicMember?.chairNumber && CHAIRS_LIST.includes(clinicMember.chairNumber)) {
                        setChairNumber(clinicMember.chairNumber);
                      }
                    }}
                    placeholder="اكتب اسم الطبيب المعالج..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                  />
                  {availableDoctors.length > 0 && (
                    <datalist id="booking-clinic-doctors-list">
                      {availableDoctors.map((doc) => (
                        <option key={doc} value={doc} />
                      ))}
                    </datalist>
                  )}
                </>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                كرسي العيادة
              </label>
              <select
                value={chairNumber}
                onChange={(e) => setChairNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
              >
                {CHAIRS_LIST.map((chair) => (
                  <option key={chair} value={chair}>
                    {chair}
                  </option>
                ))}
              </select>
            </div>

            {!isPatientBooking && (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  التخصص الطبي للزيارة (لربط الزيارة بملف التخصص الخاص بالمريض)
                </label>
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
                >
                  <option value="">تحديد تلقائي حسب تخصص الطبيب</option>
                  {Array.from(
                    new Set([
                      ...(specialty ? [specialty] : []),
                      ...MEDICAL_SPECIALTIES,
                    ])
                  ).map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Date & Time Slots Surface */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-700" />
                <span className="text-xs font-semibold text-slate-800">اختر اليوم والساعة</span>
                <span className="font-mono text-[11px] font-medium tabular-nums text-blue-700">
                  ({availableCount} متاح)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {isPatientBooking ? (
                  upcomingWorkingDays.map((wd) => (
                    <button
                      key={wd.iso}
                      type="button"
                      onClick={() => {
                        setDate(wd.iso);
                        if (error) setError('');
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        date === wd.iso
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {wd.displayLabel}
                    </button>
                  ))
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setDate(todayIso)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        date === todayIso
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      اليوم
                    </button>
                    <button
                      type="button"
                      onClick={() => setDate(tomorrowIso)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        date === tomorrowIso
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      غداً
                    </button>
                  </>
                )}
                <input
                  type="date"
                  value={date}
                  min={isPatientBooking ? todayIso : undefined}
                  onChange={(e) => {
                    setDate(e.target.value);
                    if (error) setError('');
                  }}
                  aria-label="تاريخ الحجز"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs tabular-nums text-slate-800 outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {autoShiftedFromToday && isPatientBooking && date !== todayIso && (
              <p className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                ملاحظة: اليوم إجازة في جدول هذه العيادة، لذلك تم تحويل التاريخ تلقائياً إلى أقرب يوم عمل متاح (
                <span className="font-mono font-bold tabular-nums">{date}</span>).
              </p>
            )}

            {selectedDaySchedule?.enabled ? (
              <p className="text-[11px] font-medium text-slate-600">
                مواعيد عمل العيادة في هذا اليوم:{' '}
                <span className="font-mono font-semibold tabular-nums text-blue-800">
                  {formatTimeArabic12h(selectedDaySchedule.start)} —{' '}
                  {formatTimeArabic12h(selectedDaySchedule.end)}
                </span>
              </p>
            ) : (
              !isPatientBooking && (
                <p className="text-[11px] font-medium text-amber-800">
                  تنبيه: هذا اليوم محدد كإجازة في جدول العيادة الأسبوعي.
                </p>
              )
            )}

            {isPatientBooking && isSelectedDayClosed ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950">
                <p className="font-semibold">
                  العيادة في إجازة رسمية في هذا اليوم ولا تتوفر مواعيد للحجز.
                </p>
                {upcomingWorkingDays.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-amber-900">
                      يرجى اختيار أحد أيام العمل المتاحة القادمة:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {upcomingWorkingDays.map((wd) => (
                        <button
                          key={`closed-pick-${wd.iso}`}
                          type="button"
                          onClick={() => {
                            setDate(wd.iso);
                            if (error) setError('');
                          }}
                          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 whitespace-nowrap"
                        >
                          {wd.displayLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-900">
                    لا توجد أيام عمل متاحة حالياً ضمن جدول العيادة.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {displayedSlots.map((slot) => {
                  const slotConflict = slotConflictsMap.get(slot);
                  const isTaken = Boolean(slotConflict);
                  const isSelected = timeSlot === slot;
                  const conflictTooltip = slotConflict
                    ? slotConflict.doctor.length > 0 && slotConflict.chair.length > 0
                      ? 'تعارض: محجوز للطبيب وعلى نفس الكرسي'
                      : slotConflict.doctor.length > 0
                        ? 'تعارض: محجوز لنفس الطبيب'
                        : `تعارض: محجوز على ${chairNumber}`
                    : undefined;

                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={isPatientBooking && isTaken}
                      title={conflictTooltip}
                      onClick={() => {
                        setTimeSlot(slot);
                        if (error) setError('');
                      }}
                      className={`relative flex items-center justify-center gap-1 rounded-xl border px-2 py-2 font-mono text-xs tabular-nums transition-all whitespace-nowrap ${
                        isSelected && isTaken
                          ? 'border-amber-600 bg-amber-100 font-bold text-amber-950 shadow-xs ring-2 ring-amber-500/25'
                          : isTaken && isPatientBooking
                            ? 'cursor-not-allowed border-slate-200/70 bg-slate-100/80 text-slate-400 line-through'
                            : isTaken
                              ? 'border-amber-200 bg-amber-50/75 text-amber-800 hover:border-amber-400 hover:bg-amber-100/70'
                              : isSelected
                                ? 'border-blue-700 bg-blue-700 font-semibold text-white shadow-xs ring-2 ring-blue-700/15'
                                : 'border-slate-200/90 bg-white text-slate-700 hover:border-blue-500 hover:text-blue-800'
                      }`}
                    >
                      <span>{slot}</span>
                      {isTaken && !isPatientBooking && (
                        <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {!isPatientBooking && takenSlots.size > 0 && !hasConflict && (
              <p className="text-[11px] text-slate-500">
                الأوقات المميزة بعلامة التنبيه يوجد بها حجز مسبق لنفس الطبيب أو على نفس كرسي العيادة.
              </p>
            )}

            {/* Schedule Conflict Warning Box */}
            {hasConflict && (
              <div
                role="alert"
                className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-950"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-amber-950">
                      {selectedConflicts.doctor.length > 0 && selectedConflicts.chair.length > 0
                        ? `تحذير: يوجد تعارض في الموعد لنفس الطبيب وعلى كرسي العيادة (${chairNumber})`
                        : selectedConflicts.doctor.length > 0
                          ? `تحذير: يوجد حجز مسبق للطبيب (${(doctorName || '').split('—')[0].trim()}) في نفس التوقيت`
                          : `تحذير: كرسي العيادة (${chairNumber}) محجوز مسبقاً في هذا التوقيت`}
                    </p>

                    {isPatientBooking ? (
                      <p className="text-[11px] leading-relaxed text-amber-900">
                        هذا التوقيت غير متاح حالياً بسبب وجود حجز مسبق، يرجى اختيار ساعة أخرى.
                      </p>
                    ) : (
                      <div className="space-y-1.5 pt-0.5">
                        {selectedConflicts.all.map((conflictBooking) => {
                          const matchesDoc = conflictBooking.doctorName === doctorName;
                          const matchesChair =
                            Boolean(chairNumber) && conflictBooking.chairNumber === chairNumber;
                          const tag =
                            matchesDoc && matchesChair
                              ? 'تعارض الطبيب والكرسي'
                              : matchesDoc
                                ? 'تعارض الطبيب'
                                : 'تعارض كرسي العيادة';
                          return (
                            <div
                              key={conflictBooking.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/90 bg-white/85 px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900">
                                  {conflictBooking.patientName || 'مريض مسجل'}
                                </span>{' '}
                                <span className="text-slate-600">
                                  · {(conflictBooking.doctorName || '').split('—')[0].trim()} ·{' '}
                                  {conflictBooking.chairNumber}
                                </span>
                              </div>
                              <span className="font-semibold text-amber-800 whitespace-nowrap">
                                {tag} ({conflictBooking.status})
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/80 pt-2">
                  {!isPatientBooking ? (
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-amber-950">
                      <input
                        type="checkbox"
                        checked={allowConflictOverride}
                        onChange={(e) => {
                          setAllowConflictOverride(e.target.checked);
                          if (e.target.checked && error) setError('');
                        }}
                        className="h-3.5 w-3.5 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                      />
                      <span>تأكيد الحجز رغم وجود تعارض في التوقيت</span>
                    </label>
                  ) : (
                    <span />
                  )}

                  {firstAvailableSlot ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTimeSlot(firstAvailableSlot);
                        setAllowConflictOverride(false);
                        if (error) setError('');
                      }}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
                    >
                      اختيار أقرب توقيت متاح ({firstAvailableSlot})
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-rose-700">
                      لا توجد ساعات خالية في هذا اليوم للطبيب والكرسي المحددين.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sleek Single-Line WhatsApp Toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-sky-200/80 bg-sky-50/50 px-4 py-2.5 transition-colors hover:bg-sky-50">
            <span className="flex items-center gap-2 text-xs font-semibold text-sky-900">
              <MessageCircle className="h-4 w-4 shrink-0 text-sky-700" />
              <span>تجهيز تذكير واتساب للمريض بعد الحفظ</span>
            </span>
            <input
              type="checkbox"
              checked={sendWhatsAppAuto}
              onChange={(e) => setSendWhatsAppAuto(e.target.checked)}
              className="h-4 w-4 rounded border-sky-300 text-sky-700 focus:ring-sky-600"
            />
          </label>

          {isPatientBooking && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                selectedClinicInfo.autoConfirmOnlineBookings
                  ? 'border-blue-200/80 bg-blue-50/60 text-blue-900'
                  : 'border-amber-200/80 bg-amber-50/70 text-amber-950'
              }`}
            >
              {selectedClinicInfo.autoConfirmOnlineBookings
                ? 'هذه العيادة تعتمد التأكيد التلقائي: سيظهر لك رمز متابعة فوري ويُثبّت موعدك مباشرةً في جدول العيادة.'
                : 'هذه العيادة تعتمد المراجعة اليدوية: سيُرسل طلبك بحالة «في الانتظار» مع رمز متابعة لحين موافقة استقبال العيادة.'}
            </div>
          )}

          {/* Footer Summary & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
            <div className="text-xs text-slate-500">
              الموعد المحدد:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-800">
                {date} · {timeSlot || (isSelectedDayClosed ? 'إجازة' : 'غير محدد')}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submitting || (isPatientBooking && (isSelectedDayClosed || !timeSlot))}
                className="rounded-xl bg-blue-700 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
              >
                {submitting
                  ? 'جاري الحفظ...'
                  : isPatientBooking
                    ? selectedClinicInfo.autoConfirmOnlineBookings
                      ? 'تأكيد الحجز عبر الموقع'
                      : 'إرسال طلب الحجز للعيادة'
                    : 'تأكيد الحجز'}
              </button>
            </div>
          </div>
            </>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
