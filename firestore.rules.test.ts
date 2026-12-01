/**
 * Dirty Dozen Security Payload Verification Suite for GajiKu Sekolah.
 * Mirrors the exact invariants enforced by firestore.rules and firebase-blueprint.json.
 */

export interface MockAuth {
  uid: string;
  emailVerified: boolean;
}

export interface DirtyDozenCase {
  name: string;
  auth: MockAuth | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  docId: string;
  incoming?: Record<string, unknown>;
  existing?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_PAYROLL_BASE: Record<string, unknown> = {
  ownerId: 'u1',
  employeeName: 'Siti Rahmawati, S.Pd',
  role: 'Guru',
  employmentStatus: 'Tetap',
  baseSalary: 2500000,
  allowance: 600000,
  teachingHours: 12,
  meetingHours: 4,
  teachingRate: 5000,
  meetingRate: 2500,
  overtimePay: 180000,
  activityPay: 100000,
  totalPay: 3450000,
  periodMonth: '2026-11',
  dateLabel: '28 Nov 2026',
  status: 'Draft',
  createdAt: 'REQUEST_TIME',
  updatedAt: 'REQUEST_TIME',
};

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    name: '1. Unauthenticated Write',
    auth: null,
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Email Write',
    auth: { uid: 'u1', emailVerified: false },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-Tenant Identity Spoofing',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-Tenant Read',
    auth: { uid: 'u2', emailVerified: true },
    operation: 'get',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE, ownerId: 'u1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow Field Injection on Create',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow Field Injection on Update',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'update',
    path: '/schoolSettings/u1',
    docId: 'u1',
    existing: {
      ownerId: 'u1',
      schoolName: 'SIT Qudwah Sungai Rengit',
      treasurerName: 'Ibu Ratna',
      rateMengajar: 5000,
      rateRapat: 2500,
      seededInitialData: true,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    incoming: {
      ownerId: 'u1',
      schoolName: 'SIT Qudwah Sungai Rengit',
      treasurerName: 'Ibu Ratna',
      rateMengajar: 6000,
      rateRapat: 2500,
      seededInitialData: true,
      bypassQuota: true,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Client Timestamp Forgery',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immortal Field Mutation (ownerId)',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'update',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE },
    incoming: { ...VALID_PAYROLL_BASE, ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Resource Exhaustion (Oversized Name / ID)',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/' + 'a'.repeat(150),
    docId: 'a'.repeat(150),
    incoming: { ...VALID_PAYROLL_BASE, employeeName: 'X'.repeat(300) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Negative Salary & Invalid Role Enum',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, totalPay: -50000, role: 'SuperAdmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Terminal State Bypass (Modifying Lunas Slip)',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'update',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE, status: 'Lunas' },
    incoming: { ...VALID_PAYROLL_BASE, status: 'Lunas', totalPay: 9999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Blanket List Query Scraping',
    auth: { uid: 'u2', emailVerified: true },
    operation: 'list',
    path: '/payrollRecords',
    docId: '',
    existing: { ...VALID_PAYROLL_BASE, ownerId: 'u1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Cross-Tenant Employee Recipient Spoof',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'create',
    path: '/employees/emp1',
    docId: 'emp1',
    incoming: {
      ownerId: 'u2',
      fullName: 'Guru Baru',
      role: 'Guru',
      employmentStatus: 'Tetap',
      position: 'Guru Kelas',
      defaultBaseSalary: 2000000,
      defaultAllowance: 500000,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Non-Admin Unauthorized List of Admins',
    auth: { uid: 'stranger', emailVerified: true },
    operation: 'list',
    path: '/admins',
    docId: '',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Delete Bootstrapped Primary Admin',
    auth: { uid: 'u1', emailVerified: true },
    operation: 'delete',
    path: '/admins/ellysumantri86@gmail.com',
    docId: 'ellysumantri86@gmail.com',
    expected: 'PERMISSION_DENIED',
  },
];
