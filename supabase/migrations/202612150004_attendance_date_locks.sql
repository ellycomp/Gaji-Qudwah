-- Pengaturan tanggal yang dikunci beserta keterangannya.
create table if not exists public.attendance_date_locks (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  description text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  constraint attendance_date_locks_valid_range check (end_date >= start_date),
  constraint attendance_date_locks_description_not_empty check (length(trim(description)) > 0)
);

alter table public.attendance_date_locks enable row level security;

grant select, insert, update, delete on public.attendance_date_locks to authenticated;

drop policy if exists "Authenticated users can view attendance date locks" on public.attendance_date_locks;
create policy "Authenticated users can view attendance date locks"
on public.attendance_date_locks for select to authenticated using (true);

drop policy if exists "Primary admin manages attendance date locks" on public.attendance_date_locks;
create policy "Primary admin manages attendance date locks"
on public.attendance_date_locks for all to authenticated
using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com')
with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ellysumantri86@gmail.com');

-- Migrasikan libur semester yang sudah diminta menjadi aturan awal.
insert into public.attendance_date_locks (start_date, end_date, description, is_active)
select date '2026-12-17', date '2027-01-05', 'Libur semester', true
where not exists (
  select 1 from public.attendance_date_locks
  where start_date = date '2026-12-17' and end_date = date '2027-01-05'
);

create or replace function public.prevent_locked_attendance_dates()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.attendance_date_locks l
    where l.is_active = true
      and new.attendance_date between l.start_date and l.end_date
  ) then
    raise exception 'Tanggal absensi dikunci: %', new.attendance_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_semester_break_attendance on public.attendance_records;
drop trigger if exists trg_prevent_locked_attendance_dates on public.attendance_records;
create trigger trg_prevent_locked_attendance_dates
before insert or update of attendance_date on public.attendance_records
for each row execute function public.prevent_locked_attendance_dates();
