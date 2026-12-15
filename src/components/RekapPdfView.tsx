import React, { useEffect, useState } from 'react';
import { Archive, Download, RefreshCw, FileText } from 'lucide-react';
import { formatPeriodMonthLong, formatRupiah } from '../types/payroll';
import { downloadPayrollRecapArchive, loadPayrollRecapArchives, updatePayrollRecapDriveLink } from '../services/payrollService';
import type { PayrollRecapArchive } from '../services/payrollService';

export const RekapPdfView: React.FC<{ onNotify: (message: string) => void }> = ({ onNotify }) => {
  const [items, setItems] = useState<PayrollRecapArchive[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [driveLinks, setDriveLinks] = useState<Record<string, string>>({});
  const [savingDriveId, setSavingDriveId] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    try { const loaded = await loadPayrollRecapArchives(); setItems(loaded); setDriveLinks(Object.fromEntries(loaded.map(item => [item.id, item.driveLink || '']))); }
    catch (error) { onNotify(error instanceof Error ? error.message : 'Gagal memuat arsip rekap PDF.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, []);

  const download = async (item: PayrollRecapArchive) => {
    setDownloadingId(item.id);
    try {
      const blob = await downloadPayrollRecapArchive(item.filePath);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onNotify('PDF rekap berhasil diunduh.');
    } catch (error) { onNotify(error instanceof Error ? error.message : 'Gagal mengunduh PDF.'); }
    finally { setDownloadingId(null); }
  };

  return <div className="screen-enter flex flex-col gap-5">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-[#0B1C30]">Arsip Rekap PDF Gaji</h2>
      <p className="text-xs text-[#64748B] mt-1">PDF rekap yang disimpan di penyimpanan permanen, terpisah dari data absensi.</p></div>
      <button type="button" onClick={()=>void refresh()} disabled={loading} className="inline-flex items-center gap-2 min-h-10 rounded-xl border bg-white px-3 text-xs font-semibold"><RefreshCw className="w-4 h-4"/> Muat Ulang</button>
    </div>
    {loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">Memuat arsip...</div>
    : items.length===0 ? <div className="rounded-2xl bg-white p-8 text-center"><Archive className="w-8 h-8 mx-auto text-[#94A3B8]"/><p className="mt-3 font-semibold">Belum ada rekap PDF tersimpan</p><p className="mt-1 text-sm text-[#64748B]">Buka Riwayat Gaji, lalu pilih Simpan Arsip PDF pada bulan yang ingin diarsipkan.</p></div>
    : <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{items.map(item=><article key={item.id} className="rounded-2xl bg-white p-4 shadow-sm border border-[#E2E8F0] flex items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-[#EAF1FF] text-[#005EA4] flex items-center justify-center shrink-0"><FileText className="w-5 h-5"/></div>
      <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-[#0B1C30] truncate">{formatPeriodMonthLong(item.periodMonth)}</h3><p className="text-xs text-[#64748B] mt-1">{item.employeeCount} pegawai · {formatRupiah(item.totalPay)}</p><p className="text-[11px] text-[#94A3B8] mt-1">Disimpan {new Date(item.createdAt).toLocaleString('id-ID')}</p></div>
      <button type="button" onClick={()=>void download(item)} disabled={downloadingId===item.id} className="inline-flex items-center gap-1.5 min-h-10 rounded-xl bg-[#005EA4] px-3 text-xs font-semibold text-white disabled:opacity-50"><Download className="w-4 h-4"/>{downloadingId===item.id?'...':'PDF'}</button>
      <div className="w-full sm:w-64 flex flex-col gap-1">
        <input type="url" value={driveLinks[item.id] ?? ''} onChange={e=>setDriveLinks(current=>({...current,[item.id]:e.target.value}))} placeholder="Tempel tautan Google Drive" className="w-full min-h-9 rounded-lg border px-2 text-[11px]"/>
        <button type="button" disabled={savingDriveId===item.id} onClick={async()=>{setSavingDriveId(item.id);try{await updatePayrollRecapDriveLink(item.id,driveLinks[item.id] ?? '');await refresh();onNotify('Tautan Google Drive tersimpan dan akan tampil pada halaman verifikasi QR.');}catch(error){onNotify(error instanceof Error?error.message:'Gagal menyimpan tautan Drive.');}finally{setSavingDriveId(null);}}} className="min-h-8 rounded-lg border border-[#CBD5E1] px-2 text-[11px] font-semibold text-[#005EA4]">{savingDriveId===item.id?'Menyimpan...':'Simpan Tautan Drive'}</button>
      </div>
    </article>)}</div>}
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">Arsip PDF disimpan permanen di Supabase Storage. Tempel tautan Google Drive pada arsip yang sama agar tombol Google Drive tampil di halaman verifikasi QR. Pengunggahan otomatis ke Google Drive belum diaktifkan.</div>
  </div>;
};
