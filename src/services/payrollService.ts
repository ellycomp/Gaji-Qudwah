import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  AccessRole,
  AdminUser,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  buildFallbackVerificationCode,
  DEFAULT_SETTINGS,
  EmployeeRecipient,
  EmployeeRole,
  EmploymentStatus,
  generateVerificationCode,
  PayrollRecord,
  SchoolSettings,
  SlipStatus,
  SlipVerification,
  StaffAccessRecord,
} from '../types/payroll';

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

function sanitizeString(value: string, maxLength: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

function clampNumber(value: number, min: number, max: number): number {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(min, Math.min(max, num));
}

function sanitizePeriodMonth(periodMonth: string): string {
  if (BLUEPRINT_LIMITS.PERIOD_PATTERN.test(periodMonth)) {
    return periodMonth;
  }
  return '2026-11';
}

export function sanitizeDriveLink(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().slice(0, BLUEPRINT_LIMITS.DRIVE_LINK_MAX);
  if (!trimmed) return '';
  if (!trimmed.startsWith('https://')) {
    throw new Error('Link Google Drive harus diawali dengan https://');
  }
  return trimmed;
}

function sanitizeOptionalEmail(raw?: string | null): string {
  const normalized = normalizeEmail(raw);
  if (!normalized) return '';
  if (
    normalized.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
    !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalized)
  ) {
    throw new Error('Format alamat email Google pegawai tidak valid.');
  }
  return normalized;
}

export async function verifyUserAccess(user: User): Promise<{
  authorized: boolean;
  accessRole?: AccessRole;
  email: string;
  staffProfile?: StaffAccessRecord;
  reason?: string;
}> {
  const email = normalizeEmail(user.email);
  if (!email || !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(email)) {
    return { authorized: false, email, reason: 'Akun Google tidak memiliki alamat email yang valid.' };
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles').select('access_role,full_name').eq('id', user.id).maybeSingle();
  if (profileError) return { authorized: false, email, reason: profileError.message };
  if (profile?.access_role === 'admin') {
    return { authorized: true, accessRole: 'admin', email };
  }
  const { data: employee, error: employeeError } = await supabase
    .from('employees').select('id,full_name,role,email').ilike('email', email).maybeSingle();
  if (employeeError) return { authorized: false, email, reason: employeeError.message };
  if (!employee) {
    return { authorized: false, email, reason: `Akses ditolak: email ${email} belum terdaftar sebagai Admin atau Guru/Karyawan.` };
  }
  return {
    authorized: true,
    accessRole: 'member',
    email,
    staffProfile: {
      id: employee.id,
      email,
      employeeId: employee.id,
      fullName: employee.full_name,
      role: employee.role === 'Karyawan' ? 'Karyawan' : 'Guru',
      addedByEmail: '',
    },
  };
}

export interface PayrollInputPayload {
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
  workHours?: number;
  workRate?: number;
  teachingRate: number;
  teachingDailyRate?: number;
  meetingRate: number;
  overtimePay: number;
  activityPay: number;
  bonusPay?: number;
  periodMonth: string;
  dateLabel: string;
  status: SlipStatus;
  driveLink?: string;
}

function buildValidatedPayrollFields(
  ownerId: string,
  payload: PayrollInputPayload,
  verificationCode: string
) {
  const isBaseSalaryEligible = payload.employmentStatus === 'Tetap' || payload.employmentStatus === 'Honorer';

  const baseSalary = isBaseSalaryEligible ? clampNumber(payload.baseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0;
  const allowance = clampNumber(payload.allowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const teachingHours = clampNumber(payload.teachingHours, 0, BLUEPRINT_LIMITS.MAX_HOURS);
  const teachingMode = payload.teachingMode === 'harian' ? 'harian' : 'jam_pelajaran';
  const teachingDays = clampNumber(payload.teachingDays ?? 0, 0, BLUEPRINT_LIMITS.MAX_HOURS);
  const meetingHours = Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_HOURS, Math.round((Number(payload.meetingHours) || 0) * 100) / 100));
  const workHours = clampNumber(payload.workHours ?? 0, 0, BLUEPRINT_LIMITS.MAX_HOURS);
  const workRate = clampNumber(payload.workRate ?? 0, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const teachingRate = clampNumber(payload.teachingRate, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const teachingDailyRate = clampNumber(payload.teachingDailyRate ?? 0, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const meetingRate = clampNumber(payload.meetingRate, 0, BLUEPRINT_LIMITS.MAX_RATE);
  const overtimePay = clampNumber(payload.overtimePay, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const activityPay = clampNumber(payload.activityPay, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  const bonusPay = clampNumber(payload.bonusPay ?? 0, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);

  const totalPay = clampNumber(
    baseSalary +
      allowance +
      teachingHours * teachingRate + teachingDays * teachingDailyRate +
      meetingHours * meetingRate +
      workHours * workRate +
      overtimePay +
      activityPay +
      bonusPay,
    0,
    BLUEPRINT_LIMITS.MAX_TOTAL
  );

  const cleanEmployeeId = (payload.employeeId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);

  return {
    ownerId,
    employeeId: cleanEmployeeId,
    recipientEmail: sanitizeOptionalEmail(payload.recipientEmail),
    employeeName: sanitizeString(payload.employeeName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    role: payload.role,
    employmentStatus: payload.employmentStatus,
    baseSalary,
    allowance,
    teachingHours,
    teachingMode,
    teachingDays,
    meetingHours,
    workHours,
    workRate,
    teachingRate,
    teachingDailyRate,
    meetingRate,
    overtimePay,
    activityPay,
    bonusPay,
    totalPay,
    periodMonth: sanitizePeriodMonth(payload.periodMonth),
    dateLabel: sanitizeString(payload.dateLabel, BLUEPRINT_LIMITS.DATE_LABEL_MAX, 'Hari Ini'),
    status: payload.status,
    verificationCode,
    driveLink: sanitizeDriveLink(payload.driveLink),
  };
}

function buildSlipVerificationPayload(params: {
  verificationCode: string;
  slipId: string;
  employeeName: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  periodMonth: string;
  dateLabel: string;
  totalPay: number;
  status: SlipStatus;
  driveLink?: string;
  settings: SchoolSettings;
}) {
  const sigUrl = (params.settings.treasurerSignatureUrl ?? '').slice(
    0,
    BLUEPRINT_LIMITS.SIGNATURE_URL_MAX
  );
  return {
    verificationCode: params.verificationCode,
    slipId: params.slipId,
    employeeName: sanitizeString(params.employeeName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    role: params.role,
    employmentStatus: params.employmentStatus,
    periodMonth: sanitizePeriodMonth(params.periodMonth),
    dateLabel: sanitizeString(params.dateLabel, BLUEPRINT_LIMITS.DATE_LABEL_MAX, 'Hari Ini'),
    totalPay: clampNumber(params.totalPay, 0, BLUEPRINT_LIMITS.MAX_TOTAL),
    status: params.status,
    schoolName: sanitizeString(
      params.settings.schoolName || DEFAULT_SETTINGS.schoolName,
      BLUEPRINT_LIMITS.SCHOOL_NAME_MAX,
      DEFAULT_SETTINGS.schoolName
    ),
    foundationTreasurerName: sanitizeString(
      params.settings.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName,
      BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,
      DEFAULT_SETTINGS.foundationTreasurerName
    ),
    foundationTreasurerNiy: sanitizeString(
      params.settings.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy,
      BLUEPRINT_LIMITS.NIY_MAX,
      DEFAULT_SETTINGS.foundationTreasurerNiy
    ),
    driveLink: sanitizeDriveLink(params.driveLink),
    hasManualSignature: sigUrl.length > 0,
    treasurerSignatureUrl: sigUrl,
  };
}

function toMillis(val: unknown): number {
  if (typeof val === 'string' || typeof val === 'number') return new Date(val).getTime() || 0;
  if (val && typeof val === 'object' && 'seconds' in val) return Number((val as {seconds:number}).seconds)*1000;
  return 0;
}

export async function ensureInitialSetup(
  uid: string,
  email?: string | null,
  displayName?: string | null
): Promise<void> {
  const { error } = await supabase.from('school_settings').upsert({
    id: 'default',
    school_name: DEFAULT_SETTINGS.schoolName,
    treasurer_name: sanitizeString(displayName || DEFAULT_SETTINGS.treasurerName, BLUEPRINT_LIMITS.TREASURER_NAME_MAX, DEFAULT_SETTINGS.treasurerName),
    foundation_treasurer_name: DEFAULT_SETTINGS.foundationTreasurerName,
    foundation_treasurer_niy: DEFAULT_SETTINGS.foundationTreasurerNiy,
    rate_mengajar: DEFAULT_SETTINGS.rateMengajar,
    rate_harian: DEFAULT_SETTINGS.rateHarian,
    rate_rapat: DEFAULT_SETTINGS.rateRapat,
    seeded_initial_data: false,
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw new Error(`Gagal menyiapkan pengaturan sekolah: ${error.message}`);
}

export function subscribeToSettings(
  uid: string,
  onData: (settings: SchoolSettings) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase.from('school_settings').select('*').eq('id','default').maybeSingle();
    if (error) { if (active) onError?.(new Error(error.message)); return; }
    if (!active) return;
    if (!data) {
      onData({
        ownerId: uid, schoolName: DEFAULT_SETTINGS.schoolName, treasurerName: DEFAULT_SETTINGS.treasurerName,
        foundationTreasurerName: DEFAULT_SETTINGS.foundationTreasurerName,
        foundationTreasurerNiy: DEFAULT_SETTINGS.foundationTreasurerNiy,
        treasurerSignatureUrl: '', logoDataUrl: '', rateMengajar: DEFAULT_SETTINGS.rateMengajar,
        rateRapat: DEFAULT_SETTINGS.rateRapat, rateHarian: DEFAULT_SETTINGS.rateHarian, seededInitialData: false,
      });
      return;
    }
    onData({
      ownerId: uid, schoolName: data.school_name, treasurerName: data.treasurer_name,
      foundationTreasurerName: data.foundation_treasurer_name,
      foundationTreasurerNiy: data.foundation_treasurer_niy,
      treasurerSignatureUrl: data.treasurer_signature_url ?? '',
      logoDataUrl: data.logo_data_url ?? '',
      rateMengajar: Number(data.rate_mengajar), rateHarian: Number(data.rate_harian ?? DEFAULT_SETTINGS.rateHarian), rateRapat: Number(data.rate_rapat),
      seededInitialData: Boolean(data.seeded_initial_data),
      updatedAt: data.updated_at,
    });
  };
  void load();
  const channel = supabase.channel('gaji-school-settings')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'school_settings' }, () => { void load(); })
    .subscribe();
  return () => { active = false; void supabase.removeChannel(channel); };
}

function sortPayrollRecords(items: PayrollRecord[]): PayrollRecord[] {
  return items.sort((a, b) => {
    const monthDiff = b.periodMonth.localeCompare(a.periodMonth);
    if (monthDiff !== 0) return monthDiff;
    const timeDiff = toMillis(b.createdAt) - toMillis(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return b.dateLabel.localeCompare(a.dateLabel);
  });
}

function mapPayrollRow(row: any): PayrollRecord {
  return {
    id: row.id, ownerId: row.created_by ?? '', employeeId: row.employee_id ?? '',
    recipientEmail: row.recipient_email ?? '', employeeName: row.employee_name,
    role: row.role, employmentStatus: row.employment_status,
    baseSalary: Number(row.base_salary), allowance: Number(row.allowance),
    teachingHours: Number(row.teaching_hours), teachingMode: row.teaching_mode === 'harian' ? 'harian' : 'jam_pelajaran', teachingDays: Number(row.teaching_days ?? 0), meetingHours: Number(row.meeting_hours),
    workHours: Number(row.work_hours ?? 0), workRate: Number(row.work_rate ?? 0),
    teachingRate: Number(row.teaching_rate), teachingDailyRate: Number(row.teaching_daily_rate ?? 0), meetingRate: Number(row.meeting_rate),
    overtimePay: Number(row.overtime_pay), activityPay: Number(row.activity_pay), bonusPay: Number(row.bonus_pay ?? 0),
    totalPay: Number(row.total_pay), periodMonth: row.period_month,
    dateLabel: row.date_label, status: row.status,
    verificationCode: row.verification_code ?? '', driveLink: row.drive_link ?? '',
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function subscribeToPayrollRecords(
  onData: (records: PayrollRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase.from('payroll_records').select('*').order('period_month',{ascending:false}).order('created_at',{ascending:false});
    if (error) { if (active) onError?.(new Error(error.message)); return; }
    if (active) onData(sortPayrollRecords((data ?? []).map(mapPayrollRow)));
  };
  void load();
  const channel = supabase.channel('gaji-payroll-all')
    .on('postgres_changes',{event:'*',schema:'public',table:'payroll_records'},()=>{void load();})
    .subscribe();
  return () => { active=false; void supabase.removeChannel(channel); };
}

export function subscribeToMyPayrollRecords(
  email: string,
  onData: (records: PayrollRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase.from('payroll_records').select('*').ilike('recipient_email',normalizeEmail(email)).order('period_month',{ascending:false}).order('created_at',{ascending:false});
    if (error) { if (active) onError?.(new Error(error.message)); return; }
    if (active) onData(sortPayrollRecords((data ?? []).map(mapPayrollRow)));
  };
  void load();
  const channel = supabase.channel('gaji-payroll-own')
    .on('postgres_changes',{event:'*',schema:'public',table:'payroll_records'},()=>{void load();})
    .subscribe();
  return () => { active=false; void supabase.removeChannel(channel); };
}

export async function updateTariffSettings(rateMengajar: number, rateHarian: number, rateRapat: number): Promise<void> {
  const { error } = await supabase.from('school_settings').update({
    rate_mengajar: clampNumber(rateMengajar,0,BLUEPRINT_LIMITS.MAX_RATE),
    rate_harian: clampNumber(rateHarian,0,BLUEPRINT_LIMITS.MAX_RATE),
    rate_rapat: clampNumber(rateRapat,0,BLUEPRINT_LIMITS.MAX_RATE),
  }).eq('id','default');
  if (error) throw new Error(`Gagal memperbarui tarif: ${error.message}`);
}

export async function updateSchoolProfile(
  schoolName: string,
  treasurerName: string,
  foundationTreasurerName: string,
  foundationTreasurerNiy: string,
  treasurerSignatureUrl?: string,
  recordsForVerificationSync?: PayrollRecord[],
  logoDataUrl?: string
): Promise<void> {
  const clean = {
    school_name: sanitizeString(schoolName,BLUEPRINT_LIMITS.SCHOOL_NAME_MAX,DEFAULT_SETTINGS.schoolName),
    treasurer_name: sanitizeString(treasurerName,BLUEPRINT_LIMITS.TREASURER_NAME_MAX,DEFAULT_SETTINGS.treasurerName),
    foundation_treasurer_name: sanitizeString(foundationTreasurerName,BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX,DEFAULT_SETTINGS.foundationTreasurerName),
    foundation_treasurer_niy: sanitizeString(foundationTreasurerNiy,BLUEPRINT_LIMITS.NIY_MAX,DEFAULT_SETTINGS.foundationTreasurerNiy),
    treasurer_signature_url: (treasurerSignatureUrl ?? '').slice(0,BLUEPRINT_LIMITS.SIGNATURE_URL_MAX),
    logo_data_url: (logoDataUrl ?? '').slice(0, 3000000),
  };
  const { error } = await supabase.from('school_settings').update(clean).eq('id','default');
  if (error) throw new Error(`Gagal memperbarui profil sekolah: ${error.message}`);
  const codes = (recordsForVerificationSync ?? []).map(r=>r.verificationCode).filter((v): v is string => Boolean(v && BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(v))).slice(0,150);
  if (codes.length) {
    const { error: syncError } = await supabase.from('slip_verifications').update({
      school_name: clean.school_name, foundation_treasurer_name: clean.foundation_treasurer_name,
      foundation_treasurer_niy: clean.foundation_treasurer_niy,
      has_manual_signature: clean.treasurer_signature_url.length > 0,
      treasurer_signature_url: clean.treasurer_signature_url,
    }).in('verification_code',codes);
    if (syncError) throw new Error(`Profil sekolah tersimpan, tetapi data QR belum tersinkron: ${syncError.message}`);
  }
}

function payrollToDb(v: ReturnType<typeof buildValidatedPayrollFields>, createdBy: string) {
  return {
    employee_id: v.employeeId || null, recipient_email: v.recipientEmail || null,
    employee_name: v.employeeName, role: v.role, employment_status: v.employmentStatus,
    base_salary: v.baseSalary, allowance: v.allowance, teaching_hours: v.teachingHours, teaching_mode: v.teachingMode, teaching_days: v.teachingDays,
    meeting_hours: v.meetingHours, work_hours: v.workHours, work_rate: v.workRate, teaching_rate: v.teachingRate, teaching_daily_rate: v.teachingDailyRate, meeting_rate: v.meetingRate,
    overtime_pay: v.overtimePay, activity_pay: v.activityPay, bonus_pay: v.bonusPay, total_pay: v.totalPay,
    period_month: v.periodMonth, date_label: v.dateLabel, status: v.status,
    verification_code: v.verificationCode, drive_link: v.driveLink, created_by: createdBy,
  };
}

function verificationToDb(v: ReturnType<typeof buildSlipVerificationPayload>) {
  return {
    verification_code: v.verificationCode, slip_id: v.slipId,
    employee_name: v.employeeName, role: v.role, employment_status: v.employmentStatus,
    period_month: v.periodMonth, date_label: v.dateLabel, total_pay: v.totalPay,
    status: v.status, school_name: v.schoolName,
    foundation_treasurer_name: v.foundationTreasurerName,
    foundation_treasurer_niy: v.foundationTreasurerNiy, drive_link: v.driveLink,
    has_manual_signature: v.hasManualSignature,
    treasurer_signature_url: v.treasurerSignatureUrl,
  };
}

export async function createPayrollRecord(
  uid: string, payload: PayrollInputPayload, settings: SchoolSettings
): Promise<PayrollRecord> {
  const verificationCode = generateVerificationCode(payload.periodMonth);
  const validated = buildValidatedPayrollFields(uid,payload,verificationCode);
  const { data, error } = await supabase.from('payroll_records')
    .insert(payrollToDb(validated,uid)).select('*').single();
  if (error) throw new Error(`Gagal menyimpan slip gaji: ${error.message}`);
  const verifyPayload = buildSlipVerificationPayload({
    verificationCode, slipId:data.id, employeeName:validated.employeeName, role:validated.role,
    employmentStatus:validated.employmentStatus, periodMonth:validated.periodMonth,
    dateLabel:validated.dateLabel, totalPay:validated.totalPay, status:validated.status,
    driveLink:validated.driveLink, settings,
  });
  const { error: verifyError } = await supabase.from('slip_verifications').upsert(
    verificationToDb(verifyPayload),{onConflict:'verification_code'}
  );
  if (verifyError) {
    await supabase.from('payroll_records').delete().eq('id',data.id);
    throw new Error(`Slip tersimpan tetapi QR gagal dibuat: ${verifyError.message}`);
  }
  return mapPayrollRow(data);
}

export async function updateDraftPayrollRecord(
  uid: string, recordId: string, payload: PayrollInputPayload,
  settings: SchoolSettings, existingVerificationCode?: string
): Promise<PayrollRecord> {
  const verificationCode = existingVerificationCode && BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(existingVerificationCode)
    ? existingVerificationCode : generateVerificationCode(payload.periodMonth);
  const validated = buildValidatedPayrollFields(uid,payload,verificationCode);
  const { data, error } = await supabase.from('payroll_records')
    .update(payrollToDb(validated,uid)).eq('id',recordId).eq('status','Draft').select('*').maybeSingle();
  if (error) throw new Error(`Gagal memperbarui slip: ${error.message}`);
  if (!data) throw new Error('Slip tidak ditemukan atau sudah berstatus Lunas.');
  const verifyPayload = buildSlipVerificationPayload({
    verificationCode, slipId:recordId, employeeName:validated.employeeName, role:validated.role,
    employmentStatus:validated.employmentStatus, periodMonth:validated.periodMonth,
    dateLabel:validated.dateLabel, totalPay:validated.totalPay, status:validated.status,
    driveLink:validated.driveLink, settings,
  });
  const { error: verifyError } = await supabase.from('slip_verifications')
    .upsert(verificationToDb(verifyPayload),{onConflict:'verification_code'});
  if (verifyError) throw new Error(`Slip diperbarui tetapi QR belum tersinkron: ${verifyError.message}`);
  return mapPayrollRow(data);
}

export async function updatePayrollElectronicSignatureMeta(
  record: PayrollRecord, settings: SchoolSettings, driveLink: string
): Promise<string> {
  const cleanDriveLink = sanitizeDriveLink(driveLink);
  const verificationCode = record.verificationCode &&
    BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(record.verificationCode)
      ? record.verificationCode : buildFallbackVerificationCode(record.id,record.periodMonth);
  const { error } = await supabase.from('payroll_records').update({
    verification_code:verificationCode, drive_link:cleanDriveLink,
  }).eq('id',record.id);
  if (error) throw new Error(`Link Google Drive gagal disimpan: ${error.message}`);
  const verifyPayload = buildSlipVerificationPayload({
    verificationCode, slipId:record.id, employeeName:record.employeeName, role:record.role,
    employmentStatus:record.employmentStatus, periodMonth:record.periodMonth,
    dateLabel:record.dateLabel, totalPay:record.totalPay, status:record.status,
    driveLink:cleanDriveLink, settings,
  });
  const { error: verifyError } = await supabase.from('slip_verifications')
    .upsert(verificationToDb(verifyPayload),{onConflict:'verification_code'});
  if (verifyError) throw new Error(`Link tersimpan tetapi QR belum tersinkron: ${verifyError.message}`);
  return verificationCode;
}

export async function ensureSlipVerificationSynced(
  record: PayrollRecord, settings: SchoolSettings
): Promise<string> {
  if (record.verificationCode && BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(record.verificationCode)) {
    const { data, error } = await supabase.from('slip_verifications')
      .select('verification_code').eq('verification_code',record.verificationCode).maybeSingle();
    if (!error && data) return record.verificationCode;
  }
  return updatePayrollElectronicSignatureMeta(record,settings,record.driveLink ?? '');
}

export async function getSlipVerificationByCode(code: string): Promise<SlipVerification | null> {
  const cleanCode=code.trim().toUpperCase();
  if (!BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(cleanCode)) return null;
  const { data, error } = await supabase.rpc('verify_gaji_slip',{p_code:cleanCode});
  if (error) throw new Error(`Verifikasi QR gagal: ${error.message}`);
  const row=Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    verificationCode:row.verification_code, slipId:row.slip_id ?? '',
    employeeName:row.employee_name, role:row.role, employmentStatus:row.employment_status,
    periodMonth:row.period_month, dateLabel:row.date_label, totalPay:Number(row.total_pay),
    status:row.status, schoolName:row.school_name,
    logoDataUrl:row.logo_data_url ?? '',
    foundationTreasurerName:row.foundation_treasurer_name,
    foundationTreasurerNiy:row.foundation_treasurer_niy,
    driveLink:row.drive_link ?? '',
    hasManualSignature:Boolean(row.has_manual_signature),
    treasurerSignatureUrl:row.treasurer_signature_url ?? '',
  };
}

export async function deletePayrollRecord(recordId: string, verificationCode?: string): Promise<void> {
  // Ambil kode dari database jika komponen tidak mengirimkannya.
  let codeToDelete = verificationCode?.trim().toUpperCase() || '';
  if (!codeToDelete) {
    const { data: current, error: lookupError } = await supabase
      .from('payroll_records')
      .select('verification_code')
      .eq('id', recordId)
      .maybeSingle();
    if (lookupError) throw new Error(`Gagal membaca data slip sebelum dihapus: ${lookupError.message}`);
    codeToDelete = String(current?.verification_code || '').trim().toUpperCase();
  }

  // Bersihkan data verifikasi terlebih dahulu agar QR tidak tertinggal.
  // Jika penghapusan data verifikasi ditolak, slip utama tetap aman.
  if (codeToDelete && BLUEPRINT_LIMITS.VERIFICATION_CODE_PATTERN.test(codeToDelete)) {
    const { error: verifyError } = await supabase
      .from('slip_verifications')
      .delete()
      .eq('verification_code', codeToDelete);
    if (verifyError) throw new Error(`Gagal menghapus data verifikasi QR: ${verifyError.message}`);
  }

  const { error, data } = await supabase
    .from('payroll_records')
    .delete()
    .eq('id', recordId)
    .select('id');
  if (error) throw new Error(`Gagal menghapus slip gaji: ${error.message}`);
  if (!data || data.length === 0) {
    throw new Error('Slip tidak terhapus. Pastikan Anda masuk sebagai Admin dan data slip masih tersedia.');
  }
}

export interface EmployeeInputPayload {
  fullName: string;
  email?: string;
  role: EmployeeRole;
  employmentStatus: EmploymentStatus;
  position?: string;
  defaultBaseSalary: number;
  defaultAllowance: number;
  hourlyRate?: number;
}

function buildValidatedEmployeeFields(ownerId: string, payload: EmployeeInputPayload) {
  const isBaseSalaryEligible = payload.employmentStatus === 'Tetap' || payload.employmentStatus === 'Honorer';
  return {
    ownerId,
    fullName: sanitizeString(payload.fullName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Pegawai Sekolah'),
    email: sanitizeOptionalEmail(payload.email),
    role: payload.role,
    employmentStatus: payload.employmentStatus,
    position: (payload.position ?? '').trim().slice(0, BLUEPRINT_LIMITS.POSITION_MAX),
    defaultBaseSalary: isBaseSalaryEligible ? clampNumber(payload.defaultBaseSalary, 0, BLUEPRINT_LIMITS.MAX_COMPONENT) : 0,
    defaultAllowance: clampNumber(payload.defaultAllowance, 0, BLUEPRINT_LIMITS.MAX_COMPONENT),
    hourlyRate: payload.role === 'Karyawan' ? clampNumber(payload.hourlyRate ?? 0, 0, BLUEPRINT_LIMITS.MAX_RATE) : 0,
  };
}

export function subscribeToEmployees(
  onData: (employees: EmployeeRecipient[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase.from('employees').select('*').order('full_name');
    if (error) {
      if (active) onError?.(new Error(error.message));
      return;
    }
    const items = (data ?? []).map((row: any) => ({
      id: row.id,
      ownerId: row.created_by ?? '',
      fullName: row.full_name,
      email: row.email ?? '',
      role: row.role,
      employmentStatus: row.employment_status,
      position: row.position ?? '',
      defaultBaseSalary: Number(row.default_base_salary ?? 0),
      defaultAllowance: Number(row.default_allowance ?? 0),
      hourlyRate: Number(row.hourly_rate ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })) as EmployeeRecipient[];
    if (active) onData(items);
  };
  void load();
  const channel = supabase.channel('gaji-employees')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, () => { void load(); })
    .subscribe();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export async function createEmployeeRecipient(
  uid: string,
  adminEmail: string,
  payload: EmployeeInputPayload
): Promise<EmployeeRecipient> {
  const validated = buildValidatedEmployeeFields(uid, payload);
  const { data, error } = await supabase.from('employees').insert({
    full_name: validated.fullName,
    email: validated.email || null,
    role: validated.role,
    employment_status: validated.employmentStatus,
    position: validated.position,
    default_base_salary: validated.defaultBaseSalary,
    default_allowance: validated.defaultAllowance,
    hourly_rate: validated.hourlyRate,
    created_by: uid,
  }).select('*').single();
  if (error) throw new Error(`Gagal menambahkan pegawai: ${error.message}`);
  if (validated.email) {
    const { error: payrollError } = await supabase.from('payroll_records')
      .update({ employee_id: data.id, recipient_email: validated.email })
      .ilike('employee_name', validated.fullName);
    if (payrollError) throw new Error(`Pegawai tersimpan, tetapi pengaitan slip gagal: ${payrollError.message}`);
  }
  return {
    id: data.id, ownerId: data.created_by ?? uid, fullName: data.full_name,
    email: data.email ?? '', role: data.role, employmentStatus: data.employment_status,
    position: data.position ?? '', defaultBaseSalary: Number(data.default_base_salary),
    defaultAllowance: Number(data.default_allowance), hourlyRate: Number(data.hourly_rate ?? 0), createdAt: data.created_at, updatedAt: data.updated_at,
  };
}

export async function updateEmployeeRecipient(
  uid: string,
  adminEmail: string,
  employeeId: string,
  payload: EmployeeInputPayload,
  previousEmail?: string
): Promise<EmployeeRecipient> {
  const validated = buildValidatedEmployeeFields(uid, payload);
  const { data, error } = await supabase.from('employees').update({
    full_name: validated.fullName,
    email: validated.email || null,
    role: validated.role,
    employment_status: validated.employmentStatus,
    position: validated.position,
    default_base_salary: validated.defaultBaseSalary,
    default_allowance: validated.defaultAllowance,
    hourly_rate: validated.hourlyRate,
  }).eq('id', employeeId).select('*').single();
  if (error) throw new Error(`Gagal memperbarui pegawai: ${error.message}`);
  const { error: payrollError } = await supabase.from('payroll_records')
    .update({ employee_id: employeeId, recipient_email: validated.email || null })
    .eq('employee_id', employeeId);
  if (payrollError) throw new Error(`Data pegawai diperbarui, tetapi slip belum tersinkron: ${payrollError.message}`);
  return {
    id: data.id, ownerId: data.created_by ?? uid, fullName: data.full_name,
    email: data.email ?? '', role: data.role, employmentStatus: data.employment_status,
    position: data.position ?? '', defaultBaseSalary: Number(data.default_base_salary),
    defaultAllowance: Number(data.default_allowance), hourlyRate: Number(data.hourly_rate ?? 0), createdAt: data.created_at, updatedAt: data.updated_at,
  };
}

export async function deleteEmployeeRecipient(
  employeeId: string,
  email?: string
): Promise<void> {
  const { error } = await supabase.from('employees').delete().eq('id', employeeId);
  if (error) throw new Error(`Gagal menghapus pegawai: ${error.message}`);
}

export async function importEmployeesFromRecords(
  uid: string,
  records: PayrollRecord[],
  existingEmployees: EmployeeRecipient[]
): Promise<number> {
  const existingNames = new Set(existingEmployees.map((e) => e.fullName.trim().toLowerCase()));
  const unique = new Map<string, EmployeeInputPayload>();
  records.forEach((r) => {
    const key = r.employeeName.trim().toLowerCase();
    if (!key || existingNames.has(key) || unique.has(key)) return;
    unique.set(key, {
      fullName: r.employeeName, email: r.recipientEmail || '', role: r.role,
      employmentStatus: r.employmentStatus, position: r.role === 'Guru' ? 'Guru' : 'Staf Sekolah',
      defaultBaseSalary: r.baseSalary, defaultAllowance: r.allowance,
    });
  });
  if (!unique.size) return 0;
  const rows = [...unique.values()].map((p) => {
    const v = buildValidatedEmployeeFields(uid, p);
    return {
      full_name: v.fullName, email: v.email || null, role: v.role,
      employment_status: v.employmentStatus, position: v.position,
      default_base_salary: v.defaultBaseSalary, default_allowance: v.defaultAllowance,
      created_by: uid,
    };
  });
  const { error } = await supabase.from('employees').insert(rows);
  if (error) throw new Error(`Gagal mengimpor pegawai: ${error.message}`);
  return rows.length;
}

export interface AdminInputPayload {
  email: string;
  fullName: string;
  roleLabel: string;
  signatureUrl?: string;
  useAsQrSignature?: boolean;
}

export function subscribeToAdmins(
  onData: (admins: AdminUser[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  const load = async () => {
    const { data, error } = await supabase.from('admin_users').select('*').order('email');
    if (error) { if (active) onError?.(new Error(error.message)); return; }
    const items = (data ?? []).map((row: any) => ({
      id: row.email, email: row.email, fullName: row.full_name,
      roleLabel: row.role_label, signatureUrl: row.signature_url ?? '',
      addedByEmail: row.added_by_email ?? '', createdAt: row.created_at, updatedAt: row.updated_at,
    })) as AdminUser[];
    items.sort((a,b) => a.email === BOOTSTRAP_ADMIN_EMAIL ? -1 : b.email === BOOTSTRAP_ADMIN_EMAIL ? 1 : a.fullName.localeCompare(b.fullName,'id'));
    if (active) onData(items);
  };
  void load();
  const channel = supabase.channel('gaji-admins')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_users' }, () => { void load(); })
    .subscribe();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export async function addAdminUser(currentAdminEmail: string, payload: AdminInputPayload): Promise<AdminUser> {
  const normalized = normalizeEmail(payload.email);
  if (!normalized || normalized.length > BLUEPRINT_LIMITS.EMAIL_MAX || !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalized)) {
    throw new Error('Format alamat email Google tidak valid.');
  }
  const fullName = sanitizeString(payload.fullName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Admin Sekolah');
  const roleLabel = sanitizeString(payload.roleLabel, BLUEPRINT_LIMITS.ADMIN_ROLE_MAX, 'Admin');
  const signatureUrl = (payload.signatureUrl ?? '').slice(0, BLUEPRINT_LIMITS.SIGNATURE_URL_MAX);
  const { error } = await supabase.from('admin_users').insert({
    email: normalized, full_name: fullName, role_label: roleLabel,
    signature_url: signatureUrl, added_by_email: normalizeEmail(currentAdminEmail),
  });
  if (error) {
    if (error.code === '23505') throw new Error(`Email ${normalized} sudah terdaftar sebagai Admin.`);
    throw new Error(`Gagal mendaftarkan admin: ${error.message}`);
  }
  if (payload.useAsQrSignature && signatureUrl) {
    const { error: settingsError } = await supabase.from('school_settings')
      .update({ treasurer_signature_url: signatureUrl }).eq('id','default');
    if (settingsError) throw new Error(`Admin tersimpan, tetapi tanda tangan belum diperbarui: ${settingsError.message}`);
  }
  return { id: normalized, email: normalized, fullName, roleLabel, signatureUrl, addedByEmail: normalizeEmail(currentAdminEmail) };
}

export async function updateAdminUser(
  adminEmail: string,
  payload: Pick<AdminInputPayload, 'fullName' | 'roleLabel' | 'signatureUrl' | 'useAsQrSignature'>
): Promise<void> {
  const normalized = normalizeEmail(adminEmail);
  const signatureUrl = (payload.signatureUrl ?? '').slice(0, BLUEPRINT_LIMITS.SIGNATURE_URL_MAX);
  const { error } = await supabase.from('admin_users').update({
    full_name: sanitizeString(payload.fullName, BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX, 'Admin Sekolah'),
    role_label: sanitizeString(payload.roleLabel, BLUEPRINT_LIMITS.ADMIN_ROLE_MAX, 'Admin'),
    signature_url: signatureUrl,
  }).eq('email', normalized);
  if (error) throw new Error(`Gagal memperbarui admin: ${error.message}`);
  if (payload.useAsQrSignature) {
    const { error: settingsError } = await supabase.from('school_settings')
      .update({ treasurer_signature_url: signatureUrl }).eq('id','default');
    if (settingsError) throw new Error(`Data admin diperbarui, tetapi tanda tangan belum: ${settingsError.message}`);
  }
}

export async function deleteAdminUser(adminEmail: string, currentAdminEmail: string): Promise<void> {
  const normalized = normalizeEmail(adminEmail);
  const current = normalizeEmail(currentAdminEmail);
  if (normalized === BOOTSTRAP_ADMIN_EMAIL) throw new Error('Admin Utama tidak dapat dihapus.');
  if (normalized === current) throw new Error('Anda tidak dapat menghapus akun Anda sendiri.');
  const { error } = await supabase.from('admin_users').delete().eq('email', normalized);
  if (error) throw new Error(`Gagal menghapus admin: ${error.message}`);
}


export type PersonalPayrollSettings = Record<string, number>;

export const PERSONAL_PAYROLL_TARGETS = [
  { email: 'ellysumantri86@gmail.com', name: 'Admin Utama' },
  { email: 'umilailasari@gmail.com', name: 'Umi Laila Sari - Bendahara Umum' },
] as const;

export async function loadPersonalPayrollSettings(): Promise<Record<string, PersonalPayrollSettings>> {
  const { data, error } = await supabase.from('payroll_personal_settings')
    .select('target_email, component_settings');
  if (error) throw new Error(`Gagal memuat pengaturan gaji khusus: ${error.message}`);
  return Object.fromEntries((data ?? []).map((row: any) => [
    normalizeEmail(row.target_email),
    (row.component_settings ?? {}) as PersonalPayrollSettings,
  ]));
}

export async function savePersonalPayrollSettings(
  targetEmail: string,
  values: PersonalPayrollSettings
): Promise<void> {
  const target = normalizeEmail(targetEmail);
  if (!PERSONAL_PAYROLL_TARGETS.some((item) => item.email === target)) {
    throw new Error('Akun tidak termasuk penerima pengaturan gaji khusus.');
  }
  const clean: PersonalPayrollSettings = {};
  for (const [key, value] of Object.entries(values)) {
    if (!/^(baseSalary|allowance|teachingRate|teachingDailyRate|meetingRate|workRate|overtimePay|activityPay|bonusPay)$/.test(key)) continue;
    clean[key] = clampNumber(Number(value) || 0, 0, BLUEPRINT_LIMITS.MAX_COMPONENT);
  }
  const { error } = await supabase.from('payroll_personal_settings').upsert({
    target_email: target,
    display_name: PERSONAL_PAYROLL_TARGETS.find((item) => item.email === target)?.name ?? target,
    component_settings: clean,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'target_email' });
  if (error) throw new Error(`Gagal menyimpan pengaturan gaji khusus: ${error.message}`);
}


export interface AttendanceDateLock {
  id: string;
  startDate: string;
  endDate: string;
  description: string;
  isActive: boolean;
}

export async function loadAttendanceDateLocks(): Promise<AttendanceDateLock[]> {
  const { data, error } = await supabase
    .from('attendance_date_locks')
    .select('id, start_date, end_date, description, is_active')
    .order('start_date', { ascending: false });
  if (error) throw new Error(`Gagal memuat pengaturan kunci tanggal: ${error.message}`);
  return (data ?? []).map((row: any) => ({
    id: row.id,
    startDate: row.start_date,
    endDate: row.end_date,
    description: row.description,
    isActive: row.is_active,
  }));
}

export async function saveAttendanceDateLock(input: {
  id?: string;
  startDate: string;
  endDate: string;
  description: string;
  isActive: boolean;
}): Promise<void> {
  if (!input.startDate || !input.endDate || input.endDate < input.startDate) {
    throw new Error('Rentang tanggal kunci tidak valid.');
  }
  if (!input.description.trim()) throw new Error('Keterangan wajib diisi.');
  const values = {
    start_date: input.startDate,
    end_date: input.endDate,
    description: input.description.trim(),
    is_active: input.isActive,
    updated_at: new Date().toISOString(),
  };
  const query = input.id
    ? supabase.from('attendance_date_locks').update(values).eq('id', input.id)
    : supabase.from('attendance_date_locks').insert({ ...values, created_by: (await supabase.auth.getUser()).data.user?.id });
  const { error } = await query;
  if (error) throw new Error(`Gagal menyimpan kunci tanggal: ${error.message}`);
}

export async function deleteAttendanceDateLock(id: string): Promise<void> {
  const { error } = await supabase.from('attendance_date_locks').delete().eq('id', id);
  if (error) throw new Error(`Gagal menghapus kunci tanggal: ${error.message}`);
}


export interface PayrollRecapArchive {
  id: string;
  periodMonth: string;
  fileName: string;
  filePath: string;
  employeeCount: number;
  totalPay: number;
  verificationCode: string;
  driveLink?: string;
  signatoryName?: string;
  signatoryNiy?: string;
  signedAt?: string;
  createdAt: string;
}

export interface PayrollRecapVerification {
  verificationCode: string;
  periodMonth: string;
  schoolName: string;
  employeeCount: number;
  totalPay: number;
  fileName: string;
  driveLink?: string;
  signatoryName?: string;
  signatoryNiy?: string;
  signedAt?: string;
  createdAt: string;
}

export async function savePayrollRecapArchive(input: {
  periodMonth: string;
  pdf: Blob;
  employeeCount: number;
  totalPay: number;
  signatoryName: string;
  signatoryNiy: string;
  signedAt: string;
}): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  const user = userResult.user;
  if (userError || !user) throw new Error('Sesi login tidak ditemukan.');
  if ((user.email ?? '').toLowerCase() !== 'ellysumantri86@gmail.com') {
    throw new Error('Hanya Admin Utama yang dapat menyimpan arsip rekap PDF.');
  }
  const safePeriod = input.periodMonth.replace(/[^0-9-]/g, '');
  const fileName = `Rekap_Gaji_Bulanan_${safePeriod}_${Date.now()}.pdf`;
  const filePath = `${user.id}/${safePeriod}/${fileName}`;
  const { error: uploadError } = await supabase.storage.from('payroll-recaps')
    .upload(filePath, input.pdf, { contentType: 'application/pdf', upsert: false });
  if (uploadError) throw new Error(`Gagal mengunggah PDF rekap: ${uploadError.message}`);
  const { data: archive, error: insertError } = await supabase.from('payroll_recap_archives').insert({
    owner_id: user.id,
    period_month: safePeriod,
    file_path: filePath,
    file_name: fileName,
    employee_count: input.employeeCount,
    total_pay: input.totalPay,
    verification_code: `REKAP-${safePeriod.replace(/[^0-9]/g, '')}`,
    signatory_name: input.signatoryName,
    signatory_niy: input.signatoryNiy,
    signed_at: input.signedAt,
  }).select('id').single();
  if (insertError || !archive) {
    await supabase.storage.from('payroll-recaps').remove([filePath]);
    throw new Error(`PDF terunggah tetapi metadata arsip gagal disimpan: ${insertError?.message ?? 'ID arsip tidak ditemukan'}`);
  }

  // Setelah arsip aman di Supabase, unggah otomatis salinannya ke folder Google Drive.
  const { data: driveResult, error: driveError } = await supabase.functions.invoke('upload-payroll-recap-to-drive', {
    body: { archiveId: archive.id },
  });
  if (driveError || !driveResult?.success || !driveResult?.driveLink) {
    const reason = driveResult?.error || driveError?.message || 'Respons upload Google Drive tidak valid.';
    throw new Error(`Arsip PDF sudah tersimpan di Supabase, tetapi unggah otomatis ke Google Drive gagal: ${reason}`);
  }
}

export async function retryPayrollRecapDriveUpload(archiveId: string): Promise<string> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  const user = userResult.user;
  if (userError || !user || normalizeEmail(user.email) !== 'ellysumantri86@gmail.com') {
    throw new Error('Hanya Admin Utama yang dapat mengunggah arsip ke Google Drive.');
  }
  const { data, error } = await supabase.functions.invoke('upload-payroll-recap-to-drive', {
    body: { archiveId },
  });
  if (error) {
    let detail = error.message;
    try {
      const response = (error as any).context;
      if (response && typeof response.json === 'function') {
        const body = await response.json();
        detail = body?.error || body?.message || detail;
        if (body?.detail) detail += ` — ${body.detail}`;
      }
    } catch { /* gunakan pesan fungsi jika body tidak dapat dibaca */ }
    throw new Error(`Gagal mengunggah ke Google Drive: ${detail}`);
  }
  if (!data?.success || !data?.driveLink) {
    throw new Error(data?.error || 'Google Drive belum mengembalikan tautan file.');
  }
  return data.driveLink as string;
}

export async function loadPayrollRecapArchives(): Promise<PayrollRecapArchive[]> {
  const { data, error } = await supabase.from('payroll_recap_archives')
    .select('id, period_month, file_name, file_path, employee_count, total_pay, verification_code, drive_link, signatory_name, signatory_niy, signed_at, created_at')
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Gagal memuat arsip rekap PDF: ${error.message}`);
  return (data ?? []).map((row: any) => ({
    id: row.id,
    periodMonth: row.period_month,
    fileName: row.file_name,
    filePath: row.file_path,
    employeeCount: Number(row.employee_count ?? 0),
    totalPay: Number(row.total_pay ?? 0),
    verificationCode: row.verification_code ?? `REKAP-${String(row.period_month).replace(/[^0-9]/g, '')}`,
    driveLink: row.drive_link ?? '',
    signatoryName: row.signatory_name ?? '',
    signatoryNiy: row.signatory_niy ?? '',
    signedAt: row.signed_at ?? '',
    createdAt: row.created_at,
  }));
}

export async function downloadPayrollRecapArchive(filePath: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from('payroll-recaps').download(filePath);
  if (error || !data) throw new Error(`Gagal mengunduh arsip PDF: ${error?.message ?? 'File tidak ditemukan'}`);
  return data;
}


export async function getPayrollRecapVerification(code: string): Promise<PayrollRecapVerification | null> {
  const cleanCode = code.trim().toUpperCase();
  if (!/^REKAP-[0-9]{6}$/.test(cleanCode)) return null;
  const { data, error } = await supabase.rpc('verify_payroll_recap', { p_code: cleanCode });
  if (error) throw new Error(`Gagal memverifikasi rekap gaji: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    verificationCode: row.verification_code,
    periodMonth: row.period_month,
    schoolName: row.school_name || 'SIT Qudwah Sungai Rengit',
    employeeCount: Number(row.employee_count ?? 0),
    totalPay: Number(row.total_pay ?? 0),
    fileName: row.file_name,
    driveLink: row.drive_link || '',
    signatoryName: row.signatory_name || '',
    signatoryNiy: row.signatory_niy || '',
    signedAt: row.signed_at || '',
    createdAt: row.created_at,
  };
}

export async function updatePayrollRecapDriveLink(id: string, driveLink: string): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  const user = userResult.user;
  if (userError || !user || (user.email ?? '').toLowerCase() !== 'ellysumantri86@gmail.com') {
    throw new Error('Hanya Admin Utama yang dapat mengubah tautan Google Drive arsip rekap.');
  }
  const cleanLink = driveLink.trim();
  if (cleanLink && !/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(cleanLink)) {
    throw new Error('Masukkan tautan Google Drive yang valid.');
  }
  const { error } = await supabase.from('payroll_recap_archives')
    .update({ drive_link: cleanLink || null }).eq('id', id);
  if (error) throw new Error(`Gagal menyimpan tautan Google Drive: ${error.message}`);
}


export async function deletePayrollRecapArchive(archive: PayrollRecapArchive): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  const user = userResult.user;
  if (userError || !user || (user.email ?? '').toLowerCase() !== 'ellysumantri86@gmail.com') {
    throw new Error('Hanya Admin Utama yang dapat menghapus arsip rekap PDF.');
  }

  // Jika belum memiliki salinan Google Drive, hapus langsung melalui Supabase
  // sehingga tidak bergantung pada Edge Function Google Drive.
  if (!archive.driveLink) {
    const { error: storageError } = await supabase.storage.from('payroll-recaps').remove([archive.filePath]);
    if (storageError) {
      throw new Error('Gagal menghapus file PDF dari Supabase Storage: ' + storageError.message);
    }
    const { error: rowError } = await supabase.from('payroll_recap_archives').delete().eq('id', archive.id);
    if (rowError) {
      throw new Error('File PDF di Storage sudah dihapus, tetapi data arsip gagal dihapus: ' + rowError.message);
    }
    return;
  }

  // Jika ada salinan Google Drive, gunakan Edge Function agar file di Drive
  // juga dihapus sebelum menghapus salinan Supabase.
  const { data: deleteResult, error: deleteError } = await supabase.functions.invoke('delete-payroll-recap-archive', {
    body: { archiveId: archive.id },
  });
  if (deleteError || !deleteResult?.success) {
    const detail = deleteResult?.error || deleteError?.message || 'Tidak ada detail dari Edge Function.';
    throw new Error('Gagal menghapus salinan Google Drive. Pastikan Edge Function delete-payroll-recap-archive sudah di-deploy. Detail: ' + detail);
  }

  const { error: storageError } = await supabase.storage.from('payroll-recaps').remove([archive.filePath]);
  if (storageError) {
    throw new Error('Data arsip dan salinan Google Drive telah dihapus, tetapi file cadangan di Supabase Storage gagal dihapus: ' + storageError.message);
  }
}
