import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface ChangePasswordModalProps {
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ onClose, onSuccess }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak sama.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      onSuccess('Password berhasil diubah. Gunakan password baru saat masuk berikutnya.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah password. Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0B1C30]/50 p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#005EA4]" />
            <h2 id="change-password-title" className="text-lg font-bold text-[#0B1C30]">Ubah Password</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-[#64748B] hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-4 text-sm text-[#64748B]">Buat password baru untuk akun Anda. Perubahan berlaku untuk login email dan password.</p>
        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#404752]">Password Baru</span>
            <input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} className="min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#005EA4]" placeholder="Minimal 6 karakter" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#404752]">Konfirmasi Password Baru</span>
            <input type="password" autoComplete="new-password" minLength={6} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm outline-none focus:border-[#005EA4]" placeholder="Ulangi password baru" />
          </label>
          {error && <p role="alert" className="rounded-lg bg-[#FFDAD6] p-3 text-xs text-[#410002]">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={busy} className="min-h-11 flex-1 rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#404752]">Batal</button>
            <button type="submit" disabled={busy || !password || !confirmPassword} className="min-h-11 flex-1 rounded-xl bg-[#005EA4] px-4 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Menyimpan...' : 'Simpan Password'}</button>
          </div>
        </form>
      </section>
    </div>
  );
};
