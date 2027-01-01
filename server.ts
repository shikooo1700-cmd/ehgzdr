import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { INITIAL_WORKSPACE_DATA } from './src/data/seedData.ts';
import type {
  AccountApprovalStatus,
  AuthUser,
  BookingStatus,
  DoctorProfile,
  LabOrder,
  LabOrderStatus,
  MaintenanceStatus,
  MaintenanceTicket,
  PatientBooking,
  SupplyOrder,
  SupplyOrderStatus,
  UserRole,
  WorkspaceData,
} from './src/types/dental.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'workspace.json');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const XRAYS_DIR = path.join(DATA_DIR, 'xrays');
const PRODUCTS_DIR = path.join(DATA_DIR, 'products');

interface StoredUser extends AuthUser {
  passwordHash: string;
  salt: string;
}

interface AuthStore {
  users: StoredUser[];
  sessions: Record<string, string>;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function createStoredUser(
  data: Omit<AuthUser, 'id' | 'createdAt'> & {
    id: string;
    password: string;
    approvalStatus?: AccountApprovalStatus;
  }
): StoredUser {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id: data.id,
    role: data.role,
    fullName: data.fullName,
    entityName: data.entityName,
    email: data.email.toLowerCase(),
    phone: data.phone,
    clinicType: data.clinicType,
    companyType: data.companyType,
    approvalStatus: data.approvalStatus || 'pending',
    reviewedAt: data.reviewedAt,
    rejectionReason: data.rejectionReason,
    createdAt: new Date().toISOString(),
    salt,
    passwordHash: hashPassword(data.password, salt),
  };
}

function getLocalDateIso(offsetDays = 0): string {
  const base = new Date();
  base.setDate(base.getDate() + offsetDays);
  const year = base.getFullYear();
  const month = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getSeededDefaultUsers(): StoredUser[] {
  const now = new Date().toISOString();
  return [
    createStoredUser({
      id: 'usr-admin-1',
      role: 'admin',
      fullName: 'إدارة المنصة (الأدمن)',
      entityName: 'إدارة احجز',
      email: 'admin@sanad.dental',
      phone: '01000000000',
      password: '123456',
      approvalStatus: 'approved',
      reviewedAt: now,
    }),
  ];
}

let dataDirsReady = false;
let cachedAuthStore: AuthStore | null = null;
let authWriteQueue: Promise<void> = Promise.resolve();
let cachedDb: WorkspaceData | null = null;
let dbWriteQueue: Promise<void> = Promise.resolve();

function ensureDataDirsSync(): void {
  if (dataDirsReady) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(XRAYS_DIR)) {
    fs.mkdirSync(XRAYS_DIR, { recursive: true });
  }
  if (!fs.existsSync(PRODUCTS_DIR)) {
    fs.mkdirSync(PRODUCTS_DIR, { recursive: true });
  }
  dataDirsReady = true;
}

function queueAuthWrite(store: AuthStore): void {
  ensureDataDirsSync();
  const serialized = JSON.stringify(store, null, 2);
  authWriteQueue = authWriteQueue
    .then(() => fs.promises.writeFile(AUTH_FILE, serialized, 'utf-8'))
    .catch((err) => {
      console.error('Failed to persist auth store:', err);
    });
}

function queueDbWrite(data: WorkspaceData): void {
  ensureDataDirsSync();
  const serialized = JSON.stringify(data, null, 2);
  dbWriteQueue = dbWriteQueue
    .then(() => fs.promises.writeFile(DB_FILE, serialized, 'utf-8'))
    .catch((err) => {
      console.error('Failed to persist workspace store:', err);
    });
}

function ensureAuthStore(): AuthStore {
  if (cachedAuthStore) {
    return cachedAuthStore;
  }
  ensureDataDirsSync();
  if (!fs.existsSync(AUTH_FILE)) {
    const initial: AuthStore = {
      users: getSeededDefaultUsers(),
      sessions: {},
    };
    cachedAuthStore = initial;
    queueAuthWrite(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as AuthStore;
    let dirty = false;
    const removedSeededUserIds = new Set(['usr-doc-1', 'usr-comp-1', 'usr-sup-1']);

    const filteredUsers = parsed.users.filter((u) => !removedSeededUserIds.has(u.id));
    if (filteredUsers.length !== parsed.users.length) {
      parsed.users = filteredUsers;
      dirty = true;
    }

    if (parsed.sessions && typeof parsed.sessions === 'object') {
      for (const [token, uid] of Object.entries(parsed.sessions)) {
        if (removedSeededUserIds.has(uid)) {
          delete parsed.sessions[token];
          dirty = true;
        }
      }
    }

    parsed.users = parsed.users.map((u) => {
      if (!u.approvalStatus) {
        dirty = true;
        return {
          ...u,
          approvalStatus: 'approved',
        };
      }
      return u;
    });

    if (!parsed.users.some((u) => u.email === 'admin@sanad.dental' || u.role === 'admin')) {
      const adminSeed = getSeededDefaultUsers()[0];
      parsed.users.unshift(adminSeed);
      dirty = true;
    }

    cachedAuthStore = parsed;
    if (dirty) {
      queueAuthWrite(parsed);
    }
    return parsed;
  } catch {
    const fallback: AuthStore = { users: getSeededDefaultUsers(), sessions: {} };
    cachedAuthStore = fallback;
    queueAuthWrite(fallback);
    return fallback;
  }
}

function saveAuthStore(store: AuthStore): void {
  cachedAuthStore = store;
  queueAuthWrite(store);
}

function toPublicUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    role: u.role,
    fullName: u.fullName,
    entityName: u.entityName,
    email: u.email,
    phone: u.phone,
    clinicType: u.clinicType,
    companyType: u.companyType,
    approvalStatus: u.approvalStatus || 'approved',
    reviewedAt: u.reviewedAt,
    rejectionReason: u.rejectionReason,
    createdAt: u.createdAt,
  };
}

function getBearerUser(req: express.Request): StoredUser | null {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const store = ensureAuthStore();
  const userId = store.sessions[token];
  if (!userId) return null;
  const found = store.users.find((u) => u.id === userId) ?? null;
  if (!found || (found.approvalStatus && found.approvalStatus !== 'approved')) {
    return null;
  }
  return found;
}

function normalizeDoctorBaseName(name: string): string {
  return name
    .split('—')[0]
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\bدكتور\b|\bد\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function bookingBelongsToDoctor(booking: PatientBooking, user: AuthUser): boolean {
  if (booking.ownerId) {
    return booking.ownerId === user.id;
  }
  const docBase = normalizeDoctorBaseName(booking.doctorName || '');
  const userBase = normalizeDoctorBaseName(user.fullName || '');
  return Boolean(docBase && userBase && (docBase === userBase || docBase.includes(userBase) || userBase.includes(docBase)));
}

function getApprovedLocalDoctors(): DoctorProfile[] {
  const store = ensureAuthStore();
  return store.users
    .filter((u) => u.role === 'doctor' && (u.approvalStatus || 'approved') === 'approved')
    .map((u) => {
      const specialty = (u.specialty || 'أسنان').trim();
      const baseName = u.fullName.includes('—') ? u.fullName.split('—')[0].trim() : u.fullName.trim();
      const clinicName = u.entityName?.trim() || `عيادة ${baseName}`;
      return {
        id: `local_doc_${u.id}`,
        ownerId: u.id,
        fullLabel: `${baseName} — ${specialty}`,
        name: baseName,
        title: `طبيب ${specialty}`,
        specialty,
        clinicName,
        city: 'القاهرة',
        area: clinicName,
        chairNumber: 'عيادة 1',
        experienceYears: 5,
        consultationFee: 350,
        rating: 5,
        reviewCount: 0,
        workingDays: 'السبت — الخميس',
        workingHours: '10:00 ص — 08:00 م',
        languages: ['العربية', 'الإنجليزية'],
        qualifications: `${specialty} · ${clinicName}`,
        bio: `رعاية طبية تشخيصية وعلاجية في تخصص ${specialty} ضمن ${clinicName}.`,
        phone: '',
      };
    });
}

function sanitizeBookingsForPublic(bookings: PatientBooking[]): PatientBooking[] {
  return bookings.map((b) => ({
    id: b.id,
    patientName: '',
    patientPhone: '',
    doctorName: b.doctorName,
    chairNumber: b.chairNumber,
    date: b.date,
    timeSlot: b.timeSlot,
    procedure: '',
    status: b.status,
    source: 'حجز إلكتروني',
    createdAt: b.createdAt,
  }));
}

function estimateDefaultCost(procedure: string): number {
  const p = procedure.toLowerCase();
  if (p.includes('زراعة')) return 9500;
  if (p.includes('زيركونيا') || p.includes('تاج') || p.includes('تركيب')) return 4200;
  if (p.includes('جذور') || p.includes('عصب')) return 2600;
  if (p.includes('تقويم')) return 1200;
  if (p.includes('تنظيف') || p.includes('تبييض')) return 1800;
  if (p.includes('حشو')) return 950;
  return 500;
}

function ensureDb(): WorkspaceData {
  if (cachedDb) {
    return cachedDb;
  }
  ensureDataDirsSync();
  if (!fs.existsSync(DB_FILE)) {
    const initial = structuredClone(INITIAL_WORKSPACE_DATA);
    cachedDb = initial;
    queueDbWrite(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceData;
    let dirty = false;
    const legacyChairMap: Record<string, string> = {
      'غرفة ١ — كرسي رئيسي': 'عيادة 1',
      'غرفة ٢ — وحدة الجراحة': 'عيادة 2',
      'غرفة ٣ — وحدة التقويم': 'عيادة 3',
    };
    const legacyDefaultSupplierIds = new Set([
      'sup-1',
      'sup-2',
      'sup-3',
      'sup-4',
      'sup-5',
      'sup-6',
      'sup-7',
      'sup-8',
      'sup-9',
      'sup-10',
    ]);
    const removedCompanyNames = [
      'الافق الذهبي',
      'افق ذهبي',
      'ميديكال برو',
      'دلتا دنت',
      'gold horizon',
      'goldhorizon',
      'medical pro',
      'medicalpro',
      'delta dent',
      'deltadent',
    ];
    const isRemovedCompanyName = (name?: string): boolean => {
      if (typeof name !== 'string') return false;
      const norm = name
        .trim()
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/\s+/g, ' ');
      return removedCompanyNames.some((target) => norm.includes(target));
    };
    const rawSuppliers = Array.isArray(parsed.suppliers) ? parsed.suppliers : [];
    parsed.suppliers = rawSuppliers.filter(
      (s) =>
        !legacyDefaultSupplierIds.has(s.id) &&
        Boolean(s.ownerId?.trim()) &&
        !isRemovedCompanyName(s.name)
    );
    if (parsed.suppliers.length !== rawSuppliers.length) {
      dirty = true;
    }
    const legacyDefaultMaintenanceIds = new Set([
      'mnt-1',
      'mnt-2',
      'mnt-3',
      'mnt-4',
      'mnt-5',
      'mnt-6',
      'mnt-7',
      'mnt-8',
      'mnt-9',
      'mnt-10',
    ]);
    const rawMaintenance = Array.isArray(parsed.maintenanceCompanies)
      ? parsed.maintenanceCompanies
      : [];
    parsed.maintenanceCompanies = rawMaintenance.filter(
      (m) =>
        !legacyDefaultMaintenanceIds.has(m.id) &&
        Boolean(m.ownerId?.trim()) &&
        !isRemovedCompanyName(m.name)
    );
    if (parsed.maintenanceCompanies.length !== rawMaintenance.length) {
      dirty = true;
    }
    const legacyDefaultLabIds = new Set([
      'lab-1',
      'lab-2',
      'lab-3',
      'lab-4',
      'lab-5',
      'lab-6',
      'lab-7',
      'lab-8',
      'lab-9',
      'lab-10',
    ]);
    const rawLabs = Array.isArray(parsed.labs) ? parsed.labs : [];
    parsed.labs = rawLabs.filter(
      (l) =>
        !legacyDefaultLabIds.has(l.id) &&
        Boolean(l.ownerId?.trim()) &&
        !isRemovedCompanyName(l.name)
    );
    if (parsed.labs.length !== rawLabs.length) {
      dirty = true;
    }
    parsed.supplyOrders = Array.isArray(parsed.supplyOrders) ? parsed.supplyOrders : [];
    parsed.maintenanceTickets = Array.isArray(parsed.maintenanceTickets)
      ? parsed.maintenanceTickets
      : [];
    parsed.labOrders = Array.isArray(parsed.labOrders) ? parsed.labOrders : [];
    parsed.bookings = (Array.isArray(parsed.bookings) ? parsed.bookings : []).map((b) => {
      const mappedChair = legacyChairMap[b.chairNumber];
      const hasFinancials = typeof b.treatmentCost === 'number' && typeof b.paidAmount === 'number';
      if (hasFinancials && !mappedChair) {
        return b;
      }
      dirty = true;
      const treatmentCost =
        typeof b.treatmentCost === 'number'
          ? b.treatmentCost
          : estimateDefaultCost(b.procedure);
      const paidAmount =
        typeof b.paidAmount === 'number'
          ? b.paidAmount
          : b.status === 'مكتمل'
          ? treatmentCost
          : 0;
      return {
        ...b,
        chairNumber: mappedChair || b.chairNumber,
        treatmentCost,
        paidAmount,
      };
    });
    cachedDb = parsed;
    if (dirty) {
      queueDbWrite(parsed);
    }
    return parsed;
  } catch {
    const fallback = structuredClone(INITIAL_WORKSPACE_DATA);
    cachedDb = fallback;
    queueDbWrite(fallback);
    return fallback;
  }
}

function saveDb(data: WorkspaceData): void {
  cachedDb = data;
  queueDbWrite(data);
}

ensureDataDirsSync();
ensureAuthStore();
ensureDb();

const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use((err: { type?: string; status?: number }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      res.status(413).json({ error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر (حتى 5 ميجابايت).' });
      return;
    }
    next(err);
  });
  app.use(
    '/uploads/xrays',
    express.static(XRAYS_DIR, {
      maxAge: '365d',
      immutable: true,
    })
  );
  app.use('/uploads/xrays', (_req, res) => {
    res.status(404).json({ error: 'ملف الأشعة غير موجود على الخادم.' });
  });
  app.use(
    '/uploads/products',
    express.static(PRODUCTS_DIR, {
      maxAge: '365d',
      immutable: true,
    })
  );
  app.use('/uploads/products', (_req, res) => {
    res.status(404).json({ error: 'ملف الصورة غير موجود على الخادم.' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/time', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      nowMs: Date.now(),
      serverUtcIso: new Date().toISOString(),
    });
  });

  app.get('/api/auth/me', (_req, res) => {
    res.status(401).json({ error: 'تسجيل الدخول متاح عبر حسابات Google فقط.' });
  });

  app.post('/api/auth/login', (_req, res) => {
    res.status(403).json({ error: 'تسجيل الدخول متاح عبر حسابات Google فقط.' });
  });

  app.post('/api/auth/register', (_req, res) => {
    res.status(403).json({ error: 'تسجيل الحسابات الجديدة متاح عبر حسابات Google فقط.' });
  });

  app.get('/api/admin/registrations', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة للأدمن فقط.' });
      return;
    }
    const store = ensureAuthStore();
    const orderRank: Record<AccountApprovalStatus, number> = {
      pending: 0,
      approved: 1,
      rejected: 2,
    };
    const registrations = store.users
      .filter((u) => u.role !== 'admin')
      .map(toPublicUser)
      .sort((a, b) => {
        const rankDiff =
          orderRank[a.approvalStatus || 'approved'] - orderRank[b.approvalStatus || 'approved'];
        if (rankDiff !== 0) return rankDiff;
        return b.createdAt.localeCompare(a.createdAt);
      });
    res.json({ registrations });
  });

  app.patch('/api/admin/registrations/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة للأدمن فقط.' });
      return;
    }
    const { id } = req.params;
    const body = req.body as { action?: 'approve' | 'reject'; rejectionReason?: string };
    if (body.action !== 'approve' && body.action !== 'reject') {
      res.status(400).json({ error: 'يرجى تحديد إجراء صحيح (موافقة أو رفض).' });
      return;
    }

    const store = ensureAuthStore();
    const idx = store.users.findIndex((u) => u.id === id && u.role !== 'admin');
    if (idx === -1) {
      res.status(404).json({ error: 'طلب التسجيل غير موجود.' });
      return;
    }

    const target = store.users[idx];
    const nextStatus: AccountApprovalStatus = body.action === 'approve' ? 'approved' : 'rejected';
    target.approvalStatus = nextStatus;
    target.reviewedAt = new Date().toISOString();
    if (nextStatus === 'rejected') {
      target.rejectionReason = body.rejectionReason?.trim().slice(0, 300) || undefined;
      for (const [token, uid] of Object.entries(store.sessions)) {
        if (uid === target.id) {
          delete store.sessions[token];
        }
      }
    } else {
      target.rejectionReason = undefined;
    }

    saveAuthStore(store);
    res.json({ user: toPublicUser(target) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const store = ensureAuthStore();
      delete store.sessions[token];
      saveAuthStore(store);
    }
    res.json({ ok: true });
  });

  app.get('/api/workspace', (req, res) => {
    const db = ensureDb();
    const user = getBearerUser(req);
    const registeredDoctors = getApprovedLocalDoctors();

    if (!user || user.role === 'admin') {
      res.json({
        suppliers: db.suppliers,
        maintenanceCompanies: db.maintenanceCompanies,
        labs: db.labs,
        bookings: sanitizeBookingsForPublic(db.bookings),
        supplyOrders: [],
        maintenanceTickets: [],
        labOrders: [],
        registeredDoctors,
      } satisfies WorkspaceData);
      return;
    }

    if (user.role === 'doctor') {
      const doctorBookings = db.bookings.filter((b) => bookingBelongsToDoctor(b, user));
      const doctorSupplyOrders = db.supplyOrders.filter((o) => o.ownerId === user.id);
      const doctorTickets = db.maintenanceTickets.filter((t) => t.ownerId === user.id);
      const doctorLabOrders = db.labOrders.filter((l) => l.ownerId === user.id);
      res.json({
        suppliers: db.suppliers,
        maintenanceCompanies: db.maintenanceCompanies,
        labs: db.labs,
        bookings: doctorBookings,
        supplyOrders: doctorSupplyOrders,
        maintenanceTickets: doctorTickets,
        labOrders: doctorLabOrders,
        registeredDoctors,
      } satisfies WorkspaceData);
      return;
    }

    if (user.role === 'lab' || (user.role === 'company' && user.companyType === 'lab')) {
      res.json({
        suppliers: db.suppliers,
        maintenanceCompanies: db.maintenanceCompanies,
        labs: db.labs,
        bookings: sanitizeBookingsForPublic(db.bookings),
        supplyOrders: [],
        maintenanceTickets: [],
        labOrders: db.labOrders,
        registeredDoctors,
      } satisfies WorkspaceData);
      return;
    }

    if (user.role === 'maintenance' || user.role === 'company') {
      res.json({
        suppliers: db.suppliers,
        maintenanceCompanies: db.maintenanceCompanies,
        labs: db.labs,
        bookings: sanitizeBookingsForPublic(db.bookings),
        supplyOrders: [],
        maintenanceTickets: db.maintenanceTickets,
        labOrders: [],
        registeredDoctors,
      } satisfies WorkspaceData);
      return;
    }

    res.json({
      suppliers: db.suppliers,
      maintenanceCompanies: db.maintenanceCompanies,
      labs: db.labs,
      bookings: sanitizeBookingsForPublic(db.bookings),
      supplyOrders: db.supplyOrders,
      maintenanceTickets: [],
      labOrders: [],
      registeredDoctors,
    } satisfies WorkspaceData);
  });

  function detectImageExtFromBuffer(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'jpg';
    }
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return 'png';
    }
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }
    return null;
  }

  app.post('/api/uploads/xray', async (req, res) => {
    const body = req.body as { dataUrl?: string };
    const dataUrl = typeof body?.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = /^data:([^;,]*);base64,([\s\S]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير صالحة. يرجى رفع صورة JPG أو PNG أو WebP.' });
      return;
    }
    const rawMime = match[1].trim().toLowerCase();
    const base64Payload = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0) {
      res.status(400).json({ error: 'ملف الصورة فارغ أو تالف.' });
      return;
    }
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم صورة الأشعة يجب ألا يتجاوز 5 ميجابايت.' });
      return;
    }

    const mimeExtMap: Record<string, 'jpg' | 'png' | 'webp'> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/pjpeg': 'jpg',
      'image/png': 'png',
      'image/x-png': 'png',
      'image/webp': 'webp',
    };
    const detectedExt = detectImageExtFromBuffer(buffer);
    const ext =
      mimeExtMap[rawMime] ||
      ((!rawMime || rawMime === 'application/octet-stream') ? detectedExt : null);
    if (!ext || !detectedExt) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. يرجى رفع صورة JPG أو PNG أو WebP صالحة.' });
      return;
    }

    try {
      ensureDataDirsSync();
      const filename = `xray-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${detectedExt}`;
      await fs.promises.writeFile(path.join(XRAYS_DIR, filename), buffer);
      res.status(201).json({ url: `/uploads/xrays/${filename}` });
    } catch (err) {
      console.error('Failed to save uploaded xray:', err);
      res.status(500).json({ error: 'تعذر حفظ صورة الأشعة على الخادم. يرجى المحاولة مرة أخرى.' });
    }
  });

  app.post('/api/uploads/product-image', async (req, res) => {
    const body = req.body as { dataUrl?: string };
    const dataUrl = body.dataUrl?.trim() || '';
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. يرجى رفع صورة JPG أو PNG أو WebP.' });
      return;
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم صورة المنتج يجب ألا يتجاوز 5 ميجابايت.' });
      return;
    }
    ensureDataDirsSync();
    const filename = `prod-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(PRODUCTS_DIR, filename), buffer);
    res.status(201).json({ url: `/uploads/products/${filename}` });
  });

  app.post('/api/bookings', (req, res) => {
    const db = ensureDb();
    const authUser = getBearerUser(req);
    const body = req.body as Partial<PatientBooking>;
    if (!body.patientName || !body.patientPhone || !body.date || !body.timeSlot || !body.doctorName) {
      res.status(400).json({ error: 'يرجى استكمال اسم المريض ورقم الهاتف والطبيب والموعد.' });
      return;
    }

    const visitType =
      body.visitType === 'متابعة' || body.visitType === 'كشف جديد' ? body.visitType : undefined;
    const procedure = body.procedure?.trim() || visitType || 'كشف وتشخيص';
    const treatmentCost =
      typeof body.treatmentCost === 'number' && !Number.isNaN(body.treatmentCost)
        ? Math.max(0, body.treatmentCost)
        : estimateDefaultCost(procedure);
    const paidAmount =
      typeof body.paidAmount === 'number' && !Number.isNaN(body.paidAmount)
        ? Math.max(0, Math.min(treatmentCost, body.paidAmount))
        : 0;

    const newBooking: PatientBooking = {
      id: `bk-${Date.now()}`,
      ...(authUser?.role === 'doctor' ? { ownerId: authUser.id } : {}),
      patientName: body.patientName.trim(),
      patientPhone: body.patientPhone.trim(),
      patientNationalId:
        typeof body.patientNationalId === 'string' && body.patientNationalId.trim()
          ? body.patientNationalId.trim().slice(0, 30)
          : undefined,
      patientAge: body.patientAge,
      doctorName: body.doctorName,
      specialty:
        typeof body.specialty === 'string' && body.specialty.trim()
          ? body.specialty.trim().slice(0, 100)
          : undefined,
      chairNumber: body.chairNumber || 'عيادة 1',
      date: body.date,
      timeSlot: body.timeSlot,
      visitType,
      procedure,
      treatmentSite: body.treatmentSite?.trim().slice(0, 120) || undefined,
      treatmentTeeth: Array.isArray(body.treatmentTeeth)
        ? body.treatmentTeeth
            .filter((n): n is number => typeof n === 'number' && n >= 11 && n <= 85)
            .slice(0, 32)
        : undefined,
      treatmentColor:
        typeof body.treatmentColor === 'string' && body.treatmentColor.trim()
          ? body.treatmentColor.trim().slice(0, 20)
          : undefined,
      treatmentCost,
      paidAmount,
      status: body.status || 'مؤكد',
      source: body.source || 'استقبال العيادة',
      notes: body.notes?.trim() || '',
      whatsappReminderSent: Boolean(body.whatsappReminderSent),
      whatsappReminderSentAt: body.whatsappReminderSent ? new Date().toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };

    db.bookings.unshift(newBooking);
    saveDb(db);
    res.status(201).json(newBooking);
  });

  app.patch('/api/bookings/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser || authUser.role !== 'doctor') {
      res.status(401).json({ error: 'يجب تسجيل الدخول كطبيب لتعديل بيانات العيادة.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.bookings.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'الحجز غير موجود.' });
      return;
    }
    if (!bookingBelongsToDoctor(db.bookings[idx], authUser)) {
      res.status(403).json({ error: 'غير مصرح لك بتعديل حجوزات عيادة طبيب آخر.' });
      return;
    }

    const body = req.body as Partial<PatientBooking> & { status?: BookingStatus };
    if (
      db.bookings[idx].status === 'ملغي' &&
      (body.date !== undefined || body.timeSlot !== undefined)
    ) {
      res.status(400).json({ error: 'لا يمكن تعديل موعد حجز ملغي.' });
      return;
    }
    const sanitizedBody: Partial<PatientBooking> = { ...body };
    if (body.date !== undefined) {
      const cleanDate = typeof body.date === 'string' ? body.date.trim() : '';
      if (!/^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(cleanDate)) {
        res.status(400).json({ error: 'صيغة التاريخ غير صالحة.' });
        return;
      }
      sanitizedBody.date = cleanDate;
    }
    if (body.timeSlot !== undefined) {
      const cleanTime = typeof body.timeSlot === 'string' ? body.timeSlot.trim() : '';
      if (!/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(cleanTime)) {
        res.status(400).json({ error: 'صيغة الوقت غير صالحة.' });
        return;
      }
      sanitizedBody.timeSlot = cleanTime;
    }
    if (typeof body.patientNationalId === 'string') {
      sanitizedBody.patientNationalId = body.patientNationalId.trim().slice(0, 30);
    }
    if (typeof body.treatmentSite === 'string') {
      sanitizedBody.treatmentSite = body.treatmentSite.trim().slice(0, 120);
    }
    if (Array.isArray(body.treatmentTeeth)) {
      sanitizedBody.treatmentTeeth = body.treatmentTeeth
        .filter((n): n is number => typeof n === 'number' && n >= 11 && n <= 85)
        .slice(0, 32);
    }
    if (typeof body.treatmentColor === 'string') {
      sanitizedBody.treatmentColor = body.treatmentColor.trim().slice(0, 20);
    }
    if (typeof body.specialty === 'string') {
      const cleanSpec = body.specialty.trim().slice(0, 100);
      sanitizedBody.specialty = cleanSpec || undefined;
    }
    if (body.procedure !== undefined) {
      const cleanProc = typeof body.procedure === 'string' ? body.procedure.trim().slice(0, 200) : '';
      if (!cleanProc) {
        res.status(400).json({ error: 'نوع الإجراء أو العلاج مطلوب.' });
        return;
      }
      sanitizedBody.procedure = cleanProc;
    }
    if (body.doctorName !== undefined) {
      const cleanDoc = typeof body.doctorName === 'string' ? body.doctorName.trim().slice(0, 140) : '';
      if (!cleanDoc) {
        res.status(400).json({ error: 'اسم الطبيب المعالج مطلوب.' });
        return;
      }
      sanitizedBody.doctorName = cleanDoc;
    }
    db.bookings[idx] = {
      ...db.bookings[idx],
      ...sanitizedBody,
    };
    saveDb(db);
    res.json(db.bookings[idx]);
  });

  app.delete('/api/bookings/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser || authUser.role !== 'doctor') {
      res.status(401).json({ error: 'يجب تسجيل الدخول كطبيب لحذف الحجوزات.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const target = db.bookings.find((b) => b.id === id);
    if (!target) {
      res.status(404).json({ error: 'الحجز غير موجود.' });
      return;
    }
    if (!bookingBelongsToDoctor(target, authUser)) {
      res.status(403).json({ error: 'غير مصرح لك بحذف حجوزات عيادة طبيب آخر.' });
      return;
    }
    db.bookings = db.bookings.filter((b) => b.id !== id);
    saveDb(db);
    res.json({ deleted: true, id });
  });

  app.patch('/api/suppliers/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser || (authUser.role !== 'supplier' && authUser.role !== 'admin')) {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة لصاحب شركة الخامات فقط.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.suppliers.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'شركة التوريد غير موجودة.' });
      return;
    }
    const body = req.body as { name?: string };
    const nextName = body.name?.trim();
    if (!nextName) {
      res.status(400).json({ error: 'يرجى كتابة اسم الشركة.' });
      return;
    }
    db.suppliers[idx] = {
      ...db.suppliers[idx],
      name: nextName,
    };
    saveDb(db);
    res.json(db.suppliers[idx]);
  });

  app.post('/api/supply-orders', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول لإنشاء طلب توريد.' });
      return;
    }
    const db = ensureDb();
    const body = req.body as Partial<SupplyOrder>;
    if (!body.supplierId || !body.supplierName || !Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'يرجى اختيار شركة التوريد وإضافة صنف واحد على الأقل.' });
      return;
    }

    const supplierIdx = db.suppliers.findIndex((s) => s.id === body.supplierId);
    if (supplierIdx !== -1) {
      const catalog = db.suppliers[supplierIdx].catalog || [];
      for (const item of body.items) {
        const prod = catalog.find((p) => p.id === item.productId);
        if (prod && typeof prod.stockQty === 'number' && Number(item.qty) > prod.stockQty) {
          res.status(409).json({
            error: `الكمية المطلوبة من «${prod.name}» تتجاوز المتاح بالمخزون (${prod.stockQty}).`,
          });
          return;
        }
      }
    }

    const totalAmount = body.items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
    const newOrder: SupplyOrder = {
      id: `ord-${Date.now()}`,
      ownerId: authUser.id,
      customerName: authUser.entityName || authUser.fullName,
      customerPhone: authUser.phone,
      supplierId: body.supplierId,
      supplierOwnerId: body.supplierOwnerId,
      supplierName: body.supplierName,
      items: body.items,
      totalAmount,
      status: 'جديد',
      deliveryAddress: body.deliveryAddress?.trim() || 'العيادة الرئيسية',
      notes: body.notes?.trim() || '',
      createdAt: new Date().toISOString(),
    };

    db.supplyOrders.unshift(newOrder);
    saveDb(db);
    res.status(201).json(newOrder);
  });

  app.patch('/api/supply-orders/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.supplyOrders.findIndex((o) => o.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'الطلب غير موجود.' });
      return;
    }
    const existing = db.supplyOrders[idx];
    const isTargetSupplier =
      authUser.role === 'supplier' &&
      (!existing.supplierOwnerId || existing.supplierOwnerId === authUser.id);
    if (authUser.role !== 'admin' && !isTargetSupplier) {
      res.status(403).json({ error: 'تحديد حالة طلب الخامات مسموح لشركة الخامات فقط.' });
      return;
    }
    const body = req.body as { status?: SupplyOrderStatus };
    if (body.status) {
      const isFulfillment =
        body.status === 'مؤكد' ||
        body.status === 'قيد التجهيز' ||
        body.status === 'في الطريق' ||
        body.status === 'تم التسليم';
      const supplierIdx = db.suppliers.findIndex((s) => s.id === existing.supplierId);

      if (supplierIdx !== -1) {
        const catalog = db.suppliers[supplierIdx].catalog || [];
        if (isFulfillment && !existing.stockDeducted) {
          for (const item of existing.items) {
            const prod = catalog.find((p) => p.id === item.productId);
            if (prod && typeof prod.stockQty === 'number' && prod.stockQty < item.qty) {
              res.status(409).json({
                error: `المخزون غير كافٍ للصنف «${item.name}» (المتاح: ${prod.stockQty}، المطلوب: ${item.qty}).`,
              });
              return;
            }
          }
          let touched = false;
          db.suppliers[supplierIdx].catalog = catalog.map((prod) => {
            const match = existing.items.find((it) => it.productId === prod.id);
            if (!match || typeof prod.stockQty !== 'number') return prod;
            touched = true;
            const nextQty = Math.max(0, prod.stockQty - match.qty);
            return { ...prod, stockQty: nextQty, inStock: nextQty > 0 };
          });
          if (touched) db.supplyOrders[idx].stockDeducted = true;
        } else if (body.status === 'ملغي' && existing.stockDeducted && !existing.stockRestoredAt) {
          let touched = false;
          db.suppliers[supplierIdx].catalog = catalog.map((prod) => {
            const match = existing.items.find((it) => it.productId === prod.id);
            if (!match || typeof prod.stockQty !== 'number') return prod;
            touched = true;
            const nextQty = prod.stockQty + match.qty;
            return { ...prod, stockQty: nextQty, inStock: nextQty > 0 };
          });
          if (touched) db.supplyOrders[idx].stockRestoredAt = new Date().toISOString();
        }
      }

      db.supplyOrders[idx].status = body.status;
      if (body.status === 'مؤكد' && !db.supplyOrders[idx].confirmedAt) {
        db.supplyOrders[idx].confirmedAt = new Date().toISOString();
      }
    }
    saveDb(db);
    res.json(db.supplyOrders[idx]);
  });

  app.post('/api/maintenance-tickets', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول لإرسال بلاغ صيانة.' });
      return;
    }
    const db = ensureDb();
    const body = req.body as Partial<MaintenanceTicket>;
    if (!body.companyId || !body.companyName || !body.equipmentType || !body.description) {
      res.status(400).json({ error: 'يرجى تحديد الجهاز ووصف العطل المطلوب صيانته.' });
      return;
    }

    const ticket: MaintenanceTicket = {
      id: `tkt-${Date.now()}`,
      ownerId: authUser.id,
      companyId: body.companyId,
      companyName: body.companyName,
      equipmentType: body.equipmentType,
      equipmentBrand: body.equipmentBrand?.trim() || 'غير محدد',
      urgency: body.urgency || 'عاجل',
      preferredDate: body.preferredDate || getLocalDateIso(0),
      description: body.description.trim(),
      status: 'مفتوح',
      createdAt: new Date().toISOString(),
    };

    db.maintenanceTickets.unshift(ticket);
    saveDb(db);
    res.status(201).json(ticket);
  });

  app.patch('/api/maintenance-tickets/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.maintenanceTickets.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'طلب الصيانة غير موجود.' });
      return;
    }
    const existing = db.maintenanceTickets[idx];
    const isOwner = Boolean(existing.ownerId && existing.ownerId === authUser.id);
    const isMaintenanceAccount =
      authUser.role === 'maintenance' ||
      (authUser.role === 'company' && authUser.companyType !== 'lab');
    if (!isMaintenanceAccount && !isOwner) {
      res.status(403).json({ error: 'غير مصرح لك بتحديث هذا البلاغ.' });
      return;
    }
    const body = req.body as { status?: MaintenanceStatus };
    if (body.status) {
      db.maintenanceTickets[idx].status = body.status;
    }
    saveDb(db);
    res.json(db.maintenanceTickets[idx]);
  });

  app.post('/api/lab-orders', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول لإرسال طلب معمل.' });
      return;
    }
    const db = ensureDb();
    const body = req.body as Partial<LabOrder>;
    if (!body.labId || !body.labName || !body.patientName || !body.toothNumbers || !body.material) {
      res.status(400).json({ error: 'يرجى استكمال بيانات المريض وأرقام الأسنان ونوع التركيبة.' });
      return;
    }

    const newLabOrder: LabOrder = {
      id: `labo-${Date.now()}`,
      ownerId: authUser.id,
      labId: body.labId,
      labName: body.labName,
      patientName: body.patientName.trim(),
      toothNumbers: body.toothNumbers.trim(),
      material: body.material,
      shade: body.shade || 'A2',
      digitalImpression: Boolean(body.digitalImpression),
      dueDate: body.dueDate || getLocalDateIso(3),
      unitCount: Number(body.unitCount) || 1,
      estimatedCost: Number(body.estimatedCost) || 0,
      notes: body.notes?.trim() || '',
      status: 'مرسل للمعمل',
      createdAt: new Date().toISOString(),
    };

    db.labOrders.unshift(newLabOrder);
    saveDb(db);
    res.status(201).json(newLabOrder);
  });

  app.patch('/api/lab-orders/:id', (req, res) => {
    const authUser = getBearerUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const db = ensureDb();
    const { id } = req.params;
    const idx = db.labOrders.findIndex((o) => o.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'طلب المعمل غير موجود.' });
      return;
    }
    const existing = db.labOrders[idx];
    const isOwner = Boolean(existing.ownerId && existing.ownerId === authUser.id);
    const isLabAccount =
      authUser.role === 'lab' ||
      (authUser.role === 'company' && authUser.companyType === 'lab');
    if (!isLabAccount && !isOwner) {
      res.status(403).json({ error: 'غير مصرح لك بتحديث طلب المعمل هذا.' });
      return;
    }
    const body = req.body as { status?: LabOrderStatus };
    if (body.status) {
      db.labOrders[idx].status = body.status;
    }
    saveDb(db);
    res.json(db.labOrders[idx]);
  });

if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path.sep}sw.js`) || filePath.endsWith(`${path.sep}index.html`)) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith(`${path.sep}manifest.webmanifest`)) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }
}

async function startLocalDevServer() {
  const { createServer: createViteServer } = await import('vite');
  const httpServer = http.createServer(app);
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      ws: { server: httpServer },
      hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  if (process.env.NODE_ENV !== 'production') {
    void startLocalDevServer();
  } else {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  }
}

export default app;
