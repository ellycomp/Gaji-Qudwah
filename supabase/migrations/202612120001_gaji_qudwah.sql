-- Gaji-Qudwah: Supabase PostgreSQL schema
-- Run this migration in the SQL Editor of the target Supabase project.
-- Authentication is Supabase Auth; no Firebase/Firestore dependency is required.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  access_role text not null default 'member' check (access_role in ('admin','member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_settings (
  id text primary key default 'default' check (id = 'default'),
  school_name text not null default 'SIT Qudwah Sungai Rengit',
  treasurer_name text not null default 'Ibu Ratna',
  foundation_treasurer_name text not null default 'Umi Laila Sari, S.Sos.I.',
  foundation_treasurer_niy text not null default '1984201700005',
  treasurer_signature_url text not null default '',
  rate_mengajar bigint not null default 5000 check (rate_mengajar >= 0),
  rate_rapat bigint not null default 2500 check (rate_rapat >= 0),
  seeded_initial_data boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  email text primary key,
  full_name text not null default '',
  role_label text not null default 'Admin',
  signature_url text not null default '',
  added_by_email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text unique,
  role text not null check (role in ('Guru','Karyawan')),
  employment_status text not null check (employment_status in ('Tetap','Honorer','Kontrak')),
  position text not null default '',
  default_base_salary bigint not null default 0 check (default_base_salary >= 0),
  default_allowance bigint not null default 0 check (default_allowance >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payroll_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employees(id) on delete set null,
  recipient_email text,
  employee_name text not null,
  role text not null check (role in ('Guru','Karyawan')),
  employment_status text not null check (employment_status in ('Tetap','Honorer','Kontrak')),
  base_salary bigint not null default 0 check (base_salary >= 0),
  allowance bigint not null default 0 check (allowance >= 0),
  teaching_hours numeric(10,2) not null default 0 check (teaching_hours >= 0),
  meeting_hours numeric(10,2) not null default 0 check (meeting_hours >= 0),
  teaching_rate bigint not null default 0 check (teaching_rate >= 0),
  meeting_rate bigint not null default 0 check (meeting_rate >= 0),
  overtime_pay bigint not null default 0 check (overtime_pay >= 0),
  activity_pay bigint not null default 0 check (activity_pay >= 0),
  total_pay bigint not null default 0 check (total_pay >= 0),
  period_month text not null check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2]),
  date_label text not null default '',
  status text not null default 'Draft' check (status in ('Draft','Lunas')),
  verification_code text unique,
  drive_link text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.slip_verifications (
  verification_code text primary key,
  slip_id uuid references public.payroll_records(id) on delete set null,
  employee_name text not null,
  role text not null,
  employment_status text not null,
  period_month text not null,
  date_label text not null default '',
  total_pay bigint not null default 0,
  status text not null,
  school_name text not null,
  foundation_treasurer_name text not null default '',
  foundation_treasurer_niy text not null default '',
  drive_link text not null default '',
  has_manual_signature boolean not null default false,
  treasurer_signature_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  email text not null default '',
  action text not null,
  description text not null default '',
  record_id text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','school_settings','admin_users','employees','payroll_records','slip_verifications'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id,email,full_name,access_role)
  values (
    new.id,
    lower(coalesce(new.email,'')),
    coalesce(new.raw_user_meta_data->>'full_name',''),
    case when lower(coalesce(new.email,'')) = 'ellysumantri86@gmail.com' or exists (select 1 from public.admin_users a where lower(a.email) = lower(coalesce(new.email,''))) then 'admin' else 'member' end
  )
  on conflict (id) do update
    set email = excluded.email, full_name = excluded.full_name;
  if lower(coalesce(new.email,'')) = 'ellysumantri86@gmail.com' then
    insert into public.admin_users(email,full_name,role_label,added_by_email)
    values(lower(new.email),coalesce(new.raw_user_meta_data->>'full_name','Admin Utama'),'Admin Utama',lower(new.email))
    on conflict(email) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_gaji on auth.users;
create trigger on_auth_user_created_gaji
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Keep Supabase profile roles synchronized with the admin allow-list.
create or replace function public.sync_gaji_admin_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $
declare target_email text;
begin
  target_email := lower(coalesce(case when tg_op = 'DELETE' then old.email else new.email end, ''));
  if target_email <> '' then
    update public.profiles p
    set access_role = case
      when target_email = 'ellysumantri86@gmail.com'
        or exists (select 1 from public.admin_users a where lower(a.email) = target_email)
      then 'admin' else 'member' end,
      updated_at = now()
    where lower(p.email) = target_email;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$;

drop trigger if exists sync_gaji_admin_profile_after_change on public.admin_users;
create trigger sync_gaji_admin_profile_after_change
after insert or update or delete on public.admin_users
for each row execute function public.sync_gaji_admin_profile();

create or replace function public.is_gaji_admin()
returns boolean
language sql stable security definer
set search_path = public
as $
  select
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.access_role = 'admin'
    )
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt()->>'email',''))
    );
$;

create or replace function public.verify_gaji_slip(p_code text)
returns table (
  verification_code text, employee_name text, role text,
  employment_status text, period_month text, date_label text,
  total_pay bigint, status text, school_name text,
  foundation_treasurer_name text, foundation_treasurer_niy text,
  has_manual_signature boolean, treasurer_signature_url text
)
language sql stable security definer
set search_path = public
as $$
  select v.verification_code, v.employee_name, v.role,
    v.employment_status, v.period_month, v.date_label, v.total_pay,
    v.status, v.school_name, v.foundation_treasurer_name,
    v.foundation_treasurer_niy, v.has_manual_signature,
    v.treasurer_signature_url
  from public.slip_verifications v
  where upper(v.verification_code) = upper(trim(p_code))
  limit 1;
$$;

alter table public.profiles enable row level security;
alter table public.school_settings enable row level security;
alter table public.admin_users enable row level security;
alter table public.employees enable row level security;
alter table public.payroll_records enable row level security;
alter table public.slip_verifications enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists "profile self or admin read" on public.profiles;
create policy "profile self or admin read" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_gaji_admin());
drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles for update to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "authenticated read settings" on public.school_settings;
create policy "authenticated read settings" on public.school_settings for select to authenticated using (true);
drop policy if exists "admin manage settings" on public.school_settings;
create policy "admin manage settings" on public.school_settings for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin manage admin users" on public.admin_users;
create policy "admin manage admin users" on public.admin_users for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin manage employees" on public.employees;
create policy "admin manage employees" on public.employees for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());
drop policy if exists "employee read own employee row" on public.employees;
create policy "employee read own employee row" on public.employees for select to authenticated
using (lower(coalesce(email,'')) = lower(coalesce(auth.jwt()->>'email','')));

drop policy if exists "admin manage payroll" on public.payroll_records;
create policy "admin manage payroll" on public.payroll_records for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());
drop policy if exists "employee read own payroll" on public.payroll_records;
create policy "employee read own payroll" on public.payroll_records for select to authenticated
using (lower(coalesce(recipient_email,'')) = lower(coalesce(auth.jwt()->>'email','')));

drop policy if exists "admin manage slip verification" on public.slip_verifications;
create policy "admin manage slip verification" on public.slip_verifications for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin read activity logs" on public.activity_logs;
create policy "admin read activity logs" on public.activity_logs for select to authenticated
using (public.is_gaji_admin());
drop policy if exists "authenticated insert own activity log" on public.activity_logs;
create policy "authenticated insert own activity log" on public.activity_logs for insert to authenticated
with check (user_id = auth.uid());

grant execute on function public.verify_gaji_slip(text) to anon, authenticated;
grant execute on function public.is_gaji_admin() to authenticated;

insert into public.school_settings(id) values ('default') on conflict(id) do nothing;
),
  date_label text not null default '',
  status text not null default 'Draft' check (status in ('Draft','Lunas')),
  verification_code text unique,
  drive_link text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.slip_verifications (
  verification_code text primary key,
  slip_id uuid references public.payroll_records(id) on delete set null,
  employee_name text not null,
  role text not null,
  employment_status text not null,
  period_month text not null,
  date_label text not null default '',
  total_pay bigint not null default 0,
  status text not null,
  school_name text not null,
  foundation_treasurer_name text not null default '',
  foundation_treasurer_niy text not null default '',
  drive_link text not null default '',
  has_manual_signature boolean not null default false,
  treasurer_signature_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  email text not null default '',
  action text not null,
  description text not null default '',
  record_id text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','school_settings','admin_users','employees','payroll_records','slip_verifications'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id,email,full_name,access_role)
  values (
    new.id,
    lower(coalesce(new.email,'')),
    coalesce(new.raw_user_meta_data->>'full_name',''),
    case when lower(coalesce(new.email,'')) = 'ellysumantri86@gmail.com' then 'admin' else 'member' end
  )
  on conflict (id) do update
    set email = excluded.email, full_name = excluded.full_name;
  if lower(coalesce(new.email,'')) = 'ellysumantri86@gmail.com' then
    insert into public.admin_users(email,full_name,role_label,added_by_email)
    values(lower(new.email),coalesce(new.raw_user_meta_data->>'full_name','Admin Utama'),'Admin Utama',lower(new.email))
    on conflict(email) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_gaji on auth.users;
create trigger on_auth_user_created_gaji
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_gaji_admin()
returns boolean
language sql stable security definer
set search_path = public
as $
  select
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.access_role = 'admin'
    )
    or exists (
      select 1 from public.admin_users a
      where lower(a.email) = lower(coalesce(auth.jwt()->>'email',''))
    );
$;

create or replace function public.verify_gaji_slip(p_code text)
returns table (
  verification_code text, employee_name text, role text,
  employment_status text, period_month text, date_label text,
  total_pay bigint, status text, school_name text,
  foundation_treasurer_name text, foundation_treasurer_niy text,
  has_manual_signature boolean, treasurer_signature_url text
)
language sql stable security definer
set search_path = public
as $$
  select v.verification_code, v.employee_name, v.role,
    v.employment_status, v.period_month, v.date_label, v.total_pay,
    v.status, v.school_name, v.foundation_treasurer_name,
    v.foundation_treasurer_niy, v.has_manual_signature,
    v.treasurer_signature_url
  from public.slip_verifications v
  where upper(v.verification_code) = upper(trim(p_code))
  limit 1;
$$;

alter table public.profiles enable row level security;
alter table public.school_settings enable row level security;
alter table public.admin_users enable row level security;
alter table public.employees enable row level security;
alter table public.payroll_records enable row level security;
alter table public.slip_verifications enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists "profile self or admin read" on public.profiles;
create policy "profile self or admin read" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_gaji_admin());
drop policy if exists "admin update profiles" on public.profiles;
create policy "admin update profiles" on public.profiles for update to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "authenticated read settings" on public.school_settings;
create policy "authenticated read settings" on public.school_settings for select to authenticated using (true);
drop policy if exists "admin manage settings" on public.school_settings;
create policy "admin manage settings" on public.school_settings for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin manage admin users" on public.admin_users;
create policy "admin manage admin users" on public.admin_users for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin manage employees" on public.employees;
create policy "admin manage employees" on public.employees for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());
drop policy if exists "employee read own employee row" on public.employees;
create policy "employee read own employee row" on public.employees for select to authenticated
using (lower(coalesce(email,'')) = lower(coalesce(auth.jwt()->>'email','')));

drop policy if exists "admin manage payroll" on public.payroll_records;
create policy "admin manage payroll" on public.payroll_records for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());
drop policy if exists "employee read own payroll" on public.payroll_records;
create policy "employee read own payroll" on public.payroll_records for select to authenticated
using (lower(coalesce(recipient_email,'')) = lower(coalesce(auth.jwt()->>'email','')));

drop policy if exists "admin manage slip verification" on public.slip_verifications;
create policy "admin manage slip verification" on public.slip_verifications for all to authenticated
using (public.is_gaji_admin()) with check (public.is_gaji_admin());

drop policy if exists "admin read activity logs" on public.activity_logs;
create policy "admin read activity logs" on public.activity_logs for select to authenticated
using (public.is_gaji_admin());
drop policy if exists "authenticated insert own activity log" on public.activity_logs;
create policy "authenticated insert own activity log" on public.activity_logs for insert to authenticated
with check (user_id = auth.uid());

grant execute on function public.verify_gaji_slip(text) to anon, authenticated;
grant execute on function public.is_gaji_admin() to authenticated;

insert into public.school_settings(id) values ('default') on conflict(id) do nothing;
