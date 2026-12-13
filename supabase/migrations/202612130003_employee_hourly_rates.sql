alter table public.employees
  add column if not exists hourly_rate bigint not null default 0
  check (hourly_rate >= 0);

alter table public.payroll_records
  add column if not exists work_hours numeric(10,2) not null default 0
  check (work_hours >= 0),
  add column if not exists work_rate bigint not null default 0
  check (work_rate >= 0);
