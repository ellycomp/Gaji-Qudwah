import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Edit3,
  KeyRound,
  GraduationCap,
  Mail,
  Search,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  EmployeeRecipient,
  EmployeeRole,
  formatRupiah,
  PayrollRecord,
} from '../types/payroll';

interface PegawaiViewProps {
  employees: EmployeeRecipient[];
  records: PayrollRecord[];
  onAddEmployee: (role: EmployeeRole) => void;
  onEditEmployee: (employee: EmployeeRecipient) => void;
  onDeleteEmployee: (employeeId: string, email?: string) => Promise<void>;
  onManageAccount: (employee: EmployeeRecipient) => void;
  onCalculateForEmployee: (employee: EmployeeRecipient) => void;
  onImportFromHistory: () => Promise<void>;
}

export const PegawaiView: React.FC<PegawaiViewProps> = ({
  employees,
  records,
  onAddEmployee,
  onEditEmployee,
  onDeleteEmployee,
  onManageAccount,
  onCalculateForEmployee,
  onImportFromHistory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | EmployeeRole>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const counts = useMemo(() => {
    const guru = employees.filter((e) => e.role === 'Guru').length;
    const karyawan = employees.filter((e) => e.role === 'Karyawan').length;
    return { guru, karyawan, total: employees.length };
  }, [employees]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return employees.filter((emp) => {
      const matchRole = roleFilter === 'all' || emp.role === roleFilter;
      const matchQuery =
        !q ||
        emp.fullName.toLowerCase().includes(q) ||
        (emp.position ?? '').toLowerCase().includes(q) ||
        emp.employmentStatus.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [employees, roleFilter, searchQuery]);

  const handleDelete = async (id: string, email?: string) => {
    setBusyId(id);
    try {
      await onDeleteEmployee(id, email);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleImport = async () => {
    setIsImporting(true);
    try {
      await onImportFromHistory();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      {/* Header + Dedicated Add Guru & Add Karyawan Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0B1C30]">
            Daftar Guru &amp; Karyawan Penerima Gaji
          </h2>
          <p className="text-xs text-[#404752]">
            {counts.guru} Guru · {counts.karyawan} Karyawan terdaftar
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onAddEmployee('Guru')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#005EA4] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Tambah Guru</span>
          </button>

          <button
            type="button"
            onClick={() => onAddEmployee('Karyawan')}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#006E1C] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Tambah Karyawan</span>
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <section aria-label="Pencarian Penerima Gaji" className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <label className="relative flex items-center md:col-span-7">
          <Search className="w-4 h-4 text-[#707783] absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama guru, karyawan, atau jabatan..."
            className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
          />
        </label>

        <div className="md:col-span-5 flex items-center gap-2 overflow-x-auto pb-0.5">
          {(['all', 'Guru', 'Karyawan'] as const).map((type) => {
            const active = roleFilter === type;
            const label =
              type === 'all'
                ? `Semua (${counts.total})`
                : type === 'Guru'
                  ? `Guru (${counts.guru})`
                  : `Karyawan (${counts.karyawan})`;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={active}
                onClick={() => setRoleFilter(type)}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  active
                    ? 'bg-[#D3E4FF] text-[#001C38] border-[#005EA4]'
                    : 'bg-white text-[#404752] border-[#CBD5E1] hover:bg-[#EFF4FF]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Empty State or List */}
      {employees.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#EAF1FF] text-[#005EA4] flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md">
            <p className="text-base font-semibold text-[#0B1C30]">
              Belum Ada Daftar Guru &amp; Karyawan
            </p>
            <p className="text-sm text-[#404752]">
              Tambahkan data guru dan karyawan penerima gaji agar perhitungan gaji bulanan lebih cepat tanpa mengetik ulang.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
            <button
              type="button"
              onClick={() => onAddEmployee('Guru')}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#005EA4] text-white text-sm font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Guru</span>
            </button>
            <button
              type="button"
              onClick={() => onAddEmployee('Karyawan')}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#006E1C] text-white text-sm font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Karyawan</span>
            </button>
            {records.length > 0 && (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => void handleImport()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] cursor-pointer whitespace-nowrap"
              >
                <span>
                  {isImporting ? 'Memuat...' : 'Muat dari Riwayat Gaji'}
                </span>
              </button>
            )}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center shadow-[0_2px_12px_rgba(11,28,48,0.06)]">
          <p className="text-base font-semibold text-[#0B1C30]">
            Tidak ada penerima gaji yang sesuai
          </p>
          <p className="text-sm text-[#404752] mt-1">
            Ubah kata kunci pencarian atau pilih kategori lainnya.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((emp) => {
            const isGuru = emp.role === 'Guru';
            const isDeleting = confirmDeleteId === emp.id;

            return (
              <article
                key={emp.id}
                className="bg-white rounded-2xl p-4 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        isGuru
                          ? 'bg-[#EAF1FF] text-[#1E88E5]'
                          : 'bg-[#FFEDE2] text-[#FB8C00]'
                      }`}
                    >
                      {isGuru ? (
                        <GraduationCap className="w-5 h-5" />
                      ) : (
                        <User className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                        {emp.fullName}
                      </h3>
                      <p className="text-xs text-[#404752] truncate">
                        {emp.role} · {emp.employmentStatus}
                        {emp.position ? ` · ${emp.position}` : ''}
                      </p>
                      <p className="text-[11px] text-[#707783] truncate mt-0.5 flex items-center gap-1">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>
                          {emp.email
                            ? `${emp.email} (Bisa login lihat slip)`
                            : 'Belum ada email login'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 px-3 py-2.5 rounded-xl bg-[#F5F7FA] text-xs">
                  <div>
                    <p className="text-[#707783]">Gaji Pokok</p>
                    <p className="font-semibold text-[#0B1C30] tabular-nums mt-0.5">
                      {formatRupiah(emp.defaultBaseSalary)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#707783]">Tunjangan</p>
                    <p className="font-semibold text-[#0B1C30] tabular-nums mt-0.5">
                      {formatRupiah(emp.defaultAllowance)}
                    </p>
                  </div>
                </div>

                {!isDeleting ? (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onCalculateForEmployee(emp)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EAF1FF] text-[#005EA4] text-xs font-semibold hover:bg-[#D3E4FF] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Calculator className="w-3.5 h-3.5 shrink-0" />
                      <span>Hitung Gaji</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => onManageAccount(emp)} aria-label="Atur akun login pegawai" className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#005EA4] hover:bg-[#EAF1FF] cursor-pointer whitespace-nowrap"><KeyRound className="w-3.5 h-3.5 shrink-0" /><span>Akun Login</span></button>
                      <button
                        type="button"
                        onClick={() => onEditEmployee(emp)}
                        aria-label={`Edit ${emp.fullName}`}
                        className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#404752] hover:bg-[#EFF4FF] cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(emp.id)}
                        aria-label={`Hapus ${emp.fullName}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#BA1A1A] hover:bg-[#FFDAD6]/60 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-[#FFDAD6]/60 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#410002]">
                      Hapus dari daftar?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-white text-xs font-semibold text-[#0B1C30] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={busyId === emp.id}
                        onClick={() => void handleDelete(emp.id, emp.email)}
                        className="px-2.5 py-1 rounded-lg bg-[#BA1A1A] text-xs font-semibold text-white cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
