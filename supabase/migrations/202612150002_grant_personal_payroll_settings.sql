-- Perbaikan hak akses SQL untuk tabel payroll_personal_settings.
-- GRANT memberi hak akses tingkat tabel; RLS tetap membatasi akun yang boleh mengakses baris.
grant select, insert, update, delete
on table public.payroll_personal_settings
to authenticated;

grant usage on schema public to authenticated;
