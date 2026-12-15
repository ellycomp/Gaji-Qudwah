-- Arsip permanen PDF rekap gaji bulanan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payroll-recaps', 'payroll-recaps', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

create table if not exists public.payroll_recap_archives (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  period_month text not null check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  file_path text not null unique,
  file_name text not null,
  employee_count integer not null default 0,
  total_pay numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.payroll_recap_archives enable row level security;
grant select, insert, delete on public.payroll_recap_archives to authenticated;

drop policy if exists "Admins read payroll recap archives" on public.payroll_recap_archives;
create policy "Admins read payroll recap archives"
on public.payroll_recap_archives for select to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin inserts payroll recap archives" on public.payroll_recap_archives;
create policy "Primary admin inserts payroll recap archives"
on public.payroll_recap_archives for insert to authenticated
with check (owner_id = auth.uid() and lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin deletes payroll recap archives" on public.payroll_recap_archives;
create policy "Primary admin deletes payroll recap archives"
on public.payroll_recap_archives for delete to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin uploads payroll recap PDFs" on storage.objects;
create policy "Primary admin uploads payroll recap PDFs"
on storage.objects for insert to authenticated
with check (bucket_id = 'payroll-recaps' and (storage.foldername(name))[1] = auth.uid()::text and lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin reads payroll recap PDFs" on storage.objects;
create policy "Primary admin reads payroll recap PDFs"
on storage.objects for select to authenticated
using (bucket_id = 'payroll-recaps' and (storage.foldername(name))[1] = auth.uid()::text and lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin deletes payroll recap PDFs" on storage.objects;
create policy "Primary admin deletes payroll recap PDFs"
on storage.objects for delete to authenticated
using (bucket_id = 'payroll-recaps' and (storage.foldername(name))[1] = auth.uid()::text and lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');
