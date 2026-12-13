-- Batasi penghapusan riwayat rapat hanya untuk Admin.
-- Admin dan Staf TU Elisa tetap dapat melihat, membuat, serta mengakhiri rapat.

drop policy if exists "meeting sessions operator access" on public.meeting_sessions;
drop policy if exists "meeting participants operator access" on public.meeting_participants;

create policy "meeting sessions read operator" on public.meeting_sessions
for select to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting sessions insert operator" on public.meeting_sessions
for insert to authenticated
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting sessions update operator" on public.meeting_sessions
for update to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
)
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting sessions delete admin only" on public.meeting_sessions
for delete to authenticated
using (public.is_gaji_admin());

create policy "meeting participants read operator" on public.meeting_participants
for select to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting participants insert operator" on public.meeting_participants
for insert to authenticated
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting participants update operator" on public.meeting_participants
for update to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
)
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
create policy "meeting participants delete admin only" on public.meeting_participants
for delete to authenticated
using (public.is_gaji_admin());
