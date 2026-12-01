# Security Specification — GajiKu Sekolah

## 1. Data Invariants
1. Every `schoolSettings/{userId}` write belongs strictly to verified admins (`isAdmin()`). Registered Guru/Karyawan (`isRegisteredStaff()`) can `get` only `schoolSettings/default` to render school header/signatory details on their own payslip PDF.
2. Every `payrollRecords/{recordId}` write belongs exclusively to verified admins (`isAdmin()`). Guru/Karyawan members can `get` and `list` ONLY documents where `resource.data.recipientEmail == userEmail()`, enforced directly on `resource.data` without `get()`/`exists()` inside `allow list`.
3. All write operations require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`) and verified admin role.
4. Client-supplied timestamps are forbidden: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. `ownerId` and `createdAt` are immutable after document creation.
6. Once a `PayrollRecord` reaches terminal status `Lunas`, its financial components (`baseSalary`, `allowance`, `teachingHours`, `meetingHours`, `teachingRate`, `meetingRate`, `overtimePay`, `activityPay`, `totalPay`) cannot be altered; admins may only sync non-financial metadata (`recipientEmail`, `employeeId`, `verificationCode`, `driveLink`, `updatedAt`).
7. Numeric salary/rate/hour fields must be non-negative bounded numbers; strings must satisfy exact `minLength`/`maxLength` and `pattern` bounds from `firebase-blueprint.json`.
8. No shadow/ghost fields are permitted (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).
9. Every `employees/{employeeId}` record is writable only by admins; Guru/Karyawan members may `get`/`list` only their own matching email record (`resource.data.email == userEmail()`).
10. `/staffAccess/{staffEmail}` grants read-only self-lookup (`staffEmail == userEmail()`) and enforces `existsAfter(/employees/$(incoming().employeeId))` on admin create/update.
11. `/slipVerifications/{verificationCode}` allows `get` strictly by exact unique `verificationCode` (no PII such as email/phone/UID stored), while `allow list` is strictly `false` to prevent enumeration, and writes are strictly `isAdmin()` with `existsAfter(/payrollRecords/$(incoming().slipId))`.
12. The bootstrapped primary admin (`ellysumantri86@gmail.com`) and the currently signed-in admin cannot be deleted via client writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: `auth = null` creating `payrollRecords` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }` creating a `PayrollRecord` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Identity Spoofing**: `u1` creating a `PayrollRecord` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
4. **Cross-Employee Read**: Guru `a@school.id` reading `payrollRecords/rec1` belonging to `b@school.id` -> `PERMISSION_DENIED`.
5. **Shadow/Ghost Field Injection on Create**: Admin creating a `PayrollRecord` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on Update**: Admin updating `schoolSettings` with extra field `bypassQuota: true` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Admin creating a `PayrollRecord` with `createdAt` set to a past `Timestamp` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immortal Field Mutation**: Admin updating `payrollRecords/{id}` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion / 1MB String Poisoning**: Setting `employeeName` to a 500-char string (`> 120`) or using a 200-char document ID (`> 128`) -> `PERMISSION_DENIED`.
10. **Negative Salary / Invalid Enum Injection**: Setting `totalPay: -50000` or `role: 'SuperAdmin'` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Modifying `totalPay` on a `PayrollRecord` whose existing `status == 'Lunas'` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Guru/Karyawan executing `collection(db, 'payrollRecords')` without `where('recipientEmail', '==', theirEmail)` or `list` on `/slipVerifications` -> `PERMISSION_DENIED`.
