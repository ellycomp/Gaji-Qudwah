import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Home,
  Link2,
  Printer,
  QrCode,
  ReceiptText,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  buildFallbackVerificationCode,
  DEFAULT_SETTINGS,
  formatPeriodMonthLong,
  formatRupiah,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';
import { downloadPayslipPdf } from '../utils/pdfExport';
import { generateElectronicSignatureQrDataUrl } from '../utils/qrSignature';

interface HasilPerhitunganViewProps {
  record: PayrollRecord;
  settings: SchoolSettings;
  readOnlyMemberMode?: boolean;
  onBack: () => void;
  onGoHome: () => void;
  onEditDraft: (record: PayrollRecord) => void;
  onFinalizeDraft: (record: PayrollRecord) => Promise<void>;
  onUpdateDriveLink?: (record: PayrollRecord, driveLink: string) => Promise<string>;
  onEnsureVerificationSynced?: (record: PayrollRecord) => Promise<void>;
  onOpenVerifyPage: (verificationCode: string) => void;
  onDeleteRecord: (recordId: string, verificationCode?: string) => Promise<void>;
  onNotify: (message: string) => void;
}

export const HasilPerhitunganView: React.FC<HasilPerhitunganViewProps> = ({
  record,
  settings,
  readOnlyMemberMode = false,
  onBack,
  onGoHome,
  onEditDraft,
  onFinalizeDraft,
  onUpdateDriveLink,
  onEnsureVerificationSynced,
  onOpenVerifyPage,
  onDeleteRecord,
  onNotify,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [driveInput, setDriveInput] = useState(record.driveLink ?? '');
  const [isSavingDrive, setIsSavingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const verificationCode =
    record.verificationCode?.trim() ||
    buildFallbackVerificationCode(record.id, record.periodMonth);

  useEffect(() => {
    setDriveInput(record.driveLink ?? '');
    setDriveError(null);
  }, [record.id, record.driveLink]);

  useEffect(() => {
    let active = true;
    generateElectronicSignatureQrDataUrl({
      verificationCode,
      manualSignatureUrl: settings.treasurerSignatureUrl,
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    if (!readOnlyMemberMode && onEnsureVerificationSynced && !record.verificationCode) {
      void onEnsureVerificationSynced(record);
    }

    return () => {
      active = false;
    };
  }, [
    verificationCode,
    settings.treasurerSignatureUrl,
    readOnlyMemberMode,
    onEnsureVerificationSynced,
    record,
  ]);

  const teachingUnitCount = record.teachingHours;
  const teachingDays = record.teachingDays ?? 0;
  const teachingDailyRate = record.teachingDailyRate ?? 0;
  const honorMengajar = teachingUnitCount * record.teachingRate + teachingDays * teachingDailyRate;
  const honorRapat = record.meetingHours * record.meetingRate;
  const isDraft = record.status === 'Draft';

  const handlePrintPdf = async () => {
    setIsGeneratingPdf(true);
    try {
      if (!readOnlyMemberMode && onEnsureVerificationSynced) {
        await onEnsureVerificationSynced(record);
      }
      await downloadPayslipPdf(
        {
          ...record,
          verificationCode,
        },
        settings
      );
      onNotify('Slip gaji PDF dengan QR Code TTE berhasil diunduh');
    } catch (err) {
      console.error('Gagal membuat slip PDF:', err);
      onNotify(
        err instanceof Error
          ? `Gagal membuat PDF: ${err.message}`
          : 'Gagal membuat file PDF. Periksa kembali data slip dan coba lagi.'
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSaveDriveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateDriveLink) return;
    setDriveError(null);

    const trimmed = driveInput.trim();
    if (trimmed && !trimmed.startsWith('https://')) {
      setDriveError('Link Google Drive harus diawali dengan https://');
      return;
    }

    setIsSavingDrive(true);
    try {
      await onUpdateDriveLink(record, trimmed);
      onNotify(
        trimmed
          ? 'Link Google Drive ditautkan ke QR Code verifikasi'
          : 'Tautan Google Drive dihapus dari slip'
      );
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Gagal menyimpan link Google Drive.'
      );
    } finally {
      setIsSavingDrive(false);
    }
  };

  const handleShare = async () => {
    const shareText = [
      `SLIP GAJI — ${settings.schoolName}`,
      `No. Slip (TTE): ${verificationCode}`,
      `Periode: ${formatPeriodMonthLong(record.periodMonth)}`,
      `Nama: ${record.employeeName} (${record.role} ${record.employmentStatus})`,
      `Tanggal: ${record.dateLabel} · Status: ${record.status}`,
      '--------------------------------',
      `Gaji Pokok: ${formatRupiah(record.baseSalary)}`,
      `Tunjangan: ${formatRupiah(record.allowance)}`,
      `Honor Jam Pelajaran (${teachingUnitCount} jam): ${formatRupiah(teachingUnitCount * record.teachingRate)}`,
      `${record.role === 'Karyawan' ? 'Honor Hari Kerja Karyawan' : 'Honor Hari Mengajar'} (${teachingDays} hari): ${formatRupiah(teachingDays * teachingDailyRate)}`,
      `Honor Rapat (${record.meetingHours} jam): ${formatRupiah(honorRapat)}`,
      `Honor Lembur: ${formatRupiah(record.overtimePay)}`,
      `Honor Kegiatan: ${formatRupiah(record.activityPay)}`,
      `Bonus: ${formatRupiah(record.bonusPay ?? 0)}`,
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
      await onDeleteRecord(record.id, record.verificationCode);
      onNotify('Catatan slip gaji berhasil dihapus');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus slip gaji. Silakan coba lagi.');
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
              {readOnlyMemberMode ? 'Detail Slip Gaji Saya' : 'Hasil Perhitungan'}
            </h2>
            <p className="text-xs text-[#404752] truncate">
              {verificationCode} · {formatPeriodMonthLong(record.periodMonth)} ·{' '}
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
                disabled={isGeneratingPdf}
                onClick={() => void handlePrintPdf()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>{isGeneratingPdf ? 'Membuat PDF...' : 'Unduh Slip PDF'}</span>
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

            {!readOnlyMemberMode && isDraft && (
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

            {!readOnlyMemberMode ? (
              <button
                type="button"
                onClick={onGoHome}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Kembali ke Beranda</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onBack}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-white text-[#005EA4] border border-[#CBD5E1] text-sm font-semibold hover:bg-[#EAF1FF] active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Kembali ke Riwayat Gaji Saya</span>
              </button>
            )}

            {!readOnlyMemberMode &&
              (!confirmDelete ? (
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
              ))}
          </section>

          {/* Electronic Signature QR Preview Card */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#005EA4] shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-[#0B1C30]">
                    Tanda Tangan Elektronik (QR)
                  </h3>
                  <p className="font-mono text-[11px] text-[#404752]">
                    {verificationCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenVerifyPage(verificationCode)}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF1FF] text-[#005EA4] text-xs font-semibold hover:bg-[#D3E4FF] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Cek Verifikasi</span>
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-4">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code verifikasi ${verificationCode}`}
                  className="w-24 h-24 rounded-lg bg-white p-1 border border-[#CBD5E1] shrink-0"
                />
              ) : (
                <div className="w-24 h-24 rounded-lg bg-white border border-[#CBD5E1] flex items-center justify-center shrink-0">
                  <QrCode className="w-8 h-8 text-[#CBD5E1]" />
                </div>
              )}

              <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                <p className="text-[11px] text-[#006E1C] font-medium">
                  Informasi tanda tangan manual terikat sebagai hash SHA-256 di dalam QR Code.
                </p>
                <div>
                  <p className="text-xs font-bold text-[#0B1C30] truncate">
                    {settings.foundationTreasurerName?.trim() ||
                      DEFAULT_SETTINGS.foundationTreasurerName}
                  </p>
                  <p className="text-[11px] text-[#404752] tabular-nums">
                    NIY.{' '}
                    {settings.foundationTreasurerNiy?.trim() ||
                      DEFAULT_SETTINGS.foundationTreasurerNiy}
                  </p>
                </div>
                {record.driveLink && (
                  <a
                    href={record.driveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005EA4] hover:underline w-fit"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span>Buka Arsip Google Drive</span>
                  </a>
                )}
              </div>
            </div>

            {!readOnlyMemberMode && onUpdateDriveLink && (
              <form
                onSubmit={handleSaveDriveLink}
                className="pt-2 border-t border-[#E2E8F0] flex flex-col gap-2"
              >
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[#404752]">
                    Tautan Google Drive Slip (Gabungan QR Code)
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 flex items-center">
                      <Link2 className="w-3.5 h-3.5 text-[#707783] absolute left-3 pointer-events-none" />
                      <input
                        type="url"
                        maxLength={BLUEPRINT_LIMITS.DRIVE_LINK_MAX}
                        value={driveInput}
                        onChange={(e) => setDriveInput(e.target.value)}
                        placeholder="https://drive.google.com/..."
                        className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-xs text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSavingDrive}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#005EA4] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingDrive ? 'Menyimpan' : 'Tautkan'}</span>
                    </button>
                  </div>
                </label>
                {driveError && (
                  <p className="text-[11px] font-medium text-[#BA1A1A]">
                    {driveError}
                  </p>
                )}
              </form>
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
                  <p className="text-sm text-[#404752]">{record.role === 'Karyawan' ? 'Honor Jam Pelajaran & Hari Kerja' : 'Honor Mengajar'}</p>
                  <p className="text-xs text-[#707783] tabular-nums">
                    {teachingUnitCount} jam × {formatRupiah(record.teachingRate)} + {teachingDays} {record.role === 'Karyawan' ? 'hari kerja' : 'hari mengajar'} × {formatRupiah(teachingDailyRate)}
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

              <div className="py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm text-[#404752]">Bonus</span>
                <span className="text-sm font-semibold text-[#0B1C30] tabular-nums">{formatRupiah(record.bonusPay ?? 0)}</span>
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
                <span>Penanda Tangan Resmi (TTE QR)</span>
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
