import React, { useEffect, useState } from 'react';
import { Archive, Download, RefreshCw, FileText, Trash2, UploadCloud } from 'lucide-react';
import { formatPeriodMonthLong, formatRupiah } from '../types/payroll';
import { deletePayrollRecapArchive, downloadPayrollRecapArchive, loadPayrollRecapArchives, retryPayrollRecapDriveUpload } from '../services/payrollService';
import type { PayrollRecapArchive } from '../services/payrollService';

export const RekapPdfView: React.FC<{ onNotify: (message: string) => void }> = ({ onNotify }) => {
  const [items, setItems] = useState<PayrollRecapArchive[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);\n  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    try { const loaded = await loadPayrollRecapArchives(); setItems(loaded); }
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

  const retryDriveUpload = async (item: PayrollRecapArchive) => {
    setUploadingId(item.id);
    try {
      await retryPayrollRecapDriveUpload(item.id);
      await refresh();
      onNotify('PDF berhasil diunggah ke Google Drive.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Gagal mengunggah PDF ke Google Drive.');
    } finally {
      setUploadingId(null);
    }
  };

  const removeArchive = async (item: PayrollRecapArchive) => {
    const confirmed = window.confirm(
      `Hapus arsip rekap gaji ${formatPeriodMonthLong(item.periodMonth)}?\\n\\nPDF di aplikasi, file cadangan Supabase, dan salinan Google Drive (jika ada) akan dihapus. Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;
    setDeletingId(item.id);
    try {
      await deletePayrollRecapArchive(item);
      setItems(current => current.filter(entry => entry.id !== item.id));
      onNotify('Arsip rekap PDF dan salinan Google Drive berhasil dihapus.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Gagal menghapus arsip rekap PDF.');
    } finally {
      setDeletingId(null);
    }
  };

  return <div className="screen-enter flex flex-col gap-5">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-[#0B1C30]">Arsip Rekap PDF Gaji</h2>
      <p className="text-xs text-[#64748B] mt-1">PDF rekap yang disimpan di penyimpanan permanen, terpisah dari data absensi.</p></div>
      <button type="button" onClick={()=>void refresh()} disabled={loading} className="inline-flex items-center gap-2 min-h-10 rounded-xl border bg-white px-3 text-xs font-semibold"><RefreshCw className="w-4 h-4"/> Muat Ulang</button>
    </div>
    {loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">Memuat arsip...</div>
    : items.length===0 ? <div className="rounded-2xl bg-white p-8 text-center"><Archive className="w-8 h-8 mx-auto text-[#94A3B8]"/><p className="mt-3 font-semibold">Belum ada rekap PDF tersimpan</p><p className="mt-1 text-sm text-[#64748B]">Buka Riwayat Gaji, lalu pilih Simpan Arsip PDF pada bulan yang ingin diarsipkan.</p></div>
    : <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{items.map(item=><article key={item.id} className="rounded-2xl bg-white p-4 shadow-sm border border-[#E2E8F0] flex flex-wrap sm:flex-nowrap items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-[#EAF1FF] text-[#005EA4] flex items-center justify-center shrink-0"><FileText className="w-5 h-5"/></div>
      <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-[#0B1C30] truncate">{formatPeriodMonthLong(item.periodMonth)}</h3><p className="text-xs text-[#64748B] mt-1">{item.employeeCount} pegawai · {formatRupiah(item.totalPay)}</p><p className="text-[11px] text-[#94A3B8] mt-1">Disimpan {new Date(item.createdAt).toLocaleString('id-ID')}</p></div>
      <button type="button" onClick={()=>void download(item)} disabled={downloadingId===item.id} className="inline-flex items-center gap-1.5 min-h-10 rounded-xl bg-[#005EA4] px-3 text-xs font-semibold text-white disabled:opacity-50"><Download className="w-4 h-4"/>{downloadingId===item.id?'...':'PDF'}</button>
      {item.driveLink ? <a href={item.driveLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-10 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800">Buka Drive</a> : <><span className="text-[10px] text-amber-700">Belum terunggah ke Drive</span><button type="button" onClick={()=>void retryDriveUpload(item)} disabled={uploadingId===item.id} className="inline-flex items-center gap-1.5 min-h-10 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 disabled:opacity-50"><UploadCloud className="w-4 h-4"/>{uploadingId===item.id?'Mengunggah...':'Coba Upload Drive'}</button></>}
      <button type="button" onClick={()=>void removeArchive(item)} disabled={deletingId===item.id} title="Hapus arsip PDF" className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 disabled:opacity-50">
        <Trash2 className="w-4 h-4"/>{deletingId===item.id?'Menghapus...':'Hapus'}
      </button>
    </article>)}</div>}
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">Setiap arsip PDF baru akan diunggah otomatis ke folder Google Drive yang telah dikonfigurasi. Arsip lama tidak otomatis dipindahkan.</div>
  </div>;
};
