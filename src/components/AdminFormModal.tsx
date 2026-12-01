import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck, X } from 'lucide-react';
import { AdminUser, BLUEPRINT_LIMITS } from '../types/payroll';
import { AdminInputPayload, normalizeEmail } from '../services/payrollService';
import { SignatureUploader } from './SignatureUploader';

interface AdminFormModalProps {
  isOpen: boolean;
  editingAdmin?: AdminUser | null;
  currentSchoolSignatureUrl?: string;
  onClose: () => void;
  onSave: (
    payload: AdminInputPayload,
    isEdit: boolean
  ) => Promise<void>;
}

export const AdminFormModal: React.FC<AdminFormModalProps> = ({
  isOpen,
  editingAdmin,
  currentSchoolSignatureUrl = '',
  onClose,
  onSave,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [roleLabel, setRoleLabel] = useState('Bendahara');
  const [signatureUrl, setSignatureUrl] = useState('');
  const [useAsQrSignature, setUseAsQrSignature] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingAdmin) {
      setFullName(editingAdmin.fullName);
      setEmail(editingAdmin.email);
      setRoleLabel(editingAdmin.roleLabel);
      setSignatureUrl(editingAdmin.signatureUrl || currentSchoolSignatureUrl || '');
      setUseAsQrSignature(true);
    } else {
      setFullName('');
      setEmail('');
      setRoleLabel('Bendahara');
      setSignatureUrl('');
      setUseAsQrSignature(true);
    }
  }, [isOpen, editingAdmin, currentSchoolSignatureUrl]);

  if (!isOpen) return null;

  const isEdit = Boolean(editingAdmin);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const normalizedEmail = normalizeEmail(email);
    const trimmedRole = roleLabel.trim() || 'Admin';

    if (!trimmedName) {
      setError('Nama lengkap admin wajib diisi.');
      return;
    }

    if (
      !normalizedEmail ||
      normalizedEmail.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
      !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalizedEmail)
    ) {
      setError('Masukkan alamat email Google yang valid (contoh: nama@gmail.com).');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          email: normalizedEmail,
          fullName: trimmedName,
          roleLabel: trimmedRole,
          signatureUrl,
          useAsQrSignature: Boolean(signatureUrl) && useAsQrSignature,
        },
        isEdit
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan data admin.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1C30]/45 backdrop-blur-[2px] overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#CBD5E1] overflow-hidden screen-enter my-auto">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAF1FF] text-[#005EA4] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-modal-title"
                className="text-base font-bold text-[#0B1C30] truncate"
              >
                {isEdit ? 'Edit Data Admin' : 'Tambah Admin Terdaftar'}
              </h2>
              <p className="text-xs text-[#404752] truncate">
                Admin memiliki hak penuh &amp; dapat melampirkan tanda tangan QR
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#404752] hover:bg-[#EFF4FF] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FFDAD6] text-[#410002] text-xs font-medium"
            >
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#404752]">
              Nama Lengkap Admin
            </span>
            <input
              type="text"
              autoFocus
              required
              maxLength={BLUEPRINT_LIMITS.EMPLOYEE_NAME_MAX}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Umi Laila Sari, S.Sos.I."
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#404752]">
              Email Akun Google Terdaftar
            </span>
            <input
              type="email"
              required
              disabled={isEdit}
              maxLength={BLUEPRINT_LIMITS.EMAIL_MAX}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contoh: bendahara.qudwah@gmail.com"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none disabled:bg-[#F5F7FA] disabled:text-[#707783] disabled:cursor-not-allowed"
            />
            <span className="text-[11px] text-[#707783]">
              Pengguna harus masuk memakai akun Google dengan email ini.
            </span>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#404752]">
              Peran / Jabatan
            </span>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.ADMIN_ROLE_MAX}
              value={roleLabel}
              onChange={(e) => setRoleLabel(e.target.value)}
              placeholder="Contoh: Bendahara Yayasan / Staf TU"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0B1C30] placeholder:text-[#707783] focus:border-[#005EA4] focus:ring-1 focus:ring-[#005EA4] focus:outline-none"
            />
          </label>

          {/* Upload / Draw Signature right inside Add/Edit Admin */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] flex flex-col gap-3">
            <SignatureUploader
              value={signatureUrl}
              onChange={setSignatureUrl}
              label="Tanda Tangan Admin / Bendahara (Bahan QR Code)"
              helperText="Unggah atau gambar tanda tangan untuk digabungkan dengan link Google Drive ke dalam QR Code slip gaji."
            />

            {signatureUrl && (
              <label className="flex items-center gap-2 text-xs text-[#0B1C30] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useAsQrSignature}
                  onChange={(e) => setUseAsQrSignature(e.target.checked)}
                  className="w-4 h-4 accent-[#005EA4] rounded"
                />
                <span>
                  Jadikan tanda tangan aktif untuk QR Code &amp; PDF slip gaji
                </span>
              </label>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[#404752] hover:bg-[#EFF4FF] cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#005EA4] text-white text-sm font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] disabled:opacity-60 transition-transform cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>
                {isSaving
                  ? 'Menyimpan...'
                  : isEdit
                    ? 'Simpan Perubahan'
                    : 'Daftarkan Admin'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
