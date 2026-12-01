import React, { useEffect, useState } from 'react';
import { GraduationCap, Save, User, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  EmployeeRecipient,
  EmployeeRole,
  EmploymentStatus,
  formatNumberInput,
  parseNumericInput,
} from '../types/payroll';
import { EmployeeInputPayload } from '../services/payrollService';

interface EmployeeFormModalProps {
  isOpen: boolean;
  initialRole: EmployeeRole;
  editingEmployee?: EmployeeRecipient | null;
  onClose: () => void;
  onSave: (
    payload: EmployeeInputPayload,
    employeeId?: string
  ) => Promise<void>;
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  isOpen,
  initialRole,
  editingEmployee,
  onClose,
  onSave,
}) => {
  const [role, setRole] = useState<EmployeeRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [employmentStatus, setEmploymentStatus] =
    useState<EmploymentStatus>('Tetap');
  const [position, setPosition] = useState('');
  const [baseSalaryText, setBaseSalaryText] = useState('');
  const [allowanceText, setAllowanceText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingEmployee) {
      setRole(editingEmployee.role);
      setFullName(editingEmployee.fullName);
      setEmploymentStatus(editingEmployee.employmentStatus);
      setPosition(editingEmployee.position ?? '');
      setBaseSalaryText(formatNumberInput(editingEmployee.defaultBaseSalary));
      setAllowanceText(formatNumberInput(editingEmployee.defaultAllowance));
    } else {
      setRole(initialRole);
      setFullName('');
      setEmploymentStatus('Tetap');
      setPosition('');
      setBaseSalaryText(initialRole === 'Guru' ? '2.500.000' : '1.800.000');
      setAllowanceText(initialRole === 'Guru' ? '500.000' : '300.000');
    }
  }, [isOpen, initialRole, editingEmployee]);

  if (!isOpen) return null;

  const isGuru = role === 'Guru';
  const isTetap = employmentStatus === 'Tetap';

  const handleRoleSwitch = (nextRole: EmployeeRole) => {
    setRole(nextRole);
    if (nextRole === 'Guru' && employmentStatus === 'Kontrak') {
      setEmploymentStatus('Honorer');
    } else if (nextRole === 'Karyawan' && employmentStatus === 'Honorer') {
      setEmploymentStatus('Kontrak');
    }
  };

  const handleCurrencyChange = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const num = parseNumericInput(value);
    setter(formatNumberInput(Math.min(num, BLUEPRINT_LIMITS.MAX_COMPONENT)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = fullName.trim();
    if (!trimmed) {
      setError('Nama lengkap guru atau karyawan wajib diisi.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          fullName: trimmed,
          role,
          employmentStatus,
          position: position.trim(),
          defaultBaseSalary: isTetap ? parseNumericInput(baseSalaryText) : 0,
          defaultAllowance: parseNumericInput(allowanceText),
        },
        editingEmployee?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data penerima gaji.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1C30]/45 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#CBD5E1] overflow-hidden screen-enter">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2
              id="employee-modal-title"
              className="text-base font-bold text-[#0B1C30]"
            >
              {editingEmployee
                ? 'Edit Data Penerima Gaji'
                : isGuru
                  ? 'Tambah Guru Penerima Gaji'
                  : 'Tambah Karyawan Penerima Gaji'}
            </h2>
            <p className="text-xs text-[#404752]">
              Simpan data dasar agar lebih cepat saat menghitung slip gaji
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#404752] hover:bg-[#EFF4FF] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#EFF4FF] border border-[#CBD5E1]">
            <button
              type="button"
              onClick={() => handleRoleSwitch('Guru')}
              className={`min-h-[40px] rounded-full text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                isGuru
                  ? 'bg-[#005EA4] text-white shadow-sm'
                  : 'text-[#404752] hover:bg-[#E5EEFF]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Guru</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('Karyawan')}
              className={`min-h-[40px] rounded-full text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                !isGuru
                  ? 'bg-[#005EA4] text-white shadow-sm'
                  : 'text-[#404752] hover:bg-[#E5EEFF]'
              }`}
            >
              <User className="w-4 h-4 shrink-0" />
              <span>Karyawan</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FFDAD6] text-[#410002] text-xs font-medium"
            >
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#404752]">
              Nama Lengkap
            </span>
            <input
              type="text"
              autoFocus
              required
              maxLength={BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={
                isGuru
                  ? 'Contoh: Ustadzah Fatimah, S.Pd'
                  : 'Contoh: Muhammad Rizki'
              }
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
            />
          </label>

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
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              >
                <option value="Tetap">Tetap</option>
                <option value="Honorer">Honorer</option>
                <option value="Kontrak">Kontrak</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Jabatan / Tugas (Opsional)
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.POSITION_MAX}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder={isGuru ? 'Contoh: Guru Kelas' : 'Contoh: Staf TU'}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#404752]">
                  Gaji Pokok Default
                </span>
                <span className="text-xs text-[#707783]">
                  {isTetap ? 'Tetap' : 'Nonaktif'}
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
                  placeholder={isTetap ? '0' : 'Hanya Tetap'}
                  onChange={(e) =>
                    handleCurrencyChange(e.target.value, setBaseSalaryText)
                  }
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none disabled:bg-[#F5F7FA] disabled:text-[#707783] disabled:cursor-not-allowed"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#404752]">
                  Tunjangan Default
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
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </div>
            </label>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[#404752] hover:bg-[#EFF4FF] cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>
                {isSaving
                  ? 'Menyimpan...'
                  : editingEmployee
                    ? 'Simpan Perubahan'
                    : isGuru
                      ? 'Simpan Guru'
                      : 'Simpan Karyawan'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
