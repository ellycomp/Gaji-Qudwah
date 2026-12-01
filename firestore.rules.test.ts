/**
 * Dirty Dozen Security Payload Verification Suite for GajiKu Sekolah.
 * Mirrors the exact invariants enforced by firestore.rules and firebase-blueprint.json.
 */

export interface MockAuth {
  uid: string;
  email?: string;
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
  employeeId: 'emp1',
  recipientEmail: 'guru@school.id',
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
  verificationCode: 'GKS-202611-AB12CD',
  driveLink: '',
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
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: false },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-Tenant Identity Spoofing',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-Employee Slip Read',
    auth: { uid: 'u2', email: 'other.guru@school.id', emailVerified: true },
    operation: 'get',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE, ownerId: 'u1', recipientEmail: 'guru@school.id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow Field Injection on Create',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow Field Injection on Update',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'update',
    path: '/schoolSettings/default',
    docId: 'default',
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
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immortal Field Mutation (ownerId)',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'update',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE },
    incoming: { ...VALID_PAYROLL_BASE, ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Resource Exhaustion (Oversized Name / ID)',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/' + 'a'.repeat(150),
    docId: 'a'.repeat(150),
    incoming: { ...VALID_PAYROLL_BASE, employeeName: 'X'.repeat(300) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Negative Salary & Invalid Role Enum',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    incoming: { ...VALID_PAYROLL_BASE, totalPay: -50000, role: 'SuperAdmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Terminal State Bypass (Modifying Lunas Slip Total)',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'update',
    path: '/payrollRecords/rec1',
    docId: 'rec1',
    existing: { ...VALID_PAYROLL_BASE, status: 'Lunas' },
    incoming: { ...VALID_PAYROLL_BASE, status: 'Lunas', totalPay: 9999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Blanket List Query Scraping on SlipVerifications',
    auth: null,
    operation: 'list',
    path: '/slipVerifications',
    docId: '',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Staff Member Attempting to Create PayrollRecord',
    auth: { uid: 'guru1', email: 'guru@school.id', emailVerified: true },
    operation: 'create',
    path: '/payrollRecords/rec2',
    docId: 'rec2',
    incoming: { ...VALID_PAYROLL_BASE, ownerId: 'guru1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Non-Admin Unauthorized List of Admins',
    auth: { uid: 'guru1', email: 'guru@school.id', emailVerified: true },
    operation: 'list',
    path: '/admins',
    docId: '',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Delete Bootstrapped Primary Admin',
    auth: { uid: 'u1', email: 'ellysumantri86@gmail.com', emailVerified: true },
    operation: 'delete',
    path: '/admins/ellysumantri86@gmail.com',
    docId: 'ellysumantri86@gmail.com',
    expected: 'PERMISSION_DENIED',
  },
];
