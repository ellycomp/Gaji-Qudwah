-- Hanya admin GajiKu yang boleh menghapus riwayat absensi.
-- Elisa tetap dapat memverifikasi, tetapi tidak dapat menghapus data.
grant select, insert, update, delete on table public.attendance_records to authenticated;

drop policy if exists "attendance delete admin only" on public.attendance_records;
create policy "attendance delete admin only"
on public.attendance_records
for delete
to authenticated
using (public.is_gaji_admin());
