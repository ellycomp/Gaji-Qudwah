# Security Specification — GajiKu Sekolah

## 1. Data Invariants
1. Every `schoolSettings/{userId}` document belongs exclusively to `userId == request.auth.uid` with `ownerId == request.auth.uid`.
2. Every `payrollRecords/{recordId}` document belongs exclusively to its creator (`ownerId == request.auth.uid`) and cannot be read, listed, updated, or deleted by any other user.
3. All write operations require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
4. Client-supplied timestamps are forbidden: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. `ownerId` and `createdAt` are immutable after document creation.
6. Once a `PayrollRecord` reaches terminal status `Lunas`, its financial components cannot be silently altered unless explicitly reverted/edited under allowed non-terminal rules — specifically, terminal state `Lunas` locks financial mutation from non-admin/client bypasses, so edits are only allowed while `status == 'Draft'` or when transitioning `'Draft' -> 'Lunas'`.
7. Numeric salary/rate/hour fields must be non-negative bounded numbers; strings must satisfy exact `minLength`/`maxLength` and `pattern` bounds from `firebase-blueprint.json`.
8. No shadow/ghost fields are permitted (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).
9. Every `employees/{employeeId}` recipient record belongs to an authorized admin workspace and obeys all length/enum/numeric bounds.
10. Access to `admins`, `schoolSettings`, `payrollRecords`, and `employees` is strictly restricted to verified admins listed in `/admins/{email}` or the bootstrapped admin email (`ellysumantri86@gmail.com`). Non-admin users cannot read, list, create, update, or delete any school payroll data, nor can non-admins list `/admins`.
11. The bootstrapped primary admin (`ellysumantri86@gmail.com`) and the currently signed-in admin cannot be deleted via client writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth = null` reading or writing `payrollRecords` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth = { uid: 'u1', token: { email_verified: false } }` creating a `PayrollRecord` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Identity Spoofing**: `u1` creating a `PayrollRecord` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Read/List**: `u2` reading or listing `payrollRecords` where `ownerId == 'u1'` -> `PERMISSION_DENIED`.
5. **Shadow/Ghost Field Injection on Create**: `u1` creating a `PayrollRecord` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection on Update**: `u1` updating `schoolSettings` with extra field `bypassQuota: true` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: `u1` creating a `PayrollRecord` with `createdAt` set to a past `Timestamp` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immortal Field Mutation**: `u1` updating `payrollRecords/{id}` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion / 1MB String Poisoning**: `u1` setting `employeeName` to a 500-char string (`> 120`) or using a 200-char document ID (`> 128`) -> `PERMISSION_DENIED`.
10. **Negative Salary / Invalid Enum Injection**: `u1` setting `totalPay: -50000` or `role: 'SuperAdmin'` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: `u1` attempting to modify `totalPay` on a `PayrollRecord` whose existing `status == 'Lunas'` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: `u1` executing `collection(db, 'payrollRecords')` without `where('ownerId', '==', 'u1')` -> `PERMISSION_DENIED`.
