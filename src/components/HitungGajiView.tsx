import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  Link2,
  Minus,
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
import { PayrollInputPayload } from '../services/payrollService';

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
  const [teachingMode, setTeachingMode] = useState<'jam_pelajaran' | 'harian'>(editingDraft?.teachingMode ?? 'jam_pelajaran');
  const [teachingDays, setTeachingDays] = useState(editingDraft?.teachingDays ?? 0);
  const [meetingHours, setMeetingHours] = useState(
    editingDraft?.meetingHours ?? 4
  );
  const [workHours, setWorkHours] = useState(editingDraft?.workHours ?? 0);
  const [overtimeText, setOvertimeText] = useState(
    editingDraft ? formatNumberInput(editingDraft.overtimePay) : ''
  );
  const [activityText, setActivityText] = useState(
    editingDraft ? formatNumberInput(editingDraft.activityPay) : ''
  );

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

  const guruEmployees = useMemo(
    () => employees.filter((e) => e.role === 'Guru'),
    [employees]
  );
  const karyawanEmployees = useMemo(
    () => employees.filter((e) => e.role === 'Karyawan'),
    [employees]
  );

  const isTetap = employmentStatus === 'Tetap';
  const isGuru = role === 'Guru';

  const rateMengajar = settings.rateMengajar;
  const rateHarian = settings.rateHarian;
  const rateRapat = settings.rateRapat;

  const summary = useMemo(() => {
    const pokok = isTetap ? parseNumericInput(baseSalaryText) : 0;
    const tunjangan = parseNumericInput(allowanceText);
    const activeTeachingHours = teachingMode === 'harian' ? 0 : teachingHours;
    const activeTeachingDays = teachingMode === 'harian' ? teachingDays : 0;
    const activeTeachingRate = teachingMode === 'harian' ? rateHarian : rateMengajar;
    const honorMengajar = (teachingMode === 'harian' ? activeTeachingDays : activeTeachingHours) * activeTeachingRate;
    const honorRapat = meetingHours * rateRapat;
    const activeEmployee = employees.find((e) => e.id === selectedEmployeeId) || employees.find((e) => e.fullName.trim().toLowerCase() === employeeName.trim().toLowerCase());
    const workRate = role === 'Karyawan' ? (activeEmployee?.hourlyRate ?? editingDraft?.workRate ?? 0) : 0;
    const honorJamKerja = workHours * workRate;
    const lembur = parseNumericInput(overtimeText);
    const kegiatan = parseNumericInput(activityText);
    const total = pokok + tunjangan + honorMengajar + honorRapat + honorJamKerja + lembur + kegiatan;

    return {
      pokok,
      tunjangan,
      activeTeachingHours,
      activeTeachingDays,
      activeTeachingRate,
      honorMengajar,
      honorRapat,
      workRate,
      workHours,
      honorJamKerja,
      lembur,
      kegiatan,
      total,
    };
  }, [
    isTetap,
    baseSalaryText,
    allowanceText,
    teachingHours,
    teachingMode,
    teachingDays,
    meetingHours,
    workHours,
    employees,
    selectedEmployeeId,
    employeeName,
    role,
    editingDraft?.workRate,
    overtimeText,
    activityText,
    rateMengajar,
    rateHarian,
    rateRapat,
  ]);

  const handleRoleSwitch = (nextRole: EmployeeRole) => {
    setRole(nextRole);
    if (nextRole === 'Guru' && employmentStatus === 'Kontrak') {
      setEmploymentStatus('Honorer');
    } else if (nextRole === 'Karyawan' && employmentStatus === 'Honorer') {
      setEmploymentStatus('Kontrak');
    }
    if (!editingDraft && !selectedEmployeeId) {
      if (nextRole === 'Karyawan' && teachingHours === 12) {
        setTeachingHours(0);
      } else if (nextRole === 'Guru' && teachingHours === 0) {
        setTeachingHours(12);
      }
    }
  };

  const stepHours = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number
  ) => {
    setter((prev) =>
      Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_HOURS, prev + delta))
    );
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
        teachingMode: isGuru ? teachingMode : 'jam_pelajaran',
        teachingDays: isGuru ? summary.activeTeachingDays : 0,
        meetingHours,
        workHours: role === 'Karyawan' ? workHours : 0,
        workRate: role === 'Karyawan' ? (matchedEmp?.hourlyRate ?? editingDraft?.workRate ?? 0) : 0,
        teachingRate: isGuru ? summary.activeTeachingRate : rateMengajar,
        meetingRate: rateRapat,
        overtimePay: summary.lembur,
        activityPay: summary.kegiatan,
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
                    Gaji Pokok (Tetap)
                  </span>
                  <span className="text-xs text-[#707783]">
                    {isTetap ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!isTetap}
                    value={isTetap ? baseSalaryText : ''}
                    placeholder={isTetap ? '0' : 'Hanya pegawai Tetap'}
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

            {/* Metode pembayaran guru */}
            {isGuru && (
              <div className="flex flex-col gap-2 p-3.5 rounded-xl border border-[#CBD5E1] bg-white">
                <span className="text-sm font-medium text-[#0B1C30]">Metode Honor Guru</span>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setTeachingMode('jam_pelajaran')} className={`min-h-[42px] rounded-lg text-xs font-semibold border ${teachingMode === 'jam_pelajaran' ? 'bg-[#D3E4FF] border-[#005EA4] text-[#001C38]' : 'bg-white border-[#CBD5E1] text-[#404752]'}`}>Per Jam Pelajaran</button>
                  <button type="button" onClick={() => setTeachingMode('harian')} className={`min-h-[42px] rounded-lg text-xs font-semibold border ${teachingMode === 'harian' ? 'bg-[#D3E4FF] border-[#005EA4] text-[#001C38]' : 'bg-white border-[#CBD5E1] text-[#404752]'}`}>Per Hari</button>
                </div>
              </div>
            )}
            {/* Stepper: Jam Mengajar */}
            {(!isGuru || teachingMode === 'jam_pelajaran') && <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#CBD5E1] bg-white">
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium text-[#0B1C30] truncate">
                  Jumlah Jam Mengajar
                </span>
                <span className="text-xs text-[#404752] tabular-nums">
                  Tarif {formatRupiah(rateMengajar)} / jam
                  {!isGuru ? ' · Opsional' : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepHours(setTeachingHours, -1)}
                  aria-label="Kurangi jam mengajar"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#EFF4FF] text-[#005EA4] hover:bg-[#D3E4FF] active:scale-95 transition-transform cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={BLUEPRINT_LIMITS.MAX_HOURS}
                  value={teachingHours}
                  onChange={(e) =>
                    setTeachingHours(
                      Math.max(
                        0,
                        Math.min(
                          BLUEPRINT_LIMITS.MAX_HOURS,
                          parseInt(e.target.value, 10) || 0
                        )
                      )
                    )
                  }
                  aria-label="Jumlah Jam Mengajar"
                  className="w-12 text-center bg-transparent border-0 p-0 text-base font-semibold text-[#0B1C30] tabular-nums focus:ring-0 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepHours(setTeachingHours, 1)}
                  aria-label="Tambah jam mengajar"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#005EA4] text-white hover:opacity-90 active:scale-95 transition-transform cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>}

            {isGuru && teachingMode === 'harian' && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#CBD5E1] bg-white">
                <div className="flex flex-col min-w-0"><span className="text-sm font-medium text-[#0B1C30]">Jumlah Hari Mengajar</span><span className="text-xs text-[#404752]">Tarif {formatRupiah(rateHarian)} / hari</span></div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => stepHours(setTeachingDays, -1)} aria-label="Kurangi hari mengajar" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#EFF4FF] text-[#005EA4]"><Minus className="w-4 h-4" /></button>
                  <input type="number" min={0} max={BLUEPRINT_LIMITS.MAX_HOURS} value={teachingDays} onChange={(e) => setTeachingDays(Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_HOURS, parseInt(e.target.value,10)||0)))} aria-label="Jumlah Hari Mengajar" className="w-12 text-center bg-transparent border-0 p-0 text-base font-semibold text-[#0B1C30] tabular-nums focus:ring-0 focus:outline-none" />
                  <button type="button" onClick={() => stepHours(setTeachingDays, 1)} aria-label="Tambah hari mengajar" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#005EA4] text-white"><Plus className="w-4 h-4" /></button>
                </div>
              </div>
            )}

            {/* Stepper: Jam Rapat */}
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-[#CBD5E1]">
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-medium text-[#0B1C30] truncate">
                  Jumlah Jam Rapat
                </span>
                <span className="text-xs text-[#404752] tabular-nums">
                  Tarif {formatRupiah(rateRapat)} / jam · Wajib
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepHours(setMeetingHours, -1)}
                  aria-label="Kurangi jam rapat"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#EFF4FF] text-[#005EA4] hover:bg-[#D3E4FF] active:scale-95 transition-transform cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={BLUEPRINT_LIMITS.MAX_HOURS}
                  value={meetingHours}
                  onChange={(e) =>
                    setMeetingHours(
                      Math.max(
                        0,
                        Math.min(
                          BLUEPRINT_LIMITS.MAX_HOURS,
                          parseInt(e.target.value, 10) || 0
                        )
                      )
                    )
                  }
                  aria-label="Jumlah Jam Rapat"
                  className="w-12 text-center bg-transparent border-0 p-0 text-base font-semibold text-[#0B1C30] tabular-nums focus:ring-0 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepHours(setMeetingHours, 1)}
                  aria-label="Tambah jam rapat"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#005EA4] text-white hover:opacity-90 active:scale-95 transition-transform cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isGuru && (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-[#CBD5E1]">
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-medium text-[#0B1C30]">Jumlah Jam Kerja Karyawan</span>
                  <span className="text-xs text-[#404752] tabular-nums">Tarif {formatRupiah(employees.find((e) => e.id === selectedEmployeeId)?.hourlyRate ?? editingDraft?.workRate ?? 0)} / jam</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => stepHours(setWorkHours, -1)} aria-label="Kurangi jam kerja" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#EFF4FF] text-[#005EA4]"><Minus className="w-4 h-4" /></button>
                  <input type="number" min={0} max={BLUEPRINT_LIMITS.MAX_HOURS} value={workHours} onChange={(e) => setWorkHours(Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_HOURS, parseInt(e.target.value,10)||0)))} aria-label="Jumlah Jam Kerja Karyawan" className="w-12 text-center bg-transparent border-0 p-0 text-base font-semibold text-[#0B1C30] tabular-nums focus:ring-0 focus:outline-none" />
                  <button type="button" onClick={() => stepHours(setWorkHours, 1)} aria-label="Tambah jam kerja" className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#005EA4] text-white"><Plus className="w-4 h-4" /></button>
                </div>
              </div>
            )}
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
                  Honor Mengajar ({teachingMode === 'harian' ? `${summary.activeTeachingDays} hari × ${formatRupiah(rateHarian)}` : `${summary.activeTeachingHours} jam × ${formatRupiah(rateMengajar)}`})
                </span>
                <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">
                  {formatRupiah(summary.honorMengajar)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">
                  Honor Rapat ({meetingHours} jam × {formatRupiah(rateRapat)})
                </span>
                <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">
                  {formatRupiah(summary.honorRapat)}
                </span>
              </div>

              {!isGuru && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#404752]">
                    Honor Jam Kerja ({summary.workHours} jam × {formatRupiah(summary.workRate)})
                  </span>
                  <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">
                    {formatRupiah(summary.honorJamKerja)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">Gaji Pokok &amp; Tunjangan</span>
                <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">
                  {formatRupiah(summary.pokok + summary.tunjangan)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#404752]">Lembur &amp; Kegiatan</span>
                <span className="font-semibold text-[#0B1C30] tabular-nums shrink-0 whitespace-nowrap">
                  {formatRupiah(summary.lembur + summary.kegiatan)}
                </span>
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
