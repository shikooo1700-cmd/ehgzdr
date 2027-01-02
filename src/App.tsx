import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Download,
  FlaskConical,
  Globe,
  Headphones,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  UserCheck,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { MEDIA_ASSETS } from './assets/media.ts';
import {
  AccountSidePanel,
  type EmailRegisterOptions,
  type GoogleSignInOptions,
} from './components/AccountSidePanel.tsx';
import { AdminApprovals, type AdminViewMode } from './components/AdminApprovals.tsx';
import { BookingModal } from './components/BookingModal.tsx';
import { BookingTrackerModal } from './components/BookingTrackerModal.tsx';
import { BookingsManager } from './components/BookingsManager.tsx';
import { BottomClinicDock } from './components/BottomClinicDock.tsx';
import { BottomCompanyDock } from './components/BottomCompanyDock.tsx';
import { BottomVisitorDock } from './components/BottomVisitorDock.tsx';
import { ClinicDevelopmentHub } from './components/ClinicDevelopmentHub.tsx';
import { ClinicManagementIcon } from './components/ClinicManagementIcon.tsx';
import { ClinicStats } from './components/ClinicStats.tsx';
import { ContactAdminModal } from './components/ContactAdminModal.tsx';
import {
  DoctorProfileAndUpgradeModal,
  type ProfileOrUpgradeMode,
} from './components/DoctorProfileAndUpgradeModal.tsx';
import { DoctorSearchHome, type VisitorHomeAction } from './components/DoctorSearchHome.tsx';
import { GooglePlayGuideModal } from './components/GooglePlayGuideModal.tsx';
import {
  computeClinicAlerts,
  type ClinicAlertAction,
} from './components/ClinicAlertsSection.tsx';
import { LabsDirectory } from './components/LabsDirectory.tsx';
import { MaintenanceDirectory } from './components/MaintenanceDirectory.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import {
  PatientOverview,
  type SavePatientProfilePayload,
  type SavePatientSpecialtyFilePayload,
} from './components/PatientOverview.tsx';
import { PWAAutoInstallBanner, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { RequestsTracker, type RequestsTab } from './components/RequestsTracker.tsx';
import { ShareAppModal } from './components/ShareAppModal.tsx';
import { SuppliersDirectory } from './components/SuppliersDirectory.tsx';
import { WhatsAppReminderModal } from './components/WhatsAppReminderModal.tsx';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { resolveLocationFromAddress } from './data/egyptLocations.ts';
import { INITIAL_WORKSPACE_DATA } from './data/seedData.ts';
import { auth, googleProvider } from './firebase.ts';
import {
  CLINIC_STAFF_ROLE_LABELS,
  getClinicPermissions,
  normalizeClinicStaffApprovalStatus,
  normalizeInvitedClinicStaffRole,
} from './utils/clinicPermissions.ts';
import type {
  ClinicMembershipSummary,
  ClinicStaffApprovalStatus,
  InvitedClinicStaffRole,
} from './types/dental.ts';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  archiveAndDeleteFirestoreDoctor,
  archiveAndDeleteFirestorePatientSpecialtyFile,
  cleanupRejectedPublicDoctorsForAdmin,
  cleanupUnregisteredCompaniesForAdmin,
  createFirestoreBooking,
  createFirestoreClinicExpense,
  createFirestoreLabOrder,
  createFirestoreMaintenanceTicket,
  createFirestoreSupplyOrder,
  deleteFirestoreArchivedDoctorRecord,
  deleteFirestoreArchivedPatientFile,
  deleteFirestoreBooking,
  deleteFirestoreClinicDoctor,
  deleteFirestoreClinicExpense,
  deleteFirestoreCompaniesByOwner,
  deleteFirestoreCompanyDirectoryEntry,
  deleteFirestoreServiceReview,
  ensureFirestoreCompanyDirectoryEntry,
  ensureFirestorePublicDoctorEntry,
  ensureUserProfiles,
  fetchClinicExpenses,
  fetchPlatformAggregateCounts,
  fetchServiceReviews,
  loadMoreAdminBookings,
  loadMoreAdminRegistrations,
  loadMoreUserBookings,
  renameFirestoreSupplier,
  restoreFirestoreArchivedDoctor,
  type RejectedDoctorRef,
  seedUserFirestoreIfEmpty,
  subscribeAdminPlatformBookings,
  subscribeArchivedDoctors,
  subscribeArchivedPatientFiles,
  subscribeClinicDoctors,
  subscribeFirestoreRegistrations,
  subscribeMyAllClinicMemberships,
  subscribeMyClinicMembership,
  subscribePatientProfiles,
  subscribePatientSpecialtyFiles,
  restoreFirestoreArchivedPatientFile,
  subscribePublicBookedSlots,
  subscribePublicDoctors,
  subscribeUserWorkspace,
  switchActiveClinicMembership,
  syncClinicBookedSlotsFromBookings,
  syncClinicDoctorToPublicDirectory,
  unpublishFirestorePublicDoctor,
  unpublishFirestorePublicDoctorsByOwner,
  updateFirestoreBooking,
  updateFirestoreClinicDoctorApproval,
  updateFirestoreLabStatus,
  updateFirestoreMaintenanceStatus,
  updateFirestoreSupplyStatus,
  updateFirestoreUserApproval,
  updateFirestoreUserProfile,
  upsertFirestoreClinicDoctor,
  upsertFirestorePatientProfile,
  upsertFirestorePatientSpecialtyFile,
  upsertFirestoreServiceReview,
  upsertFirestoreSupplierCompany,
  type FirestoreCursor,
} from './services/firestoreSync.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import { initServerClockSync, useCurrentDateIso } from './utils/dateSync.ts';
import {
  initBookingSoundUnlock,
  isBookingSoundEnabled,
  playNewBookingSound,
  setBookingSoundEnabled,
} from './utils/bookingSound.ts';
import type { WeeklyWorkingSchedule } from './utils/workingSchedule.ts';
import type {
  ArchivedDoctorRecord,
  AuthUser,
  AvailableClinicOption,
  BookedSlotEntry,
  BookingStatus,
  ClinicDoctorMember,
  ClinicExpense,
  ClinicExpenseCategory,
  ClinicMemberCustomPermissions,
  ClinicType,
  DoctorProfile,
  LabOrder,
  LabOrderStatus,
  MaintenanceStatus,
  MaintenanceUrgency,
  NavSection,
  PatientBooking,
  PatientGeneralProfile,
  ArchivedPatientSpecialtyFile,
  PatientSpecialtyFile,
  PlatformAggregateCounts,
  ServiceEntityType,
  ServiceReview,
  SupplierCompany,
  SupplyOrderItem,
  SupplyOrderStatus,
  SupplyProduct,
  UserRole,
  VisitType,
  WorkspaceData,
  XrayImageItem,
} from './types/dental.ts';

const AUTH_TOKEN_KEY = 'sanad_auth_token';
const PENDING_PROFILE_KEY_PREFIX = 'sanad_pending_profile_';

function savePendingEmailProfile(email: string, options: GoogleSignInOptions) {
  try {
    localStorage.setItem(
      `${PENDING_PROFILE_KEY_PREFIX}${email.trim().toLowerCase()}`,
      JSON.stringify(options)
    );
  } catch {
    // ignore storage quota errors
  }
}

function consumePendingEmailProfile(email: string | null | undefined): GoogleSignInOptions | null {
  if (!email) return null;
  const key = `${PENDING_PROFILE_KEY_PREFIX}${email.trim().toLowerCase()}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    localStorage.removeItem(key);
    const parsed = JSON.parse(raw) as GoogleSignInOptions;
    return parsed && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

function formatFirebaseAuthError(err: unknown, fallback: string): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'التسجيل بالبريد الإلكتروني غير مفعّل في إعدادات مشروع Firebase؛ يُرجى التسجيل عبر حساب Google أو تفعيل Email/Password في وحدة تحكم Firebase.';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل بالفعل. يمكنك تسجيل الدخول مباشرة من تبويب تسجيل الدخول.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً؛ يُرجى اختيار كلمة مرور من 6 أحرف على الأقل.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'بيانات البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/too-many-requests':
      return 'تم تجاوز عدد المحاولات المسموح بها مؤقتاً. يُرجى المحاولة بعد قليل.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    case 'auth/popup-blocked':
      return 'قام المتصفح بحظر نافذة تسجيل الدخول المنبثقة. يُرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم إعادة المحاولة.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بخدمة المصادقة. تأكد من اتصال الإنترنت ثم أعد المحاولة.';
    case 'auth/unauthorized-domain': {
      const currentHost =
        typeof window !== 'undefined' && window.location?.hostname
          ? window.location.hostname
          : 'النطاق الحالي';
      return `النطاق (${currentHost}) غير مضاف ضمن النطاقات المصرح بها في إعدادات المصادقة (Firebase Authentication > Authorized domains). يُرجى إضافته من لوحة تحكم Firebase ثم إعادة المحاولة.`;
    }
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

const ROLE_LABELS: Record<UserRole, string> = {
  doctor: 'طبيب',
  supplier: 'شركة خامات',
  lab: 'معمل فني',
  maintenance: 'شركة صيانة',
  company: 'شركة صيانة / معمل',
  admin: 'أدمن المنصة',
};

const VISITOR_SECTIONS: NavSection[] = ['home'];
const SUPPLIER_SECTIONS: NavSection[] = ['suppliers', 'requests'];
const LAB_SECTIONS: NavSection[] = ['labs', 'requests'];
const MAINTENANCE_SECTIONS: NavSection[] = ['maintenance', 'requests'];
const ADMIN_SECTIONS: NavSection[] = ['approvals'];

function getAllowedSections(user: AuthUser | null): NavSection[] {
  if (!user) return VISITOR_SECTIONS;
  if (user.role === 'admin') return ADMIN_SECTIONS;
  if (user.role === 'doctor') return getClinicPermissions(user).allowedSections;
  if (user.role === 'supplier') return SUPPLIER_SECTIONS;
  if (user.role === 'lab') return LAB_SECTIONS;
  if (user.role === 'maintenance') return MAINTENANCE_SECTIONS;
  if (user.role === 'company') {
    return user.companyType === 'lab' ? LAB_SECTIONS : MAINTENANCE_SECTIONS;
  }
  return VISITOR_SECTIONS;
}

function getAuthHeaders(explicitToken?: string): Record<string, string> {
  const token = explicitToken ?? localStorage.getItem(AUTH_TOKEN_KEY) ?? '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'البحث عن طبيب', icon: Home },
  { id: 'approvals', label: 'موافقات التسجيل', icon: ShieldCheck },
  { id: 'bookings', label: 'المواعيد', icon: CalendarClock },
  { id: 'patients', label: 'المرضى', icon: UserRound },
  { id: 'stats', label: 'إحصائيات العيادة', icon: BarChart3 },
  { id: 'suppliers', label: 'توريد الخامات', icon: Package },
  { id: 'maintenance', label: 'صيانة الأجهزة', icon: Wrench },
  { id: 'labs', label: 'المعامل الفنية', icon: FlaskConical },
  { id: 'requests', label: 'الطلبات', icon: ClipboardList },
  { id: 'development', label: 'متابعة وتطوير', icon: TrendingUp },
];

const SECTION_TITLES: Record<NavSection, string> = {
  home: 'احجز — البحث عن طبيب',
  approvals: 'موافقات تسجيل الحسابات',
  bookings: 'المواعيد والحجوزات',
  patients: 'ملفات المرضى',
  stats: 'إحصائيات العيادة',
  suppliers: 'شركات توريد الخامات',
  maintenance: 'صيانة الأجهزة الطبية',
  labs: 'المعامل الفنية',
  requests: 'سجل الطلبات',
  development: 'متابعة وتطوير',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [supplierView, setSupplierView] = useState<'catalog' | 'inventory' | 'analytics'>('catalog');
  const [selectedPatientKey, setSelectedPatientKey] = useState<string | null>(null);
  const [requestsTab, setRequestsTab] = useState<RequestsTab>('supplies');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarHovered, setDesktopSidebarHovered] = useState(false);
  const [sidebarSwitcherFocused, setSidebarSwitcherFocused] = useState(false);
  const sidebarLeaveTimerRef = useRef<number | null>(null);
  const isDesktopSidebarVisible = desktopSidebarHovered || sidebarSwitcherFocused;
  const openDesktopSidebar = useCallback(() => {
    if (sidebarLeaveTimerRef.current !== null) {
      window.clearTimeout(sidebarLeaveTimerRef.current);
      sidebarLeaveTimerRef.current = null;
    }
    setDesktopSidebarHovered(true);
  }, []);
  const scheduleCloseDesktopSidebar = useCallback(() => {
    if (sidebarLeaveTimerRef.current !== null) {
      window.clearTimeout(sidebarLeaveTimerRef.current);
    }
    sidebarLeaveTimerRef.current = window.setTimeout(() => {
      setDesktopSidebarHovered(false);
      sidebarLeaveTimerRef.current = null;
    }, 140);
  }, []);
  useEffect(() => {
    return () => {
      if (sidebarLeaveTimerRef.current !== null) {
        window.clearTimeout(sidebarLeaveTimerRef.current);
      }
    };
  }, []);
  const [globalSearch, setGlobalSearch] = useState('');
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [trackerModal, setTrackerModal] = useState<{
    open: boolean;
    code: string;
    phoneLast4: string;
  }>({ open: false, code: '', phoneLast4: '' });
  const [bookingPrefill, setBookingPrefill] = useState<{
    patientName: string;
    patientPhone: string;
    patientNationalId?: string;
    patientAge?: number;
    doctorName: string;
    specialty?: string;
  } | null>(null);
  const [doctorBookingPrefill, setDoctorBookingPrefill] = useState<{
    doctorName: string;
    date?: string;
    timeSlot?: string;
    chairNumber?: string;
    consultationFee?: number;
    source?: 'استقبال العيادة' | 'حجز إلكتروني';
    clinicProfile?: DoctorProfile;
  } | null>(null);
  const [whatsAppTarget, setWhatsAppTarget] = useState<{
    booking: PatientBooking;
    isConfirmation: boolean;
  } | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [ownClinicApproved, setOwnClinicApproved] = useState(false);
  const [ownEntityName, setOwnEntityName] = useState<string | undefined>(undefined);
  const [clinicMemberships, setClinicMemberships] = useState<ClinicMembershipSummary[]>([]);
  const [switchingClinicOwnerId, setSwitchingClinicOwnerId] = useState<string | null>(null);
  const [authPanelOpen, setAuthPanelOpen] = useState(false);
  const [authInitialRole, setAuthInitialRole] = useState<UserRole>('doctor');
  const [authNotice, setAuthNotice] = useState('');
  const pendingGoogleOptionsRef = useRef<GoogleSignInOptions | null>(null);
  const skipUnverifiedNoticeRef = useRef(false);
  const [registrations, setRegistrations] = useState<AuthUser[]>([]);
  const [adminBookings, setAdminBookings] = useState<PatientBooking[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [registrationsError, setRegistrationsError] = useState('');
  const [adminUsersCursor, setAdminUsersCursor] = useState<FirestoreCursor>(null);
  const [hasMoreAdminUsers, setHasMoreAdminUsers] = useState(false);
  const [loadingMoreAdminUsers, setLoadingMoreAdminUsers] = useState(false);
  const [adminBookingsCursor, setAdminBookingsCursor] = useState<FirestoreCursor>(null);
  const [hasMoreAdminBookings, setHasMoreAdminBookings] = useState(false);
  const [loadingMoreAdminBookings, setLoadingMoreAdminBookings] = useState(false);
  const [platformCounts, setPlatformCounts] = useState<PlatformAggregateCounts | null>(null);
  const olderAdminUsersRef = useRef<AuthUser[]>([]);
  const olderAdminBookingsRef = useRef<PatientBooking[]>([]);

  const [adminViewMode, setAdminViewMode] = useState<AdminViewMode>('approvals');
  const [brandIconFailed, setBrandIconFailed] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [playGuideOpen, setPlayGuideOpen] = useState(false);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
  const [profileUpgradeModal, setProfileUpgradeModal] = useState<{
    open: boolean;
    mode: ProfileOrUpgradeMode;
  }>({ open: false, mode: 'profile' });
  const [visitorAction, setVisitorAction] = useState<VisitorHomeAction | null>(null);
  const [visitorHomeState, setVisitorHomeState] = useState({
    showingResults: false,
    doctorsCount: 0,
    specialtiesCount: 14,
  });

  const handleVisitorViewStateChange = useCallback(
    (next: { showingResults: boolean; doctorsCount: number; specialtiesCount: number }) => {
      setVisitorHomeState((prev) =>
        prev.showingResults === next.showingResults &&
        prev.doctorsCount === next.doctorsCount &&
        prev.specialtiesCount === next.specialtiesCount
          ? prev
          : next
      );
    },
    []
  );

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const { todayIso } = useCurrentDateIso();

  useEffect(() => initServerClockSync(), []);
  useEffect(() => {
    initBookingSoundUnlock();
  }, []);

  const [bookingSoundEnabled, setBookingSoundEnabledState] = useState<boolean>(() =>
    isBookingSoundEnabled()
  );
  const [incomingBookingAlert, setIncomingBookingAlert] = useState<PatientBooking | null>(null);
  const [highlightedBookingId, setHighlightedBookingId] = useState<string | null>(null);
  const seenBookingIdsRef = useRef<Set<string>>(new Set());
  const bookingsHydratedRef = useRef<boolean>(false);
  const highlightTimerRef = useRef<number | null>(null);

  const handleToggleBookingSound = useCallback(() => {
    setBookingSoundEnabledState((prev) => {
      const next = !prev;
      setBookingSoundEnabled(next);
      if (next) playNewBookingSound(true);
      return next;
    });
  }, []);

  const handleTestBookingSound = useCallback(() => {
    playNewBookingSound(true);
  }, []);

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [bookingsCursor, setBookingsCursor] = useState<FirestoreCursor>(null);
  const [hasMoreBookings, setHasMoreBookings] = useState(false);
  const [loadingMoreBookings, setLoadingMoreBookings] = useState(false);
  const olderUserBookingsRef = useRef<PatientBooking[]>([]);
  const [clinicExpenses, setClinicExpenses] = useState<ClinicExpense[]>([]);
  const [clinicExpensesLoading, setClinicExpensesLoading] = useState(false);
  const [clinicDoctors, setClinicDoctors] = useState<ClinicDoctorMember[]>([]);
  const [clinicDoctorsLoaded, setClinicDoctorsLoaded] = useState(false);
  const [publicDoctors, setPublicDoctors] = useState<DoctorProfile[]>([]);
  const [publicBookedSlots, setPublicBookedSlots] = useState<BookedSlotEntry[]>([]);
  const [archivedDoctors, setArchivedDoctors] = useState<ArchivedDoctorRecord[]>([]);
  const [extraRejectedDoctors, setExtraRejectedDoctors] = useState<RejectedDoctorRef[]>([]);
  const syncedAdminDoctorsRef = useRef<Set<string>>(new Set());
  const syncedClinicDoctorsRef = useRef<Set<string>>(new Set());
  const unpublishedOrphanDoctorsRef = useRef<Set<string>>(new Set());
  const syncedClinicSlotsRef = useRef<string>('');
  const [patientProfiles, setPatientProfiles] = useState<PatientGeneralProfile[]>([]);
  const [patientSpecialtyFiles, setPatientSpecialtyFiles] = useState<PatientSpecialtyFile[]>([]);
  const [archivedPatientFiles, setArchivedPatientFiles] = useState<ArchivedPatientSpecialtyFile[]>([]);
  const [serviceReviews, setServiceReviews] = useState<ServiceReview[]>([]);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => subscribePublicDoctors(setPublicDoctors), []);
  useEffect(() => subscribePublicBookedSlots(todayIso, setPublicBookedSlots), [todayIso]);

  useEffect(() => {
    seenBookingIdsRef.current.clear();
    bookingsHydratedRef.current = false;
    setIncomingBookingAlert(null);
    setHighlightedBookingId(null);
  }, [authUser?.id, authUser?.role]);

  useEffect(() => {
    if (authUser?.role !== 'doctor' || !workspace) return;
    const currentBookings = workspace.bookings;
    if (!bookingsHydratedRef.current) {
      for (const b of currentBookings) {
        seenBookingIdsRef.current.add(b.id);
      }
      bookingsHydratedRef.current = true;
      return;
    }

    const newlyArrivedOnline: PatientBooking[] = [];
    for (const b of currentBookings) {
      if (!seenBookingIdsRef.current.has(b.id)) {
        seenBookingIdsRef.current.add(b.id);
        if (b.source === 'حجز إلكتروني' && b.status !== 'ملغي') {
          newlyArrivedOnline.push(b);
        }
      }
    }

    if (newlyArrivedOnline.length > 0) {
      const newest = newlyArrivedOnline[0];
      setIncomingBookingAlert(newest);
      setHighlightedBookingId(newest.id);
      if (bookingSoundEnabled) {
        playNewBookingSound();
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedBookingId(null);
      }, 14_000);
    }
  }, [authUser?.role, workspace, bookingSoundEnabled]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const { rejectedDoctorIds, rejectedDoctorNames } = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    const addRef = (id: string, fullName?: string, specialty?: string) => {
      const cleanId = id.trim();
      if (!cleanId) return;
      ids.add(cleanId);
      ids.add(`doc_${cleanId}`);
      ids.add(`local_doc_${cleanId}`);
      const cleanName = fullName?.trim();
      if (cleanName) {
        const baseName = cleanName.includes('—') ? cleanName.split('—')[0].trim() : cleanName;
        names.add(cleanName);
        if (baseName) {
          names.add(baseName);
          if (specialty?.trim()) {
            names.add(`${baseName} — ${specialty.trim()}`);
          }
        }
      }
    };
    for (const r of extraRejectedDoctors) addRef(r.id, r.fullName, r.specialty);
    for (const a of archivedDoctors) addRef(a.originalUid || a.id, a.fullName, a.specialty);
    for (const u of registrations) {
      if (u.role === 'doctor' && u.approvalStatus === 'rejected') {
        addRef(u.id, u.fullName, u.specialty);
      }
    }
    return {
      rejectedDoctorIds: Array.from(ids),
      rejectedDoctorNames: Array.from(names),
    };
  }, [extraRejectedDoctors, archivedDoctors, registrations]);

  const allRegisteredDoctors = useMemo<DoctorProfile[]>(() => {
    const merged: DoctorProfile[] = [];
    const seenIds = new Set<string>();
    const seenLabels = new Set<string>();
    const rejectedIdSet = new Set(rejectedDoctorIds);

    const addDoctor = (docItem: DoctorProfile) => {
      const labelKey = docItem.fullLabel.trim().toLowerCase();
      if (!labelKey || seenIds.has(docItem.id) || seenLabels.has(labelKey)) return;
      if (
        rejectedIdSet.has(docItem.id) ||
        (docItem.ownerId && rejectedIdSet.has(docItem.ownerId))
      ) {
        return;
      }
      seenIds.add(docItem.id);
      seenLabels.add(labelKey);
      merged.push(docItem);
    };

    for (const d of publicDoctors) addDoctor(d);
    for (const d of workspace?.registeredDoctors ?? []) {
      if (d.id.startsWith('local_doc_')) continue;
      addDoctor(d);
    }

    if (authUser?.role === 'doctor') {
      for (const m of clinicDoctors) {
        if (
          normalizeInvitedClinicStaffRole(m.staffRole) !== 'doctor' ||
          normalizeClinicStaffApprovalStatus(m.approvalStatus) !== 'approved'
        ) {
          continue;
        }
        const cleanName = m.name.trim();
        const cleanSpec = m.specialty?.trim() || 'أسنان';
        const fullLabel = `${cleanName} — ${cleanSpec}`;
        const resolvedLoc = resolveLocationFromAddress(
          authUser.clinicAddress,
          m.clinicName
        );
        addDoctor({
          id: `cd_${m.id}`,
          ownerId: m.clinicOwnerId,
          fullLabel,
          name: cleanName,
          title: `طبيب ${cleanSpec}`,
          specialty: cleanSpec,
          clinicName: m.clinicName,
          city: resolvedLoc.city,
          area: resolvedLoc.area,
          clinicAddress: authUser.clinicAddress,
          chairNumber: m.chairNumber || 'عيادة 1',
          experienceYears: 5,
          consultationFee: authUser.consultationFee ?? 350,
          rating: 5,
          reviewCount: 0,
          workingDays: authUser.workingDays || 'السبت — الخميس',
          workingHours: authUser.workingHours || '10:00 ص — 08:00 م',
          workingSchedule: authUser.workingSchedule,
          autoConfirmOnlineBookings: authUser.autoConfirmOnlineBookings,
          languages: ['العربية', 'الإنجليزية'],
          qualifications: `${cleanSpec} · ${m.clinicName}`,
          bio: `رعاية طبية تشخيصية وعلاجية في تخصص ${cleanSpec} ضمن ${m.clinicName}.`,
          phone: authUser.phone || '',
        });
      }
    }

    return merged;
  }, [
    publicDoctors,
    workspace?.registeredDoctors,
    rejectedDoctorIds,
    authUser?.role,
    authUser?.clinicAddress,
    authUser?.consultationFee,
    authUser?.workingDays,
    authUser?.workingHours,
    authUser?.workingSchedule,
    authUser?.autoConfirmOnlineBookings,
    authUser?.phone,
    clinicDoctors,
  ]);

  const effectiveClinicOwnerId = useMemo(() => {
    if (!firebaseUser) return '';
    if (authUser?.role === 'doctor' && authUser.invitedClinicOwnerId) {
      return authUser.invitedClinicOwnerId;
    }
    return firebaseUser.uid;
  }, [firebaseUser, authUser?.role, authUser?.invitedClinicOwnerId]);

  const clinicPermissions = useMemo(() => getClinicPermissions(authUser), [authUser]);
  const allowedSections = useMemo(() => getAllowedSections(authUser), [authUser]);
  const isDoctorOrCompanySidebar = Boolean(
    authUser &&
      (authUser.role === 'doctor' ||
        authUser.role === 'supplier' ||
        authUser.role === 'lab' ||
        authUser.role === 'maintenance' ||
        authUser.role === 'company')
  );
  const visibleNavItems = useMemo(
    () =>
      isDoctorOrCompanySidebar
        ? []
        : NAV_ITEMS.filter((item) => allowedSections.includes(item.id)),
    [allowedSections, isDoctorOrCompanySidebar]
  );
  const pendingRegistrationsCount = useMemo(() => {
    return registrations.filter(
      (u) => (u.approvalStatus || 'approved') === 'pending'
    ).length;
  }, [registrations]);

  const availableClinics = useMemo<AvailableClinicOption[]>(() => {
    const byOwner = new Map<string, AvailableClinicOption>();
    const rejectedIdSet = new Set(rejectedDoctorIds);
    for (const d of publicDoctors) {
      const ownerId = d.ownerId?.trim();
      if (!ownerId || rejectedIdSet.has(ownerId) || rejectedIdSet.has(d.id)) continue;
      const isPrimaryClinicDoc = d.id === `doc_${ownerId}`;
      const existing = byOwner.get(ownerId);
      if (!existing || isPrimaryClinicDoc) {
        byOwner.set(ownerId, {
          ownerId,
          clinicName: (d.clinicName || d.name || 'عيادة طبية').trim(),
          doctorName: d.name,
          specialty: d.specialty,
          city: d.city,
          area: d.area,
        });
      }
    }
    return Array.from(byOwner.values()).sort((a, b) =>
      a.clinicName.localeCompare(b.clinicName, 'ar')
    );
  }, [publicDoctors, rejectedDoctorIds]);

  const pendingClinicStaffCount = useMemo(() => {
    if (authUser?.role !== 'doctor' || !clinicPermissions.canManageTeam) return 0;
    return clinicDoctors.filter(
      (m) => normalizeClinicStaffApprovalStatus(m.approvalStatus) === 'pending'
    ).length;
  }, [authUser?.role, clinicPermissions.canManageTeam, clinicDoctors]);

  const clinicalDoctorsOnly = useMemo(
    () =>
      clinicDoctors.filter(
        (m) =>
          normalizeInvitedClinicStaffRole(m.staffRole) === 'doctor' &&
          normalizeClinicStaffApprovalStatus(m.approvalStatus) === 'approved'
      ),
    [clinicDoctors]
  );

  const isCurrentUserPracticingDoctor =
    authUser?.role === 'doctor' &&
    (clinicPermissions.isManager || clinicPermissions.staffRole === 'doctor');

  const allClinicAlerts = useMemo(() => {
    if (!workspace || authUser?.role !== 'doctor') return [];
    return computeClinicAlerts(workspace, isOnline, todayIso);
  }, [workspace, authUser?.role, isOnline, todayIso]);

  const visibleClinicAlerts = useMemo(
    () => allClinicAlerts.filter((item) => !dismissedAlertIds.includes(item.id)),
    [allClinicAlerts, dismissedAlertIds]
  );

  const supplierPendingOrdersCount = useMemo(() => {
    if (!workspace || authUser?.role !== 'supplier') return 0;
    const ownSup = workspace.suppliers.find(
      (s) => s.ownerId === authUser.id || s.id === `sup_${authUser.id}`
    );
    return workspace.supplyOrders.filter(
      (o) =>
        o.status === 'جديد' &&
        (o.supplierOwnerId === authUser.id || (ownSup ? o.supplierId === ownSup.id : false))
    ).length;
  }, [workspace, authUser]);

  const supplierLowStockCount = useMemo(() => {
    if (!workspace || authUser?.role !== 'supplier') return 0;
    const ownSup = workspace.suppliers.find(
      (s) => s.ownerId === authUser.id || s.id === `sup_${authUser.id}`
    );
    if (!ownSup) return 0;
    return ownSup.catalog.filter((p) => {
      if (typeof p.stockQty === 'number') {
        const thr = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 5;
        return p.stockQty <= thr;
      }
      return !p.inStock;
    }).length;
  }, [workspace, authUser]);

  const labPendingOrdersCount = useMemo(() => {
    if (
      !workspace ||
      (authUser?.role !== 'lab' &&
        !(authUser?.role === 'company' && authUser.companyType === 'lab'))
    ) {
      return 0;
    }
    return workspace.labOrders.filter((l) => l.status === 'مرسل للمعمل').length;
  }, [workspace, authUser]);

  const maintenancePendingTicketsCount = useMemo(() => {
    if (
      !workspace ||
      (authUser?.role !== 'maintenance' &&
        !(authUser?.role === 'company' && authUser.companyType !== 'lab'))
    ) {
      return 0;
    }
    return workspace.maintenanceTickets.filter((t) => t.status === 'مفتوح').length;
  }, [workspace, authUser]);

  useEffect(() => {
    if (!allowedSections.includes(activeSection)) {
      setActiveSection(allowedSections[0] ?? 'home');
    }
  }, [allowedSections, activeSection]);

  const loadWorkspace = useCallback(async (explicitToken?: string) => {
    setError('');
    try {
      const res = await fetch('/api/workspace', {
        headers: getAuthHeaders(explicitToken),
      });
      if (!res.ok) throw new Error('تعذر تحميل بيانات المنصة.');
      const data = (await res.json()) as WorkspaceData;
      setWorkspace(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAdminRegistrations = useCallback(async (explicitToken?: string) => {
    setRegistrationsLoading(true);
    setRegistrationsError('');
    try {
      const res = await fetch('/api/admin/registrations', {
        headers: getAuthHeaders(explicitToken),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        registrations?: AuthUser[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحميل طلبات التسجيل.');
      }
      setRegistrations(Array.isArray(data.registrations) ? data.registrations : []);
    } catch (err) {
      setRegistrationsError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء تحميل طلبات التسجيل.'
      );
    } finally {
      setRegistrationsLoading(false);
    }
  }, []);

  const refreshPlatformCounts = useCallback(async () => {
    if (!firebaseUser || authUser?.role !== 'admin') return;
    try {
      const counts = await fetchPlatformAggregateCounts();
      setPlatformCounts(counts);
    } catch {
      // handled inside fetchPlatformAggregateCounts
    }
  }, [firebaseUser, authUser?.role]);

  useEffect(() => {
    if (authUser?.role !== 'admin') {
      olderAdminUsersRef.current = [];
      olderAdminBookingsRef.current = [];
      setRegistrations([]);
      setAdminBookings([]);
      setAdminUsersCursor(null);
      setHasMoreAdminUsers(false);
      setAdminBookingsCursor(null);
      setHasMoreAdminBookings(false);
      setPlatformCounts(null);
      setExtraRejectedDoctors([]);
      setArchivedDoctors([]);
      setRegistrationsError('');
      setRegistrationsLoading(false);
      return;
    }
    if (firebaseUser) {
      let cancelled = false;
      setRegistrationsLoading(true);
      setRegistrationsError('');
      olderAdminUsersRef.current = [];
      olderAdminBookingsRef.current = [];

      void cleanupUnregisteredCompaniesForAdmin()
        .then((cleaned) => {
          if (!cancelled && cleaned.deletedCount > 0) {
            const supSet = new Set(cleaned.suppliers);
            const labSet = new Set(cleaned.labs);
            const mntSet = new Set(cleaned.maintenanceCompanies);
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    suppliers: prev.suppliers.filter((s) => !supSet.has(s.id)),
                    labs: prev.labs.filter((l) => !labSet.has(l.id)),
                    maintenanceCompanies: prev.maintenanceCompanies.filter(
                      (m) => !mntSet.has(m.id)
                    ),
                  }
                : prev
            );
          }
        })
        .catch(() => undefined);
      void cleanupRejectedPublicDoctorsForAdmin()
        .then((rejectedList) => {
          if (!cancelled) {
            setExtraRejectedDoctors(rejectedList);
            if (rejectedList.length > 0) {
              const rejectedIdSet = new Set(rejectedList.map((r) => r.id));
              setPublicDoctors((prev) =>
                prev.filter(
                  (d) =>
                    !rejectedIdSet.has(d.id.replace(/^(doc_|local_doc_)/, '')) &&
                    !(d.ownerId && rejectedIdSet.has(d.ownerId))
                )
              );
            }
          }
        })
        .catch(() => undefined);
      void fetchPlatformAggregateCounts()
        .then((counts) => {
          if (!cancelled) setPlatformCounts(counts);
        })
        .catch(() => undefined);

      const unsubUsers = subscribeFirestoreRegistrations((users, meta) => {
        if (olderAdminUsersRef.current.length === 0) {
          setAdminUsersCursor(meta?.lastDoc ?? null);
          setHasMoreAdminUsers(Boolean(meta?.hasMore));
          setRegistrations(users);
        } else {
          const pageIds = new Set(users.map((u) => u.id));
          const merged = [
            ...users,
            ...olderAdminUsersRef.current.filter((u) => !pageIds.has(u.id)),
          ];
          setRegistrations(merged);
        }
        setRegistrationsLoading(false);
      });

      const unsubArchived = subscribeArchivedDoctors((items) => {
        if (!cancelled) {
          setArchivedDoctors(items);
        }
      });

      const unsubBookings = subscribeAdminPlatformBookings((fbBookings, meta) => {
        if (olderAdminBookingsRef.current.length === 0) {
          setAdminBookingsCursor(meta?.lastDoc ?? null);
          setHasMoreAdminBookings(Boolean(meta?.hasMore));
          setAdminBookings(fbBookings);
        } else {
          const pageIds = new Set(fbBookings.map((b) => b.id));
          const merged = [
            ...fbBookings,
            ...olderAdminBookingsRef.current.filter((b) => !pageIds.has(b.id)),
          ];
          setAdminBookings(merged);
        }
      });

      return () => {
        cancelled = true;
        unsubUsers();
        unsubArchived();
        unsubBookings();
      };
    }
    void loadAdminRegistrations();
  }, [authUser?.role, firebaseUser, loadAdminRegistrations]);

  const platformBookings = useMemo(() => {
    if (adminBookings.length === 0) {
      return workspace?.bookings ?? [];
    }
    const seenSeedKeys = new Set<string>();
    const deduped: PatientBooking[] = [];
    for (const b of adminBookings) {
      const seedMatch = b.id.match(/_(bk-(?:hist|week|prev|10\d)[^_]*)$/);
      if (seedMatch) {
        const seedKey = seedMatch[1];
        if (seenSeedKeys.has(seedKey)) continue;
        seenSeedKeys.add(seedKey);
      }
      deduped.push(b);
    }
    return deduped;
  }, [adminBookings, workspace?.bookings]);

  const refreshServiceReviews = useCallback(async () => {
    if (!firebaseUser) {
      setServiceReviews([]);
      return;
    }
    try {
      const reviews = await fetchServiceReviews();
      setServiceReviews(reviews);
    } catch {
      // handled inside fetchServiceReviews
    }
  }, [firebaseUser]);

  useEffect(() => {
    let cancelled = false;
    if (!firebaseUser) {
      setServiceReviews([]);
      return;
    }
    void fetchServiceReviews()
      .then((reviews) => {
        if (!cancelled) setServiceReviews(reviews);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (
      authUser &&
      allowedSections.length > 0 &&
      !allowedSections.includes(activeSection)
    ) {
      setActiveSection(allowedSections[0]);
    }
  }, [authUser, allowedSections, activeSection]);

  useEffect(() => {
    let cancelled = false;
    if (
      !firebaseUser ||
      authUser?.role !== 'doctor' ||
      !clinicPermissions.canViewFinancialStats ||
      !effectiveClinicOwnerId
    ) {
      setClinicExpenses([]);
      setClinicExpensesLoading(false);
      return;
    }
    setClinicExpensesLoading(true);
    void fetchClinicExpenses(effectiveClinicOwnerId)
      .then((items) => {
        if (!cancelled) setClinicExpenses(items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setClinicExpensesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    firebaseUser,
    authUser?.role,
    clinicPermissions.canViewFinancialStats,
    effectiveClinicOwnerId,
  ]);

  useEffect(() => {
    if (!firebaseUser || authUser?.role !== 'doctor' || !effectiveClinicOwnerId) {
      setClinicDoctors([]);
      setClinicDoctorsLoaded(false);
      syncedClinicDoctorsRef.current.clear();
      unpublishedOrphanDoctorsRef.current.clear();
      return;
    }
    setClinicDoctorsLoaded(false);
    unpublishedOrphanDoctorsRef.current.clear();
    return subscribeClinicDoctors(effectiveClinicOwnerId, (members) => {
      setClinicDoctors(members);
      setClinicDoctorsLoaded(true);
      if (!authUser.invitedClinicOwnerId) {
        const clinicDefaults = {
          clinicAddress: authUser.clinicAddress,
          clinicPhone: authUser.phone,
          consultationFee: authUser.consultationFee,
          workingDays: authUser.workingDays,
          workingHours: authUser.workingHours,
          workingSchedule: authUser.workingSchedule,
          autoConfirmOnlineBookings: authUser.autoConfirmOnlineBookings,
        };
        const scheduleSig = clinicDefaults.workingSchedule
          ? JSON.stringify(clinicDefaults.workingSchedule)
          : '';
        for (const member of members) {
          if (
            normalizeInvitedClinicStaffRole(member.staffRole) !== 'doctor' ||
            normalizeClinicStaffApprovalStatus(member.approvalStatus) !== 'approved'
          ) {
            continue;
          }
          const syncKey = `${member.id}:${member.name}:${member.specialty}:${member.clinicName}:${member.chairNumber || ''}:${clinicDefaults.clinicAddress || ''}:${clinicDefaults.clinicPhone || ''}:${clinicDefaults.consultationFee ?? ''}:${clinicDefaults.workingDays || ''}:${clinicDefaults.workingHours || ''}:${scheduleSig}:${clinicDefaults.autoConfirmOnlineBookings ?? ''}`;
          if (!syncedClinicDoctorsRef.current.has(syncKey)) {
            syncedClinicDoctorsRef.current.add(syncKey);
            void syncClinicDoctorToPublicDirectory(member, clinicDefaults).catch(() => undefined);
          }
        }
      }
    });
  }, [
    firebaseUser,
    authUser?.role,
    authUser?.invitedClinicOwnerId,
    authUser?.clinicAddress,
    authUser?.phone,
    authUser?.consultationFee,
    authUser?.workingDays,
    authUser?.workingHours,
    authUser?.workingSchedule,
    authUser?.autoConfirmOnlineBookings,
    effectiveClinicOwnerId,
  ]);

  // Self-heal any orphaned publicDoctors/cd_* entries left behind after deleting or suspending a clinic team doctor
  useEffect(() => {
    if (
      !firebaseUser ||
      authUser?.role !== 'doctor' ||
      Boolean(authUser?.invitedClinicOwnerId) ||
      !effectiveClinicOwnerId ||
      !clinicDoctorsLoaded
    ) {
      return;
    }
    const activeApprovedDoctorPublicIds = new Set(
      clinicDoctors
        .filter(
          (m) =>
            normalizeInvitedClinicStaffRole(m.staffRole) === 'doctor' &&
            normalizeClinicStaffApprovalStatus(m.approvalStatus) === 'approved'
        )
        .map((m) => `cd_${m.id}`)
    );
    const orphans = publicDoctors.filter(
      (d) =>
        d.ownerId === effectiveClinicOwnerId &&
        d.id.startsWith('cd_') &&
        !activeApprovedDoctorPublicIds.has(d.id) &&
        !unpublishedOrphanDoctorsRef.current.has(d.id)
    );
    if (orphans.length === 0) return;
    const orphanIdSet = new Set(orphans.map((o) => o.id));
    setPublicDoctors((prev) => prev.filter((d) => !orphanIdSet.has(d.id)));
    for (const orphan of orphans) {
      unpublishedOrphanDoctorsRef.current.add(orphan.id);
      void unpublishFirestorePublicDoctor(orphan.id).catch(() => undefined);
    }
  }, [
    firebaseUser,
    authUser?.role,
    authUser?.invitedClinicOwnerId,
    effectiveClinicOwnerId,
    clinicDoctorsLoaded,
    clinicDoctors,
    publicDoctors,
  ]);

  useEffect(() => {
    if (!firebaseUser || authUser?.role !== 'admin') {
      syncedAdminDoctorsRef.current.clear();
      return;
    }
    for (const u of registrations) {
      if (u.role !== 'doctor') continue;
      const status = u.approvalStatus || 'approved';
      const scheduleSig = u.workingSchedule ? JSON.stringify(u.workingSchedule) : '';
      const syncKey = `${u.id}:${status}:${u.fullName}:${u.entityName}:${u.specialty || ''}:${u.invitedClinicOwnerId || ''}:${u.clinicAddress || ''}:${u.phone || ''}:${u.consultationFee ?? ''}:${u.workingDays || ''}:${u.workingHours || ''}:${scheduleSig}:${u.autoConfirmOnlineBookings ?? ''}`;
      if (syncedAdminDoctorsRef.current.has(syncKey)) continue;
      syncedAdminDoctorsRef.current.add(syncKey);
      if (status === 'approved' && !u.invitedClinicOwnerId) {
        void ensureFirestorePublicDoctorEntry(u.id, {
          fullName: u.fullName,
          entityName: u.entityName,
          specialty: u.specialty,
          clinicAddress: u.clinicAddress,
          clinicPhone: u.phone,
          consultationFee: u.consultationFee,
          workingDays: u.workingDays,
          workingHours: u.workingHours,
          workingSchedule: u.workingSchedule,
          autoConfirmOnlineBookings: u.autoConfirmOnlineBookings,
          syncExisting: false,
        }).catch(() => undefined);
      } else if (status === 'rejected') {
        void unpublishFirestorePublicDoctorsByOwner(u.id).catch(() => undefined);
      }
    }
  }, [firebaseUser, authUser?.role, registrations]);

  useEffect(() => {
    if (!firebaseUser || authUser?.role !== 'doctor' || !effectiveClinicOwnerId || !workspace) {
      syncedClinicSlotsRef.current = '';
      return;
    }
    const upcomingSig = workspace.bookings
      .filter((b) => b.status !== 'ملغي' && b.date >= todayIso)
      .map((b) => `${b.id}:${b.date}:${b.timeSlot}`)
      .sort()
      .join('|');
    const syncKey = `${effectiveClinicOwnerId}::${todayIso}::${upcomingSig}`;
    if (!upcomingSig || syncedClinicSlotsRef.current === syncKey) return;
    syncedClinicSlotsRef.current = syncKey;
    void syncClinicBookedSlotsFromBookings(effectiveClinicOwnerId, workspace.bookings, todayIso);
  }, [firebaseUser, authUser?.role, effectiveClinicOwnerId, workspace, todayIso]);

  useEffect(() => {
    if (!firebaseUser || authUser?.role !== 'doctor' || !effectiveClinicOwnerId) {
      setPatientProfiles([]);
      setPatientSpecialtyFiles([]);
      return;
    }
    const unsubProfiles = subscribePatientProfiles(effectiveClinicOwnerId, setPatientProfiles);
    const unsubSpecialtyFiles = subscribePatientSpecialtyFiles(
      effectiveClinicOwnerId,
      setPatientSpecialtyFiles
    );
    return () => {
      unsubProfiles();
      unsubSpecialtyFiles();
    };
  }, [firebaseUser, authUser?.role, effectiveClinicOwnerId]);

  useEffect(() => {
    if (
      !firebaseUser ||
      authUser?.role !== 'doctor' ||
      !effectiveClinicOwnerId ||
      !clinicPermissions.canDeletePatientRecords
    ) {
      setArchivedPatientFiles([]);
      return;
    }
    return subscribeArchivedPatientFiles(effectiveClinicOwnerId, setArchivedPatientFiles);
  }, [
    firebaseUser,
    authUser?.role,
    effectiveClinicOwnerId,
    clinicPermissions.canDeletePatientRecords,
  ]);

  useEffect(() => {
    if (!firebaseUser || !authUser || authUser.role !== 'doctor') {
      return;
    }
    const email = firebaseUser.email || authUser.email || '';
    return subscribeMyAllClinicMemberships(firebaseUser.uid, email, (list) => {
      setClinicMemberships(list);
    });
  }, [firebaseUser, authUser?.id, authUser?.role, authUser?.email]);

  useEffect(() => {
    if (!firebaseUser || !authUser || authUser.role === 'admin') {
      return;
    }
    const workspaceOwnerUid =
      authUser.role === 'doctor'
        ? effectiveClinicOwnerId || authUser.id
        : authUser.id;
    olderUserBookingsRef.current = [];
    setBookingsCursor(null);
    setHasMoreBookings(false);
    const unsub = subscribeUserWorkspace(
      workspaceOwnerUid,
      {
        maintenanceCompanies: INITIAL_WORKSPACE_DATA.maintenanceCompanies,
        labs: INITIAL_WORKSPACE_DATA.labs,
      },
      (updater) =>
        setWorkspace((prev) => {
          const next = updater(prev);
          if (olderUserBookingsRef.current.length === 0) {
            return next;
          }
          const freshIds = new Set(next.bookings.map((b) => b.id));
          const mergedBookings = [
            ...next.bookings,
            ...olderUserBookingsRef.current.filter((b) => !freshIds.has(b.id)),
          ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          return { ...next, bookings: mergedBookings };
        }),
      (meta) => {
        if (olderUserBookingsRef.current.length === 0) {
          setBookingsCursor(meta.lastDoc);
          setHasMoreBookings(meta.hasMore);
        }
      },
      authUser.role
    );
    return () => {
      unsub();
    };
  }, [firebaseUser, authUser?.id, authUser?.role, effectiveClinicOwnerId]);

  useEffect(() => {
    if (
      !firebaseUser ||
      !authUser ||
      authUser.role !== 'doctor' ||
      !authUser.invitedClinicOwnerId
    ) {
      return;
    }
    const ownerId = authUser.invitedClinicOwnerId;
    const clinicName = authUser.invitedClinicName || authUser.entityName || 'العيادة';
    const roleLabel =
      CLINIC_STAFF_ROLE_LABELS[normalizeInvitedClinicStaffRole(authUser.clinicRole)];
    return subscribeMyClinicMembership(ownerId, firebaseUser.uid, (state) => {
      if (!state.exists || state.approvalStatus !== 'approved') {
        const noticeMsg = !state.exists
          ? `تم إنهاء صلاحية دخولك كـ «${roleLabel}» إلى «${clinicName}» من قِبل مدير العيادة.`
          : state.approvalStatus === 'pending'
            ? `عضوية «${roleLabel}» في «${clinicName}» قيد الانتظار وبحاجة لموافقة مدير العيادة لتفعيل الدخول.`
            : `تم إيقاف صلاحية دخولك كـ «${roleLabel}» إلى «${clinicName}» مؤقتاً من قِبل مدير العيادة.`;
        // Fall back gracefully if the same doctor belongs to another approved clinic or owns one
        const fallbackMembership = clinicMemberships.find(
          (m) => m.clinicOwnerId !== ownerId && m.approvalStatus === 'approved'
        );
        if (ownClinicApproved) {
          void switchActiveClinicMembership(firebaseUser.uid, { type: 'own' }).catch(
            () => undefined
          );
          setAuthUser((prev) =>
            prev
              ? {
                  ...prev,
                  invitedClinicOwnerId: undefined,
                  invitedClinicName: undefined,
                  clinicRole: 'manager',
                  entityName: ownEntityName || prev.entityName,
                }
              : prev
          );
          setAuthNotice(`${noticeMsg} تم نقلك تلقائياً إلى عيادتك الخاصة.`);
          setAuthPanelOpen(true);
        } else if (fallbackMembership) {
          void switchActiveClinicMembership(firebaseUser.uid, {
            type: 'invited',
            membership: fallbackMembership,
          }).catch(() => undefined);
          setAuthUser((prev) =>
            prev
              ? {
                  ...prev,
                  invitedClinicOwnerId: fallbackMembership.clinicOwnerId,
                  invitedClinicName: fallbackMembership.clinicName,
                  clinicRole: fallbackMembership.staffRole,
                  entityName: fallbackMembership.clinicName,
                }
              : prev
          );
          setAuthNotice(
            `${noticeMsg} تم نقلك تلقائياً إلى «${fallbackMembership.clinicName}».`
          );
          setAuthPanelOpen(true);
        } else {
          void signOut(auth).catch(() => undefined);
          setFirebaseUser(null);
          setAuthUser(null);
          setOwnClinicApproved(false);
          setOwnEntityName(undefined);
          setClinicMemberships([]);
          setAuthNotice(noticeMsg);
          setAuthPanelOpen(true);
        }
      } else {
        const prevPermsKey = JSON.stringify(authUser.clinicCustomPermissions || null);
        const nextPermsKey = JSON.stringify(state.customPermissions || null);
        if (authUser.clinicRole !== state.staffRole || prevPermsKey !== nextPermsKey) {
          setAuthUser((prev) =>
            prev
              ? {
                  ...prev,
                  clinicRole: state.staffRole,
                  clinicCustomPermissions: state.customPermissions,
                }
              : prev
          );
          const nextAllowed = getClinicPermissions({
            ...authUser,
            clinicRole: state.staffRole,
            clinicCustomPermissions: state.customPermissions,
          }).allowedSections;
          setActiveSection((prev) => (nextAllowed.includes(prev) ? prev : 'bookings'));
        }
      }
    });
  }, [
    firebaseUser,
    authUser?.role,
    authUser?.invitedClinicOwnerId,
    authUser?.invitedClinicName,
    authUser?.entityName,
    authUser?.clinicRole,
    authUser?.clinicCustomPermissions,
    clinicMemberships,
    ownClinicApproved,
    ownEntityName,
  ]);

  useEffect(() => {
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;

      if (user && user.emailVerified) {
        try {
          const pendingOptions =
            pendingGoogleOptionsRef.current ??
            consumePendingEmailProfile(user.email) ??
            ({ role: 'doctor' as UserRole } as GoogleSignInOptions);
          pendingGoogleOptionsRef.current = null;
          const approval = await ensureUserProfiles(user, pendingOptions);
          if (cancelled) return;

          const isInvitedClinicDoctor = Boolean(
            approval.role === 'doctor' &&
              approval.invitedClinicOwnerId &&
              normalizeClinicStaffApprovalStatus(approval.clinicStaffApprovalStatus) === 'approved'
          );
          if (
            approval.role === 'doctor' &&
            (approval.clinicStaffApprovalStatus === 'pending' ||
              approval.clinicStaffApprovalStatus === 'suspended')
          ) {
            const staffRoleLabel =
              CLINIC_STAFF_ROLE_LABELS[
                normalizeInvitedClinicStaffRole(approval.clinicRole)
              ];
            const staffClinicName = approval.invitedClinicName || 'العيادة';
            await signOut(auth).catch(() => undefined);
            if (cancelled) return;
            setFirebaseUser(null);
            setAuthUser(null);
            setAuthNotice(
              approval.clinicStaffApprovalStatus === 'pending'
                ? approval.joinRequestSent
                  ? `تم إرسال طلب انضمامك كـ «${staffRoleLabel}» مباشرة إلى «${staffClinicName}» بنجاح. لا يشترط موافقة الأدمن — سيُفعّل دخولك فور موافقة مدير العيادة على الطلب.`
                  : `طلب انضمامك كـ «${staffRoleLabel}» إلى «${staffClinicName}» مسجّل بالفعل وبانتظار موافقة مدير العيادة (لا يشترط موافقة الأدمن).`
                : `تم إيقاف صلاحية دخولك كـ «${staffRoleLabel}» إلى «${staffClinicName}» مؤقتاً من قِبل مدير العيادة. تواصل مع مدير العيادة لإعادة التفعيل.`
            );
            setAuthPanelOpen(true);
            await loadWorkspace();
            return;
          }
          if (approval.approvalStatus !== 'approved' && !isInvitedClinicDoctor) {
            await signOut(auth).catch(() => undefined);
            if (cancelled) return;
            setFirebaseUser(null);
            setAuthUser(null);
            setAuthNotice(
              approval.approvalStatus === 'rejected'
                ? `تم رفض طلب تسجيل هذا الحساب من قِبل الإدارة${
                    approval.rejectionReason ? `: ${approval.rejectionReason}` : '.'
                  }`
                : approval.isClinicStaffSignup
                  ? 'تم التحقق من بريدك الإلكتروني بنجاح. لا يشترط موافقة الأدمن لحسابات التمريض والريسبشن؛ يُرجى انتظار موافقة مدير العيادة لتفعيل الدخول.'
                  : 'تم استلام طلب تسجيل حسابك بنجاح، وهو الآن قيد المراجعة وبانتظار موافقة الأدمن لتفعيل حساب مدير العيادة أو الشركة أو المعمل.'
            );
            setAuthPanelOpen(true);
            await loadWorkspace();
            return;
          }

          setAuthNotice('');
          setFirebaseUser(user);
          const resolvedRole = approval.role;
          setOwnClinicApproved(Boolean(approval.ownClinicApproved));
          setOwnEntityName(approval.ownEntityName || approval.entityName);
          setClinicMemberships(approval.clinicMemberships || []);
          setAuthUser({
            id: user.uid,
            role: resolvedRole,
            clinicType: approval.clinicType,
            clinicRole: approval.clinicRole,
            clinicCustomPermissions: approval.clinicCustomPermissions,
            specialty: approval.specialty,
            targetSpecialty: approval.targetSpecialty,
            companyType: approval.companyType,
            invitedClinicOwnerId: approval.invitedClinicOwnerId,
            invitedClinicName: approval.invitedClinicName,
            fullName:
              approval.fullName ||
              user.displayName ||
              user.email ||
              (resolvedRole === 'admin' ? 'إدارة المنصة (الأدمن)' : 'طبيب العيادة'),
            entityName:
              (resolvedRole === 'doctor' && approval.invitedClinicOwnerId
                ? approval.invitedClinicName
                : approval.entityName) ||
              approval.entityName ||
              (resolvedRole === 'admin'
                ? 'إدارة منصة احجز'
                : `عيادة ${user.displayName || user.email?.split('@')[0] || 'الطبيب'}`),
            email: user.email || '',
            phone: approval.phone || user.phoneNumber || '',
            clinicAddress: approval.clinicAddress,
            consultationFee: approval.consultationFee,
            workingDays: approval.workingDays,
            workingHours: approval.workingHours,
            workingSchedule: approval.workingSchedule,
            autoConfirmOnlineBookings: approval.autoConfirmOnlineBookings,
            approvalStatus: 'approved',
            createdAt: new Date().toISOString(),
          });

          if (resolvedRole === 'admin') {
            await loadWorkspace();
            if (!cancelled) {
              setActiveSection((prev) => (prev === 'home' ? 'approvals' : prev));
              setLoading(false);
            }
          } else {
            const workspaceOwnerUid =
              resolvedRole === 'doctor' && approval.invitedClinicOwnerId
                ? approval.invitedClinicOwnerId
                : user.uid;
            if (workspaceOwnerUid === user.uid) {
              await seedUserFirestoreIfEmpty(user.uid, Boolean(approval.workspaceSeeded));
            }
            if (resolvedRole === 'doctor') {
              if (!approval.invitedClinicOwnerId && approval.ownClinicApproved) {
                void ensureFirestorePublicDoctorEntry(user.uid, {
                  fullName: approval.fullName,
                  entityName: approval.entityName,
                  specialty: approval.specialty,
                  clinicAddress: approval.clinicAddress,
                  clinicPhone: approval.phone || user.phoneNumber || '',
                  consultationFee: approval.consultationFee,
                  workingDays: approval.workingDays,
                  workingHours: approval.workingHours,
                  workingSchedule: approval.workingSchedule,
                  autoConfirmOnlineBookings: approval.autoConfirmOnlineBookings,
                  syncExisting: false,
                }).catch(() => undefined);
              }
            } else {
              void ensureFirestoreCompanyDirectoryEntry(user.uid, {
                role: resolvedRole,
                companyType: approval.companyType,
                entityName: approval.entityName,
                phone: approval.phone,
                targetSpecialty: approval.targetSpecialty,
                syncExisting: false,
              }).catch(() => undefined);
            }
            if (!cancelled) {
              if (resolvedRole === 'supplier') {
                setRequestsTab('supplies');
              } else if (
                resolvedRole === 'lab' ||
                (resolvedRole === 'company' && approval.companyType === 'lab')
              ) {
                setRequestsTab('labs');
              } else if (resolvedRole === 'maintenance' || resolvedRole === 'company') {
                setRequestsTab('maintenance');
              }
              setActiveSection((prev) =>
                prev === 'home'
                  ? resolvedRole === 'doctor'
                    ? 'bookings'
                    : resolvedRole === 'supplier'
                      ? 'suppliers'
                      : resolvedRole === 'lab' ||
                          (resolvedRole === 'company' && approval.companyType === 'lab')
                        ? 'labs'
                        : 'maintenance'
                  : prev
              );
              setLoading(false);
            }
          }
        } catch (err) {
          console.error(err);
          if (!cancelled) {
            await loadWorkspace();
          }
        }
      } else {
        if (user && !user.emailVerified) {
          await signOut(auth).catch(() => undefined);
          if (!skipUnverifiedNoticeRef.current && !cancelled) {
            setAuthNotice(
              'حسابك غير مفعّل بالبريد الإلكتروني بعد. يُرجى فتح رابط التفعيل المرسل إلى بريدك ثم إعادة تسجيل الدخول.'
            );
            setAuthPanelOpen(true);
          }
          skipUnverifiedNoticeRef.current = false;
        }
        localStorage.removeItem(AUTH_TOKEN_KEY);
        olderUserBookingsRef.current = [];
        setBookingsCursor(null);
        setHasMoreBookings(false);
        setClinicExpenses([]);
        setPatientProfiles([]);
        setPatientSpecialtyFiles([]);
        setFirebaseUser(null);
        setAuthUser(null);
        setOwnClinicApproved(false);
        setOwnEntityName(undefined);
        setClinicMemberships([]);
        if (!cancelled) {
          await loadWorkspace();
        }
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [loadWorkspace]);

  function openAuthSidePanel(role: UserRole) {
    setAuthInitialRole(role);
    setAuthPanelOpen(true);
    setMobileNavOpen(false);
  }

  async function handleGoogleSignIn(options: GoogleSignInOptions) {
    setAuthNotice('');
    pendingGoogleOptionsRef.current = options;
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthPanelOpen(false);
    } catch (err) {
      pendingGoogleOptionsRef.current = null;
      throw new Error(formatFirebaseAuthError(err, 'تعذر تسجيل الدخول عبر حساب Google.'));
    }
  }

  async function handleEmailSignIn(email: string, password: string) {
    setAuthNotice('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!cred.user.emailVerified) {
        skipUnverifiedNoticeRef.current = true;
        await sendEmailVerification(cred.user).catch(() => undefined);
        await signOut(auth).catch(() => undefined);
        setAuthNotice(
          'تم إرسال رابط تفعيل جديد إلى بريدك الإلكتروني. يُرجى تفعيل البريد أولاً ثم إعادة تسجيل الدخول.'
        );
        return;
      }
      setAuthPanelOpen(false);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err, 'تعذر تسجيل الدخول بالبريد الإلكتروني.'));
    }
  }

  async function handleEmailRegister(options: EmailRegisterOptions) {
    setAuthNotice('');
    skipUnverifiedNoticeRef.current = true;
    try {
      savePendingEmailProfile(options.email, {
        role: options.role,
        fullName: options.fullName,
        entityName: options.entityName,
        phone: options.phone,
        clinicType: options.clinicType,
        specialty: options.specialty,
        targetSpecialty: options.targetSpecialty,
        companyType: options.companyType,
        isClinicStaffSignup: options.isClinicStaffSignup,
        requestedStaffRole: options.requestedStaffRole,
        requestedClinicOwnerId: options.requestedClinicOwnerId,
        requestedClinicName: options.requestedClinicName,
      });
      const cred = await createUserWithEmailAndPassword(auth, options.email, options.password);
      await updateProfile(cred.user, { displayName: options.fullName }).catch(() => undefined);
      await sendEmailVerification(cred.user);
      await signOut(auth).catch(() => undefined);
      setAuthNotice(
        options.isClinicStaffSignup && options.requestedClinicName
          ? `تم إنشاء حسابك وإرسال رابط تفعيل إلى بريدك الإلكتروني. لا يشترط موافقة الأدمن — بعد تفعيل البريد وتسجيل الدخول سيتم إرسال طلب انضمامك مباشرة إلى «${options.requestedClinicName}» ليوافق عليه مدير العيادة.`
          : options.isClinicStaffSignup
            ? 'تم إنشاء حسابك وإرسال رابط تفعيل إلى بريدك الإلكتروني. لا يشترط موافقة الأدمن — بعد تفعيل البريد يمكنك الدخول فور موافقة مدير العيادة على بريدك الإلكتروني.'
            : 'تم إنشاء حسابك وإرسال رابط تفعيل إلى بريدك الإلكتروني. بعد الضغط على الرابط يمكنك تسجيل الدخول وسيُعرض طلبك على الأدمن للموافقة.'
      );
    } catch (err) {
      skipUnverifiedNoticeRef.current = false;
      throw new Error(formatFirebaseAuthError(err, 'تعذر إنشاء الحساب الجديد.'));
    }
  }

  async function handleReviewRegistration(
    userId: string,
    action: 'approve' | 'reject',
    rejectionReason?: string
  ) {
    if (firebaseUser && authUser?.role === 'admin') {
      await updateFirestoreUserApproval(userId, action, rejectionReason);
      const targetReg = registrations.find((u) => u.id === userId);
      if (action === 'approve') {
        setExtraRejectedDoctors((prev) => prev.filter((r) => r.id !== userId));
        if (targetReg?.role === 'doctor') {
          if (!targetReg.invitedClinicOwnerId) {
            void ensureFirestorePublicDoctorEntry(userId, {
              fullName: targetReg.fullName,
              entityName: targetReg.entityName,
              specialty: targetReg.specialty,
              clinicAddress: targetReg.clinicAddress,
              clinicPhone: targetReg.phone,
              consultationFee: targetReg.consultationFee,
              workingDays: targetReg.workingDays,
              workingHours: targetReg.workingHours,
              workingSchedule: targetReg.workingSchedule,
              syncExisting: true,
            }).catch(() => undefined);
          }
        } else if (targetReg && targetReg.role !== 'admin') {
          void ensureFirestoreCompanyDirectoryEntry(userId, {
            role: targetReg.role,
            companyType: targetReg.companyType,
            entityName: targetReg.entityName,
            phone: targetReg.phone,
            targetSpecialty: targetReg.targetSpecialty,
            syncExisting: true,
          }).catch(() => undefined);
        }
      } else {
        await unpublishFirestorePublicDoctorsByOwner(userId).catch(() => undefined);
        const removedCompanies = await deleteFirestoreCompaniesByOwner(userId).catch(() => null);
        if (
          removedCompanies &&
          (removedCompanies.suppliers.length > 0 ||
            removedCompanies.labs.length > 0 ||
            removedCompanies.maintenanceCompanies.length > 0)
        ) {
          const supSet = new Set(removedCompanies.suppliers);
          const labSet = new Set(removedCompanies.labs);
          const mntSet = new Set(removedCompanies.maintenanceCompanies);
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  suppliers: prev.suppliers.filter((s) => !supSet.has(s.id)),
                  labs: prev.labs.filter((l) => !labSet.has(l.id)),
                  maintenanceCompanies: prev.maintenanceCompanies.filter((m) => !mntSet.has(m.id)),
                }
              : prev
          );
        }
        setPublicDoctors((prev) =>
          prev.filter(
            (d) =>
              d.id !== `doc_${userId}` &&
              d.id !== `local_doc_${userId}` &&
              d.ownerId !== userId
          )
        );
        if (targetReg?.role === 'doctor') {
          setExtraRejectedDoctors((prev) => {
            if (prev.some((r) => r.id === userId)) return prev;
            return [
              ...prev,
              { id: userId, fullName: targetReg.fullName, specialty: targetReg.specialty },
            ];
          });
        }
      }
      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      if (olderAdminUsersRef.current.length > 0) {
        olderAdminUsersRef.current = olderAdminUsersRef.current.map((u) =>
          u.id === userId
            ? {
                ...u,
                approvalStatus: nextStatus,
                rejectionReason: action === 'reject' ? rejectionReason : undefined,
              }
            : u
        );
        setRegistrations((prev) =>
          prev.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  approvalStatus: nextStatus,
                  rejectionReason: action === 'reject' ? rejectionReason : undefined,
                }
              : u
          )
        );
      }
      void refreshPlatformCounts();
      return;
    }
    const res = await fetch(`/api/admin/registrations/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ action, rejectionReason }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      user?: AuthUser;
    };
    if (!res.ok || !data.user) {
      throw new Error(data.error || 'تعذر تحديث حالة الحساب.');
    }
    setRegistrations((prev) => prev.map((u) => (u.id === userId ? data.user! : u)));
    if (action === 'reject' && data.user.role === 'doctor') {
      setExtraRejectedDoctors((prev) => {
        if (prev.some((r) => r.id === userId)) return prev;
        return [
          ...prev,
          { id: userId, fullName: data.user!.fullName, specialty: data.user!.specialty },
        ];
      });
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              registeredDoctors: (prev.registeredDoctors ?? []).filter(
                (d) =>
                  d.id !== `local_doc_${userId}` &&
                  d.id !== `doc_${userId}` &&
                  d.ownerId !== userId
              ),
            }
          : prev
      );
    } else if (action === 'approve') {
      setExtraRejectedDoctors((prev) => prev.filter((r) => r.id !== userId));
      void loadWorkspace();
    }
  }

  async function handleArchiveDoctor(doctor: AuthUser, reason?: string) {
    if (!firebaseUser || authUser?.role !== 'admin') {
      throw new Error('عملية الحذف والأرشفة متاحة للإدارة المسجّلة سحابياً فقط.');
    }
    const archivedRecord = await archiveAndDeleteFirestoreDoctor(doctor, reason);
    setArchivedDoctors((prev) => [
      archivedRecord,
      ...prev.filter((item) => item.id !== archivedRecord.id),
    ]);
    olderAdminUsersRef.current = olderAdminUsersRef.current.filter((u) => u.id !== doctor.id);
    setRegistrations((prev) => prev.filter((u) => u.id !== doctor.id));
    setPublicDoctors((prev) =>
      prev.filter(
        (d) =>
          d.id !== `doc_${doctor.id}` &&
          d.id !== `local_doc_${doctor.id}` &&
          d.ownerId !== doctor.id
      )
    );
    setExtraRejectedDoctors((prev) => prev.filter((r) => r.id !== doctor.id));
    void refreshPlatformCounts();
  }

  async function handleRestoreArchivedDoctor(record: ArchivedDoctorRecord) {
    if (!firebaseUser || authUser?.role !== 'admin') return;
    await restoreFirestoreArchivedDoctor(record);
    setArchivedDoctors((prev) => prev.filter((item) => item.id !== record.id));
    setExtraRejectedDoctors((prev) => prev.filter((r) => r.id !== record.originalUid));
    void refreshPlatformCounts();
  }

  async function handleDeleteArchivedDoctor(recordId: string) {
    if (!firebaseUser || authUser?.role !== 'admin') return;
    await deleteFirestoreArchivedDoctorRecord(recordId);
    setArchivedDoctors((prev) => prev.filter((item) => item.id !== recordId));
  }

  async function handleLoadMoreAdminUsers() {
    if (!firebaseUser || !adminUsersCursor || loadingMoreAdminUsers) return;
    setLoadingMoreAdminUsers(true);
    try {
      const { users: nextUsers, meta } = await loadMoreAdminRegistrations(adminUsersCursor);
      const existingIds = new Set(olderAdminUsersRef.current.map((u) => u.id));
      const newOlder = nextUsers.filter((u) => !existingIds.has(u.id));
      olderAdminUsersRef.current = [...olderAdminUsersRef.current, ...newOlder];
      setRegistrations((prev) => {
        const seen = new Set(prev.map((u) => u.id));
        return [...prev, ...nextUsers.filter((u) => !seen.has(u.id))];
      });
      setAdminUsersCursor(meta.lastDoc);
      setHasMoreAdminUsers(meta.hasMore);
    } finally {
      setLoadingMoreAdminUsers(false);
    }
  }

  async function handleLoadMoreAdminBookings() {
    if (!firebaseUser || !adminBookingsCursor || loadingMoreAdminBookings) return;
    setLoadingMoreAdminBookings(true);
    try {
      const { bookings: nextBookings, meta } = await loadMoreAdminBookings(adminBookingsCursor);
      const existingIds = new Set(olderAdminBookingsRef.current.map((b) => b.id));
      const newOlder = nextBookings.filter((b) => !existingIds.has(b.id));
      olderAdminBookingsRef.current = [...olderAdminBookingsRef.current, ...newOlder];
      setAdminBookings((prev) => {
        const seen = new Set(prev.map((b) => b.id));
        return [...prev, ...nextBookings.filter((b) => !seen.has(b.id))];
      });
      setAdminBookingsCursor(meta.lastDoc);
      setHasMoreAdminBookings(meta.hasMore);
    } finally {
      setLoadingMoreAdminBookings(false);
    }
  }

  async function handleLoadMoreUserBookings() {
    if (!firebaseUser || !bookingsCursor || loadingMoreBookings) return;
    setLoadingMoreBookings(true);
    try {
      const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
      const { bookings: nextBookings, meta } = await loadMoreUserBookings(
        targetUid,
        bookingsCursor
      );
      const existingOlderIds = new Set(olderUserBookingsRef.current.map((b) => b.id));
      const newOlder = nextBookings.filter((b) => !existingOlderIds.has(b.id));
      olderUserBookingsRef.current = [...olderUserBookingsRef.current, ...newOlder];
      setWorkspace((prev) => {
        if (!prev) return prev;
        const seen = new Set(prev.bookings.map((b) => b.id));
        const combined = [...prev.bookings, ...nextBookings.filter((b) => !seen.has(b.id))].sort(
          (a, b) => b.createdAt.localeCompare(a.createdAt)
        );
        return { ...prev, bookings: combined };
      });
      setBookingsCursor(meta.lastDoc);
      setHasMoreBookings(meta.hasMore);
    } finally {
      setLoadingMoreBookings(false);
    }
  }

  async function handleAddClinicExpense(payload: {
    title: string;
    category: ClinicExpenseCategory;
    amount: number;
    date: string;
  }) {
    if (!firebaseUser || !clinicPermissions.canManageExpenses) {
      throw new Error('إضافة المصروفات متاحة لمدير العيادة فقط.');
    }
    const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
    const created = await createFirestoreClinicExpense(targetUid, payload);
    setClinicExpenses((prev) => [created, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
  }

  async function handleDeleteClinicExpense(id: string) {
    if (!firebaseUser || !clinicPermissions.canManageExpenses) {
      throw new Error('حذف المصروفات متاحة لمدير العيادة فقط.');
    }
    await deleteFirestoreClinicExpense(id);
    setClinicExpenses((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleLogout() {
    if (firebaseUser) {
      await signOut(auth).catch(() => undefined);
    }
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    setAuthUser(null);
    setAuthNotice('');
    setRegistrations([]);
    setRegistrationsError('');
    setClinicDoctors([]);
    setPatientProfiles([]);
    setPatientSpecialtyFiles([]);
    setSelectedPatientKey(null);
    setActiveSection('home');
    await loadWorkspace();
  }

  async function handleCreateBooking(payload: {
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
  }): Promise<PatientBooking> {
    const isOnlineClinicBooking =
      payload.source === 'حجز إلكتروني' && Boolean(payload.targetOwnerId?.trim());

    if (isOnlineClinicBooking) {
      const targetClinicOwnerId = payload.targetOwnerId!.trim();
      const created = await createFirestoreBooking(targetClinicOwnerId, {
        ...payload,
        paidAmount: 0,
      });
      setPublicBookedSlots((prev) => [
        ...prev.filter((s) => s.id !== created.id),
        {
          id: created.id,
          ownerId: targetClinicOwnerId,
          doctorName: created.doctorName,
          chairNumber: created.chairNumber,
          date: created.date,
          timeSlot: created.timeSlot,
        },
      ]);
      return created;
    }

    if (firebaseUser) {
      const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
      const created = await createFirestoreBooking(targetUid, payload);
      setPublicBookedSlots((prev) => [
        ...prev.filter((s) => s.id !== created.id),
        {
          id: created.id,
          ownerId: targetUid,
          doctorName: created.doctorName,
          chairNumber: created.chairNumber,
          date: created.date,
          timeSlot: created.timeSlot,
        },
      ]);
      return created;
    }
    if (payload.source === 'حجز إلكتروني' && !firebaseUser && !payload.targetOwnerId?.trim()) {
      throw new Error('تعذر ربط الحجز الإلكتروني بالعيادة. يرجى اختيار طبيب مسجّل ومفعّل من القائمة.');
    }

    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'تعذر حفظ الحجز.');
    }
    const created = (await res.json()) as PatientBooking;
    setWorkspace((prev) => (prev ? { ...prev, bookings: [created, ...prev.bookings] } : prev));
    return created;
  }

  function applyOlderBookingPatch(id: string, patch: Partial<PatientBooking>) {
    if (olderUserBookingsRef.current.length === 0) return;
    let touched = false;
    olderUserBookingsRef.current = olderUserBookingsRef.current.map((b) => {
      if (b.id !== id) return b;
      touched = true;
      return { ...b, ...patch };
    });
    if (touched) {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)),
            }
          : prev
      );
    }
  }

  async function handleUpdateBookingStatus(id: string, status: BookingStatus) {
    if (firebaseUser) {
      await updateFirestoreBooking(id, { status });
      applyOlderBookingPatch(id, { status });
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleRescheduleBooking(
    id: string,
    payload: { date: string; timeSlot?: string }
  ) {
    const updates: { date: string; timeSlot?: string } = {
      date: payload.date.trim(),
    };
    if (payload.timeSlot !== undefined) {
      updates.timeSlot = payload.timeSlot.trim();
    }
    if (firebaseUser) {
      await updateFirestoreBooking(id, updates);
      applyOlderBookingPatch(id, updates);
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'تعذر تعديل موعد الحجز.');
    }
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleUpdateBookingPayment(
    id: string,
    payload: { paidAmount: number; treatmentCost?: number; procedure?: string; doctorName?: string }
  ) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canEditPayments) {
      throw new Error('تعديل المدفوعات غير متاح لصلاحيتك الحالية.');
    }
    if (firebaseUser) {
      await updateFirestoreBooking(id, payload);
      applyOlderBookingPatch(id, payload);
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleUpdateBookingXrays(id: string, xrayImages: XrayImageItem[]) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canEditClinicalRecords) {
      throw new Error('تعديل الأشعة غير متاح لصلاحيتك الحالية.');
    }
    if (firebaseUser) {
      await updateFirestoreBooking(id, { xrayImages });
      applyOlderBookingPatch(id, { xrayImages });
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ xrayImages }),
    });
    if (!res.ok) throw new Error('تعذر حفظ صور الأشعة.');
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleUpdateBookingSpecialty(id: string, specialty: string) {
    const cleanSpecialty = specialty.trim().slice(0, 100);
    if (firebaseUser) {
      await updateFirestoreBooking(id, { specialty: cleanSpecialty });
      applyOlderBookingPatch(id, { specialty: cleanSpecialty || undefined });
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ specialty: cleanSpecialty }),
    });
    if (!res.ok) throw new Error('تعذر تحديث تخصص الزيارة.');
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleUpdateBookingTreatmentSite(
    id: string,
    payload: { treatmentSite: string; treatmentTeeth: number[]; treatmentColor: string }
  ) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canEditClinicalRecords) {
      throw new Error('تعديل خطة أو موضع العلاج غير متاح لصلاحيتك الحالية.');
    }
    const cleanSite = payload.treatmentSite.trim().slice(0, 120);
    const cleanTeeth = payload.treatmentTeeth.slice(0, 32);
    const cleanColor = payload.treatmentColor.trim().slice(0, 20);
    if (firebaseUser) {
      await updateFirestoreBooking(id, {
        treatmentSite: cleanSite,
        treatmentTeeth: cleanTeeth,
        treatmentColor: cleanColor,
      });
      applyOlderBookingPatch(id, {
        treatmentSite: cleanSite,
        treatmentTeeth: cleanTeeth,
        treatmentColor: cleanColor,
      });
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({
        treatmentSite: cleanSite,
        treatmentTeeth: cleanTeeth,
        treatmentColor: cleanColor,
      }),
    });
    if (!res.ok) throw new Error('تعذر حفظ موضع العلاج.');
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleUpdatePatientNationalId(bookingIds: string[], patientNationalId: string) {
    const cleanId = patientNationalId.trim().slice(0, 30);
    const activeIds = bookingIds.filter((id) => {
      const found = workspace?.bookings.find((b) => b.id === id);
      return found && found.status !== 'ملغي';
    });
    const targets = activeIds.length > 0 ? activeIds : bookingIds.slice(0, 1);
    if (targets.length === 0) return;

    if (firebaseUser) {
      await Promise.all(
        targets.map((id) => updateFirestoreBooking(id, { patientNationalId: cleanId }))
      );
      targets.forEach((id) => applyOlderBookingPatch(id, { patientNationalId: cleanId }));
      return;
    }

    const updatedList = await Promise.all(
      targets.map(async (id) => {
        const res = await fetch(`/api/bookings/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ patientNationalId: cleanId }),
        });
        if (!res.ok) throw new Error('تعذر حفظ رقم البطاقة.');
        return (await res.json()) as PatientBooking;
      })
    );
    const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            bookings: prev.bookings.map((b) => updatedMap.get(b.id) ?? b),
          }
        : prev
    );
  }

  function handleOpenPatientOverview(patientKey: string) {
    if (authUser?.role !== 'doctor') return;
    setSelectedPatientKey(patientKey);
    setActiveSection('patients');
    setMobileNavOpen(false);
  }

  async function handleMarkWhatsAppSent(id: string) {
    const sentAt = new Date().toISOString();
    if (firebaseUser) {
      await updateFirestoreBooking(id, {
        whatsappReminderSent: true,
        whatsappReminderSentAt: sentAt,
      });
      applyOlderBookingPatch(id, {
        whatsappReminderSent: true,
        whatsappReminderSentAt: sentAt,
      });
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({
        whatsappReminderSent: true,
        whatsappReminderSentAt: sentAt,
      }),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as PatientBooking;
    setWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === id ? updated : b)) }
        : prev
    );
  }

  async function handleDeleteBooking(id: string) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canDeleteBookings) {
      throw new Error('حذف الحجوزات غير متاح لصلاحيتك الحالية.');
    }
    if (firebaseUser) {
      await deleteFirestoreBooking(id);
      if (olderUserBookingsRef.current.some((b) => b.id === id)) {
        olderUserBookingsRef.current = olderUserBookingsRef.current.filter((b) => b.id !== id);
        setWorkspace((prev) =>
          prev ? { ...prev, bookings: prev.bookings.filter((b) => b.id !== id) } : prev
        );
      }
      return;
    }
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) return;
    setWorkspace((prev) =>
      prev ? { ...prev, bookings: prev.bookings.filter((b) => b.id !== id) } : prev
    );
  }

  async function handleCreateSupplyOrder(payload: {
    supplierId: string;
    supplierOwnerId?: string;
    supplierName: string;
    items: SupplyOrderItem[];
    deliveryAddress: string;
    notes?: string;
  }) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canManageSuppliesAndOrders) {
      throw new Error('إنشاء طلبات الخامات غير متاح لحساب الريسبشن.');
    }
    const customerName = authUser?.entityName || authUser?.fullName || undefined;
    const customerPhone = authUser?.phone || undefined;
    if (firebaseUser) {
      const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
      await createFirestoreSupplyOrder(targetUid, {
        ...payload,
        customerName,
        customerPhone,
      });
      return;
    }
    const res = await fetch('/api/supply-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({
        ...payload,
        customerName,
        customerPhone,
      }),
    });
    if (!res.ok) throw new Error('تعذر إرسال طلب التوريد.');
    const created = await res.json();
    setWorkspace((prev) =>
      prev ? { ...prev, supplyOrders: [created, ...prev.supplyOrders] } : prev
    );
  }

  async function handleUpdateSupplyStatus(id: string, status: SupplyOrderStatus) {
    if (authUser?.role !== 'supplier' && authUser?.role !== 'admin') return;
    if (firebaseUser) {
      await updateFirestoreSupplyStatus(id, status);
      return;
    }
    const res = await fetch(`/api/supply-orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'تعذر تحديث حالة الطلب.');
    }
    const updated = await res.json();
    setWorkspace((prev) =>
      prev
        ? { ...prev, supplyOrders: prev.supplyOrders.map((o) => (o.id === id ? updated : o)) }
        : prev
    );
  }

  async function handleRenameSupplier(id: string, name: string) {
    if (firebaseUser) {
      await renameFirestoreSupplier(firebaseUser.uid, id, name);
      return;
    }
    const res = await fetch(`/api/suppliers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return;
    const updated = await res.json();
    setWorkspace((prev) =>
      prev
        ? { ...prev, suppliers: prev.suppliers.map((s) => (s.id === id ? updated : s)) }
        : prev
    );
  }

  async function handleSaveSupplierCompany(payload: {
    id?: string;
    name: string;
    city: string;
    area: string;
    phone: string;
    deliverySpeed: string;
    minOrder: number;
    description: string;
    specialties?: string[];
    catalog: SupplyProduct[];
  }): Promise<SupplierCompany | void> {
    if (!firebaseUser) {
      throw new Error('يجب تسجيل الدخول بحساب شركة خامات معتمد لحفظ جدول المنتجات.');
    }
    const saved = await upsertFirestoreSupplierCompany(firebaseUser.uid, payload);
    setWorkspace((prev) => {
      if (!prev) return prev;
      const exists = prev.suppliers.some((s) => s.id === saved.id);
      const nextSuppliers = exists
        ? prev.suppliers.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...prev.suppliers];
      return { ...prev, suppliers: nextSuppliers };
    });
    return saved;
  }

  async function handleCreateMaintenanceTicket(payload: {
    companyId: string;
    companyName: string;
    equipmentType: string;
    equipmentBrand: string;
    urgency: MaintenanceUrgency;
    preferredDate: string;
    description: string;
  }) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canManageSuppliesAndOrders) {
      throw new Error('إرسال بلاغات الصيانة غير متاح لحساب الريسبشن.');
    }
    if (firebaseUser) {
      const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
      await createFirestoreMaintenanceTicket(targetUid, payload);
      return;
    }
    const res = await fetch('/api/maintenance-tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('تعذر إرسال بلاغ الصيانة.');
    const created = await res.json();
    setWorkspace((prev) =>
      prev
        ? { ...prev, maintenanceTickets: [created, ...prev.maintenanceTickets] }
        : prev
    );
  }

  async function handleUpdateMaintenanceStatus(id: string, status: MaintenanceStatus) {
    if (firebaseUser) {
      await updateFirestoreMaintenanceStatus(id, status);
      return;
    }
    const res = await fetch(`/api/maintenance-tickets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return;
    const updated = await res.json();
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            maintenanceTickets: prev.maintenanceTickets.map((t) => (t.id === id ? updated : t)),
          }
        : prev
    );
  }

  async function handleCreateLabOrder(payload: {
    labId: string;
    labName: string;
    patientName: string;
    toothNumbers: string;
    material: string;
    shade: string;
    digitalImpression: boolean;
    dueDate: string;
    unitCount: number;
    estimatedCost: number;
    notes?: string;
  }) {
    if (authUser?.role === 'doctor' && !clinicPermissions.canManageSuppliesAndOrders) {
      throw new Error('إرسال طلبات المعامل غير متاح لحساب الريسبشن.');
    }
    if (firebaseUser) {
      const targetUid = effectiveClinicOwnerId || firebaseUser.uid;
      await createFirestoreLabOrder(targetUid, payload);
      return;
    }
    const res = await fetch('/api/lab-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('تعذر إرسال طلب المعمل.');
    const created = await res.json();
    setWorkspace((prev) =>
      prev ? { ...prev, labOrders: [created, ...prev.labOrders] } : prev
    );
  }

  async function handleUpdateLabStatus(id: string, status: LabOrderStatus) {
    if (firebaseUser) {
      await updateFirestoreLabStatus(id, status);
      return;
    }
    const res = await fetch(`/api/lab-orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as LabOrder;
    setWorkspace((prev) =>
      prev
        ? { ...prev, labOrders: prev.labOrders.map((l) => (l.id === id ? updated : l)) }
        : prev
    );
  }

  const canReviewServices = Boolean(
    firebaseUser && authUser && (authUser.role === 'doctor' || authUser.role === 'admin')
  );

  async function handleSaveServiceReview(payload: {
    entityType: ServiceEntityType;
    entityId: string;
    entityName: string;
    rating: number;
    comment: string;
  }) {
    if (!firebaseUser || !authUser) {
      throw new Error('يجب تسجيل الدخول بحساب طبيب معتمد لإضافة تقييم.');
    }
    await upsertFirestoreServiceReview(firebaseUser.uid, {
      authorName: authUser.fullName,
      authorEntity: authUser.entityName,
      ...payload,
    });
    await refreshServiceReviews();
  }

  async function handleDeleteServiceReview(reviewId: string) {
    if (!firebaseUser) return;
    await deleteFirestoreServiceReview(reviewId);
    await refreshServiceReviews();
  }

  function handleSelectSection(id: NavSection) {
    if (!allowedSections.includes(id)) return;
    if (id === 'patients') {
      setSelectedPatientKey(null);
    }
    setActiveSection(id);
    setMobileNavOpen(false);
  }

  function handleExecuteAlertAction(action: ClinicAlertAction) {
    if (action.kind === 'navigate') {
      handleSelectSection(action.section);
      return;
    }
    if (action.kind === 'requests') {
      setRequestsTab(action.tab);
      setActiveSection('requests');
      setMobileNavOpen(false);
      return;
    }
    handleOpenPatientOverview(action.patientKey);
  }

  async function handleSaveUserProfile(updates: {
    displayName: string;
    entityName: string;
    phone: string;
    clinicAddress?: string;
    consultationFee?: number;
    workingDays?: string;
    workingHours?: string;
    workingSchedule?: WeeklyWorkingSchedule;
    autoConfirmOnlineBookings?: boolean;
    clinicType?: ClinicType;
    specialty?: string;
    targetSpecialty?: string;
    companyType?: 'maintenance' | 'lab';
  }) {
    if (!authUser) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      throw new Error('يجب تسجيل الدخول بحساب Google موثّق لحفظ مواعيد العمل بشكل دائم.');
    }
    if (firebaseUser.uid !== authUser.id) {
      throw new Error(
        'معرف المستخدم المسجّل حالياً لا يطابق بيانات الحساب النشط. يرجى تسجيل الخروج وإعادة الدخول بحساب مالك العيادة.'
      );
    }
    const isClinicOwnerDoctor = authUser.role === 'doctor' && !authUser.invitedClinicOwnerId;
    const clinicOwnerId = isClinicOwnerDoctor ? effectiveClinicOwnerId || authUser.id : undefined;
    if (isClinicOwnerDoctor && firebaseUser.uid !== clinicOwnerId) {
      throw new Error(
        'لا يمكنك تعديل مواعيد عمل عيادة لا تملكها (معرف المستخدم auth.uid لا يطابق معرف مالك العيادة).'
      );
    }
    const savedProfile = await updateFirestoreUserProfile(
      firebaseUser.uid,
      {
        role: authUser.role,
        ...updates,
        ...(authUser.role === 'doctor' && authUser.invitedClinicOwnerId && ownEntityName
          ? { entityName: ownEntityName }
          : {}),
      },
      clinicOwnerId ? { clinicOwnerId } : undefined
    );
    if (isClinicOwnerDoctor && (savedProfile.entityName || updates.entityName)) {
      setOwnEntityName(savedProfile.entityName ?? updates.entityName);
    }
    setAuthUser((prev) =>
      prev
        ? {
            ...prev,
            fullName: savedProfile.displayName ?? updates.displayName,
            entityName:
              prev.role === 'doctor' && prev.invitedClinicOwnerId
                ? prev.invitedClinicName || prev.entityName
                : (savedProfile.entityName ?? updates.entityName),
            phone: savedProfile.phone ?? updates.phone,
            clinicAddress:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (savedProfile.clinicAddress !== undefined
                    ? savedProfile.clinicAddress || undefined
                    : updates.clinicAddress !== undefined
                      ? updates.clinicAddress || undefined
                      : prev.clinicAddress)
                : prev.clinicAddress,
            consultationFee:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (savedProfile.consultationFee ?? updates.consultationFee ?? prev.consultationFee)
                : prev.consultationFee,
            workingDays:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (savedProfile.workingDays !== undefined
                    ? savedProfile.workingDays || undefined
                    : updates.workingDays !== undefined
                      ? updates.workingDays || undefined
                      : prev.workingDays)
                : prev.workingDays,
            workingHours:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (savedProfile.workingHours !== undefined
                    ? savedProfile.workingHours || undefined
                    : updates.workingHours !== undefined
                      ? updates.workingHours || undefined
                      : prev.workingHours)
                : prev.workingHours,
            workingSchedule:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (updates.workingSchedule !== undefined
                    ? savedProfile.workingSchedule
                    : (savedProfile.workingSchedule ?? prev.workingSchedule))
                : prev.workingSchedule,
            autoConfirmOnlineBookings:
              prev.role === 'doctor' && !prev.invitedClinicOwnerId
                ? (savedProfile.autoConfirmOnlineBookings ??
                  updates.autoConfirmOnlineBookings ??
                  prev.autoConfirmOnlineBookings)
                : prev.autoConfirmOnlineBookings,
            clinicType:
              prev.role === 'doctor' ? (updates.clinicType ?? prev.clinicType) : prev.clinicType,
            specialty:
              prev.role === 'doctor' ? (updates.specialty ?? prev.specialty) : prev.specialty,
            targetSpecialty:
              prev.role !== 'doctor' && prev.role !== 'admin'
                ? (updates.targetSpecialty ?? prev.targetSpecialty)
                : prev.targetSpecialty,
            companyType:
              prev.role === 'company' ? (updates.companyType ?? prev.companyType) : prev.companyType,
          }
        : prev
    );
    if (authUser.role === 'supplier' && updates.targetSpecialty && workspace) {
      const ownSup = workspace.suppliers.find(
        (s) => s.ownerId === authUser.id || s.id === `sup_${authUser.id}`
      );
      if (ownSup) {
        const cleanPrimary = updates.targetSpecialty.trim().slice(0, 80);
        const nextSpecialties = [
          cleanPrimary,
          ...ownSup.specialties.filter((s) => s.trim() && s.trim() !== cleanPrimary),
        ].slice(0, 10);
        await handleSaveSupplierCompany({
          id: ownSup.id,
          name: updates.entityName || ownSup.name,
          city: ownSup.city,
          area: ownSup.area,
          phone: updates.phone || ownSup.phone,
          deliverySpeed: ownSup.deliverySpeed,
          minOrder: ownSup.minOrder,
          description: ownSup.description,
          specialties: nextSpecialties,
          catalog: ownSup.catalog,
        }).catch(() => undefined);
      } else {
        await ensureFirestoreCompanyDirectoryEntry(firebaseUser.uid, {
          role: authUser.role,
          companyType: authUser.companyType,
          entityName: updates.entityName,
          phone: updates.phone,
          targetSpecialty: updates.targetSpecialty ?? authUser.targetSpecialty,
          syncExisting: true,
        }).catch(() => undefined);
      }
    } else if (authUser.role === 'doctor') {
      if (!authUser.invitedClinicOwnerId && authUser.approvalStatus === 'approved') {
        const nextClinicDefaults = {
          clinicAddress: savedProfile.clinicAddress ?? updates.clinicAddress ?? authUser.clinicAddress,
          clinicPhone: savedProfile.phone ?? updates.phone,
          consultationFee:
            savedProfile.consultationFee ?? updates.consultationFee ?? authUser.consultationFee,
          workingDays: savedProfile.workingDays ?? updates.workingDays ?? authUser.workingDays,
          workingHours: savedProfile.workingHours ?? updates.workingHours ?? authUser.workingHours,
          workingSchedule:
            updates.workingSchedule !== undefined
              ? savedProfile.workingSchedule
              : (savedProfile.workingSchedule ?? authUser.workingSchedule),
          autoConfirmOnlineBookings:
            savedProfile.autoConfirmOnlineBookings ??
            updates.autoConfirmOnlineBookings ??
            authUser.autoConfirmOnlineBookings,
        };
        await ensureFirestorePublicDoctorEntry(firebaseUser.uid, {
          fullName: savedProfile.displayName ?? updates.displayName,
          entityName: savedProfile.entityName ?? updates.entityName,
          specialty: savedProfile.specialty ?? updates.specialty ?? authUser.specialty,
          ...nextClinicDefaults,
          syncExisting: true,
          throwOnError: true,
        });
        const ownMembers = clinicDoctors.filter(
          (member) =>
            member.clinicOwnerId === firebaseUser.uid &&
            normalizeInvitedClinicStaffRole(member.staffRole) === 'doctor' &&
            normalizeClinicStaffApprovalStatus(member.approvalStatus) === 'approved'
        );
        if (ownMembers.length > 0) {
          const results = await Promise.allSettled(
            ownMembers.map((member) =>
              syncClinicDoctorToPublicDirectory(
                { ...member, clinicName: updates.entityName || member.clinicName },
                nextClinicDefaults,
                { throwOnError: true }
              )
            )
          );
          for (const res of results) {
            if (res.status === 'rejected') {
              console.warn('clinicDoctor public directory sync warning:', res.reason);
            }
          }
        }
      }
    } else if (authUser.role !== 'admin') {
      await ensureFirestoreCompanyDirectoryEntry(firebaseUser.uid, {
        role: authUser.role,
        companyType: authUser.companyType,
        entityName: updates.entityName,
        phone: updates.phone,
        targetSpecialty: updates.targetSpecialty ?? authUser.targetSpecialty,
        syncExisting: true,
      }).catch(() => undefined);
    }
  }

  async function handleSaveClinicDoctor(payload: {
    id?: string;
    name: string;
    email: string;
    specialty: string;
    staffRole?: InvitedClinicStaffRole;
    approvalStatus?: ClinicStaffApprovalStatus;
    customPermissions?: Partial<ClinicMemberCustomPermissions>;
    phone?: string;
    chairNumber?: string;
    memberUid?: string;
  }) {
    if (
      !firebaseUser ||
      !authUser ||
      authUser.role !== 'doctor' ||
      !clinicPermissions.canManageTeam
    ) {
      throw new Error('إدارة فريق العمل والصلاحيات متاحة لمدير العيادة فقط.');
    }
    await upsertFirestoreClinicDoctor(firebaseUser.uid, authUser.entityName, payload);
  }

  async function handleUpdateClinicDoctorApproval(
    member: ClinicDoctorMember,
    nextStatus: ClinicStaffApprovalStatus
  ) {
    if (
      !firebaseUser ||
      !authUser ||
      authUser.role !== 'doctor' ||
      !clinicPermissions.canManageTeam
    ) {
      throw new Error('اعتماد أو إيقاف دخول أعضاء الفريق متاح لمدير العيادة فقط.');
    }
    await updateFirestoreClinicDoctorApproval(member, nextStatus);
  }

  async function handleDeleteClinicDoctor(member: ClinicDoctorMember) {
    if (
      !firebaseUser ||
      !authUser ||
      authUser.role !== 'doctor' ||
      !clinicPermissions.canManageTeam
    ) {
      throw new Error('إزالة أعضاء الفريق متاحة لمدير العيادة فقط.');
    }
    await deleteFirestoreClinicDoctor(member);
    const publicId = `cd_${member.id}`;
    unpublishedOrphanDoctorsRef.current.add(publicId);
    setPublicDoctors((prev) => prev.filter((d) => d.id !== publicId));
  }

  async function handleSavePatientProfile(
    payload: SavePatientProfilePayload
  ): Promise<PatientGeneralProfile> {
    if (firebaseUser && effectiveClinicOwnerId) {
      return await upsertFirestorePatientProfile(effectiveClinicOwnerId, payload);
    }
    const nowIso = new Date().toISOString();
    const localProfile: PatientGeneralProfile = {
      id: `local_pat_${Date.now()}`,
      ownerId: 'local',
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setPatientProfiles((prev) => {
      const idx = prev.findIndex((p) => p.patientKey === payload.patientKey);
      if (idx >= 0) {
        const updated = { ...prev[idx], ...payload, updatedAt: nowIso };
        return prev.map((item, i) => (i === idx ? updated : item));
      }
      return [localProfile, ...prev];
    });
    return localProfile;
  }

  async function handleSavePatientSpecialtyFile(
    payload: SavePatientSpecialtyFilePayload
  ): Promise<PatientSpecialtyFile> {
    if (firebaseUser && effectiveClinicOwnerId) {
      return await upsertFirestorePatientSpecialtyFile(effectiveClinicOwnerId, payload);
    }
    const nowIso = new Date().toISOString();
    const id = payload.id || `local_psf_${Date.now()}`;
    const localFile: PatientSpecialtyFile = {
      id,
      ownerId: 'local',
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setPatientSpecialtyFiles((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      if (idx >= 0) {
        const updated = {
          ...prev[idx],
          ...payload,
          toothTreatments:
            payload.toothTreatments !== undefined
              ? payload.toothTreatments
              : prev[idx].toothTreatments,
          updatedAt: nowIso,
        };
        return prev.map((item, i) => (i === idx ? updated : item));
      }
      return [...prev, localFile];
    });
    return localFile;
  }

  async function handleDeletePatientSpecialtyFile(
    file: PatientSpecialtyFile,
    archiveReason?: string
  ): Promise<void> {
    if (firebaseUser && effectiveClinicOwnerId) {
      await archiveAndDeleteFirestorePatientSpecialtyFile(file, {
        archivedByName: authUser?.fullName,
        archiveReason,
      });
      return;
    }
    const localArchive: ArchivedPatientSpecialtyFile = {
      ...file,
      id: `apf_${file.id}_${Date.now()}`,
      originalFileId: file.id,
      archiveReason: archiveReason?.trim() || undefined,
      archivedBy: authUser?.id || 'local-manager',
      archivedByName: authUser?.fullName || 'مدير العيادة',
      archivedAt: new Date().toISOString(),
      originalCreatedAt: file.createdAt,
    };
    setArchivedPatientFiles((prev) => [localArchive, ...prev]);
    setPatientSpecialtyFiles((prev) => prev.filter((f) => f.id !== file.id));
  }

  async function handleRestoreArchivedPatientFile(
    record: ArchivedPatientSpecialtyFile
  ): Promise<void> {
    if (firebaseUser && effectiveClinicOwnerId) {
      await restoreFirestoreArchivedPatientFile(record);
      return;
    }
    const nowIso = new Date().toISOString();
    const restored: PatientSpecialtyFile = {
      id: record.originalFileId || `psf_restored_${Date.now()}`,
      ownerId: record.ownerId,
      patientKey: record.patientKey,
      patientName: record.patientName,
      patientPhone: record.patientPhone,
      specialty: record.specialty,
      fileCode: record.fileCode,
      attendingDoctor: record.attendingDoctor,
      chiefComplaint: record.chiefComplaint,
      diagnosis: record.diagnosis,
      treatmentPlan: record.treatmentPlan,
      prescriptions: record.prescriptions,
      specialtyMetrics: record.specialtyMetrics,
      clinicalNotes: record.clinicalNotes,
      treatmentSite: record.treatmentSite,
      treatmentTeeth: record.treatmentTeeth,
      treatmentColor: record.treatmentColor,
      toothTreatments: record.toothTreatments,
      lastVisitDate: record.lastVisitDate,
      status: record.status,
      createdAt: record.originalCreatedAt || nowIso,
      updatedAt: nowIso,
    };
    setPatientSpecialtyFiles((prev) => [...prev, restored]);
    setArchivedPatientFiles((prev) => prev.filter((item) => item.id !== record.id));
  }

  async function handleDeleteArchivedPatientFile(recordId: string): Promise<void> {
    if (firebaseUser && effectiveClinicOwnerId) {
      await deleteFirestoreArchivedPatientFile(recordId);
      return;
    }
    setArchivedPatientFiles((prev) => prev.filter((item) => item.id !== recordId));
  }

  async function handleSwitchClinic(
    target:
      | { type: 'own' }
      | { type: 'invited'; membership: ClinicMembershipSummary }
  ) {
    if (!firebaseUser || !authUser || authUser.role !== 'doctor') return;
    const key = target.type === 'own' ? 'own' : target.membership.clinicOwnerId;
    setSwitchingClinicOwnerId(key);
    try {
      await switchActiveClinicMembership(firebaseUser.uid, target);
      setClinicExpenses([]);
      setPatientProfiles([]);
      setPatientSpecialtyFiles([]);
      setClinicDoctors([]);
      setSelectedPatientKey(null);
      if (target.type === 'own') {
        setAuthUser((prev) =>
          prev
            ? {
                ...prev,
                invitedClinicOwnerId: undefined,
                invitedClinicName: undefined,
                clinicRole: 'manager',
                clinicCustomPermissions: undefined,
                entityName: ownEntityName || prev.entityName,
              }
            : prev
        );
        setAuthNotice('');
      } else {
        const m = target.membership;
        const nextAllowed = getClinicPermissions({
          ...authUser,
          invitedClinicOwnerId: m.clinicOwnerId,
          clinicRole: m.staffRole,
          clinicCustomPermissions: m.customPermissions,
        }).allowedSections;
        setAuthUser((prev) =>
          prev
            ? {
                ...prev,
                invitedClinicOwnerId: m.clinicOwnerId,
                invitedClinicName: m.clinicName,
                clinicRole: m.staffRole,
                clinicCustomPermissions: m.customPermissions,
                entityName: m.clinicName,
              }
            : prev
        );
        setActiveSection((prev) => (nextAllowed.includes(prev) ? prev : 'bookings'));
        setAuthNotice('');
      }
      setAuthPanelOpen(false);
    } finally {
      setSwitchingClinicOwnerId(null);
    }
  }

  const approvedSwitcherMemberships = clinicMemberships.filter(
    (m) => m.approvalStatus === 'approved'
  );
  const canSwitchClinics =
    authUser?.role === 'doctor' &&
    (ownClinicApproved ? 1 : 0) + approvedSwitcherMemberships.length >= 2;

  const sidebarFooter = (
    <div className="space-y-2.5 border-t border-slate-200/80 p-4">
      {canSwitchClinics && authUser && (
        <div>
          <label
            htmlFor="sidebar-clinic-switcher"
            className="mb-1 block text-[10px] font-bold text-slate-500"
          >
            العيادة النشطة
          </label>
          <select
            id="sidebar-clinic-switcher"
            disabled={switchingClinicOwnerId !== null}
            value={authUser.invitedClinicOwnerId || '__own__'}
            onFocus={() => setSidebarSwitcherFocused(true)}
            onBlur={() => setSidebarSwitcherFocused(false)}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__own__') {
                void handleSwitchClinic({ type: 'own' });
              } else {
                const target = approvedSwitcherMemberships.find(
                  (m) => m.clinicOwnerId === val
                );
                if (target) {
                  void handleSwitchClinic({ type: 'invited', membership: target });
                }
              }
            }}
            className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 disabled:opacity-60"
          >
            {ownClinicApproved && (
              <option value="__own__">
                {ownEntityName || 'عيادتك الخاصة'} (مدير)
              </option>
            )}
            {approvedSwitcherMemberships.map((m) => (
              <option key={m.clinicOwnerId} value={m.clinicOwnerId}>
                {m.clinicName} ({CLINIC_STAFF_ROLE_LABELS[m.staffRole]})
              </option>
            ))}
          </select>
        </div>
      )}
      {authUser ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200/70 bg-blue-50/40 px-3 py-2.5">
          <button
            type="button"
            onClick={() => openAuthSidePanel(authUser.role)}
            className="min-w-0 flex-1 text-right"
          >
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 truncate">
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-blue-700" />
              <span className="truncate">{authUser.fullName}</span>
            </p>
            <p className="truncate text-[11px] text-blue-800/80">
              {authUser.role === 'doctor'
                ? CLINIC_STAFF_ROLE_LABELS[clinicPermissions.staffRole]
                : ROLE_LABELS[authUser.role]}
            </p>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="تسجيل الخروج"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => openAuthSidePanel('doctor')}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/60 px-3.5 py-2.5 text-right transition-all duration-150 hover:border-blue-600/50 hover:bg-blue-50/50"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 whitespace-nowrap">
            <LogIn className="h-4 w-4 text-blue-700 shrink-0" />
            <span>تسجيل الدخول</span>
          </span>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">دخول / مستخدم جديد</span>
        </button>
      )}

      <div className="flex items-center justify-between gap-1 pt-0.5 text-xs text-slate-500">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setShareModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 transition-colors hover:bg-sky-50/70 hover:text-sky-800 whitespace-nowrap"
        >
          <MessageCircle className="h-3.5 w-3.5 text-sky-600" />
          <span>مشاركة</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setPlayGuideOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 transition-colors hover:bg-blue-50/70 hover:text-blue-800 whitespace-nowrap"
        >
          <Smartphone className="h-3.5 w-3.5 text-blue-700" />
          <span>APK</span>
        </button>

        {isInstallable && !isInstalled && (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-blue-700 transition-colors hover:bg-blue-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تثبيت</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="clinical-canvas min-h-dvh text-slate-900">
      <div className="flex min-h-dvh">
        {/* Desktop Hover-Reveal Sidebar */}
        <div
          className="hidden lg:block"
          onMouseEnter={openDesktopSidebar}
          onMouseLeave={scheduleCloseDesktopSidebar}
        >
          {/* Right-edge hover sensor strip */}
          <div
            aria-hidden="true"
            className="fixed inset-y-0 right-0 z-40 w-3.5 cursor-pointer"
          />

          {/* Subtle right-edge handle indicator */}
          <div
            aria-hidden="true"
            className={`fixed right-0 top-1/2 z-40 flex h-14 w-5 -translate-y-1/2 items-center justify-center rounded-l-xl border border-r-0 border-slate-200/90 bg-white/95 text-slate-500 shadow-md backdrop-blur-sm transition-all duration-200 ${
              isDesktopSidebarVisible
                ? 'pointer-events-none translate-x-full opacity-0'
                : 'translate-x-0 opacity-100'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </div>

          <aside
            aria-label="القائمة الجانبية"
            className={`fixed inset-y-0 right-0 z-40 flex w-60 flex-col overflow-y-auto border-l border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-md transition-all duration-200 ease-out xl:w-64 ${
              isDesktopSidebarVisible
                ? 'pointer-events-auto translate-x-0 opacity-100'
                : 'pointer-events-none translate-x-full opacity-0'
            }`}
          >
          <div className="flex h-16 items-center gap-3 border-b border-slate-200/80 px-5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white text-red-600 shadow-xs ring-1 ring-slate-200/90">
              {!brandIconFailed ? (
                <img
                  src={MEDIA_ASSETS.clinicManagementIcon}
                  alt="شعار منصة احجز للخدمات الطبية"
                  referrerPolicy="no-referrer"
                  onError={() => setBrandIconFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <ClinicManagementIcon className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <span className="block font-display text-lg leading-tight font-bold tracking-tight text-slate-900 whitespace-nowrap">
                احجز
              </span>
              <span dir="ltr" className="block font-mono text-[10px] font-medium leading-none text-red-700">
                ehgzdr.com
              </span>
            </div>
          </div>

          <nav className="flex-1 space-y-1 p-3.5" aria-label="التنقل الرئيسي">
            {isDoctorOrCompanySidebar ? (
              <>
                {authUser?.role === 'supplier' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSupplierView('catalog');
                        handleSelectSection('suppliers');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'suppliers' && supplierView === 'catalog'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <Package className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>جدول الخامات</span>
                      {supplierPendingOrdersCount > 0 && (
                        <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                          {supplierPendingOrdersCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSupplierView('inventory');
                        handleSelectSection('suppliers');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'suppliers' && supplierView === 'inventory'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <Boxes className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>المخزون</span>
                      {supplierLowStockCount > 0 && (
                        <span className="mr-auto rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-rose-800">
                          {supplierLowStockCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSupplierView('analytics');
                        handleSelectSection('suppliers');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'suppliers' && supplierView === 'analytics'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <BarChart3 className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>إحصائيات المبيعات والأرباح</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRequestsTab('supplies');
                        handleSelectSection('requests');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'requests'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>سجل الطلبات</span>
                      {supplierPendingOrdersCount > 0 && (
                        <span className="mr-auto font-mono text-xs font-bold tabular-nums text-amber-700">
                          {supplierPendingOrdersCount}
                        </span>
                      )}
                    </button>
                  </>
                )}

                {(authUser?.role === 'lab' ||
                  (authUser?.role === 'company' && authUser.companyType === 'lab')) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectSection('labs')}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'labs'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <FlaskConical className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>دليل المعامل والأسعار</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRequestsTab('labs');
                        handleSelectSection('requests');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'requests'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>حالات المعامل الواردة</span>
                      {labPendingOrdersCount > 0 && (
                        <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                          {labPendingOrdersCount}
                        </span>
                      )}
                    </button>
                  </>
                )}

                {(authUser?.role === 'maintenance' ||
                  (authUser?.role === 'company' && authUser.companyType !== 'lab')) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectSection('maintenance')}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'maintenance'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <Wrench className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>دليل الصيانة والباقات</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRequestsTab('maintenance');
                        handleSelectSection('requests');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        activeSection === 'requests'
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                      }`}
                    >
                      <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>بلاغات الصيانة الواردة</span>
                      {maintenancePendingTicketsCount > 0 && (
                        <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                          {maintenancePendingTicketsCount}
                        </span>
                      )}
                    </button>
                  </>
                )}

                <PWAInstallButton variant="sidebar" />

                <button
                  type="button"
                  onClick={() => {
                    if (authUser?.role === 'doctor') {
                      setProfileUpgradeModal({ open: true, mode: 'profile' });
                    } else if (authUser) {
                      openAuthSidePanel(authUser.role);
                    }
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-all duration-150 hover:bg-blue-50/70 hover:text-blue-900 whitespace-nowrap"
                >
                  <UserCheck className="h-4 w-4 shrink-0 text-blue-700" />
                  <span>
                    {authUser?.role === 'doctor'
                      ? clinicPermissions.isManager
                        ? 'ملف العيادة وفريق العمل'
                        : 'ملف العيادة وصلاحياتي'
                      : 'إعدادات الحساب'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setContactAdminOpen(true)}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-all duration-150 hover:bg-blue-50/70 hover:text-blue-900 whitespace-nowrap"
                >
                  <Headphones className="h-4 w-4 shrink-0 text-blue-700" />
                  <span>تواصل مع إدارة الموقع</span>
                </button>
              </>
            ) : (
              visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.id === 'approvals'
                    ? activeSection === 'approvals' && adminViewMode === 'approvals'
                    : activeSection === item.id;
                return (
                  <div key={item.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (item.id === 'approvals') setAdminViewMode('approvals');
                        handleSelectSection(item.id);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-all duration-150 whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                          : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive ? 'text-blue-700' : 'text-slate-400'
                        }`}
                      />
                      <span>
                        {item.id === 'stats' && authUser?.clinicType === 'polyclinic'
                          ? 'إحصائيات المركز'
                          : item.label}
                      </span>
                      {item.id === 'approvals' && pendingRegistrationsCount > 0 && (
                        <span className="mr-auto text-xs font-bold tabular-nums text-amber-700">
                          {pendingRegistrationsCount}
                        </span>
                      )}
                    </button>

                    {item.id === 'approvals' && authUser?.role === 'admin' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setAdminViewMode('directory');
                            handleSelectSection('approvals');
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-all duration-150 whitespace-nowrap ${
                            activeSection === 'approvals' && adminViewMode === 'directory'
                              ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <Users
                            className={`h-3.5 w-3.5 shrink-0 ${
                              activeSection === 'approvals' && adminViewMode === 'directory'
                                ? 'text-blue-700'
                                : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">الأطباء والشركات والمعامل</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAdminViewMode('archive');
                            handleSelectSection('approvals');
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-all duration-150 whitespace-nowrap ${
                            activeSection === 'approvals' && adminViewMode === 'archive'
                              ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <Archive
                            className={`h-3.5 w-3.5 shrink-0 ${
                              activeSection === 'approvals' && adminViewMode === 'archive'
                                ? 'text-blue-700'
                                : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">أرشيف الأطباء</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAdminViewMode('stats');
                            handleSelectSection('approvals');
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-all duration-150 whitespace-nowrap ${
                            activeSection === 'approvals' && adminViewMode === 'stats'
                              ? 'bg-gradient-to-l from-blue-50 to-blue-50/40 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <BarChart3
                            className={`h-3.5 w-3.5 shrink-0 ${
                              activeSection === 'approvals' && adminViewMode === 'stats'
                                ? 'text-blue-700'
                                : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">إحصائيات المنصة</span>
                        </button>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </nav>

          {sidebarFooter}
          </aside>
        </div>

        {/* Mobile Drawer Overlay */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 flex h-dvh max-h-dvh w-[min(18.5rem,86vw)] flex-col overflow-y-auto bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
              <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white text-red-600 shadow-xs ring-1 ring-slate-200/90">
                    {!brandIconFailed ? (
                      <img
                        src={MEDIA_ASSETS.clinicManagementIcon}
                        alt="شعار منصة احجز للخدمات الطبية"
                        referrerPolicy="no-referrer"
                        onError={() => setBrandIconFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ClinicManagementIcon className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="block font-display text-lg leading-tight font-bold text-slate-900 whitespace-nowrap">
                      احجز
                    </span>
                    <span dir="ltr" className="block font-mono text-[10px] font-medium leading-none text-red-700">
                      ehgzdr.com
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="إغلاق القائمة"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3.5">
                {isDoctorOrCompanySidebar ? (
                  <>
                    {authUser?.role === 'supplier' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSupplierView('catalog');
                            handleSelectSection('suppliers');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'suppliers' && supplierView === 'catalog'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <Package className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>جدول الخامات</span>
                          {supplierPendingOrdersCount > 0 && (
                            <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                              {supplierPendingOrdersCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSupplierView('inventory');
                            handleSelectSection('suppliers');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'suppliers' && supplierView === 'inventory'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <Boxes className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>المخزون</span>
                          {supplierLowStockCount > 0 && (
                            <span className="mr-auto rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-rose-800">
                              {supplierLowStockCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSupplierView('analytics');
                            handleSelectSection('suppliers');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'suppliers' && supplierView === 'analytics'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <BarChart3 className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>إحصائيات المبيعات والأرباح</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRequestsTab('supplies');
                            handleSelectSection('requests');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'requests'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>سجل الطلبات</span>
                          {supplierPendingOrdersCount > 0 && (
                            <span className="mr-auto font-mono text-xs font-bold tabular-nums text-amber-700">
                              {supplierPendingOrdersCount}
                            </span>
                          )}
                        </button>
                      </>
                    )}

                    {(authUser?.role === 'lab' ||
                      (authUser?.role === 'company' && authUser.companyType === 'lab')) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectSection('labs')}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'labs'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <FlaskConical className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>دليل المعامل والأسعار</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRequestsTab('labs');
                            handleSelectSection('requests');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'requests'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>حالات المعامل الواردة</span>
                          {labPendingOrdersCount > 0 && (
                            <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                              {labPendingOrdersCount}
                            </span>
                          )}
                        </button>
                      </>
                    )}

                    {(authUser?.role === 'maintenance' ||
                      (authUser?.role === 'company' && authUser.companyType !== 'lab')) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectSection('maintenance')}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'maintenance'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <Wrench className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>دليل الصيانة والباقات</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRequestsTab('maintenance');
                            handleSelectSection('requests');
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors whitespace-nowrap ${
                            activeSection === 'requests'
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-700 hover:bg-blue-50/70 hover:text-blue-900'
                          }`}
                        >
                          <ClipboardList className="h-4 w-4 shrink-0 text-blue-700" />
                          <span>بلاغات الصيانة الواردة</span>
                          {maintenancePendingTicketsCount > 0 && (
                            <span className="mr-auto rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-800">
                              {maintenancePendingTicketsCount}
                            </span>
                          )}
                        </button>
                      </>
                    )}

                    <PWAInstallButton
                      variant="sidebar"
                      onActionStart={() => setMobileNavOpen(false)}
                    />

                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        if (authUser?.role === 'doctor') {
                          setProfileUpgradeModal({ open: true, mode: 'profile' });
                        } else if (authUser) {
                          openAuthSidePanel(authUser.role);
                        }
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-blue-50/70 hover:text-blue-900 whitespace-nowrap"
                    >
                      <UserCheck className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>
                        {authUser?.role === 'doctor'
                          ? clinicPermissions.isManager
                        ? 'ملف العيادة وفريق العمل'
                        : 'ملف العيادة وصلاحياتي'
                          : 'إعدادات الحساب'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        setContactAdminOpen(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-blue-50/70 hover:text-blue-900 whitespace-nowrap"
                    >
                      <Headphones className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>تواصل مع إدارة الموقع</span>
                    </button>
                  </>
                ) : (
                  visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      item.id === 'approvals'
                        ? activeSection === 'approvals' && adminViewMode === 'approvals'
                        : activeSection === item.id;
                    return (
                      <div key={item.id} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.id === 'approvals') setAdminViewMode('approvals');
                            handleSelectSection(item.id);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                            isActive
                              ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                              : 'font-medium text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                          <span>
                            {item.id === 'stats' && authUser?.clinicType === 'polyclinic'
                              ? 'إحصائيات المركز'
                              : item.label}
                          </span>
                          {item.id === 'approvals' && pendingRegistrationsCount > 0 && (
                            <span className="mr-auto text-xs font-bold tabular-nums text-amber-700">
                              {pendingRegistrationsCount}
                            </span>
                          )}
                        </button>

                        {item.id === 'approvals' && authUser?.role === 'admin' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminViewMode('directory');
                                handleSelectSection('approvals');
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-colors ${
                                activeSection === 'approvals' && adminViewMode === 'directory'
                                  ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                                  : 'font-medium text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Users
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  activeSection === 'approvals' && adminViewMode === 'directory'
                                    ? 'text-blue-700'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span className="truncate">الأطباء والشركات والمعامل</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAdminViewMode('archive');
                                handleSelectSection('approvals');
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-colors ${
                                activeSection === 'approvals' && adminViewMode === 'archive'
                                  ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                                  : 'font-medium text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <Archive
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  activeSection === 'approvals' && adminViewMode === 'archive'
                                    ? 'text-blue-700'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span className="truncate">أرشيف الأطباء</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAdminViewMode('stats');
                                handleSelectSection('approvals');
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl pr-7 pl-3 py-2 text-xs transition-colors ${
                                activeSection === 'approvals' && adminViewMode === 'stats'
                                  ? 'bg-blue-50 font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/20'
                                  : 'font-medium text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <BarChart3
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  activeSection === 'approvals' && adminViewMode === 'stats'
                                    ? 'text-blue-700'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span className="truncate">إحصائيات المنصة</span>
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </nav>

              {sidebarFooter}
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Frosted Clean Top Header */}
          <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/85 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:min-h-16 sm:gap-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onMouseEnter={openDesktopSidebar}
                onMouseLeave={scheduleCloseDesktopSidebar}
                onClick={() => setDesktopSidebarHovered((prev) => !prev)}
                className="hidden rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
                aria-label="إظهار القائمة الجانبية"
                title="مرّر الماوس لإظهار القائمة الجانبية"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg">
                {activeSection === 'approvals' && adminViewMode === 'stats'
                  ? 'إحصائيات المنصة'
                  : activeSection === 'approvals' && adminViewMode === 'archive'
                    ? 'أرشيف الأطباء'
                    : activeSection === 'approvals' && adminViewMode === 'directory'
                      ? 'الأطباء والشركات والمعامل'
                      : activeSection === 'stats' && authUser?.clinicType === 'polyclinic'
                        ? 'إحصائيات المركز'
                        : SECTION_TITLES[activeSection]}
              </h1>
            </div>

            <div className="hidden max-w-xs flex-1 md:block">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="بحث سريع..."
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/70 py-2 pr-9 pl-8 text-xs text-slate-900 outline-none transition-all focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/10"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    aria-label="مسح البحث"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <PWAInstallButton />
              {activeSection !== 'home' && authUser?.role === 'doctor' && (
                <button
                  type="button"
                  onClick={() => {
                    setBookingPrefill(null);
                    setDoctorBookingPrefill(null);
                    setBookingModalOpen(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-2.5 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:bg-blue-800 sm:gap-1.5 sm:px-4 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>حجز موعد</span>
                </button>
              )}
            </div>
          </header>

          {/* Main Workspace Viewport */}
          <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col">
            <main className="min-w-0 flex-1 p-3 sm:p-6 lg:p-7">
              {loading ? (
                <div className="space-y-5">
                  <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
                  <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
                </div>
              ) : error ? (
                <div className="clinical-surface rounded-2xl p-8 text-center">
                  <p className="text-sm font-semibold text-rose-700">{error}</p>
                  <button
                    type="button"
                    onClick={() => loadWorkspace()}
                    className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              ) : workspace ? (
                <>
                  {activeSection === 'home' && allowedSections.includes('home') && (
                    <DoctorSearchHome
                      bookings={workspace.bookings}
                      bookedSlots={publicBookedSlots}
                      registeredDoctors={allRegisteredDoctors}
                      excludedDoctorIds={rejectedDoctorIds}
                      excludedDoctorNames={rejectedDoctorNames}
                      externalQuery={globalSearch}
                      visitorAction={visitorAction}
                      onViewStateChange={handleVisitorViewStateChange}
                      onBookDoctor={(payload) => {
                        setBookingPrefill(null);
                        setDoctorBookingPrefill({
                          ...payload,
                          source: 'حجز إلكتروني',
                        });
                        setBookingModalOpen(true);
                      }}
                      onOpenBookingTracker={() =>
                        setTrackerModal({ open: true, code: '', phoneLast4: '' })
                      }
                    />
                  )}
                  {activeSection === 'approvals' && authUser?.role === 'admin' && (
                    <AdminApprovals
                      registrations={registrations}
                      archivedDoctors={archivedDoctors}
                      currentAdmin={authUser}
                      bookings={platformBookings}
                      suppliers={workspace.suppliers}
                      maintenanceCompanies={workspace.maintenanceCompanies}
                      labs={workspace.labs}
                      platformCounts={platformCounts}
                      hasMoreUsers={hasMoreAdminUsers}
                      loadingMoreUsers={loadingMoreAdminUsers}
                      onLoadMoreUsers={handleLoadMoreAdminUsers}
                      hasMoreBookings={hasMoreAdminBookings}
                      loadingMoreBookings={loadingMoreAdminBookings}
                      onLoadMoreBookings={handleLoadMoreAdminBookings}
                      initialMode={adminViewMode}
                      onModeChange={setAdminViewMode}
                      loading={registrationsLoading}
                      error={registrationsError}
                      onRefresh={() => {
                        if (firebaseUser) {
                          void refreshPlatformCounts();
                        } else {
                          void loadAdminRegistrations();
                        }
                      }}
                      onReviewRegistration={handleReviewRegistration}
                      onArchiveDoctor={firebaseUser ? handleArchiveDoctor : undefined}
                      onRestoreArchivedDoctor={
                        firebaseUser ? handleRestoreArchivedDoctor : undefined
                      }
                      onDeleteArchivedDoctor={
                        firebaseUser ? handleDeleteArchivedDoctor : undefined
                      }
                      onCleanupUnregisteredCompanies={
                        firebaseUser
                          ? async () => {
                              const cleaned = await cleanupUnregisteredCompaniesForAdmin();
                              if (cleaned.deletedCount > 0) {
                                const supSet = new Set(cleaned.suppliers);
                                const labSet = new Set(cleaned.labs);
                                const mntSet = new Set(cleaned.maintenanceCompanies);
                                setWorkspace((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        suppliers: prev.suppliers.filter((s) => !supSet.has(s.id)),
                                        labs: prev.labs.filter((l) => !labSet.has(l.id)),
                                        maintenanceCompanies: prev.maintenanceCompanies.filter(
                                          (m) => !mntSet.has(m.id)
                                        ),
                                      }
                                    : prev
                                );
                              }
                              return { deletedCount: cleaned.deletedCount };
                            }
                          : undefined
                      }
                      onDeleteDirectoryCompany={
                        firebaseUser
                          ? async (collectionName, id) => {
                              await deleteFirestoreCompanyDirectoryEntry(collectionName, id);
                              setWorkspace((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      suppliers:
                                        collectionName === 'suppliers'
                                          ? prev.suppliers.filter((s) => s.id !== id)
                                          : prev.suppliers,
                                      labs:
                                        collectionName === 'labs'
                                          ? prev.labs.filter((l) => l.id !== id)
                                          : prev.labs,
                                      maintenanceCompanies:
                                        collectionName === 'maintenanceCompanies'
                                          ? prev.maintenanceCompanies.filter((m) => m.id !== id)
                                          : prev.maintenanceCompanies,
                                    }
                                  : prev
                              );
                            }
                          : undefined
                      }
                    />
                  )}
                  {activeSection === 'stats' &&
                    authUser?.role === 'doctor' &&
                    clinicPermissions.canViewFinancialStats && (
                      <ClinicStats
                        workspace={workspace}
                        currentUser={authUser}
                        onNavigate={handleSelectSection}
                        cloudExpenses={firebaseUser ? clinicExpenses : undefined}
                        cloudExpensesLoading={clinicExpensesLoading}
                        onAddCloudExpense={
                          firebaseUser && clinicPermissions.canManageExpenses
                            ? handleAddClinicExpense
                            : undefined
                        }
                        onDeleteCloudExpense={
                          firebaseUser && clinicPermissions.canManageExpenses
                            ? handleDeleteClinicExpense
                            : undefined
                        }
                      />
                    )}
                  {activeSection === 'bookings' && authUser?.role === 'doctor' && (
                    <BookingsManager
                      bookings={workspace.bookings}
                      clinicDoctors={clinicalDoctorsOnly}
                      currentDoctorName={isCurrentUserPracticingDoctor ? authUser?.fullName : undefined}
                      currentDoctorSpecialty={
                        isCurrentUserPracticingDoctor ? authUser?.specialty : undefined
                      }
                      searchQuery={globalSearch}
                      onOpenNewBooking={() => {
                        setBookingPrefill(null);
                        setDoctorBookingPrefill(null);
                        setBookingModalOpen(true);
                      }}
                      onSelectPatient={handleOpenPatientOverview}
                      onUpdateBookingStatus={handleUpdateBookingStatus}
                      onRescheduleBooking={handleRescheduleBooking}
                      onDeleteBooking={handleDeleteBooking}
                      canDeleteBookings={clinicPermissions.canDeleteBookings}
                      onOpenWhatsAppReminder={(booking, isConfirmation = true) =>
                        setWhatsAppTarget({ booking, isConfirmation })
                      }
                      hasMoreBookings={hasMoreBookings}
                      loadingMoreBookings={loadingMoreBookings}
                      onLoadMoreBookings={handleLoadMoreUserBookings}
                      soundEnabled={bookingSoundEnabled}
                      onToggleSound={handleToggleBookingSound}
                      onTestSound={handleTestBookingSound}
                      highlightedBookingId={highlightedBookingId}
                    />
                  )}
                  {activeSection === 'patients' && authUser?.role === 'doctor' && (
                    <PatientOverview
                      bookings={workspace.bookings}
                      labOrders={workspace.labOrders}
                      patientProfiles={patientProfiles}
                      patientSpecialtyFiles={patientSpecialtyFiles}
                      clinicDoctors={clinicalDoctorsOnly}
                      currentDoctorName={isCurrentUserPracticingDoctor ? authUser?.fullName : undefined}
                      currentDoctorSpecialty={
                        isCurrentUserPracticingDoctor ? authUser?.specialty : undefined
                      }
                      clinicName={authUser?.entityName}
                      clinicPhone={authUser?.phone}
                      clinicAddress={authUser?.clinicAddress}
                      isFirebaseSession={Boolean(firebaseUser)}
                      clinicOwnerId={effectiveClinicOwnerId || firebaseUser?.uid}
                      searchQuery={globalSearch}
                      initialPatientKey={selectedPatientKey}
                      canEditPayments={clinicPermissions.canEditPayments}
                      canEditClinicalRecords={clinicPermissions.canEditClinicalRecords}
                      onBookFollowUp={(prefill) => {
                        setDoctorBookingPrefill(null);
                        setBookingPrefill(prefill);
                        setBookingModalOpen(true);
                      }}
                      onUpdateBookingStatus={handleUpdateBookingStatus}
                      onUpdateBookingPayment={handleUpdateBookingPayment}
                      onUpdateBookingTreatmentSite={handleUpdateBookingTreatmentSite}
                      onUpdateBookingXrays={handleUpdateBookingXrays}
                      onUpdateBookingSpecialty={
                        clinicPermissions.canEditClinicalRecords
                          ? handleUpdateBookingSpecialty
                          : undefined
                      }
                      onUpdatePatientNationalId={handleUpdatePatientNationalId}
                      onSavePatientProfile={
                        clinicPermissions.canEditPayments
                          ? handleSavePatientProfile
                          : undefined
                      }
                      onSavePatientSpecialtyFile={
                        clinicPermissions.canEditClinicalRecords
                          ? handleSavePatientSpecialtyFile
                          : undefined
                      }
                      archivedPatientFiles={
                        clinicPermissions.canDeletePatientRecords ? archivedPatientFiles : []
                      }
                      onDeletePatientSpecialtyFile={
                        clinicPermissions.canDeletePatientRecords
                          ? handleDeletePatientSpecialtyFile
                          : undefined
                      }
                      onRestoreArchivedPatientFile={
                        clinicPermissions.canDeletePatientRecords
                          ? handleRestoreArchivedPatientFile
                          : undefined
                      }
                      onDeleteArchivedPatientFile={
                        clinicPermissions.canDeletePatientRecords
                          ? handleDeleteArchivedPatientFile
                          : undefined
                      }
                      onOpenWhatsAppReminder={(booking, isConfirmation = true) =>
                        setWhatsAppTarget({ booking, isConfirmation })
                      }
                    />
                  )}
                  {activeSection === 'suppliers' && allowedSections.includes('suppliers') && (
                    <SuppliersDirectory
                      suppliers={workspace.suppliers}
                      maintenanceCompanies={
                        authUser?.role === 'doctor' ? workspace.maintenanceCompanies : undefined
                      }
                      labs={authUser?.role === 'doctor' ? workspace.labs : undefined}
                      searchQuery={globalSearch}
                      reviews={serviceReviews}
                      currentUser={authUser}
                      currentUserId={authUser?.id}
                      canReview={canReviewServices}
                      supplyOrders={workspace.supplyOrders}
                      supplierView={supplierView}
                      onChangeSupplierView={setSupplierView}
                      alerts={authUser?.role === 'doctor' ? visibleClinicAlerts : undefined}
                      hasDismissedAlerts={dismissedAlertIds.length > 0}
                      onDismissAlert={(id) =>
                        setDismissedAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
                      }
                      onRestoreAlerts={() => setDismissedAlertIds([])}
                      onExecuteAlertAction={handleExecuteAlertAction}
                      onSaveReview={handleSaveServiceReview}
                      onDeleteReview={handleDeleteServiceReview}
                      onCreateSupplyOrder={handleCreateSupplyOrder}
                      onCreateMaintenanceTicket={
                        authUser?.role === 'doctor' ? handleCreateMaintenanceTicket : undefined
                      }
                      onCreateLabOrder={
                        authUser?.role === 'doctor' ? handleCreateLabOrder : undefined
                      }
                      onRenameSupplier={
                        authUser?.role === 'supplier' || authUser?.role === 'admin'
                          ? handleRenameSupplier
                          : undefined
                      }
                      onSaveSupplierCompany={
                        authUser?.role === 'supplier' ? handleSaveSupplierCompany : undefined
                      }
                      onUpdateCompanyTargetSpecialty={
                        authUser?.role === 'supplier' && firebaseUser
                          ? async (targetSpecialty) => {
                              await updateFirestoreUserProfile(firebaseUser.uid, {
                                role: authUser.role,
                                targetSpecialty,
                              });
                              setAuthUser((prev) =>
                                prev ? { ...prev, targetSpecialty } : prev
                              );
                            }
                          : undefined
                      }
                      onUpdateSupplyOrderStatus={
                        authUser?.role === 'supplier' || authUser?.role === 'admin'
                          ? handleUpdateSupplyStatus
                          : undefined
                      }
                    />
                  )}
                  {activeSection === 'maintenance' && allowedSections.includes('maintenance') && (
                    <MaintenanceDirectory
                      companies={workspace.maintenanceCompanies}
                      searchQuery={globalSearch}
                      reviews={serviceReviews}
                      currentUserId={authUser?.id}
                      canReview={canReviewServices}
                      onSaveReview={handleSaveServiceReview}
                      onDeleteReview={handleDeleteServiceReview}
                      onCreateTicket={handleCreateMaintenanceTicket}
                    />
                  )}
                  {activeSection === 'labs' && allowedSections.includes('labs') && (
                    <LabsDirectory
                      labs={workspace.labs}
                      searchQuery={globalSearch}
                      reviews={serviceReviews}
                      currentUserId={authUser?.id}
                      canReview={canReviewServices}
                      onSaveReview={handleSaveServiceReview}
                      onDeleteReview={handleDeleteServiceReview}
                      onCreateLabOrder={handleCreateLabOrder}
                    />
                  )}
                  {activeSection === 'requests' && allowedSections.includes('requests') && (
                    <RequestsTracker
                      supplyOrders={workspace.supplyOrders}
                      maintenanceTickets={workspace.maintenanceTickets}
                      labOrders={workspace.labOrders}
                      suppliers={workspace.suppliers}
                      initialTab={requestsTab}
                      allowedTabs={
                        authUser?.role === 'supplier'
                          ? ['supplies']
                          : authUser?.role === 'lab' ||
                              (authUser?.role === 'company' && authUser.companyType === 'lab')
                            ? ['labs']
                            : authUser?.role === 'maintenance' ||
                                (authUser?.role === 'company' && authUser.companyType !== 'lab')
                              ? ['maintenance']
                              : ['supplies', 'maintenance', 'labs']
                      }
                      canUpdateSupplyStatus={
                        authUser?.role === 'supplier' || authUser?.role === 'admin'
                      }
                      onUpdateSupplyStatus={handleUpdateSupplyStatus}
                      onUpdateMaintenanceStatus={handleUpdateMaintenanceStatus}
                      onUpdateLabStatus={handleUpdateLabStatus}
                    />
                  )}
                  {activeSection === 'development' &&
                    authUser?.role === 'doctor' &&
                    clinicPermissions.canAccessDevelopment && (
                      <ClinicDevelopmentHub
                        currentUser={authUser}
                        onNavigate={handleSelectSection}
                        onSaveProfile={handleSaveUserProfile}
                      />
                    )}
                </>
              ) : null}
            </main>

            {workspace && !loading && !error && authUser?.role === 'doctor' && (
              <BottomClinicDock
                workspace={workspace}
                currentUser={authUser}
                activeSection={activeSection}
                alertCount={visibleClinicAlerts.length}
                clinicDoctorsCount={clinicDoctors.length}
                pendingStaffRequestsCount={pendingClinicStaffCount}
                onNavigate={handleSelectSection}
                onOpenProfile={() =>
                  setProfileUpgradeModal({ open: true, mode: 'profile' })
                }
                onOpenUpgrade={() => handleSelectSection('development')}
              />
            )}

            {workspace &&
              !loading &&
              !error &&
              (authUser?.role === 'supplier' ||
                authUser?.role === 'lab' ||
                authUser?.role === 'maintenance' ||
                authUser?.role === 'company') && (
                <BottomCompanyDock
                  workspace={workspace}
                  currentUser={authUser}
                  activeSection={activeSection}
                  supplierView={supplierView}
                  onNavigate={(section) => {
                    if (section === 'suppliers') setSupplierView('catalog');
                    handleSelectSection(section);
                  }}
                  onOpenNewOrders={(tab) => {
                    setRequestsTab(tab);
                    handleSelectSection('requests');
                  }}
                  onOpenSupplierInventory={() => {
                    setSupplierView('inventory');
                    handleSelectSection('suppliers');
                  }}
                  onOpenSupplierAnalytics={() => {
                    setSupplierView('analytics');
                    handleSelectSection('suppliers');
                  }}
                  onOpenAccountSettings={() => openAuthSidePanel(authUser.role)}
                  onOpenSupport={() => setContactAdminOpen(true)}
                />
              )}
            {workspace && !loading && !error && !authUser && activeSection === 'home' && (
              <BottomVisitorDock
                specialtiesCount={visitorHomeState.specialtiesCount}
                showingResults={visitorHomeState.showingResults}
                trackerOpen={trackerModal.open}
                onFocusSearch={() =>
                  setVisitorAction((prev) => ({
                    type: 'focus-search',
                    seq: (prev?.seq ?? 0) + 1,
                  }))
                }
                onOpenBookingTracker={() =>
                  setTrackerModal({ open: true, code: '', phoneLast4: '' })
                }
                onQuickBook={() => {
                  setBookingPrefill(null);
                  setDoctorBookingPrefill(null);
                  setBookingModalOpen(true);
                }}
                onOpenAccountAuth={() => openAuthSidePanel('doctor')}
                onOpenContact={() => setContactAdminOpen(true)}
              />
            )}
          </div>
        </div>
      </div>

      {workspace && (
        <BookingModal
          isOpen={bookingModalOpen}
          onClose={() => {
            setBookingModalOpen(false);
            setBookingPrefill(null);
            setDoctorBookingPrefill(null);
          }}
          existingBookings={workspace.bookings}
          bookedSlots={publicBookedSlots}
          clinicDoctors={clinicalDoctorsOnly}
          registeredDoctors={allRegisteredDoctors}
          prefillPatient={bookingPrefill}
          prefillDoctor={doctorBookingPrefill}
          patientMode={!authUser || Boolean(doctorBookingPrefill)}
          defaultDoctorName={
            isCurrentUserPracticingDoctor && authUser
              ? authUser.specialty
                ? `${authUser.fullName} — ${authUser.specialty}`
                : authUser.fullName
              : undefined
          }
          defaultDoctorSpecialty={isCurrentUserPracticingDoctor ? authUser?.specialty : undefined}
          onSubmit={handleCreateBooking}
          onTriggerWhatsAppReminder={(booking) =>
            setWhatsAppTarget({ booking, isConfirmation: true })
          }
          onOpenTracking={(code, phoneLast4) =>
            setTrackerModal({ open: true, code, phoneLast4 })
          }
        />
      )}

      <BookingTrackerModal
        isOpen={trackerModal.open}
        initialCode={trackerModal.code}
        initialPhoneLast4={trackerModal.phoneLast4}
        onClose={() => setTrackerModal({ open: false, code: '', phoneLast4: '' })}
      />

      <WhatsAppReminderModal
        booking={whatsAppTarget?.booking || null}
        isConfirmation={whatsAppTarget?.isConfirmation ?? true}
        onClose={() => setWhatsAppTarget(null)}
        onMarkSent={handleMarkWhatsAppSent}
      />

      <ShareAppModal isOpen={shareModalOpen} onClose={() => setShareModalOpen(false)} />

      <GooglePlayGuideModal isOpen={playGuideOpen} onClose={() => setPlayGuideOpen(false)} />

      <ContactAdminModal
        isOpen={contactAdminOpen}
        currentUser={authUser}
        adminEmail={ADMIN_BOOTSTRAP_EMAIL}
        onClose={() => setContactAdminOpen(false)}
      />

      <AccountSidePanel
        isOpen={authPanelOpen}
        initialRole={authInitialRole}
        currentUser={authUser}
        authNotice={authNotice}
        isCloudSynced={Boolean(firebaseUser)}
        clinicDoctorsCount={clinicDoctors.length}
        pendingStaffRequestsCount={pendingClinicStaffCount}
        availableClinics={availableClinics}
        ownClinicApproved={ownClinicApproved}
        ownClinicName={ownEntityName}
        clinicMemberships={clinicMemberships}
        switchingClinicOwnerId={switchingClinicOwnerId}
        onSwitchClinic={firebaseUser ? handleSwitchClinic : undefined}
        onOpenClinicProfile={() =>
          setProfileUpgradeModal({ open: true, mode: 'profile' })
        }
        onClose={() => {
          setAuthPanelOpen(false);
          setAuthNotice('');
        }}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailRegister={handleEmailRegister}
        onUpdateProfile={firebaseUser ? handleSaveUserProfile : undefined}
        onLogout={handleLogout}
        onNavigateWorkspace={(section, reqTab) => {
          if (!allowedSections.includes(section)) return;
          if (reqTab) setRequestsTab(reqTab);
          setActiveSection(section);
        }}
      />

      {authUser?.role === 'doctor' && (
        <DoctorProfileAndUpgradeModal
          isOpen={profileUpgradeModal.open}
          initialMode={profileUpgradeModal.mode}
          currentUser={authUser}
          clinicDoctors={clinicDoctors}
          onClose={() =>
            setProfileUpgradeModal((prev) => ({ ...prev, open: false }))
          }
          onSaveProfile={handleSaveUserProfile}
          onSaveClinicDoctor={
            firebaseUser && clinicPermissions.canManageTeam
              ? handleSaveClinicDoctor
              : undefined
          }
          onUpdateClinicDoctorApproval={
            firebaseUser && clinicPermissions.canManageTeam
              ? handleUpdateClinicDoctorApproval
              : undefined
          }
          onDeleteClinicDoctor={
            firebaseUser && clinicPermissions.canManageTeam
              ? handleDeleteClinicDoctor
              : undefined
          }
        />
      )}
      {authUser?.role === 'doctor' && incomingBookingAlert && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-4 right-4 z-[60] mx-auto max-w-md overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-2xl ring-2 ring-amber-400/40 sm:right-auto"
        >
          <div className="flex items-start gap-3 bg-gradient-to-l from-amber-50 to-white p-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-extrabold text-amber-950">
                  {incomingBookingAlert.status === 'في الانتظار'
                    ? 'طلب حجز جديد للعيادة'
                    : 'حجز إلكتروني جديد مؤكد'}
                </p>
                <button
                  type="button"
                  onClick={() => setIncomingBookingAlert(null)}
                  aria-label="إغلاق التنبيه"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm font-bold text-slate-900">
                المريض: {incomingBookingAlert.patientName}
              </p>
              <p className="text-[11px] text-slate-600">
                <span className="font-mono font-semibold tabular-nums">
                  {incomingBookingAlert.date} · {incomingBookingAlert.timeSlot}
                </span>{' '}
                · {incomingBookingAlert.doctorName.split('—')[0].trim()}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                {incomingBookingAlert.status === 'في الانتظار' && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = incomingBookingAlert.id;
                      void handleUpdateBookingStatus(targetId, 'مؤكد');
                      setIncomingBookingAlert(null);
                      setActiveSection('bookings');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>تأكيد الطلب</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHighlightedBookingId(incomingBookingAlert.id);
                    setActiveSection('bookings');
                    setIncomingBookingAlert(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>عرض في حجوزات اليوم</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <PWAAutoInstallBanner />
      <OfflineIndicator />
    </div>
  );
}
