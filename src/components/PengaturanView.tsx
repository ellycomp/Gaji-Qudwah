import React, { useEffect, useState } from 'react';
import { Check, LogOut, School, SlidersHorizontal } from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import {
  BLUEPRINT_LIMITS,
  formatNumberInput,
  parseNumericInput,
  SchoolSettings,
} from '../types/payroll';

interface PengaturanViewProps {
  settings: SchoolSettings;
  userEmail?: string | null;
  onSaveTariffs: (rateMengajar: number, rateRapat: number) => Promise<void>;
  onSaveSchoolProfile: (schoolName: string, treasurerName: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (message: string) => void;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  settings,
  userEmail,
  onSaveTariffs,
  onSaveSchoolProfile,
  onSignOut,
  onNotify,
}) => {
  const [rateMengajarText, setRateMengajarText] = useState(
    formatNumberInput(settings.rateMengajar)
  );
  const [rateRapatText, setRateRapatText] = useState(
    formatNumberInput(settings.rateRapat)
  );
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [treasurerName, setTreasurerName] = useState(settings.treasurerName);
  const [savingTariff, setSavingTariff] = useState(false);
  const [savingSchool, setSavingSchool] = useState(false);

  useEffect(() => {
    setRateMengajarText(formatNumberInput(settings.rateMengajar));
    setRateRapatText(formatNumberInput(settings.rateRapat));
    setSchoolName(settings.schoolName);
    setTreasurerName(settings.treasurerName);
  }, [settings]);

  const handleTariffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTariff(true);
    try {
      const m = Math.min(
        parseNumericInput(rateMengajarText),
        BLUEPRINT_LIMITS.MAX_RATE
      );
      const r = Math.min(
        parseNumericInput(rateRapatText),
        BLUEPRINT_LIMITS.MAX_RATE
      );
      await onSaveTariffs(m, r);
      onNotify('Tarif honor berhasil diperbarui');
    } finally {
      setSavingTariff(false);
    }
  };

  const handleSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    try {
      await onSaveSchoolProfile(schoolName, treasurerName);
      onNotify('Data sekolah berhasil disimpan');
    } finally {
      setSavingSchool(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 screen-enter">
      <div>
        <h2 className="text-lg font-semibold text-[#0B1C30]">
          Pengaturan Tarif &amp; Sekolah
        </h2>
        <p className="text-xs text-[#404752]">
          Konfigurasi tarif honorarium &amp; profil resmi untuk kop slip gaji PDF
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Tarif Honor Standar */}
        <form
          onSubmit={handleTariffSubmit}
          className="lg:col-span-6 bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(11,28,48,0.06)] flex flex-col gap-4"
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[#005EA4] shrink-0" />
            <h3 className="text-base font-semibold text-[#0B1C30]">
              Tarif Honor per Jam
            </h3>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#404752]">
              Tarif Honor Mengajar per Jam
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

        {/* Data Sekolah & Akun */}
        <div className="lg:col-span-6 flex flex-col gap-4">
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
                src={SCHOOL_LOGO_DATA_URL}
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
                Nama Bendahara / Admin
              </span>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.TREASURER_NAME_MAX}
                value={treasurerName}
                onChange={(e) => setTreasurerName(e.target.value)}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
              />
            </label>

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
              GajiKu Sekolah membantu bendahara dan staf tata usaha menghitung gaji serta honorarium guru dan karyawan secara cepat, akurat, dan transparan.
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
