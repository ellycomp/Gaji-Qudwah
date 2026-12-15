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

interface PengaturanViewProps {
  settings: SchoolSettings;
  admins: AdminUser[];
  userEmail?: string | null;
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
  personalPayrollSettings?: Record<string, Record<string, number>>;
  onSavePersonalPayrollSettings?: (email: string, values: Record<string, number>) => Promise<void>;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  settings,
  admins,
  userEmail,
  onSaveTariffs,
  onSaveSchoolProfile,
  onAddAdmin,
  onEditAdmin,
  onDeleteAdmin,
  onSignOut,
  onNotify,
  personalPayrollSettings = {},
  onSavePersonalPayrollSettings,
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

  const normalizedCurrentEmail = normalizeEmail(userEmail);
  const [personalDrafts, setPersonalDrafts] = useState<Record<string, Record<string, string>>>({});
  const [savingPersonalEmail, setSavingPersonalEmail] = useState<string | null>(null);
  const personalTargets = [
    { email: 'ellysumantri86@gmail.com', name: 'Admin Utama' },
    { email: 'umilailasari@gmail.com', name: 'Umi Laila Sari — Bendahara Umum' },
  ];
  const personalFields = [
    ['baseSalary', 'Gaji Pokok'], ['allowance', 'Tunjangan'],
    ['teachingRate', 'Honor per Jam Pelajaran'], ['teachingDailyRate', 'Honor per Hari'],
    ['meetingRate', 'Honor Rapat per Jam'], ['workRate', 'Honor Jam Kerja'],
    ['overtimePay', 'Lembur'], ['activityPay', 'Honor Kegiatan'], ['bonusPay', 'Bonus'],
  ] as const;
  useEffect(() => {
    const next: Record<string, Record<string, string>> = {};
    personalTargets.forEach(({ email }) => {
      next[email] = {};
      personalFields.forEach(([key]) => {
        next[email][key] = formatNumberInput(personalPayrollSettings[email]?.[key] ?? 0);
      });
    });
    setPersonalDrafts(next);
  }, [personalPayrollSettings]);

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

      {normalizedCurrentEmail === BOOTSTRAP_ADMIN_EMAIL && (
        <section className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#0B1C30]">Pengaturan Gaji Khusus</h3>
            <p className="text-xs text-[#64748B] mt-1">Khusus Admin Utama dan Bendahara Umum. Nilai 0 atau kosong berarti tidak ada nominal khusus yang ditetapkan.</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {personalTargets.map((target) => (
              <div key={target.email} className="rounded-xl border border-[#CBD5E1] p-4 flex flex-col gap-3">
                <div><p className="text-sm font-semibold text-[#0B1C30]">{target.name}</p><p className="text-xs text-[#64748B]">{target.email}</p></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {personalFields.map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-[#404752]">{label}</span>
                      <div className="relative">
                        <span className="absolute left-3 top-3 text-xs text-[#64748B]">Rp</span>
                        <input type="text" inputMode="numeric" value={personalDrafts[target.email]?.[key] ?? ''}
                          onChange={(e) => setPersonalDrafts((prev) => ({ ...prev, [target.email]: { ...prev[target.email], [key]: formatNumberInput(Math.min(parseNumericInput(e.target.value), BLUEPRINT_LIMITS.MAX_COMPONENT)) } }))}
                          className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:border-[#005EA4] focus:outline-none" />
                      </div>
                    </label>
                  ))}
                </div>
                <button type="button" disabled={!onSavePersonalPayrollSettings || savingPersonalEmail === target.email}
                  onClick={async () => {
                    setSavingPersonalEmail(target.email);
                    try {
                      const values: Record<string, number> = {};
                      personalFields.forEach(([key]) => { values[key] = parseNumericInput(personalDrafts[target.email]?.[key] ?? ''); });
                      await onSavePersonalPayrollSettings?.(target.email, values);
                      onNotify(`Pengaturan gaji khusus ${target.name} berhasil disimpan.`);
                    } catch (err) { onNotify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan gaji khusus.'); }
                    finally { setSavingPersonalEmail(null); }
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#005EA4] text-white text-sm font-semibold disabled:opacity-60">
                  {savingPersonalEmail === target.email ? 'Menyimpan...' : 'Simpan Pengaturan Khusus'}
                </button>
              </div>
            ))}
          </div>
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
