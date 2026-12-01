import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  FileCheck2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import { getSlipVerificationByCode } from '../services/payrollService';
import {
  formatPeriodMonthLong,
  formatRupiah,
  SlipVerification,
} from '../types/payroll';

interface VerifySlipViewProps {
  verificationCode: string;
  onExitVerify: () => void;
}

export const VerifySlipView: React.FC<VerifySlipViewProps> = ({
  verificationCode,
  onExitVerify,
}) => {
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<SlipVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await getSlipVerificationByCode(verificationCode);
        if (!active) return;
        setRecord(result);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data verifikasi slip gaji.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [verificationCode]);

  return (
    <div className="min-h-screen bg-[#F5F7FA] py-6 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-xl flex flex-col gap-4 screen-enter">
        {/* Top School Header */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SCHOOL_LOGO_DATA_URL}
              alt="Logo SIT Qudwah Sungai Rengit"
              className="w-10 h-10 rounded-full object-contain bg-white p-0.5 border border-[#CBD5E1] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#404752] truncate">
                Verifikasi Tanda Tangan Elektronik
              </p>
              <h1 className="text-sm sm:text-base font-bold text-[#0B1C30] truncate">
                GajiKu Sekolah · SIT Qudwah Sungai Rengit
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitVerify}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EFF4FF] text-[#005EA4] text-xs font-semibold hover:bg-[#D3E4FF] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Buka Aplikasi</span>
          </button>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl p-10 text-center shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col items-center gap-3">
            <QrCode className="w-9 h-9 text-[#005EA4] animate-pulse" />
            <p className="text-sm font-medium text-[#404752]">
              Memverifikasi kode tanda tangan elektronik...
            </p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#FFDAD6] text-[#BA1A1A] flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-[#0B1C30]">
              Verifikasi Gagal Dimuat
            </h2>
            <p className="text-sm text-[#404752]">{error}</p>
          </div>
        ) : !record ? (
          <div className="bg-white rounded-2xl p-7 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#FFDAD6] text-[#BA1A1A] flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0B1C30]">
                Kode Slip Tidak Terdaftar
              </h2>
              <p className="text-sm text-[#404752]">
                Kode tanda tangan elektronik{' '}
                <span className="font-mono font-semibold text-[#0B1C30]">
                  {verificationCode}
                </span>{' '}
                tidak ditemukan atau slip gaji telah dihapus oleh admin sekolah.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Verified Hero Banner */}
            <section className="rounded-2xl bg-gradient-to-br from-[#005EA4] to-[#006E1C] p-6 text-white shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/95">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>TERVERIFIKASI ASLI OLEH SISTEM</span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight">
                    {record.employeeName}
                  </h2>
                  <p className="text-xs text-white/85">
                    {record.role} · {record.employmentStatus} ·{' '}
                    {formatPeriodMonthLong(record.periodMonth)}
                  </p>
                </div>
                <BadgeCheck className="w-8 h-8 text-white shrink-0" />
              </div>

              <div className="mt-4 pt-4 border-t border-white/25 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-white/80">
                    Nomor Tanda Tangan Elektronik
                  </p>
                  <p className="font-mono text-sm font-bold tracking-wide">
                    {record.verificationCode}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-white/80">Total Disahkan</p>
                  <p className="text-lg font-bold tabular-nums">
                    {formatRupiah(record.totalPay)}
                  </p>
                </div>
              </div>
            </section>

            {/* Official Metadata & Manual Signature */}
            <section className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-[#006E1C] shrink-0" />
                <h3 className="text-base font-semibold text-[#0B1C30]">
                  Detail Pengesahan Dokumen
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-[#F5F7FA] p-3.5 rounded-xl border border-[#E2E8F0]">
                <div>
                  <p className="text-[#707783]">Instansi Penerbit</p>
                  <p className="font-semibold text-[#0B1C30] mt-0.5">
                    {record.schoolName}
                  </p>
                </div>
                <div>
                  <p className="text-[#707783]">Status Slip</p>
                  <p
                    className={`font-semibold mt-0.5 ${
                      record.status === 'Lunas'
                        ? 'text-[#006E1C]'
                        : 'text-[#8C4C00]'
                    }`}
                  >
                    {record.status} · {record.dateLabel}
                  </p>
                </div>
              </div>

              {/* Bendahara Yayasan Manual Signature Verification */}
              <div className="p-4 rounded-xl border border-[#CBD5E1] bg-white flex flex-col gap-2">
                <p className="text-xs font-medium text-[#404752]">
                  Penanda Tangan Resmi (Bendahara Yayasan)
                </p>

                {record.treasurerSignatureUrl ? (
                  <div className="py-2 px-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] inline-flex items-center justify-center w-fit">
                    <img
                      src={record.treasurerSignatureUrl}
                      alt={`Tanda tangan ${record.foundationTreasurerName}`}
                      className="max-h-20 object-contain"
                    />
                  </div>
                ) : (
                  <p className="text-xs italic text-[#707783]">
                    Disahkan secara elektronik oleh sistem (tanpa gambar tanda tangan basah).
                  </p>
                )}

                <div>
                  <p className="text-sm font-bold text-[#0B1C30]">
                    {record.foundationTreasurerName}
                  </p>
                  <p className="text-xs text-[#404752] tabular-nums">
                    NIY. {record.foundationTreasurerNiy}
                  </p>
                </div>
              </div>

              {/* Google Drive Slip Link if attached */}
              {record.driveLink ? (
                <a
                  href={record.driveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Buka Dokumen Slip di Google Drive</span>
                </a>
              ) : (
                <p className="text-xs text-[#707783] text-center">
                  Dokumen slip gaji terverifikasi langsung melalui arsip database sekolah.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
