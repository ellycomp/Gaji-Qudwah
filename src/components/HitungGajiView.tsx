import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  Link2,
  Plus,
  ReceiptText,
  Save,
  User,
  UserPlus,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  EmployeeRecipient,
  EmployeeRole,
  EmploymentStatus,
  formatNumberInput,
  formatPeriodMonthLong,
  formatRupiah,
  formatTodayDateLabel,
  getCurrentPeriodMonth,
  parseNumericInput,
  PayrollRecord,
  SchoolSettings,
  SlipStatus,
} from '../types/payroll';
import { PayrollInputPayload, normalizeEmail } from '../services/payrollService';
import { supabase } from '../lib/supabase';

interface HitungGajiViewProps {
  settings: SchoolSettings;
  employees: EmployeeRecipient[];
  preselectedEmployee?: EmployeeRecipient | null;
  editingDraft?: PayrollRecord | null;
  onQuickAddEmployee: (role: EmployeeRole) => void;
  onSubmitPayroll: (
    payload: PayrollInputPayload,
    draftId?: string
  ) => Promise<void>;
  onCancelEdit?: () => void;
}

export const HitungGajiView: React.FC<HitungGajiViewProps> = ({
  settings,
  employees,
  preselectedEmployee,
  editingDraft,
  onQuickAddEmployee,
  onSubmitPayroll,
  onCancelEdit,
}) => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    editingDraft?.employeeId ?? preselectedEmployee?.id ?? ''
  );
  const [recipientEmail, setRecipientEmail] = useState(
    editingDraft?.recipientEmail ?? preselectedEmployee?.email ?? ''
  );
  const [driveLink, setDriveLink] = useState(editingDraft?.driveLink ?? '');
  const [isManualName, setIsManualName] = useState(
    Boolean(editingDraft)
  );
  const [role, setRole] = useState<EmployeeRole>(
    editingDraft?.role ?? preselectedEmployee?.role ?? 'Guru'
  );
  const [employeeName, setEmployeeName] = useState(
    editingDraft?.employeeName ?? preselectedEmployee?.fullName ?? ''
  );
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>(
    editingDraft?.employmentStatus ??
      preselectedEmployee?.employmentStatus ??
      'Tetap'
  );
  const [periodMonth, setPeriodMonth] = useState(
    editingDraft?.periodMonth ?? getCurrentPeriodMonth()
  );
  const [baseSalaryText, setBaseSalaryText] = useState(
    editingDraft
      ? formatNumberInput(editingDraft.baseSalary)
      : preselectedEmployee
        ? formatNumberInput(preselectedEmployee.defaultBaseSalary)
        : '2.500.000'
  );
  const [allowanceText, setAllowanceText] = useState(
    editingDraft
      ? formatNumberInput(editingDraft.allowance)
      : preselectedEmployee
        ? formatNumberInput(preselectedEmployee.defaultAllowance)
        : '600.000'
  );
  const [teachingHours, setTeachingHours] = useState(
    editingDraft?.teachingHours ??
      (preselectedEmployee?.role === 'Karyawan' ? 0 : 12)
  );
  const [teachingDays, setTeachingDays] = useState(editingDraft?.teachingDays ?? 0);
  const [meetingHours, setMeetingHours] = useState(
    editingDraft?.meetingHours ?? 4
  );
  const [overtimeText, setOvertimeText] = useState(
    editingDraft ? formatNumberInput(editingDraft.overtimePay) : ''
  );
  const [activityText, setActivityText] = useState(
    editingDraft ? formatNumberInput(editingDraft.activityPay) : ''
  );
  const [bonusText, setBonusText] = useState(
    editingDraft ? formatNumberInput(editingDraft.bonusPay ?? 0) : ''
  );
  // Override nominal pada Ringkasan Sementara khusus Admin Utama dan Bendahara Umum.
  const [summaryTeachingOverride, setSummaryTeachingOverride] = useState('');
  const [summaryMeetingOverride, setSummaryMeetingOverride] = useState('');
  const [summaryBaseOverride, setSummaryBaseOverride] = useState('');
  const [summaryAllowanceOverride, setSummaryAllowanceOverride] = useState('');
  const [summaryOvertimeOverride, setSummaryOvertimeOverride] = useState('');
  const [summaryActivityOverride, setSummaryActivityOverride] = useState('');
  const [summaryBonusOverride, setSummaryBonusOverride] = useState('');


  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceMessage, setAttendanceMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!preselectedEmployee || editingDraft) return;
    setIsManualName(false);
    setSelectedEmployeeId(preselectedEmployee.id);
    setRecipientEmail(preselectedEmployee.email ?? '');
    setRole(preselectedEmployee.role);
    setEmployeeName(preselectedEmployee.fullName);
    setEmploymentStatus(preselectedEmployee.employmentStatus);
    setBaseSalaryText(formatNumberInput(preselectedEmployee.defaultBaseSalary));
    setAllowanceText(formatNumberInput(preselectedEmployee.defaultAllowance));
    setTeachingHours(preselectedEmployee.role === 'Guru' ? 12 : 0);
  }, [preselectedEmployee, editingDraft]);

  // Sinkronisasi otomatis: hanya absensi berstatus Hadir dan Disetujui
  // pada periode yang dipilih yang masuk ke penghitungan gaji.
  useEffect(() => {
    const email = normalizeEmail(recipientEmail || employees.find((e) => e.id === selectedEmployeeId)?.email);
    if (!email || !/^\d{4}-\d{2}$/.test(periodMonth)) {
      setTeachingHours(0);
      setTeachingDays(0);
      setMeetingHours(0);
      setAttendanceMessage('Pilih pegawai yang memiliki email akun agar absensi dapat disinkronkan.');
      return;
    }
    let active = true;
    const loadAttendance = async () => {
      setAttendanceLoading(true);
      setAttendanceMessage('');
      const startDate = `${periodMonth}-01`;
      const [year, month] = periodMonth.split('-').map(Number);
      const endDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      const startIso = `${startDate}T00:00:00+07:00`;
      const endIso = `${endDate}T00:00:00+07:00`;
      // Ambil seluruh halaman absensi dalam bulan penggajian yang dipilih.
      // Absensi dari bulan sebelumnya atau sesudahnya tidak masuk ke slip ini.
      const fetchAllAttendance = async () => {
        const all: any[] = [];
        const pageSize = 500;
        for (let from = 0; ; from += pageSize) {
          const { data, error } = await supabase.from('attendance_records')
            .select('id,attendance_date,attendance_type,attendance_status,verification_status')
            .ilike('employee_email', email)
            .gte('attendance_date', startDate).lt('attendance_date', endDate)
            .order('attendance_date', { ascending: true })
            .order('created_at', { ascending: true })
            .range(from, from + pageSize - 1);
          if (error) return { data: null, error };
          const page = data ?? [];
          all.push(...page);
          if (page.length < pageSize) break;
        }
        return { data: all, error: null };
      };
      const [attendanceResult, meetingResult] = await Promise.all([
        fetchAllAttendance(),
        supabase.from('meeting_participants').select('employee_email,meeting_sessions!inner(started_at,duration_minutes,status)')
          .ilike('employee_email', email).gte('meeting_sessions.started_at', startIso)
          .lt('meeting_sessions.started_at', endIso).eq('meeting_sessions.status', 'Selesai')
      ]);
      if (!active) return;
      if (attendanceResult.error || meetingResult.error) {
        setAttendanceMessage(`Gagal menyinkronkan absensi/rapat: ${attendanceResult.error?.message || meetingResult.error?.message}`);
      } else {
        const allAttendance = attendanceResult.data ?? [];
        const present = allAttendance.filter((row) => row.attendance_status === 'Hadir');
        const approved = present.filter((row) => row.verification_status === 'Disetujui');
        const pending = present.filter((row) => row.verification_status === 'Menunggu');
        // Satu record Hadir+Disetujui = satu jam pelajaran. Tidak ada deduplikasi.
        const lessonCount = approved.filter((row) => row.attendance_type === 'jam_pelajaran').length;
        const dailyCount = new Set(approved.filter((row) => row.attendance_type === 'harian').map((row) => row.attendance_date)).size;
        const pendingLessons = pending.filter((row) => row.attendance_type === 'jam_pelajaran').length;
        const meetingMinutes = (meetingResult.data ?? []).reduce((sum, row: any) => {
          const session = Array.isArray(row.meeting_sessions) ? row.meeting_sessions[0] : row.meeting_sessions;
          return sum + (session?.status === 'Selesai' ? Number(session.duration_minutes || 0) : 0);
        }, 0);
        setTeachingHours(Math.min(BLUEPRINT_LIMITS.MAX_HOURS, lessonCount));
        setTeachingDays(Math.min(BLUEPRINT_LIMITS.MAX_HOURS, dailyCount));
        setMeetingHours(Math.min(BLUEPRINT_LIMITS.MAX_HOURS, meetingMinutes / 60));
        setAttendanceMessage(`Tersinkron: ${lessonCount} jam pelajaran disetujui dari ${present.filter((row) => row.attendance_type === 'jam_pelajaran').length} catatan Hadir; ${pendingLessons} masih menunggu verifikasi dan belum masuk gaji. ${dailyCount} hari hadir disetujui, dan rapat ${meetingMinutes} menit pada bulan ${periodMonth}.`);
      }
      setAttendanceLoading(false);
    };
    void loadAttendance();
    return () => { active = false; };
  }, [recipientEmail, selectedEmployeeId, periodMonth, employees]);

  const guruEmployees = useMemo(
    () => employees.filter((e) => e.role === 'Guru'),
    [employees]
  );
  const karyawanEmployees = useMemo(
    () => employees.filter((e) => e.role === 'Karyawan'),
    [employees]
  );

  const isTetap = employmentStatus === 'Tetap';
  const isBaseSalaryActive = employmentStatus === 'Tetap' || employmentStatus === 'Honorer';
  const isGuru = role === 'Guru';

  const rateMengajar = settings.rateMengajar;
  const rateHarian = settings.rateHarian;
  const rateRapat = settings.rateRapat;

  const resolvedRecipientEmail = normalizeEmail(
    recipientEmail || employees.find((e) => e.id === selectedEmployeeId)?.email
  );
  const normalizedRecipientName = employeeName.trim().toLowerCase();
  const canEditSummary = resolvedRecipientEmail === 'ellysumantri86@gmail.com'
    || resolvedRecipientEmail === 'umilailasari@gmail.com'
    || normalizedRecipientName === 'elly sumantri'
    || normalizedRecipientName === 'umi laila sari';
  const summaryOverrideValue = (text: string, fallback: number) =>
    text.trim() === '' ? fallback : parseNumericInput(text);

  const summary = useMemo(() => {
    const originalPokok = isBaseSalaryActive ? parseNumericInput(baseSalaryText) : 0;
    const originalTunjangan = parseNumericInput(allowanceText);
    const pokok = summaryOverrideValue(summaryBaseOverride, originalPokok);
    const tunjangan = summaryOverrideValue(summaryAllowanceOverride, originalTunjangan);
    const activeTeachingHours = teachingHours;
    const activeTeachingDays = teachingDays;
    const honorMengajar = summaryOverrideValue(summaryTeachingOverride, activeTeachingHours * rateMengajar + activeTeachingDays * rateHarian);
    const honorRapat = summaryOverrideValue(summaryMeetingOverride, meetingHours * rateRapat);
    const activeEmployee = employees.find((e) => e.id === selectedEmployeeId) || employees.find((e) => e.fullName.trim().toLowerCase() === employeeName.trim().toLowerCase());
    const workRate = role === 'Karyawan' ? (activeEmployee?.hourlyRate ?? editingDraft?.workRate ?? 0) : 0;
    const honorJamKerja = 0;
    const lembur = summaryOverrideValue(summaryOvertimeOverride, parseNumericInput(overtimeText));
    const kegiatan = summaryOverrideValue(summaryActivityOverride, parseNumericInput(activityText));
    const bonus = summaryOverrideValue(summaryBonusOverride, parseNumericInput(bonusText));
    const total = pokok + tunjangan + honorMengajar + honorRapat + honorJamKerja + lembur + kegiatan + bonus;

    return {
      pokok,
      tunjangan,
      activeTeachingHours,
      activeTeachingDays,
      honorMengajar,
      honorRapat,
      workRate,
      workHours: 0,
      honorJamKerja,
      lembur,
      kegiatan,
      bonus,
      total,
    };
  }, [
    isBaseSalaryActive,
    baseSalaryText,
    allowanceText,
    teachingHours,
    teachingDays,
    meetingHours,
    employees,
    selectedEmployeeId,
    employeeName,
    role,
    editingDraft?.workRate,
    overtimeText,
    activityText,
    bonusText,
    summaryTeachingOverride,
    summaryMeetingOverride,
    summaryBaseOverride,
    summaryAllowanceOverride,
    summaryOvertimeOverride,
    summaryActivityOverride,
    summaryBonusOverride,
    rateMengajar,
    rateHarian,
    rateRapat,
  ]);

  const handleRoleSwitch = (nextRole: EmployeeRole) => {
    setRole(nextRole);
    if (nextRole === 'Guru' && employmentStatus === 'Kontrak') {
      setEmploymentStatus('Honorer');
    }
    if (!editingDraft && !selectedEmployeeId) {
      if (nextRole === 'Karyawan' && teachingHours === 12) {
        setTeachingHours(0);
      } else if (nextRole === 'Guru' && teachingHours === 0) {
        setTeachingHours(12);
      }
    }
  };

  const handleCurrencyChange = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const num = parseNumericInput(value);
    setter(formatNumberInput(Math.min(num, BLUEPRINT_LIMITS.MAX_COMPONENT)));
  };

  const handleSave = async (targetStatus: SlipStatus) => {
    setFormError(null);
    const trimmedName = employeeName.trim();
    if (!trimmedName) {
      setFormError('Nama lengkap guru atau karyawan wajib diisi.');
      return;
    }

    const trimmedDriveLink = driveLink.trim();
    if (trimmedDriveLink && !trimmedDriveLink.startsWith('https://')) {
      setFormError('Link Google Drive slip gaji harus diawali https://');
      return;
    }

    const matchedEmp =
      employees.find((e) => e.id === selectedEmployeeId) ||
      employees.find(
        (e) => e.fullName.trim().toLowerCase() === trimmedName.toLowerCase()
      );

    setIsSubmitting(true);
    try {
      const payload: PayrollInputPayload = {
        employeeId: matchedEmp?.id ?? selectedEmployeeId,
        recipientEmail: (recipientEmail || matchedEmp?.email || '').trim(),
        employeeName: trimmedName,
        role,
        employmentStatus,
        baseSalary: summary.pokok,
        allowance: summary.tunjangan,
        teachingHours: summary.activeTeachingHours,
        teachingMode: 'jam_pelajaran',
        // Simpan jumlah hari hadir yang telah disetujui untuk Guru maupun Karyawan.
        teachingDays: summary.activeTeachingDays,
        meetingHours,
        workHours: 0,
        workRate: 0,
        teachingRate: canEditSummary && summaryTeachingOverride.trim() !== ''
          ? (summary.activeTeachingHours > 0 && summary.activeTeachingDays === 0 ? summary.honorMengajar / summary.activeTeachingHours : 0)
          : rateMengajar,
        // Saat nominal honor mengajar diubah, simpan tarif efektif agar slip PDF konsisten.
        teachingDailyRate: canEditSummary && summaryTeachingOverride.trim() !== ''
          ? (summary.activeTeachingDays > 0 ? summary.honorMengajar / summary.activeTeachingDays : rateHarian)
          : rateHarian,
        meetingRate: canEditSummary && summaryMeetingOverride.trim() !== '' && meetingHours > 0
          ? summary.honorRapat / meetingHours
          : rateRapat,
        overtimePay: summary.lembur,
        activityPay: summary.kegiatan,
        bonusPay: summary.bonus,
        periodMonth,
        dateLabel: formatTodayDateLabel(),
        status: targetStatus,
        driveLink: trimmedDriveLink,
      };
      await onSubmitPayroll(payload, editingDraft?.id);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan perhitungan gaji.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      {/* Mobile Live Total Banner */}
      <div className="lg:hidden bg-white rounded-2xl px-4 py-3 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#404752]">Estimasi Total Gaji</p>
          <p className="text-sm font-semibold text-[#0B1C30] truncate">
            {employeeName.trim() || (isGuru ? 'Guru Baru' : 'Karyawan Baru')}
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-base font-bold text-[#006E1C] tabular-nums">
            {formatRupiah(summary.total)}
          </span>
        </div>
      </div>

      {/* Segmented Control: Guru | Karyawan */}
      <div className="max-w-md w-full">
        <div
          role="tablist"
          aria-label="Kategori Pegawai"
          className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#EFF4FF] border border-[#CBD5E1]"
        >
          <button
            role="tab"
            aria-selected={isGuru}
            type="button"
            onClick={() => handleRoleSwitch('Guru')}
            className={`min-h-[42px] rounded-full text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              isGuru
                ? 'bg-[#005EA4] text-white shadow-sm'
                : 'text-[#404752] hover:bg-[#E5EEFF]'
            }`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>Guru</span>
          </button>
          <button
            role="tab"
            aria-selected={!isGuru}
            type="button"
            onClick={() => handleRoleSwitch('Karyawan')}
            className={`min-h-[42px] rounded-full text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
              !isGuru
                ? 'bg-[#005EA4] text-white shadow-sm'
                : 'text-[#404752] hover:bg-[#E5EEFF]'
            }`}
          >
            <User className="w-4 h-4 shrink-0" />
            <span>Karyawan</span>
          </button>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FFDAD6] text-[#410002] text-sm font-medium"
        >
          {formError}
        </div>
      )}

      {/* Main 2-Column Layout on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Input Sections */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Card 1: Identitas & Status */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0B1C30]">
                Identitas &amp; Status Kepegawaian
              </h2>
              {!editingDraft && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onQuickAddEmployee('Guru')}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF1FF] text-[#005EA4] text-xs font-semibold hover:bg-[#D3E4FF] cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Tambah Guru</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAddEmployee('Karyawan')}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#C8FFC0]/70 text-[#006E1C] text-xs font-semibold hover:bg-[#C8FFC0] cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Tambah Karyawan</span>
                  </button>
                </div>
              )}
            </div>

            {!editingDraft && !isManualName ? (
              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[#404752]">
                    Nama Guru / Karyawan (dari Daftar Pegawai)
                  </span>
                  <select
                    value={selectedEmployeeId}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__manual__') {
                        setSelectedEmployeeId('');
                        setRecipientEmail('');
                        setEmployeeName('');
                        setIsManualName(true);
                        return;
                      }
                      setSelectedEmployeeId(val);
                      const found = employees.find((emp) => emp.id === val);
                      if (found) {
                        setRole(found.role);
                        setEmployeeName(found.fullName);
                        setRecipientEmail(found.email ?? '');
                        setEmploymentStatus(found.employmentStatus);
                        setBaseSalaryText(
                          formatNumberInput(found.defaultBaseSalary)
                        );
                        setAllowanceText(
                          formatNumberInput(found.defaultAllowance)
                        );
                        setTeachingHours(found.role === 'Guru' ? 12 : 0);
                      } else {
                        setEmployeeName('');
                        setRecipientEmail('');
                      }
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                  >
                    <option value="">
                      {employees.length > 0
                        ? '— Pilih Nama Guru atau Karyawan —'
                        : '— Belum ada daftar di menu Pegawai —'}
                    </option>
                    {guruEmployees.length > 0 && (
                      <optgroup label="Daftar Guru">
                        {guruEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName} · {emp.employmentStatus}
                            {emp.position ? ` (${emp.position})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {karyawanEmployees.length > 0 && (
                      <optgroup label="Daftar Karyawan">
                        {karyawanEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName} · {emp.employmentStatus}
                            {emp.position ? ` (${emp.position})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__manual__">
                      + Ketik nama manual (tidak di daftar)
                    </option>
                  </select>
                </label>

                <div className="flex items-center justify-between gap-2 text-xs text-[#707783]">
                  <span>
                    {employees.length > 0
                      ? 'Status, gaji pokok, dan tunjangan terisi otomatis saat nama dipilih.'
                      : 'Tambahkan guru/karyawan terlebih dahulu atau ketik manual.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEmployeeId('');
                      setIsManualName(true);
                    }}
                    className="text-[#005EA4] font-semibold hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Ketik Manual
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">
                    Nama Lengkap
                  </span>
                  {!editingDraft && employees.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualName(false);
                      }}
                      className="text-xs font-semibold text-[#005EA4] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Pilih dari Daftar Pegawai
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={employeeName}
                  maxLength={BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX}
                  onChange={(e) => {
                    setEmployeeName(e.target.value);
                    if (selectedEmployeeId) setSelectedEmployeeId('');
                  }}
                  placeholder="Contoh: Siti Rahmawati, S.Pd"
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#404752]">
                  Status Kepegawaian
                </span>
                <select
                  value={employmentStatus}
                  onChange={(e) =>
                    setEmploymentStatus(e.target.value as EmploymentStatus)
                  }
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                >
                  <option value="Tetap">Tetap</option>
                  <option value="Honorer">Honorer</option>
                  <option value="Kontrak">Kontrak</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#404752]">
                  Periode Bulan
                </span>
                <input
                  type="month"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">
                    Gaji Pokok (Tetap & Honorer)
                  </span>
                  <span className="text-xs text-[#707783]">
                    {isBaseSalaryActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!isBaseSalaryActive}
                    value={isBaseSalaryActive ? baseSalaryText : ''}
                    placeholder={isBaseSalaryActive ? '0' : 'Tidak aktif untuk status Kontrak'}
                    onChange={(e) =>
                      handleCurrencyChange(e.target.value, setBaseSalaryText)
                    }
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none disabled:bg-[#F5F7FA] disabled:text-[#707783] disabled:cursor-not-allowed"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">
                    Tunjangan
                  </span>
                  <span className="text-xs text-[#707783]">Opsional</span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={allowanceText}
                    placeholder="0"
                    onChange={(e) =>
                      handleCurrencyChange(e.target.value, setAllowanceText)
                    }
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                  />
                </div>
              </label>
            </div>
          </section>

          {/* Card 2: Jam Kerja & Rapat */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-3">
            <h2 className="text-base font-semibold text-[#0B1C30]">
              Jam Kerja &amp; Rapat
            </h2>

            {/* Jumlah jam pelajaran diambil langsung dari absensi yang disetujui */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]">
              <div className="flex flex-col min-w-0"><span className="text-sm font-medium text-[#0B1C30]">Jam Pelajaran Disetujui</span><span className="text-xs text-[#404752]">Tarif {formatRupiah(rateMengajar)} / jam pelajaran · otomatis dari absensi</span></div>
              <strong className="text-lg text-[#005EA4] tabular-nums">{teachingHours}</strong>
            </div>
            {attendanceMessage && <p className="text-xs text-[#475569]" role="status">{attendanceLoading ? 'Menyinkronkan absensi…' : attendanceMessage}</p>}

            {isGuru ? (
              <>
                <p className="text-xs text-[#404752]">Penggajian Guru dapat menggunakan komponen jam pelajaran dan hari mengajar sekaligus.</p>
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]">
                  <div className="flex flex-col min-w-0"><span className="text-sm font-medium text-[#0B1C30]">Hari Kerja Disetujui</span><span className="text-xs text-[#404752]">Tarif {formatRupiah(rateHarian)} / hari · otomatis dari absensi harian</span></div>
                  <strong className="text-lg text-[#005EA4] tabular-nums">{teachingDays}</strong>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]">
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium text-[#0B1C30]">Jumlah Hari Kerja Karyawan Disetujui</span>
                    <span className="text-xs text-[#404752]">Otomatis dari absensi harian berstatus Hadir dan Disetujui pada periode ini</span>
                  </div>
                  <strong className="text-lg text-[#005EA4] tabular-nums">{teachingDays}</strong>
                </div>

              </>
            )}

            {/* Durasi rapat otomatis dari absensi rapat yang telah selesai */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1]">
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium text-[#0B1C30] truncate">Durasi Rapat Disetujui</span>
                <span className="text-xs text-[#404752] tabular-nums">Billing Rp 2.500 / jam · prorata per menit</span>
              </div>
              <strong className="text-lg text-[#005EA4] tabular-nums">{(meetingHours * 60).toFixed(0)} menit</strong>
            </div>

          </section>

          {/* Card 3: Honor Tambahan */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-3.5">
            <h2 className="text-base font-semibold text-[#0B1C30]">
              Honor Tambahan
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">
                    Honor Lembur
                  </span>
                  <span className="text-xs text-[#707783]">Opsional</span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={overtimeText}
                    placeholder="0"
                    onChange={(e) =>
                      handleCurrencyChange(e.target.value, setOvertimeText)
                    }
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">
                    Honor Kegiatan
                  </span>
                  <span className="text-xs text-[#707783]">Opsional</span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={activityText}
                    placeholder="0"
                    onChange={(e) =>
                      handleCurrencyChange(e.target.value, setActivityText)
                    }
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                  />
                </div>
              </label>
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#404752]">Bonus</span>
                  <span className="text-xs text-[#707783]">Opsional · berlaku untuk semua pegawai</span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">Rp</span>
                  <input type="text" inputMode="numeric" value={bonusText} placeholder="0" onChange={(e) => handleCurrencyChange(e.target.value, setBonusText)} className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none" />
                </div>
              </label>
            </div>

            {/* Optional Google Drive Slip Link for QR Code */}
            <label className="flex flex-col gap-1.5 pt-1 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#404752]">
                  Link Google Drive Slip Gaji (untuk QR Verifikasi)
                </span>
                <span className="text-xs text-[#707783]">Opsional</span>
              </div>
              <div className="relative flex items-center">
                <Link2 className="w-4 h-4 text-[#707783] absolute left-3.5 pointer-events-none" />
                <input
                  type="url"
                  maxLength={BLUEPRINT_LIMITS.DRIVE_LINK_MAX}
                  value={driveLink}
                  onChange={(e) => setDriveLink(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </div>
              <span className="text-[11px] text-[#707783]">
                Digabungkan bersama tanda tangan bendahara ke dalam QR Code tanda tangan elektronik slip.
              </span>
            </label>
          </section>
        </div>

        {/* Right: Sticky Summary & Submit Actions */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 flex flex-col gap-4">
          <section
            aria-label="Ringkasan Perhitungan"
            className="bg-[#EAF1FF] rounded-2xl p-5 border border-[#D3E4FF] flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#001C38]">
                  Ringkasan Sementara
                </h2>
                <p className="text-xs text-[#404752]">
                  {formatPeriodMonthLong(periodMonth)} · {role} {employmentStatus}
                </p>
              </div>
              <ReceiptText className="w-5 h-5 text-[#005EA4] shrink-0" />
            </div>

            <div className="flex flex-col gap-2 text-sm pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">
                  {'Honor Mengajar (' + summary.activeTeachingHours + ' jam × ' + formatRupiah(rateMengajar) + ' + ' + summary.activeTeachingDays + ' hari × ' + formatRupiah(rateHarian) + ')'}
                </span>
                {canEditSummary ? (
                  <input aria-label="Edit honor mengajar" type="text" inputMode="numeric"
                    value={summaryTeachingOverride || formatNumberInput(summary.honorMengajar)}
                    onChange={(e) => setSummaryTeachingOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                    className="w-32 min-h-[36px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-sm font-semibold text-[#0B1C30] tabular-nums" />
                ) : <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">{formatRupiah(summary.honorMengajar)}</span>}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">
                  Honor Rapat ({(meetingHours * 60).toFixed(0)} menit × {formatRupiah(rateRapat)} / 60)
                </span>
                {canEditSummary ? (
                  <input aria-label="Edit honor rapat" type="text" inputMode="numeric"
                    value={summaryMeetingOverride || formatNumberInput(summary.honorRapat)}
                    onChange={(e) => setSummaryMeetingOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                    className="w-32 min-h-[36px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-sm font-semibold text-[#0B1C30] tabular-nums" />
                ) : <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">{formatRupiah(summary.honorRapat)}</span>}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">Gaji Pokok &amp; Tunjangan</span>
                {canEditSummary ? (
                  <div className="flex flex-col gap-1 w-36">
                    <input aria-label="Edit gaji pokok" title="Gaji pokok" placeholder="Gaji pokok" type="text" inputMode="numeric"
                      value={summaryBaseOverride || formatNumberInput(summary.pokok)}
                      onChange={(e) => setSummaryBaseOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                      className="w-full min-h-[32px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-xs font-semibold text-[#0B1C30] tabular-nums" />
                    <input aria-label="Edit tunjangan" title="Tunjangan" placeholder="Tunjangan" type="text" inputMode="numeric"
                      value={summaryAllowanceOverride || formatNumberInput(summary.tunjangan)}
                      onChange={(e) => setSummaryAllowanceOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                      className="w-full min-h-[32px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-xs font-semibold text-[#0B1C30] tabular-nums" />
                  </div>
                ) : <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">{formatRupiah(summary.pokok + summary.tunjangan)}</span>}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">Lembur &amp; Kegiatan</span>
                {canEditSummary ? (
                  <div className="flex flex-col gap-1 w-36">
                    <input aria-label="Edit lembur" title="Lembur" type="text" inputMode="numeric" value={summaryOvertimeOverride || formatNumberInput(summary.lembur)}
                      onChange={(e) => setSummaryOvertimeOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                      className="w-full min-h-[32px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-xs font-semibold text-[#0B1C30] tabular-nums" />
                    <input aria-label="Edit honor kegiatan" title="Honor kegiatan" type="text" inputMode="numeric" value={summaryActivityOverride || formatNumberInput(summary.kegiatan)}
                      onChange={(e) => setSummaryActivityOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                      className="w-full min-h-[32px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-xs font-semibold text-[#0B1C30] tabular-nums" />
                  </div>
                ) : <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">{formatRupiah(summary.lembur + summary.kegiatan)}</span>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">Bonus</span>
                {canEditSummary ? (
                  <input aria-label="Edit bonus" type="text" inputMode="numeric" value={summaryBonusOverride || formatNumberInput(summary.bonus)}
                    onChange={(e) => setSummaryBonusOverride(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)))}
                    className="w-32 min-h-[36px] rounded-lg border border-[#8BB8E8] bg-white px-2 text-right text-sm font-semibold text-[#0B1C30] tabular-nums" />
                ) : <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">{formatRupiah(summary.bonus)}</span>}
              </div>
            </div>

            <div className="pt-3 border-t border-[#D3E4FF] flex items-center justify-between gap-2">
              <span className="text-base font-semibold text-[#001C38]">
                Total Gaji
              </span>
              <span className="text-xl font-bold text-[#005EA4] tabular-nums shrink-0 whitespace-nowrap">
                {formatRupiah(summary.total)}
              </span>
            </div>
          </section>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSave('Lunas')}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {isSubmitting ? 'Menyimpan...' : 'Simpan & Hitung (Lunas)'}
              </span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSave('Draft')}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>Simpan sebagai Draft</span>
            </button>

            {editingDraft && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium text-[#404752] hover:bg-[#E2E8F0] cursor-pointer"
              >
                Batal Edit Draft
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
