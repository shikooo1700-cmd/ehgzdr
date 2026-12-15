# Security Specification — مَدار للأسنان (Firestore)

## 1. Data Invariants
1. Every document in `bookings`, `suppliers`, `supplyOrders`, `maintenanceTickets`, and `labOrders` MUST include an immutable `ownerId` matching `request.auth.uid` on creation.
2. Every document read (`get` / `list`) is strictly restricted to the owning verified user (`resource.data.ownerId == request.auth.uid`) or the verified bootstrapped admin (`request.auth.token.email_verified == true && request.auth.token.email == 'shikooo1700@gmail.com'`).
3. User PII (`email`, `uid`) is isolated inside `/users/{userId}/private/profile` and accessible only by the owner (`userId == request.auth.uid`) or verified admin.
4. All string fields enforce explicit `.size()` bounds; all document IDs and `ownerId`/`supplierId`/`companyId`/`labId` fields match `^[a-zA-Z0-9_-]+$`.
5. `createdAt` and `updatedAt` are strictly validated against `request.time` (`createdAt` immutable after create).
6. Terminal states (`ملغي` on bookings, `تم التسليم` on supplyOrders, `مكتمل` on maintenanceTickets, `تم الاستلام` on labOrders) lock subsequent updates unless overridden by a verified admin.
7. Update operations use explicit action branches with `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
8. Visit radiograph metadata (`xrayImages` on `bookings`) is strictly bounded to a list of at most 10 map entries and updated only via the `['xrayImages', 'updatedAt']` action branch on non-cancelled bookings.
9. Anatomical treatment location (`treatmentSite` capped at 120 chars, `treatmentTeeth` list capped at 32 FDI tooth numbers `11..85`, `treatmentColor` capped at 20 chars) is updated only via the `['treatmentSite', 'treatmentTeeth', 'treatmentColor', 'updatedAt']` action branch on non-cancelled bookings.
10. Patient identity card number (`patientNationalId` capped at 30 chars) is updated only via the `['patientNationalId', 'updatedAt']` action branch on non-cancelled bookings.
11. New non-admin user registrations in `/users/{userId}` MUST initialize `approvalStatus == 'pending'` and CANNOT self-approve (`incoming().approvalStatus == existing().approvalStatus` for non-admins); clinic writes require `isApprovedUser()`.
12. Every document in `/serviceReviews/{reviewId}` MUST include an immutable `ownerId` matching `request.auth.uid`, an `entityType` in `['supplier', 'lab', 'maintenance']`, a `rating` bounded between 1 and 5, and a `comment` capped at 600 chars; only approved doctors/admins can publish reviews, and only the review author or admin can edit/delete it.
13. Every document in `/users/{userId}/notificationSettings/{settingId}` MUST enforce `settingId == 'dailySummary'`, `ownerId == request.auth.uid == userId`, `scheduleTime` matching `^([01][0-9]|2[0-3]):[0-5][0-9]$`, and strict parent-document existence via `get(/databases/$(database)/documents/users/$(userId)).data.uid == userId`.
14. Appointment rescheduling (`date` matching `YYYY-MM-DD`, optionally paired with `timeSlot` matching `HH:MM`) is updated only via the `['date', 'updatedAt']` or `['date', 'timeSlot', 'updatedAt']` action branches on non-cancelled bookings.
15. Optional `clinicType` (`'single'` or `'polyclinic'`) and optional `specialty` (string `1..100` chars) on `/users/{userId}` are only permitted when `role == 'doctor'`; optional `targetSpecialty` (string `1..100` chars) on `/users/{userId}` is only permitted when `role in ['supplier', 'lab', 'maintenance', 'company']`.
16. Every document in `/clinicExpenses/{expenseId}` MUST include an immutable `ownerId == request.auth.uid`, valid category in `['إيجار', 'رواتب', 'صيانة', 'مرافق', 'أخرى']`, positive finite `amount` (`> 0` and `<= 10000000`), valid `YYYY-MM-DD` `date`, and `isApprovedDoctorOrAdmin()` authorization.
17. Account roles on `/users/{userId}` separate raw-material suppliers (`'supplier'`), dental labs (`'lab'`), and maintenance companies (`'maintenance'`), while retaining legacy `'company'` with optional `companyType` (`'maintenance' | 'lab'`) only for backward compatibility.
18. Verified non-admin users (`doctor`, `supplier`, `lab`, `maintenance`, `company`) may delete ONLY their own `/users/{userId}` document and owned subcollection docs (`private`, `notificationSettings`).
19. Only approved suppliers (`role == 'supplier'`) or admins may create, update, or delete `/suppliers/{supplierId}` directory entries; updates by the supplier owner are limited to storefront profile and `catalog` (max 50 products) without altering `verified`, `rating`, or `reviewCount`.
20. Supply orders (`/supplyOrders/{orderId}`) may only be listed/read/updated by the ordering clinic (`ownerId == request.auth.uid`), the target supplier company owner (`supplierOwnerId == request.auth.uid`), or an admin; terminal states (`تم التسليم`, `ملغي`) lock further non-admin updates.
21. Only approved labs (`role == 'lab'` or legacy `companyType == 'lab'`) or admins may create, update, or delete `/labs/{labId}` directory entries; updates by the lab owner are limited to directory details, `specialties`, `targetSpecialty`, and `pricing` without altering `verified`, `rating`, or `reviewCount`.
22. Only approved maintenance/service companies (`role == 'maintenance'` or legacy `companyType == 'maintenance'`) or admins may create, update, or delete `/maintenanceCompanies/{companyId}` directory entries; updates by the company owner are limited to directory details, `specialties`, `targetSpecialty`, `supportedEquipment`, and `servicePackages` without altering `verified`, `rating`, or `reviewCount`.

## 2. "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `get` on `/bookings/bk-101` with `auth = null`.
2. **Unverified Email Write**: `create` on `/bookings/bk-1` with `email_verified: false`.
3. **Admin Email Spoofing**: `list` on `/bookings` with `email: 'shikooo1700@gmail.com'` and `email_verified: false`.
4. **Cross-Tenant PII Read**: `get` on `/users/victim-uid/private/profile` as `attacker-uid`.
5. **Cross-Tenant Booking List Scraping**: `list` on `/bookings` without `where('ownerId', '==', auth.uid)`.
6. **Owner Spoofing on Create**: `create` on `/bookings/bk-spoof` where `ownerId != request.auth.uid`.
7. **Shadow Field Injection**: `create` on `/bookings/bk-shadow` adding `{ isAdmin: true }` outside `hasOnly(...)`.
8. **ID Poisoning**: `create` on `/bookings/invalid id with spaces and $$$` failing `isValidId()`.
9. **Denial of Wallet String Overflow**: `create` on `/bookings/bk-huge` with `notes` > 1000 chars or `patientName` > 120 chars.
10. **Client Timestamp Forgery**: `create` on `/supplyOrders/ord-time` with a hardcoded past ISO/Timestamp instead of `request.time`.
11. **Terminal State Bypass**: `update` on a booking whose existing `status == 'ملغي'` attempting to revert `status` to `'مؤكد'` as non-admin.
12. **Unbounded Array / Invalid Type**: `create` on `/supplyOrders/ord-bad` with `items` > 25 items or `items: []`, updating `bookings.xrayImages` with > 10 items or non-map entries, or updating `paidAmount` to a negative number / string.
13. **Self-Approval Escalation**: `create` or `update` on `/users/{userId}` as non-admin attempting to set `approvalStatus: 'approved'` or `role: 'admin'`, or non-admin calling `list` on `/users`.
14. **Invalid ServiceReview Rating / Cross-User Edit**: `create` on `/serviceReviews/rev-bad` with `rating: 9` or `comment` > 600 chars, or `update`/`delete` on another doctor's review.
15. **Cross-Tenant NotificationSettings Access / Invalid Schedule**: `get` or `create` on `/users/victimUid/notificationSettings/dailySummary` by `attackerUid`, or invalid `scheduleTime: '99:99'`.
16. **Cancelled Booking Reschedule / Malformed Date**: `update` on a cancelled booking (`status == 'ملغي'`) attempting to change `date`, or updating `date` to a non-`YYYY-MM-DD` string.
17. **Invalid clinicType or Non-Doctor clinicType**: `create` on `/users/{userId}` with `clinicType: 'enterprise'` or `role: 'supplier'` paired with `clinicType: 'polyclinic'`.
18. **Cross-Tenant / Negative ClinicExpense**: `create` on `/clinicExpenses/exp-bad` with `ownerId != request.auth.uid`, `amount <= 0`, or invalid category, or `list` on `/clinicExpenses` without `where('ownerId', '==', auth.uid)`.
19. **Invalid companyType or Non-Company companyType**: `update` on `/users/{userId}` setting `companyType: 'lab'` when `role == 'doctor'` or `companyType: 'invalid'`.
20. **Cross-User Account Deletion**: `delete` on `/users/victimUid` by `attackerUid`.
21. **Non-Supplier Catalog Tampering / Oversized Catalog**: `create` or `update` on `/suppliers/{supplierId}` by a `doctor` user, or updating `catalog` with > 50 items or modifying `verified`/`rating`.
22. **Cross-Supplier Order Confirmation**: `update` on `/supplyOrders/{orderId}` by another supplier whose `uid != supplierOwnerId`, or updating `totalAmount`/`items` after creation.
23. **Invalid or Non-Doctor Specialty**: `create` or `update` on `/users/{userId}` with `specialty` > 100 chars, empty `specialty`, or `specialty` paired with `role != 'doctor'`.
24. **Invalid or Doctor targetSpecialty**: `create` or `update` on `/users/{userId}` with `targetSpecialty` > 100 chars, empty `targetSpecialty`, or `targetSpecialty` paired with `role == 'doctor'` or `role == 'admin'`.
25. **Non-Lab / Unverified Lab Directory Tampering**: `create` or `update` on `/labs/{labId}` by a `doctor` or `supplier`, or modifying `verified`/`rating` as lab owner.
26. **Non-Maintenance / Unverified Maintenance Directory Tampering**: `create` or `update` on `/maintenanceCompanies/{companyId}` by a `doctor` or `lab`, or modifying `verified`/`rating` as company owner.

