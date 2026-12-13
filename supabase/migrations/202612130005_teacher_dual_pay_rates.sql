alter table public.payroll_records
  add column if not exists teaching_daily_rate bigint not null default 0
  check (teaching_daily_rate >= 0);
