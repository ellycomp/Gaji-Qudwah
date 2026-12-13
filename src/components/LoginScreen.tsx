import React, { useState } from 'react';
import { Calculator, FileText, History, LogIn, ShieldCheck, Mail, Lock } from 'lucide-react';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';

interface LoginScreenProps {
  onSignIn: () => void;
  onPasswordSignIn: (email: string, password: string) => void;
  onPasswordSignUp: (email: string, password: string) => void;
  isSigningIn: boolean;
  authError: string | null;
  logoDataUrl?: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onSignIn,
  onPasswordSignIn,
  onPasswordSignUp,
  isSigningIn,
  authError,
  logoDataUrl,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [formError, setFormError] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-[0_4px_24px_rgba(11,28,48,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
        {/* Left Informational Panel */}
        <div className="md:col-span-7 bg-gradient-to-br from-[#005EA4] to-[#006E1C] text-white p-8 md:p-10 flex flex-col justify-between gap-8">
          <div className="flex items-center gap-3.5">
            <img
              src={logoDataUrl || SCHOOL_LOGO_DATA_URL}
              alt="Logo SIT Qudwah Sungai Rengit"
              referrerPolicy="no-referrer"
              className="w-12 h-16 object-contain bg-transparent shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-white/80 truncate">
                SIT Qudwah Sungai Rengit
              </p>
              <h1 className="text-xl font-bold tracking-tight">
                GajiKu Sekolah
              </h1>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-bold leading-tight text-balance">
              Kelola Perhitungan Gaji Guru &amp; Karyawan dengan Cepat dan Transparan
            </h2>
            <p className="text-sm text-white/85 leading-relaxed max-w-md">
              Hitung gaji pokok, tunjangan, honor mengajar, rapat, lembur, serta ekspor slip gaji PDF bertanda tangan elektronik QR dalam satu alur kerja yang aman.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/20">
            <div className="flex items-start gap-2.5">
              <Calculator className="w-5 h-5 shrink-0 text-white/90 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Hitung Otomatis</p>
                <p className="text-xs text-white/75">Tarif jam mengajar &amp; rapat</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <FileText className="w-5 h-5 shrink-0 text-white/90 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Slip PDF &amp; QR TTE</p>
                <p className="text-xs text-white/75">Terverifikasi resmi yayasan</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <History className="w-5 h-5 shrink-0 text-white/90 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Arsip Bulanan</p>
                <p className="text-xs text-white/75">Hak akses berbasis peran</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-in Panel */}
        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center gap-6 bg-white">
          <div className="space-y-2">
            <h3 className="text-xl font-bold text-[#0B1C30]">
              Masuk Akun Sekolah Terdaftar
            </h3>
            <p className="text-sm text-[#404752] leading-relaxed">
              Admin memiliki hak penuh mengelola penggajian. Guru &amp; Karyawan terdaftar dapat melihat riwayat dan mengunduh slip gajinya sendiri.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FFDAD6] text-[#410002] text-xs font-medium leading-relaxed"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="w-full inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 py-3 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>{isSigningIn ? 'Memverifikasi Akses...' : 'Masuk dengan Google'}</span>
          </button>
          <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
            <div className="h-px flex-1 bg-[#E2E8F0]" />
            <span>ATAU DENGAN EMAIL</span>
            <div className="h-px flex-1 bg-[#E2E8F0]" />
          </div>
          <div className="grid grid-cols-2 rounded-xl bg-[#EFF4FF] p-1">
            <button type="button" onClick={() => { setEmailMode('signin'); setFormError(null); }} className={`rounded-lg py-2 text-xs font-semibold ${emailMode === 'signin' ? 'bg-white text-[#005EA4] shadow-sm' : 'text-[#64748B]'}`}>Masuk</button>
            <button type="button" onClick={() => { setEmailMode('signup'); setFormError(null); }} className={`rounded-lg py-2 text-xs font-semibold ${emailMode === 'signup' ? 'bg-white text-[#005EA4] shadow-sm' : 'text-[#64748B]'}`}>Buat Akun</button>
          </div>
          {(formError || (emailMode === 'signup' ? null : null)) && (
            <div role="alert" className="rounded-xl bg-[#FFDAD6] p-3 text-xs text-[#410002]">{formError}</div>
          )}
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setFormError(null);
              if (emailMode === 'signup') {
                if (password.length < 6) { setFormError('Password minimal 6 karakter.'); return; }
                if (password !== confirmPassword) { setFormError('Konfirmasi password tidak sama.'); return; }
                onPasswordSignUp(email.trim(), password);
              } else {
                onPasswordSignIn(email.trim(), password);
              }
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#404752]">Email</span>
              <span className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] px-3">
                <Mail className="h-4 w-4 text-[#64748B]" />
                <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" className="min-h-[46px] w-full bg-transparent text-sm outline-none" />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[#404752]">Password</span>
              <span className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] px-3">
                <Lock className="h-4 w-4 text-[#64748B]" />
                <input type="password" autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan password" className="min-h-[46px] w-full bg-transparent text-sm outline-none" />
              </span>
            </label>
            {emailMode === 'signup' && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#404752]">Konfirmasi Password</span>
                <span className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] px-3">
                  <Lock className="h-4 w-4 text-[#64748B]" />
                  <input type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Ulangi password" className="min-h-[46px] w-full bg-transparent text-sm outline-none" />
                </span>
              </label>
            )}
            <button type="submit" disabled={isSigningIn || !email.trim() || !password || (emailMode === 'signup' && !confirmPassword)} className="w-full min-h-[46px] rounded-xl border border-[#005EA4] bg-white px-5 py-3 text-sm font-semibold text-[#005EA4] hover:bg-[#EFF6FF] disabled:opacity-60">
              {isSigningIn ? 'Memproses...' : emailMode === 'signup' ? 'Daftar dengan Email' : 'Masuk dengan Email & Password'}
            </button>
          </form>

          <div className="flex items-start gap-2.5 pt-2 text-xs text-[#707783]">
            <ShieldCheck className="w-4 h-4 text-[#006E1C] shrink-0 mt-0.5" />
            <span>
              Pendaftaran akun hanya untuk email Admin atau Guru/Karyawan yang sudah terdaftar di data sekolah.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
