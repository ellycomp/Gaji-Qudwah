import React, { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Home,
  Printer,
  ReceiptText,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  formatPeriodMonthLong,
  formatRupiah,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';
import { downloadPayslipPdf } from '../utils/pdfExport';

interface HasilPerhitunganViewProps {
  record: PayrollRecord;
  settings: SchoolSettings;
  onBack: () => void;
  onGoHome: () => void;
  onEditDraft: (record: PayrollRecord) => void;
  onFinalizeDraft: (record: PayrollRecord) => Promise<void>;
  onDeleteRecord: (recordId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

export const HasilPerhitunganView: React.FC<HasilPerhitunganViewProps> = ({
  record,
  settings,
  onBack,
  onGoHome,
  onEditDraft,
  onFinalizeDraft,
  onDeleteRecord,
  onNotify,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const honorMengajar = record.teachingHours * record.teachingRate;
  const honorRapat = record.meetingHours * record.meetingRate;
  const isDraft = record.status === 'Draft';

  const handlePrintPdf = () => {
    try {
      downloadPayslipPdf(record, settings);
      onNotify('Slip gaji PDF berhasil diunduh');
    } catch {
      onNotify('Gagal membuat file PDF');
    }
  };

  const handleShare = async () => {
    const shareText = [
      `SLIP GAJI — ${settings.schoolName}`,
      `Periode: ${formatPeriodMonthLong(record.periodMonth)}`,
      `Nama: ${record.employeeName} (${record.role} ${record.employmentStatus})`,
      `Tanggal: ${record.dateLabel} · Status: ${record.status}`,
      '--------------------------------',
      `Gaji Pokok: ${formatRupiah(record.baseSalary)}`,
      `Tunjangan: ${formatRupiah(record.allowance)}`,
      `Honor Mengajar (${record.teachingHours} jam): ${formatRupiah(honorMengajar)}`,
      `Honor Rapat (${record.meetingHours} jam): ${formatRupiah(honorRapat)}`,
      `Honor Lembur: ${formatRupiah(record.overtimePay)}`,
      `Honor Kegiatan: ${formatRupiah(record.activityPay)}`,
      '--------------------------------',
      `TOTAL DITERIMA: ${formatRupiah(record.totalPay)}`,
    ].join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Slip Gaji ${record.employeeName}`,
          text: shareText,
        });
        onNotify('Slip gaji berhasil dibagikan');
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      onNotify('Ringkasan slip gaji disalin ke papan klip');
    } catch {
      onNotify('Tidak dapat menyalin ringkasan slip gaji');
    }
  };

  const handleFinalize = async () => {
    setIsBusy(true);
    try {
      await onFinalizeDraft(record);
      onNotify('Slip gaji ditandai Lunas');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    setIsBusy(true);
    try {
      await onDeleteRecord(record.id);
      onNotify('Catatan slip gaji dihapus');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      {/* Contextual Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-[#0B1C30] border border-[#CBD5E1] hover:bg-[#EFF4FF] active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#0B1C30] truncate">
              Hasil Perhitungan
            </h2>
            <p className="text-xs text-[#404752] truncate">
              Slip Gaji · {formatPeriodMonthLong(record.periodMonth)} ·{' '}
              <span
                className={
                  isDraft
                    ? 'font-semibold text-[#8C4C00]'
                    : 'font-semibold text-[#006E1C]'
                }
              >
                {record.status}
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Hero Card + Actions */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Big Total Gaji Hero Card */}
          <section className="rounded-2xl bg-gradient-to-br from-[#005EA4] to-[#006E1C] p-6 text-white shadow-md">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white/90">
                  Total Gaji Diterima
                </span>
                <BadgeCheck className="w-5 h-5 text-white shrink-0" />
              </div>
              <p className="text-3xl font-bold tracking-tight tabular-nums">
                {formatRupiah(record.totalPay)}
              </p>
              <div className="pt-3 mt-1 border-t border-white/25">
                <p className="text-base font-semibold text-white">
                  {record.employeeName}
                </p>
                <p className="text-xs text-white/85">
                  {record.role} {record.employmentStatus} · {record.dateLabel}
                </p>
              </div>
            </div>
          </section>

          {/* Actions */}
          <section aria-label="Tindakan Slip Gaji" className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Cetak PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Bagikan</span>
              </button>
            </div>

            {isDraft && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onEditDraft(record)}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#0B1C30] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EFF4FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>Edit Draft</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleFinalize()}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#006E1C] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Tandai Lunas</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onGoHome}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Kembali ke Beranda</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-[#BA1A1A] hover:bg-[#FFDAD6]/60 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Hapus Slip Ini</span>
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#FFDAD6]/60 border border-[#BA1A1A]/20 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#410002]">
                  Yakin hapus catatan slip ini?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 rounded-lg bg-white text-xs font-semibold text-[#0B1C30] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete()}
                    className="px-3 py-1.5 rounded-lg bg-[#BA1A1A] text-xs font-semibold text-white cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Expandable Breakdown Accordion */}
        <section className="lg:col-span-7 bg-white rounded-2xl shadow-[0_2px_12px_rgba(11,28,48,0.06)] overflow-hidden">
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded((v) => !v)}
            className="w-full px-5 py-4 flex items-center justify-between gap-2 hover:bg-[#EFF4FF] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <ReceiptText className="w-5 h-5 text-[#005EA4] shrink-0" />
              <h3 className="text-base font-semibold text-[#0B1C30]">
                Rincian Komponen Gaji
              </h3>
            </div>
            {isExpanded ? (
              <ChevronUp className="w-5 h-5 text-[#707783]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#707783]" />
            )}
          </button>

          {isExpanded && (
            <div className="px-5 pb-5 border-t border-[#CBD5E1] flex flex-col divide-y divide-[#E2E8F0]">
              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#404752]">Gaji Pokok</span>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(record.baseSalary)}
                </span>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#404752]">Tunjangan</span>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(record.allowance)}
                </span>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-[#404752]">Honor Mengajar</p>
                  <p className="text-xs text-[#707783] tabular-nums">
                    {record.teachingHours} jam × {formatRupiah(record.teachingRate)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(honorMengajar)}
                </span>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-[#404752]">Honor Rapat</p>
                  <p className="text-xs text-[#707783] tabular-nums">
                    {record.meetingHours} jam × {formatRupiah(record.meetingRate)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(honorRapat)}
                </span>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#404752]">Honor Lembur</span>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(record.overtimePay)}
                </span>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#404752]">Honor Kegiatan</span>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">
                  {formatRupiah(record.activityPay)}
                </span>
              </div>

              <div className="pt-4 flex items-center justify-between gap-3">
                <span className="text-base font-semibold text-[#0B1C30]">
                  Total Diterima
                </span>
                <span className="text-xl font-bold text-[#006E1C] tabular-nums">
                  {formatRupiah(record.totalPay)}
                </span>
              </div>

              <div className="pt-4 mt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#404752]">
                <span>Penanda Tangan Slip &amp; Rekap PDF</span>
                <div className="sm:text-right">
                  <p className="font-semibold text-[#0B1C30]">
                    Bendahara Yayasan —{' '}
                    {settings.foundationTreasurerName?.trim() ||
                      DEFAULT_SETTINGS.foundationTreasurerName}
                  </p>
                  <p className="text-[#707783] tabular-nums">
                    NIY.{' '}
                    {settings.foundationTreasurerNiy?.trim() ||
                      DEFAULT_SETTINGS.foundationTreasurerNiy}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
