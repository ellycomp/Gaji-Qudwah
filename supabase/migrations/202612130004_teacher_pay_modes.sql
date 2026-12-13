-- Add configurable daily teacher pay and persist the selected calculation unit.
alter table public.school_settings
  add column if not exists rate_harian bigint not null default 0
  check (rate_harian >= 0);

alter table public.payroll_records
  add column if not exists teaching_mode text not null default 'jam_pelajaran'
  check (teaching_mode in ('jam_pelajaran', 'harian')),
  add column if not exists teaching_days numeric(10,2) not null default 0
  check (teaching_days >= 0);
