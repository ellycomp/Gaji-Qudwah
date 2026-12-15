-- Pengaturan komponen gaji khusus untuk dua akun yang ditetapkan.
-- Tidak mengubah tarif standar school_settings.
create table if not exists public.payroll_personal_settings (
  target_email text primary key,
  display_name text not null,
  component_settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.payroll_personal_settings enable row level security;

drop policy if exists "Primary admin can read personal payroll settings"
  on public.payroll_personal_settings;
create policy "Primary admin can read personal payroll settings"
  on public.payroll_personal_settings
  for select
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com');

drop policy if exists "Primary admin can insert personal payroll settings"
  on public.payroll_personal_settings;
create policy "Primary admin can insert personal payroll settings"
  on public.payroll_personal_settings
  for insert
  to authenticated
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com'
    and lower(target_email) in ('ellysumantri86@gmail.com', 'umilailasari@gmail.com')
  );

drop policy if exists "Primary admin can update personal payroll settings"
  on public.payroll_personal_settings;
create policy "Primary admin can update personal payroll settings"
  on public.payroll_personal_settings
  for update
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com')
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com'
    and lower(target_email) in ('ellysumantri86@gmail.com', 'umilailasari@gmail.com')
  );

drop policy if exists "Primary admin can delete personal payroll settings"
  on public.payroll_personal_settings;
create policy "Primary admin can delete personal payroll settings"
  on public.payroll_personal_settings
  for delete
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com');

-- Seed baris awal; nilai kosong berarti komponen mengikuti nilai standar/manual,
-- sehingga tidak mengubah nominal gaji sebelum admin mengaturnya.
insert into public.payroll_personal_settings (target_email, display_name, component_settings)
values
  ('ellysumantri86@gmail.com', 'Admin Utama', '{}'::jsonb),
  ('umilailasari@gmail.com', 'Umi Laila Sari - Bendahara Umum', '{}'::jsonb)
on conflict (target_email) do nothing;
