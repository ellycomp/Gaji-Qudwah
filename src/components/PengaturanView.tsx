import React, { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  ImagePlus,
  LogOut,
  School,
  ShieldCheck,
  ShieldPlus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import {
  AdminUser,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_SETTINGS,
  formatNumberInput,
  parseNumericInput,
  SchoolSettings,
} from '../types/payroll';
import { normalizeEmail } from '../services/payrollService';
import { SignatureUploader } from './SignatureUploader';
import type { AttendanceDateLock, AttendanceDateLockType } from '../services/payrollService';

interface PengaturanViewProps {
  settings: SchoolSettings;
  admins: AdminUser[];
  userEmail?: string | null;
  isDirector?: boolean;
  onSaveDirectorAccount?: (email: string, password: string) => Promise<void>;
  onSaveTariffs: (rateMengajar: number, rateHarian: number, rateRapat: number) => Promise<void>;
  onSaveSchoolProfile: (
    schoolName: string,
    treasurerName: string,
    foundationTreasurerName: string,
    foundationTreasurerNiy: string,
    treasurerSignatureUrl: string,
    logoDataUrl: string
  ) => Promise<void>;
  onAddAdmin: () => void;
  onEditAdmin: (admin: AdminUser) => void;
  onDeleteAdmin: (adminEmail: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (message: string) => void;
  attendanceDateLocks?: AttendanceDateLock[];
  onSaveAttendanceDateLock?: (input: { id?: string; lockType: AttendanceDateLockType; startDate: string; endDate: string; description: string; isActive: boolean }) => Promise<void>;
  onDeleteAttendanceDateLock?: (id: string) => Promise<void>;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  settings,
  admins,
  userEmail,
  isDirector = false,
  onSaveDirectorAccount,
  onSaveTariffs,
  onSaveSchoolProfile,
  onAddAdmin,
  onEditAdmin,
  onDeleteAdmin,
  onSignOut,
  onNotify,
  attendanceDateLocks = [],
  onSaveAttendanceDateLock,
  onDeleteAttendanceDateLock,
}) => {
  const [rateMengajarText, setRateMengajarText] = useState(
    formatNumberInput(settings.rateMengajar)
  );
  const [rateHarianText, setRateHarianText] = useState(formatNumberInput(settings.rateHarian));
  const [rateRapatText, setRateRapatText] = useState(
    formatNumberInput(settings.rateRapat)
  );
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [treasurerName, setTreasurerName] = useState(settings.treasurerName);
  const [foundationTreasurerName, setFoundationTreasurerName] = useState(
    settings.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName
  );
  const [foundationTreasurerNiy, setFoundationTreasurerNiy] = useState(
    settings.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy
  );
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl || '');
  const [treasurerSignatureUrl, setTreasurerSignatureUrl] = useState(
    settings.treasurerSignatureUrl || ''
  );
  const [savingTariff, setSavingTariff] = useState(false);
  const [savingSchool, setSavingSchool] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(
    null
  );
  const [busyAdminEmail, setBusyAdminEmail] = useState<string | null>(null);
  const [lockType, setLockType] = useState<AttendanceDateLockType>('attendance');
  const [lockStartDate, setLockStartDate] = useState('');
  const [lockEndDate, setLockEndDate] = useState('');
  const [lockDescription, setLockDescription] = useState('');
  const [lockIsActive, setLockIsActive] = useState(true);
  const [editingLockId, setEditingLockId] = useState<string | null>(null);
  const [savingDateLock, setSavingDateLock] = useState(false);
  const [directorEmail, setDirectorEmail] = useState(userEmail || '');
  const [directorPassword, setDirectorPassword] = useState('');
  const [directorPasswordConfirm, setDirectorPasswordConfirm] = useState('');
  const [savingDirectorAccount, setSavingDirectorAccount] = useState(false);

  const normalizedCurrentEmail = normalizeEmail(userEmail);
  const canManageDateLocks = isDirector || normalizedCurrentEmail === BOOTSTRAP_ADMIN_EMAIL;

  const handleDirectorAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDirectorAccount) return;
    if (directorPassword && directorPassword.length < 8) { onNotify('Password minimal 8 karakter.'); return; }
    if (directorPassword !== directorPasswordConfirm) { onNotify('Konfirmasi password tidak sama.'); return; }
    setSavingDirectorAccount(true);
    try {
      await onSaveDirectorAccount(directorEmail.trim().toLowerCase(), directorPassword);
      setDirectorPassword('');
      setDirectorPasswordConfirm('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui akun Direktur.');
    } finally { setSavingDirectorAccount(false); }
  };


  useEffect(() => {
    setRateMengajarText(formatNumberInput(settings.rateMengajar));
    setRateHarianText(formatNumberInput(settings.rateHarian));
    setRateRapatText(formatNumberInput(settings.rateRapat));
    setSchoolName(settings.schoolName);
    setTreasurerName(settings.treasurerName);
    setFoundationTreasurerName(
      settings.foundationTreasurerName || DEFAULT_SETTINGS.foundationTreasurerName
    );
    setFoundationTreasurerNiy(
      settings.foundationTreasurerNiy || DEFAULT_SETTINGS.foundationTreasurerNiy
    );
    setTreasurerSignatureUrl(settings.treasurerSignatureUrl || '');
    setLogoDataUrl(settings.logoDataUrl || '');
  }, [settings]);

  const handleTariffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTariff(true);
    try {
      const m = Math.min(
        parseNumericInput(rateMengajarText),
        BLUEPRINT_LIMITS.MAX_RATE
      );
      const h = Math.min(parseNumericInput(rateHarianText), BLUEPRINT_LIMITS.MAX_RATE);
      const r = Math.min(
        parseNumericInput(rateRapatText),
        BLUEPRINT_LIMITS.MAX_RATE
      );
      await onSaveTariffs(m, h, r);
      onNotify('Tarif honor berhasil diperbarui');
    } finally {
      setSavingTariff(false);
    }
  };

  const handleSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    try {
      await onSaveSchoolProfile(
        schoolName,
        treasurerName,
        foundationTreasurerName,
        foundationTreasurerNiy,
        treasurerSignatureUrl,
        logoDataUrl
      );
      onNotify('Data sekolah & tanda tangan QR berhasil disimpan');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleDeleteAdmin = async (email: string) => {
    setBusyAdminEmail(email);
    try {
      await onDeleteAdmin(email);
      setConfirmDeleteEmail(null);
      onNotify(`Akses admin ${email} dihapus`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menghapus admin.'
      );
    } finally {
      setBusyAdminEmail(null);
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      <div>
        <h2 className="text-lg font-semibold text-[#0B1C30]">
          Pengaturan Tarif, Sekolah &amp; Admin
        </h2>
        <p className="text-xs text-[#404752]">
          Konfigurasi tarif honorarium, profil sekolah PDF, dan daftar admin terdaftar
        </p>
      </div>

      {canManageDateLocks && (
        <section className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#0B1C30]">Pengaturan Kunci Tanggal</h3>
            <p className="text-xs text-[#64748B] mt-1">Atur kunci secara terpisah agar penguncian absensi kehadiran/mengajar tidak memengaruhi absensi rapat.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
              <button type="button" onClick={()=>{setLockType('attendance');setEditingLockId(null);setLockStartDate('');setLockEndDate('');setLockDescription('');setLockIsActive(true);}} className={`rounded-xl border px-3 py-3 text-sm font-semibold ${lockType==='attendance'?'bg-[#D3E4FF] border-[#005EA4] text-[#005EA4]':'bg-white border-[#CBD5E1]'}`}>1. Kunci tanggal absensi kehadiran dan mengajar</button>
              <button type="button" onClick={()=>{setLockType('meeting');setEditingLockId(null);setLockStartDate('');setLockEndDate('');setLockDescription('');setLockIsActive(true);}} className={`rounded-xl border px-3 py-3 text-sm font-semibold ${lockType==='meeting'?'bg-[#D3E4FF] border-[#005EA4] text-[#005EA4]':'bg-white border-[#CBD5E1]'}`}>2. Kunci tanggal absensi rapat</button>
            </div>
          </div>
          <form className="grid grid-cols-1 sm:grid-cols-2 gap-3" onSubmit={async (e) => {
            e.preventDefault();
            if (!onSaveAttendanceDateLock) return;
            setSavingDateLock(true);
            try {
              await onSaveAttendanceDateLock({ id: editingLockId ?? undefined, lockType, startDate: lockStartDate, endDate: lockEndDate, description: lockDescription, isActive: lockIsActive });
              setLockStartDate(''); setLockEndDate(''); setLockDescription(''); setLockIsActive(true); setEditingLockId(null);
              onNotify('Pengaturan kunci tanggal berhasil disimpan.');
            } catch (err) { onNotify(err instanceof Error ? err.message : 'Gagal menyimpan kunci tanggal.'); }
            finally { setSavingDateLock(false); }
          }}>
            <label className="text-xs font-medium text-[#404752] flex flex-col gap-1">Tanggal mulai<input required type="date" value={lockStartDate} onChange={e=>setLockStartDate(e.target.value)} className="min-h-11 border border-[#CBD5E1] rounded-xl px-3 text-sm"/></label>
            <label className="text-xs font-medium text-[#404752] flex flex-col gap-1">Tanggal akhir<input required type="date" min={lockStartDate || undefined} value={lockEndDate} onChange={e=>setLockEndDate(e.target.value)} className="min-h-11 border border-[#CBD5E1] rounded-xl px-3 text-sm"/></label>
            <label className="sm:col-span-2 text-xs font-medium text-[#404752] flex flex-col gap-1">Keterangan<textarea required rows={2} maxLength={250} value={lockDescription} onChange={e=>setLockDescription(e.target.value)} placeholder="Contoh: Libur semester, libur nasional, atau kegiatan sekolah" className="border border-[#CBD5E1] rounded-xl p-3 text-sm"/></label>
            <label className="sm:col-span-2 flex items-center gap-2 text-sm text-[#404752]"><input type="checkbox" checked={lockIsActive} onChange={e=>setLockIsActive(e.target.checked)} className="w-4 h-4"/> Aktifkan penguncian tanggal ini</label>
            <div className="sm:col-span-2 flex flex-wrap gap-2">
              <button disabled={savingDateLock} className="min-h-11 rounded-xl bg-[#005EA4] text-white px-4 text-sm font-semibold disabled:opacity-60">{savingDateLock ? 'Menyimpan...' : editingLockId ? 'Simpan Perubahan' : 'Tambah Kunci Tanggal'}</button>
              {editingLockId && <button type="button" onClick={()=>{setEditingLockId(null);setLockStartDate('');setLockEndDate('');setLockDescription('');setLockIsActive(true);}} className="min-h-11 rounded-xl border px-4 text-sm">Batal Edit</button>}
            </div>
          </form>
          <div className="border-t pt-3 flex flex-col gap-2">
            <h4 className="text-sm font-semibold text-[#0B1C30]">Daftar {lockType==='attendance'?'Kunci Absensi Kehadiran dan Mengajar':'Kunci Absensi Rapat'}</h4>
            {attendanceDateLocks.filter(lock=>lock.lockType===lockType).length===0 ? <p className="text-xs text-[#64748B]">Belum ada tanggal yang dikunci untuk kategori ini.</p> : attendanceDateLocks.filter(lock=>lock.lockType===lockType).map(lock=><div key={lock.id} className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-[#0B1C30]">{lock.description}</p><p className="text-xs text-[#64748B]">{lock.startDate} s.d. {lock.endDate} · {lock.isActive?'Aktif':'Nonaktif'}</p></div>
              <div className="flex gap-2">
                <button type="button" onClick={()=>{setEditingLockId(lock.id);setLockType(lock.lockType);setLockStartDate(lock.startDate);setLockEndDate(lock.endDate);setLockDescription(lock.description);setLockIsActive(lock.isActive);}} className="rounded-lg border px-3 py-2 text-xs font-semibold">Edit</button>
                <button type="button" onClick={async()=>{if(!window.confirm('Hapus pengaturan kunci tanggal ini?'))return;try{await onDeleteAttendanceDateLock?.(lock.id);onNotify('Kunci tanggal berhasil dihapus.');}catch(err){onNotify(err instanceof Error?err.message:'Gagal menghapus kunci tanggal.');}}} className="rounded-lg border border-red-200 text-red-600 px-3 py-2 text-xs font-semibold">Hapus</button>
              </div>
            </div>)}
          </div>
        </section>
      )}


      {isDirector && onSaveDirectorAccount && (
        <section className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0B1C30]">Akun Direktur (Admin Utama)</h3>
            <p className="text-xs text-[#64748B] mt-1">Ubah email login dan/atau password akun Direktur. Kosongkan password jika tidak ingin mengubahnya.</p>
          </div>
          <form onSubmit={handleDirectorAccountSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#404752] flex flex-col gap-1 sm:col-span-2">Email login Direktur
              <input required type="email" autoComplete="email" value={directorEmail} onChange={e=>setDirectorEmail(e.target.value)} className="min-h-11 border border-[#CBD5E1] rounded-xl px-3 text-sm"/>
            </label>
            <label className="text-xs font-medium text-[#404752] flex flex-col gap-1">Password baru (opsional)
              <input type="password" autoComplete="new-password" minLength={8} value={directorPassword} onChange={e=>setDirectorPassword(e.target.value)} placeholder="Minimal 8 karakter" className="min-h-11 border border-[#CBD5E1] rounded-xl px-3 text-sm"/>
            </label>
            <label className="text-xs font-medium text-[#404752] flex flex-col gap-1">Konfirmasi password
              <input type="password" autoComplete="new-password" value={directorPasswordConfirm} onChange={e=>setDirectorPasswordConfirm(e.target.value)} placeholder="Ulangi password baru" className="min-h-11 border border-[#CBD5E1] rounded-xl px-3 text-sm"/>
            </label>
            <div className="sm:col-span-2">
              <button disabled={savingDirectorAccount} className="min-h-11 rounded-xl bg-[#005EA4] text-white px-4 text-sm font-semibold disabled:opacity-60">{savingDirectorAccount ? 'Menyimpan...' : 'Simpan Akun Direktur'}</button>
            </div>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: Tarif + Admin Access Management */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Tarif Honor Standar */}
          <form
            onSubmit={handleTariffSubmit}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4"
          >
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[#005EA4] shrink-0" />
              <h3 className="text-base font-semibold text-[#0B1C30]">
                Tarif Honor Guru & Rapat
              </h3>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Tarif Guru per Jam Pelajaran
              </span>
              <div className="relative flex items-center">
                <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={rateMengajarText}
                  onChange={(e) =>
                    setRateMengajarText(
                      formatNumberInput(
                        Math.min(
                          parseNumericInput(e.target.value),
                          BLUEPRINT_LIMITS.MAX_RATE
                        )
                      )
                    )
                  }
                  className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </div>
              <span className="text-xs text-[#404752]">
                Diterapkan otomatis untuk perhitungan Guru
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">Tarif Guru per Hari</span>
              <div className="relative flex items-center">
                <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">Rp</span>
                <input type="text" inputMode="numeric" value={rateHarianText} onChange={(e) => setRateHarianText(formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_RATE)))} className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none" />
              </div>
              <span className="text-xs text-[#404752]">Digunakan jika metode pembayaran Guru dipilih per hari.</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Tarif Honor Rapat per Jam
              </span>
              <div className="relative flex items-center">
                <span className="text-sm font-semibold text-[#707783] absolute left-3.5 pointer-events-none">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={rateRapatText}
                  onChange={(e) =>
                    setRateRapatText(
                      formatNumberInput(
                        Math.min(
                          parseNumericInput(e.target.value),
                          BLUEPRINT_LIMITS.MAX_RATE
                        )
                      )
                    )
                  }
                  className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
                />
              </div>
              <span className="text-xs text-[#404752]">
                Wajib untuk Guru dan Karyawan
              </span>
            </label>

            <button
              type="submit"
              disabled={savingTariff}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{savingTariff ? 'Menyimpan...' : 'Simpan Tarif'}</span>
            </button>
          </form>

          {/* Daftar Admin Terdaftar (Hanya Admin Bisa Login) */}
          <section
            aria-label="Daftar Admin Terdaftar"
            className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#006E1C] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[#0B1C30] truncate">
                    Admin Terdaftar (Akses Login)
                  </h3>
                  <p className="text-xs text-[#404752]">
                    Hanya email di daftar ini yang diizinkan masuk aplikasi
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onAddAdmin}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#005EA4] text-white text-xs font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldPlus className="w-4 h-4 shrink-0" />
                <span>Tambah Admin</span>
              </button>
            </div>

            <div className="flex flex-col divide-y divide-[#E2E8F0]">
              {admins.length === 0 ? (
                <p className="text-xs text-[#404752] py-2">
                  Admin utama ({BOOTSTRAP_ADMIN_EMAIL}) aktif secara default. Klik Tambah Admin untuk mendaftarkan email admin lain.
                </p>
              ) : (
                admins.map((admin) => {
                  const isBootstrap = admin.email === BOOTSTRAP_ADMIN_EMAIL;
                  const isSelf = admin.email === normalizedCurrentEmail;
                  const canDelete = !isBootstrap && !isSelf;
                  const isConfirming = confirmDeleteEmail === admin.email;

                  return (
                    <div
                      key={admin.email}
                      className="py-3 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B1C30] truncate">
                            {admin.fullName}
                            {isSelf ? ' (Anda)' : ''}
                          </p>
                          <p className="text-xs text-[#404752] truncate">
                            {admin.email} · {admin.roleLabel}
                            {isBootstrap ? ' · Utama' : ''}
                            {admin.signatureUrl ? ' · TTD QR Tersimpan' : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditAdmin(admin)}
                            aria-label={`Edit admin ${admin.fullName}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#404752] hover:bg-[#EFF4FF] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteEmail(admin.email)
                              }
                              aria-label={`Hapus admin ${admin.fullName}`}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#BA1A1A] hover:bg-[#FFDAD6]/60 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isConfirming && (
                        <div className="p-2.5 rounded-xl bg-[#FFDAD6]/60 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#410002]">
                            Cabut akses login {admin.email}?
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmail(null)}
                              className="px-2.5 py-1 rounded-lg bg-white text-xs font-semibold text-[#0B1C30] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={busyAdminEmail === admin.email}
                              onClick={() => void handleDeleteAdmin(admin.email)}
                              className="px-2.5 py-1 rounded-lg bg-[#BA1A1A] text-xs font-semibold text-white cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Right column: Data Sekolah & Akun */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          <form
            onSubmit={handleSchoolSubmit}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4"
          >
            <div className="flex items-center gap-2.5">
              <School className="w-5 h-5 text-[#43A047] shrink-0" />
              <h3 className="text-base font-semibold text-[#0B1C30]">
                Data Sekolah
              </h3>
            </div>

            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[#F5F7FA] border border-[#CBD5E1]">
              <img
                src={logoDataUrl || SCHOOL_LOGO_DATA_URL}
                alt="Logo SIT Qudwah Sungai Rengit"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-contain bg-white p-1 border border-[#CBD5E1] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#0B1C30] truncate">
                  {schoolName || settings.schoolName}
                </p>
                <p className="text-xs text-[#404752]">
                  Logo aktif untuk kop slip gaji PDF
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#CBD5E1] p-3.5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <ImagePlus className="w-4 h-4 text-[#005EA4]" />
                <span className="text-sm font-semibold text-[#0B1C30]">Unggah Lambang Sekolah</span>
              </div>
              <p className="text-xs text-[#64748B]">Unggah satu kali. Lambang yang sama akan digunakan pada login, menu aplikasi, dan seluruh PDF slip gaji. File PNG atau JPG, maksimal 2 MB.</p>
              <div className="flex items-center gap-3">
                <img src={logoDataUrl || SCHOOL_LOGO_DATA_URL} alt="Pratinjau lambang sekolah" className="w-16 h-16 rounded-xl border border-[#CBD5E1] bg-white object-contain p-1" />
                <div className="flex flex-col gap-2">
                  <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#E8F1FB] px-3 py-2 text-xs font-semibold text-[#005EA4]">
                    Pilih File Lambang
                    <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) { onNotify('Ukuran lambang maksimal 2 MB.'); event.target.value = ''; return; }
                      const reader = new FileReader();
                      reader.onload = () => setLogoDataUrl(String(reader.result || ''));
                      reader.onerror = () => onNotify('Gagal membaca file lambang.');
                      reader.readAsDataURL(file);
                    }} />
                  </label>
                  {logoDataUrl && <button type="button" onClick={() => setLogoDataUrl('')} className="text-left text-xs font-medium text-[#BA1A1A]">Gunakan lambang bawaan</button>}
                </div>
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Nama Sekolah
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.SCHOOL_NAME_MAX}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Nama Admin / Operator
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.TREASURER_NAME_MAX}
                value={treasurerName}
                onChange={(e) => setTreasurerName(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                Bendahara Yayasan (Penanda Tangan PDF)
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.FOUNDATION_TREASURER_NAME_MAX}
                value={foundationTreasurerName}
                onChange={(e) => setFoundationTreasurerName(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#404752]">
                NIY Bendahara Yayasan
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.NIY_MAX}
                value={foundationTreasurerNiy}
                onChange={(e) => setFoundationTreasurerNiy(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] tabular-nums focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>

            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1]">
              <SignatureUploader
                value={treasurerSignatureUrl}
                onChange={setTreasurerSignatureUrl}
                label="Tanda Tangan Aktif Bendahara (Bahan QR Code)"
                helperText="Tanda tangan ini juga dapat diunggah langsung saat Tambah/Edit Admin, dan otomatis digabungkan ke QR Code setiap slip gaji."
              />
            </div>

            <button
              type="submit"
              disabled={savingSchool}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{savingSchool ? 'Menyimpan...' : 'Simpan Data Sekolah'}</span>
            </button>
          </form>

          {/* Tentang Aplikasi & Keluar */}
          <section className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#0B1C30]">
                Tentang Aplikasi
              </h3>
              <span className="text-xs font-medium text-[#005EA4]">
                GajiKu Sekolah
              </span>
            </div>
            <p className="text-sm text-[#404752] leading-relaxed">
              GajiKu Sekolah membantu admin dan bendahara menghitung gaji guru serta karyawan secara cepat, akurat, dan transparan dengan akses terbatas khusus admin terdaftar.
            </p>
            <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
              <span className="text-xs text-[#707783] truncate">
                {userEmail || 'Akun Terhubung'}
              </span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFDAD6]/60 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
