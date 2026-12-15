import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  FileDown,
  GraduationCap,
  Search,
  User,
} from 'lucide-react';
import {
  EmployeeRole,
  formatPeriodMonthLong,
  formatPeriodMonthShort,
  formatRupiah,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';
import { downloadMonthlyRecapPdf } from '../utils/pdfExport';

interface RiwayatViewProps {
  records: PayrollRecord[];
  settings: SchoolSettings;
  readOnlyMemberMode?: boolean;
  onSelectRecord: (record: PayrollRecord) => void;
  onNotify: (message: string) => void;
  onSaveMonthlyRecap?: (monthKey: string, records: PayrollRecord[]) => Promise<void>;
}

export const RiwayatView: React.FC<RiwayatViewProps> = ({
  records,
  settings,
  readOnlyMemberMode = false,
  onSelectRecord,
  onNotify,
  onSaveMonthlyRecap,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | EmployeeRole>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  const availableMonths = useMemo(() => {
    const unique = Array.from(new Set(records.map((r) => r.periodMonth)));
    return unique.sort((a, b) => b.localeCompare(a));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return records.filter((item) => {
      const matchSearch =
        !q ||
        item.employeeName.toLowerCase().includes(q) ||
        item.employmentStatus.toLowerCase().includes(q) ||
        formatPeriodMonthLong(item.periodMonth).toLowerCase().includes(q);
      const matchRole =
        readOnlyMemberMode || roleFilter === 'all' || item.role === roleFilter;
      const matchMonth =
        selectedMonth === 'all' || item.periodMonth === selectedMonth;
      return matchSearch && matchRole && matchMonth;
    });
  }, [records, searchQuery, roleFilter, selectedMonth, readOnlyMemberMode]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, PayrollRecord[]>();
    filteredRecords.forEach((rec) => {
      const existing = map.get(rec.periodMonth) ?? [];
      existing.push(rec);
      map.set(rec.periodMonth, existing);
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredRecords]);

  const handleSaveMonthRecap = async (monthKey: string) => {
    if (!onSaveMonthlyRecap) return;
    const monthRecords = records.filter((r) => r.periodMonth === monthKey);
    if (!monthRecords.length) { onNotify('Tidak ada data gaji pada bulan tersebut'); return; }
    try {
      await onSaveMonthlyRecap(monthKey, monthRecords);
      onNotify(`Rekap PDF ${formatPeriodMonthLong(monthKey)} berhasil disimpan ke Arsip Rekap PDF.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Gagal menyimpan arsip PDF.');
    }
  };

  const handleDownloadMonthRecap = async (monthKey: string) => {
    const monthRecords = records.filter((r) => r.periodMonth === monthKey);
    if (monthRecords.length === 0) {
      onNotify('Tidak ada data gaji pada bulan tersebut');
      return;
    }
    try {
      await downloadMonthlyRecapPdf(monthKey, monthRecords, settings);
      onNotify(`Rekap bulanan ${formatPeriodMonthLong(monthKey)} PDF berhasil diunduh`);
    } catch (error) {
      onNotify(error instanceof Error ? `Gagal membuat rekap PDF: ${error.message}` : 'Gagal membuat rekap bulanan PDF');
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0B1C30]">
            {readOnlyMemberMode ? 'Riwayat Gaji Saya' : 'Riwayat Gaji'}
          </h2>
          <p className="text-xs text-[#404752]">
            {readOnlyMemberMode
              ? `Daftar slip gaji pribadi Anda · ${filteredRecords.length} slip tersedia`
              : `Arsip perhitungan guru & karyawan · ${filteredRecords.length} catatan`}
          </p>
        </div>

        {!readOnlyMemberMode && availableMonths.length > 0 && (
          <button
            type="button"
            onClick={() =>
              handleDownloadMonthRecap(
                selectedMonth !== 'all' ? selectedMonth : availableMonths[0]
              )
            }
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#005EA4] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>
              Rekap PDF (
              {formatPeriodMonthShort(
                selectedMonth !== 'all' ? selectedMonth : availableMonths[0]
              )}
              )
            </span>
          </button>
        )}
      </div>

      {/* Search Bar & Filter Controls */}
      <section aria-label="Pencarian dan Filter" className="flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <label
            className={`relative flex items-center ${
              readOnlyMemberMode ? 'md:col-span-8' : 'md:col-span-6'
            }`}
          >
            <Search className="w-4 h-4 text-[#707783] absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                readOnlyMemberMode
                  ? 'Cari berdasarkan bulan atau status...'
                  : 'Cari nama guru atau karyawan...'
              }
              className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
            />
          </label>

          <div
            className={`${
              readOnlyMemberMode ? 'md:col-span-4 md:justify-end' : 'md:col-span-6'
            } flex items-center gap-2 overflow-x-auto pb-0.5`}
          >
            {!readOnlyMemberMode &&
              (['all', 'Guru', 'Karyawan'] as const).map((type) => {
                const active = roleFilter === type;
                const label = type === 'all' ? 'Semua' : type;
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

            <div className="relative flex items-center shrink-0">
              <Calendar className="w-4 h-4 text-[#005EA4] absolute left-3 pointer-events-none" />
              <select
                aria-label="Filter Bulan"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="min-h-[40px] pl-9 pr-7 py-1.5 rounded-full bg-white text-xs font-semibold text-[#0B1C30] border border-[#CBD5E1] hover:bg-[#EFF4FF] focus:border-[#005EA4] focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Bulan</option>
                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {formatPeriodMonthShort(month)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Grouped Archive List */}
      {groupedByMonth.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center shadow-[0_2px_12px_rgba(11,28,48,0.06)]">
          <p className="text-base font-semibold text-[#0B1C30]">
            {records.length === 0 && readOnlyMemberMode
              ? 'Belum ada slip gaji untuk akun Anda'
              : 'Tidak ada catatan yang sesuai'}
          </p>
          <p className="text-sm text-[#404752] mt-1">
            {records.length === 0 && readOnlyMemberMode
              ? 'Slip gaji akan muncul di sini setelah admin mencatat gaji dan menautkan email Anda.'
              : 'Ubah kata kunci pencarian atau pilih filter bulan lainnya.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groupedByMonth.map(([monthKey, items]) => {
            const monthSum = items.reduce((s, r) => s + r.totalPay, 0);
            return (
              <section key={monthKey} className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <h3 className="text-base font-semibold text-[#0B1C30]">
                      {formatPeriodMonthLong(monthKey)}
                    </h3>
                    <span className="text-xs text-[#404752] tabular-nums">
                      {items.length} slip · {formatRupiah(monthSum)}
                    </span>
                  </div>

                  {!readOnlyMemberMode && (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => void handleDownloadMonthRecap(monthKey)} className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-xs font-semibold hover:bg-[#EAF1FF] whitespace-nowrap">
                        <FileDown className="w-3.5 h-3.5 shrink-0" /><span>Unduh PDF</span>
                      </button>
                      {onSaveMonthlyRecap && <button type="button" onClick={() => void handleSaveMonthRecap(monthKey)} className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#005EA4] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap">
                        <FileDown className="w-3.5 h-3.5 shrink-0" /><span>Simpan Arsip PDF</span>
                      </button>}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {items.map((item) => {
                    const isGuru = item.role === 'Guru';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectRecord(item)}
                        className="w-full text-left bg-white rounded-2xl p-3.5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] hover:bg-[#EFF4FF] active:scale-[0.99] transition-all flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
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
                            <h4 className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                              {item.employeeName}
                            </h4>
                            <p className="text-xs text-[#404752] truncate">
                              {item.role} · {item.employmentStatus} · {item.dateLabel}
                              {item.status === 'Draft' ? ' · Draft' : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-semibold text-[#006E1C] tabular-nums">
                            {formatRupiah(item.totalPay)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#707783]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
