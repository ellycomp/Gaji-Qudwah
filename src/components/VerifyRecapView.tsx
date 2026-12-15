import React, { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, ExternalLink, FileCheck2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import { getPayrollRecapVerification } from '../services/payrollService';
import type { PayrollRecapVerification } from '../services/payrollService';
import { formatPeriodMonthLong, formatRupiah } from '../types/payroll';

export const VerifyRecapView: React.FC<{ verificationCode: string; onExitVerify: () => void }> = ({ verificationCode, onExitVerify }) => {
  const [record, setRecord] = useState<PayrollRecapVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPayrollRecapVerification(verificationCode)
      .then(value => { if (active) setRecord(value); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Verifikasi gagal dimuat.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [verificationCode]);

  return <main className="min-h-screen bg-[#F5F7FA] py-6 px-4 flex flex-col items-center justify-center">
    <div className="w-full max-w-xl flex flex-col gap-4">
      <header className="bg-white rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src={SCHOOL_LOGO_DATA_URL} alt="Logo SIT Qudwah" className="w-12 h-12 object-contain"/>
          <div className="min-w-0"><p className="text-xs text-[#64748B]">Verifikasi TTE Rekap Gaji</p><h1 className="font-bold text-sm text-[#0B1C30]">GajiKu Sekolah</h1></div>
        </div>
        <button onClick={onExitVerify} className="inline-flex items-center gap-1 rounded-xl bg-[#EFF4FF] px-3 min-h-10 text-xs font-semibold text-[#005EA4]"><ArrowLeft className="w-4 h-4"/> Aplikasi</button>
      </header>
      {loading ? <section className="bg-white rounded-2xl p-8 text-center text-sm">Memeriksa kode TTE rekap gaji...</section>
      : error ? <section className="bg-white rounded-2xl p-7 text-center"><ShieldAlert className="w-10 h-10 mx-auto text-red-600"/><h2 className="font-bold mt-3">Verifikasi gagal</h2><p className="text-sm text-[#64748B] mt-2">{error}</p></section>
      : !record ? <section className="bg-white rounded-2xl p-7 text-center"><ShieldAlert className="w-10 h-10 mx-auto text-red-600"/><h2 className="font-bold mt-3">Kode rekap tidak ditemukan</h2><p className="text-sm text-[#64748B] mt-2">{verificationCode} belum terdaftar atau arsip belum disimpan.</p></section>
      : <><section className="rounded-2xl bg-gradient-to-br from-[#005EA4] to-[#006E1C] p-6 text-white shadow-md">
        <div className="flex items-center gap-2 text-sm font-bold"><ShieldCheck className="w-5 h-5"/> REKAP GAJI TERVERIFIKASI</div>
        <p className="text-sm text-white/85 mt-3">{record.schoolName}</p>
        <h2 className="text-xl font-bold mt-1">{formatPeriodMonthLong(record.periodMonth)}</h2>
        <div className="border-t border-white/25 mt-4 pt-4 grid grid-cols-2 gap-3">
          <div><p className="text-xs text-white/80">Kode verifikasi</p><p className="font-mono font-bold">{record.verificationCode}</p></div>
          <div className="text-right"><p className="text-xs text-white/80">Total gaji</p><p className="text-lg font-bold">{formatRupiah(record.totalPay)}</p></div>
        </div>
      </section>
      <section className="bg-white rounded-2xl p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center gap-2"><FileCheck2 className="w-5 h-5 text-emerald-700"/><h3 className="font-bold">Detail pengesahan dokumen</h3></div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-xs text-[#64748B]">Jumlah pegawai</p><p className="font-semibold">{record.employeeCount} orang</p></div>
          <div><p className="text-xs text-[#64748B]">Tanggal pengesahan</p><p className="font-semibold">{record.signedAt || new Date(record.createdAt).toLocaleDateString('id-ID')}</p></div>
        </div>
        <div className="rounded-xl bg-[#F5F7FA] p-3"><p className="text-xs text-[#64748B]">Penanda tangan</p><p className="font-bold mt-1">{record.signatoryName || 'Bendahara Yayasan'}</p><p className="text-xs text-[#64748B]">NIY. {record.signatoryNiy || '-'}</p></div>
        {record.driveLink ? <a href={record.driveLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 min-h-12 rounded-xl bg-[#005EA4] text-white px-4 text-sm font-semibold"><ExternalLink className="w-4 h-4"/> Buka PDF Rekap di Google Drive</a>
        : <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">Tautan Google Drive belum ditambahkan pada arsip ini. Verifikasi kode tetap tersedia, tetapi dokumen Google Drive belum dapat dibuka.</p>}
        <p className="text-[11px] text-[#64748B]">Kode ini memverifikasi data arsip rekap yang tersimpan di sistem GajiKu Sekolah.</p>
      </section></>}
    </div>
  </main>;
};
