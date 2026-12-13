-- Absensi guru dan karyawan SIT Qudwah
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  employee_email text not null,
  employee_name text not null,
  attendance_date date not null,
  attendance_type text not null check (attendance_type in ('jam_pelajaran','harian')),
  class_group text,
  lesson_number integer,
  start_time text,
  end_time text,
  attendance_status text not null check (attendance_status in ('Hadir','Izin','Sakit','Alpa')),
  note text not null default '',
  verification_status text not null default 'Menunggu' check (verification_status in ('Menunggu','Disetujui','Ditolak')),
  verifier_email text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint attendance_weekdays_only check (extract(isodow from attendance_date) between 1 and 5),
  constraint attendance_lesson_fields check (
    (attendance_type='harian' and class_group is null and lesson_number is null and start_time is null and end_time is null)
    or
    (attendance_type='jam_pelajaran' and class_group in ('KB','SD Kelas 1','SD Kelas 2','SD Kelas 3','SD Kelas 4','SD Kelas 5','SD Kelas 6')
      and lesson_number between 1 and 10 and start_time is not null and end_time is not null)
  )
);
create index if not exists attendance_records_date_idx on public.attendance_records(attendance_date desc);
create index if not exists attendance_records_employee_idx on public.attendance_records(employee_email,attendance_date desc);
alter table public.attendance_records enable row level security;
drop policy if exists "attendance insert own or admin" on public.attendance_records;
create policy "attendance insert own or admin" on public.attendance_records
for insert to authenticated
with check (
  public.is_gaji_admin()
  or lower(employee_email)=lower(coalesce(auth.jwt()->>'email',''))
);
drop policy if exists "attendance read own or verifier" on public.attendance_records;
create policy "attendance read own or verifier" on public.attendance_records
for select to authenticated
using (
  lower(employee_email)=lower(coalesce(auth.jwt()->>'email',''))
  or public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
drop policy if exists "attendance verify admin or elisa" on public.attendance_records;
create policy "attendance verify admin or elisa" on public.attendance_records
for update to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
)
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);
