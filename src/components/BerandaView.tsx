import React, { useMemo } from 'react';
import {
  Calculator,
  ChevronRight,
  GraduationCap,
  History,
  Plus,
  Settings,
  User,
  Wallet,
} from 'lucide-react';
import {
  formatPeriodMonthShort,
  formatRupiah,
  getCurrentPeriodMonth,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';

interface BerandaViewProps {
  records: PayrollRecord[];
  settings: SchoolSettings;
  onNavigate: (tab: 'beranda' | 'hitung' | 'riwayat' | 'pengaturan') => void;
  onStartNewCalculation: () => void;
  onSelectRecord: (record: PayrollRecord) => void;
}

export const BerandaView: React.FC<BerandaViewProps> = ({
  records,
  onNavigate,
  onStartNewCalculation,
  onSelectRecord,
}) => {
  const stats = useMemo(() => {
    const guruRecords = records.filter((r) => r.role === 'Guru');
    const karyawanRecords = records.filter((r) => r.role === 'Karyawan');

    const guruTetap = guruRecords.filter((r) => r.employmentStatus === 'Tetap').length;
    const guruHonorer = guruRecords.filter((r) => r.employmentStatus !== 'Tetap').length;

    const karyawanTetap = karyawanRecords.filter((r) => r.employmentStatus === 'Tetap').length;
    const karyawanKontrak = karyawanRecords.filter((r) => r.employmentStatus !== 'Tetap').length;

    // Determine active month (latest month in records or current month)
    const activePeriod =
      records.length > 0 ? records[0].periodMonth : getCurrentPeriodMonth();
    const monthRecords = records.filter((r) => r.periodMonth === activePeriod);
    const monthTotal = monthRecords.reduce((sum, r) => sum + r.totalPay, 0);

    return {
      totalGuru: guruRecords.length,
      guruTetap,
      guruHonorer,
      totalKaryawan: karyawanRecords.length,
      karyawanTetap,
      karyawanKontrak,
      activePeriod,
      monthCount: monthRecords.length,
      monthTotal,
    };
  }, [records]);

  const recentFive = records.slice(0, 5);

  return (
    <div className="flex flex-col gap-6 screen-enter">
      {/* Stat Cards Grid */}
      <section aria-label="Ringkasan Statistik" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Total Guru */}
        <article className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#404752]">Slip Guru</span>
            <span className="w-8 h-8 rounded-full bg-[#EAF1FF] text-[#1E88E5] flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#0B1C30] tabular-nums">
            {stats.totalGuru}
          </p>
          <p className="text-xs text-[#006E1C]">
            {stats.guruTetap} Tetap · {stats.guruHonorer} Honorer
          </p>
        </article>

        {/* Total Karyawan */}
        <article className="bg-white rounded-2xl p-4 md:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#404752]">Slip Karyawan</span>
            <span className="w-8 h-8 rounded-full bg-[#FFEDE2] text-[#FB8C00] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#0B1C30] tabular-nums">
            {stats.totalKaryawan}
          </p>
          <p className="text-xs text-[#404752]">
            {stats.karyawanTetap} Tetap · {stats.karyawanKontrak} Kontrak
          </p>
        </article>

        {/* Total Gaji Bulan Ini Summary Card */}
        <article className="col-span-2 bg-white rounded-2xl p-4 md:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-xs text-[#404752]">
              Total Gaji ({formatPeriodMonthShort(stats.activePeriod)})
            </span>
            <p className="text-2xl sm:text-3xl font-bold text-[#0B1C30] tabular-nums truncate">
              {formatRupiah(stats.monthTotal)}
            </p>
            <span className="text-xs text-[#006E1C]">
              {stats.monthCount} slip gaji tercatat
            </span>
          </div>
          <div className="w-12 h-12 rounded-full bg-[#C8FFC0] text-[#43A047] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
        </article>
      </section>

      {/* Quick Action Buttons */}
      <section aria-label="Aksi Cepat" className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <button
          type="button"
          onClick={onStartNewCalculation}
          className="md:col-span-6 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-5 h-5 shrink-0" />
          <span>Hitung Gaji Baru</span>
        </button>

        <div className="md:col-span-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('riwayat')}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-xs sm:text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pengaturan')}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-xs sm:text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Pengaturan Tarif</span>
          </button>
        </div>
      </section>

      {/* Recent 5 Calculated Salaries */}
      <section aria-label="Perhitungan Terakhir" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#0B1C30]">
            Perhitungan Terakhir
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('riwayat')}
            className="text-xs font-semibold text-[#005EA4] hover:underline min-h-[40px] px-2 cursor-pointer whitespace-nowrap"
          >
            Lihat Semua
          </button>
        </div>

        {recentFive.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#EAF1FF] text-[#005EA4] flex items-center justify-center">
              <Calculator className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#0B1C30]">
                Belum Ada Perhitungan Gaji
              </p>
              <p className="text-sm text-[#404752]">
                Mulai hitung gaji guru atau karyawan pertama untuk membuat slip resmi.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartNewCalculation}
              className="mt-1 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#005EA4] text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Hitung Gaji Sekarang
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {recentFive.map((item) => {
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
                      <h3 className="text-sm sm:text-base font-semibold text-[#0B1C30] truncate">
                        {item.employeeName}
                      </h3>
                      <p className="text-xs text-[#404752] truncate">
                        {item.role} {item.employmentStatus} · {item.dateLabel}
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
        )}
      </section>
    </div>
  );
};
