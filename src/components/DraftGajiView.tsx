import React from 'react';
import { FileClock, ChevronRight } from 'lucide-react';
import { formatPeriodMonthLong, formatRupiah, PayrollRecord } from '../types/payroll';

interface DraftGajiViewProps {
  records: PayrollRecord[];
  onSelectRecord: (record: PayrollRecord) => void;
}

export const DraftGajiView: React.FC<DraftGajiViewProps> = ({ records, onSelectRecord }) => {
  const drafts = records
    .filter((record) => record.status === 'Draft')
    .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));

  return (
    <div className="flex flex-col gap-5 screen-enter">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0B1C30]">Draft Gaji</h2>
          <p className="text-xs text-[#707783]">Perhitungan yang tersimpan tetapi belum diterbitkan.</p>
        </div>
        <span className="rounded-full bg-[#FFF3D6] px-3 py-1 text-sm font-bold text-[#8C4C00]">
          {drafts.length} Draft
        </span>
      </div>

      {drafts.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
          <FileClock className="mx-auto mb-3 h-10 w-10 text-[#94A3B8]" />
          <h3 className="text-sm font-semibold text-[#0B1C30]">Belum ada draft gaji</h3>
          <p className="mt-1 text-xs text-[#707783]">Draft yang disimpan dari menu Hitung akan muncul di halaman ini.</p>
        </section>
      ) : (
        <div className="flex flex-col gap-3">
          {drafts.map((record) => (
            <button
              key={record.id}
              type="button"
              onClick={() => onSelectRecord(record)}
              className="w-full rounded-2xl border border-[#CBD5E1] bg-white p-4 text-left shadow-[0_2px_12px_rgba(11,28,48,0.04)] transition-colors hover:border-[#005EA4] hover:bg-[#F8FBFF]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0B1C30]">{record.employeeName}</p>
                  <p className="mt-1 text-xs text-[#707783]">{record.role} · {formatPeriodMonthLong(record.periodMonth)}</p>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#64748B]" />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
                <span className="rounded-full bg-[#FFF3D6] px-2.5 py-1 text-[11px] font-semibold text-[#8C4C00]">Belum diterbitkan</span>
                <span className="text-sm font-bold tabular-nums text-[#005EA4]">{formatRupiah(record.totalPay)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
