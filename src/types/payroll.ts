export type EmployeeRole = 'Guru' | 'Karyawan';
export type EmploymentStatus = 'Tetap' | 'Honorer' | 'Kontrak';
export type SlipStatus = 'Draft' | 'Lunas';
export type AccessRole = 'admin' | 'member';

export interface SchoolSettings {
  ownerId: string;
  schoolName: string;
  treasurerName: string;
  foundationTreasurerName?: string;
  foundationTreasurerNiy?: string;
  treasurerSignatureUrl?: string;
  logoDataUrl?: string;
  rateMengajar: number;
  rateHarian: number;
  rateRapat: number;
  seededInitialData: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PayrollRecord {
  id: string;
  ownerId: string;
  employeeId?: string;
  recipientEmail?: string;
  employeeName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  baseSalary: number;
  allowance: number;
  teachingHours: number;
  teachingMode?: 'jam_pelajaran' | 'harian';
  teachingDays?: number;
  meetingHours: number;
  teachingRate: number;
  teachingDailyRate?: number;
  meetingRate: number;
  workHours?: number;
  workRate?: number;
  overtimePay: number;
  activityPay: number;
  bonusPay?: number;
  totalPay: number;
  periodMonth: string; // YYYY-MM
  dateLabel: string;
  status: SlipStatus;
  verificationCode?: string;
  driveLink?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmployeeRecipient {
  id: string;
  ownerId: string;
  fullName: string;
  email?: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  position?: string;
  defaultBaseSalary: number;
  defaultAllowance: number;
  hourlyRate?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  roleLabel: string;
  signatureUrl?: string;
  addedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffAccessRecord {
  id: string;
  email: string;
  employeeId: string;
  fullName: string;
  role: EmployeeRole;
  addedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SlipVerification {
  verificationCode: string;
  slipId: string;
  employeeName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  periodMonth: string;
  dateLabel: string;
  totalPay: number;
  status: SlipStatus;
  schoolName: string;
  logoDataUrl?: string;
  foundationTreasurerName: string;
  foundationTreasurerNiy: string;
  driveLink?: string;
  hasManualSignature: boolean;
  treasurerSignatureUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'ellysumantri86@gmail.com';

export const BLUEPRINT_LIMITS = {
  SCHOOL_NAME_MAX: 120,
  TREASURER_NAME_MAX: 100,
  FOUNDATION_TREASURER_NAME_MAX: 100,
  NIY_MAX: 40,
  SIGNATURE_URL_MAX: 80000,
  EMPLOYEE_NAME_MAX: 120,
  POSITION_MAX: 80,
  ADMIN_ROLE_MAX: 60,
  EMAIL_MAX: 128,
  EMAIL_PATTERN: /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/,
  VERIFICATION_CODE_MAX: 40,
  VERIFICATION_CODE_PATTERN: /^[A-Z0-9\-]{8,40}$/,
  DRIVE_LINK_MAX: 500,
  DATE_LABEL_MAX: 40,
  PERIOD_PATTERN: /^[0-9]{4}-(0[1-9]|1[0-2])$/,
  MAX_HOURS: 1000,
  MAX_RATE: 10000000,
  MAX_COMPONENT: 1000000000,
  MAX_TOTAL: 5000000000,
} as const;

export const DEFAULT_SETTINGS = {
  schoolName: 'SIT Qudwah Sungai Rengit',
  treasurerName: 'Ibu Ratna',
  foundationTreasurerName: 'Umi Laila Sari, S.Sos.I.',
  foundationTreasurerNiy: '1984201700005',
  rateMengajar: 5000,
  rateHarian: 0,
  rateRapat: 2500,
};

export function generateVerificationCode(periodMonth: string): string {
  const ym = periodMonth.replace(/[^0-9]/g, '').slice(0, 6) || '202611';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `GKS-${ym}-${suffix}`;
}

export function buildFallbackVerificationCode(
  recordId: string,
  periodMonth: string
): string {
  const ym = periodMonth.replace(/[^0-9]/g, '').slice(0, 6) || '202611';
  const cleanId = recordId
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(-6)
    .padStart(6, 'X');
  return `GKS-${ym}-${cleanId}`;
}

export function buildSlipVerifyUrl(verificationCode: string): string {
  const query = `?verify=${encodeURIComponent(verificationCode)}`;
  if (typeof window === 'undefined') return query;

  // Pertahankan subpath hosting (mis. GitHub Pages: /Gaji-Qudwah/).
  // Jangan arahkan QR ke root domain karena aplikasi berada di subfolder.
  const appPath = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : window.location.pathname.slice(0, window.location.pathname.lastIndexOf('/') + 1);
  return `${window.location.origin}${appPath}${query}`;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

export function parseNumericInput(val: string | number): number {
  const digits = String(val ?? '').replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function formatNumberInput(val: number): string {
  if (!val || val <= 0) return '';
  return Math.round(val).toLocaleString('id-ID');
}

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatPeriodMonthLong(periodMonth: string): string {
  const [year, monthStr] = periodMonth.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  if (idx >= 0 && idx < 12 && year) {
    return `${INDONESIAN_MONTHS[idx]} ${year}`;
  }
  return periodMonth;
}

export function formatPeriodMonthShort(periodMonth: string): string {
  const [year, monthStr] = periodMonth.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  if (idx >= 0 && idx < 12 && year) {
    return `${INDONESIAN_MONTHS_SHORT[idx]} ${year}`;
  }
  return periodMonth;
}

export function getCurrentPeriodMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatTodayDateLabel(): string {
  const now = new Date();
  const d = now.getDate();
  const m = INDONESIAN_MONTHS_SHORT[now.getMonth()];
  const y = now.getFullYear();
  return `${d} ${m} ${y}`;
}

export function getInitialSampleRecords(ownerId: string): Omit<PayrollRecord, 'id' | 'createdAt' | 'updatedAt'>[] {
  return [
    {
      ownerId,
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
      status: 'Lunas',
      verificationCode: 'GKS-202611-SEED01',
    },
    {
      ownerId,
      employeeName: 'Ahmad Fauzi',
      role: 'Karyawan',
      employmentStatus: 'Tetap',
      baseSalary: 1800000,
      allowance: 350000,
      teachingHours: 0,
      meetingHours: 4,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 80000,
      activityPay: 0,
      totalPay: 2240000,
      periodMonth: '2026-11',
      dateLabel: '27 Nov 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202611-SEED02',
    },
    {
      ownerId,
      employeeName: 'Budi Santoso, M.Pd',
      role: 'Guru',
      employmentStatus: 'Honorer',
      baseSalary: 0,
      allowance: 0,
      teachingHours: 96,
      meetingHours: 6,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 90000,
      activityPay: 100000,
      totalPay: 685000,
      periodMonth: '2026-11',
      dateLabel: '26 Nov 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202611-SEED03',
    },
    {
      ownerId,
      employeeName: 'Dewi Lestari',
      role: 'Karyawan',
      employmentStatus: 'Kontrak',
      baseSalary: 0,
      allowance: 0,
      teachingHours: 0,
      meetingHours: 10,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 250000,
      activityPay: 150000,
      totalPay: 425000,
      periodMonth: '2026-11',
      dateLabel: '25 Nov 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202611-SEED04',
    },
    {
      ownerId,
      employeeName: 'Hendra Wijaya, S.Si',
      role: 'Guru',
      employmentStatus: 'Tetap',
      baseSalary: 2400000,
      allowance: 550000,
      teachingHours: 24,
      meetingHours: 6,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 60000,
      activityPay: 50000,
      totalPay: 3195000,
      periodMonth: '2026-11',
      dateLabel: '24 Nov 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202611-SEED05',
    },
    {
      ownerId,
      employeeName: 'Rina Kartika, S.Pd',
      role: 'Guru',
      employmentStatus: 'Honorer',
      baseSalary: 0,
      allowance: 0,
      teachingHours: 80,
      meetingHours: 8,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 70000,
      activityPay: 50000,
      totalPay: 540000,
      periodMonth: '2026-10',
      dateLabel: '30 Okt 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202610-SEED06',
    },
    {
      ownerId,
      employeeName: 'Slamet Riyadi',
      role: 'Karyawan',
      employmentStatus: 'Tetap',
      baseSalary: 1750000,
      allowance: 300000,
      teachingHours: 0,
      meetingHours: 4,
      teachingRate: 5000,
      meetingRate: 2500,
      overtimePay: 90000,
      activityPay: 0,
      totalPay: 2150000,
      periodMonth: '2026-10',
      dateLabel: '29 Okt 2026',
      status: 'Lunas',
      verificationCode: 'GKS-202610-SEED07',
    },
  ];
}

export function getInitialSampleEmployees(
  ownerId: string
): Omit<EmployeeRecipient, 'id' | 'createdAt' | 'updatedAt'>[] {
  return [
    {
      ownerId,
      fullName: 'Siti Rahmawati, S.Pd',
      role: 'Guru',
      employmentStatus: 'Tetap',
      position: 'Guru Kelas',
      defaultBaseSalary: 2500000,
      defaultAllowance: 600000,
    },
    {
      ownerId,
      fullName: 'Ahmad Fauzi',
      role: 'Karyawan',
      employmentStatus: 'Tetap',
      position: 'Staf Tata Usaha',
      defaultBaseSalary: 1800000,
      defaultAllowance: 350000,
    },
    {
      ownerId,
      fullName: 'Budi Santoso, M.Pd',
      role: 'Guru',
      employmentStatus: 'Honorer',
      position: 'Guru Tahfidz',
      defaultBaseSalary: 0,
      defaultAllowance: 0,
    },
    {
      ownerId,
      fullName: 'Dewi Lestari',
      role: 'Karyawan',
      employmentStatus: 'Kontrak',
      position: 'Petugas Administrasi',
      defaultBaseSalary: 0,
      defaultAllowance: 0,
    },
    {
      ownerId,
      fullName: 'Hendra Wijaya, S.Si',
      role: 'Guru',
      employmentStatus: 'Tetap',
      position: 'Guru IPA',
      defaultBaseSalary: 2400000,
      defaultAllowance: 550000,
    },
  ];
}
