/**
 * Security Rules Verification Suite ("Dirty Dozen" Payloads)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */
export interface RuleTestCase {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    name: '1. Unauthenticated read on bookings',
    operation: 'get',
    path: 'bookings/bk-101',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write on bookings',
    operation: 'create',
    path: 'bookings/bk-unverified',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: false },
    payload: { id: 'bk-unverified', ownerId: 'userA', patientName: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Admin email spoofing with email_verified=false',
    operation: 'list',
    path: 'bookings',
    auth: { uid: 'spoof', email: 'shikooo1700@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-tenant private PII read',
    operation: 'get',
    path: 'users/victimUid/private/profile',
    auth: { uid: 'attackerUid', email: 'x@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unfiltered cross-tenant list on bookings',
    operation: 'list',
    path: 'bookings',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Owner spoofing on booking creation',
    operation: 'create',
    path: 'bookings/bk-spoof',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'bk-spoof', ownerId: 'userB', patientName: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Shadow field injection on booking creation',
    operation: 'create',
    path: 'bookings/bk-shadow',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'bk-shadow', ownerId: 'userA', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. ID poisoning with disallowed characters',
    operation: 'create',
    path: 'bookings/bad id $$$',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'bad id $$$', ownerId: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Denial of wallet oversized string in notes',
    operation: 'create',
    path: 'bookings/bk-huge',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'bk-huge', ownerId: 'userA', notes: 'x'.repeat(1200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Client-forged createdAt timestamp instead of serverTimestamp',
    operation: 'create',
    path: 'supplyOrders/ord-time',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'ord-time', ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Terminal state bypass on cancelled booking',
    operation: 'update',
    path: 'bookings/bk-cancelled',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { status: 'مؤكد' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Invalid negative payment or oversized supplyOrder items array',
    operation: 'update',
    path: 'bookings/bk-101',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { paidAmount: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Oversized xrayImages list (>10 items) on booking update',
    operation: 'update',
    path: 'bookings/bk-101',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      xrayImages: Array.from({ length: 11 }, (_, idx) => ({
        id: `x-${idx}`,
        title: `X-ray ${idx}`,
        url: `/uploads/xrays/x-${idx}.png`,
        uploadedAt: '2026-03-30T10:00:00Z',
      })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Oversized treatmentSite string (>120 chars) on booking update',
    operation: 'update',
    path: 'bookings/bk-101',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { treatmentSite: 'س'.repeat(150) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Oversized treatmentTeeth list (>32 items) on booking update',
    operation: 'update',
    path: 'bookings/bk-101',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      treatmentTeeth: Array.from({ length: 35 }, (_, idx) => 11 + idx),
      treatmentColor: '#e11d48',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Oversized patientNationalId (>30 chars) on booking update',
    operation: 'update',
    path: 'bookings/bk-101',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      patientNationalId: '2'.repeat(45),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '17. Non-admin self-approval on user profile creation',
    operation: 'create',
    path: 'users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      displayName: 'Dr. A',
      role: 'doctor',
      approvalStatus: 'approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '18. Non-admin self-approval update on user profile',
    operation: 'update',
    path: 'users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      approvalStatus: 'approved',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '19. Non-admin listing /users registrations',
    operation: 'list',
    path: 'users',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '20. Out-of-range rating (>5) on serviceReviews create',
    operation: 'create',
    path: 'serviceReviews/userA_supplier_sup-1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'userA_supplier_sup-1',
      ownerId: 'userA',
      authorName: 'Dr. A',
      entityType: 'supplier',
      entityId: 'sup-1',
      entityName: 'Supplier 1',
      rating: 6,
      comment: 'Invalid rating',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '21. Cross-user overwrite on serviceReviews update',
    operation: 'update',
    path: 'serviceReviews/victimUid_lab_lab-1',
    auth: { uid: 'attackerUid', email: 'x@example.com', email_verified: true },
    payload: { rating: 1, comment: 'Tampered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '22. Cross-tenant notificationSettings read',
    operation: 'get',
    path: 'users/victimUid/notificationSettings/dailySummary',
    auth: { uid: 'attackerUid', email: 'x@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '23. Invalid scheduleTime format on notificationSettings create',
    operation: 'create',
    path: 'users/userA/notificationSettings/dailySummary',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'dailySummary',
      ownerId: 'userA',
      enabled: true,
      scheduleTime: '99:99',
      includeFinancials: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '24. Rescheduling a cancelled booking or writing malformed date',
    operation: 'update',
    path: 'bookings/bk-cancelled',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      date: '2026-11-25',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '25. Invalid clinicType or clinicType on non-doctor user profile',
    operation: 'create',
    path: 'users/userSupplier',
    auth: { uid: 'userSupplier', email: 's@example.com', email_verified: true },
    payload: {
      uid: 'userSupplier',
      displayName: 'Supplier Co',
      role: 'supplier',
      clinicType: 'polyclinic',
      approvalStatus: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '26. Negative amount or cross-tenant owner on clinicExpenses create',
    operation: 'create',
    path: 'clinicExpenses/exp-bad',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'exp-bad',
      ownerId: 'userB',
      title: 'إيجار',
      category: 'إيجار',
      amount: -100,
      date: '2026-11-12',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '27. Unfiltered list on clinicExpenses',
    operation: 'list',
    path: 'clinicExpenses',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '28. companyType applied to non-company user profile',
    operation: 'update',
    path: 'users/userDoctor',
    auth: { uid: 'userDoctor', email: 'd@example.com', email_verified: true },
    payload: {
      companyType: 'lab',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '29. Cross-user account deletion attempt',
    operation: 'delete',
    path: 'users/victimUid',
    auth: { uid: 'attackerUid', email: 'x@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];


