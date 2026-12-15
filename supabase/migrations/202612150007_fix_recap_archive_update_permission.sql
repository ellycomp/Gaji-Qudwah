-- Fix: permission denied when Admin Utama saves Google Drive URL on a recap archive.
-- Run this SQL in Supabase SQL Editor.

grant update on table public.payroll_recap_archives to authenticated;

alter table public.payroll_recap_archives enable row level security;

drop policy if exists "Primary admin updates payroll recap archives"
  on public.payroll_recap_archives;

create policy "Primary admin updates payroll recap archives"
on public.payroll_recap_archives
for update
to authenticated
using (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com'
)
with check (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com'
);
