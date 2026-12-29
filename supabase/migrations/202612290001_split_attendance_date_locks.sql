-- Pisahkan penguncian absensi kehadiran/mengajar dari absensi rapat.
alter table public.attendance_date_locks
  add column if not exists lock_type text not null default 'attendance';

alter table public.attendance_date_locks
  drop constraint if exists attendance_date_locks_lock_type_check;
alter table public.attendance_date_locks
  add constraint attendance_date_locks_lock_type_check
  check (lock_type in ('attendance', 'meeting'));

-- Kunci kehadiran/mengajar hanya memengaruhi attendance_records.
create or replace function public.prevent_locked_attendance_dates()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.attendance_date_locks l
    where l.lock_type = 'attendance'
      and l.is_active = true
      and new.attendance_date between l.start_date and l.end_date
  ) then
    raise exception 'Tanggal absensi kehadiran/mengajar dikunci: %', new.attendance_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Kunci rapat langsung dan rapat susulan diperiksa di database agar tidak
-- dapat dilewati hanya dengan memanggil API secara langsung.
create or replace function public.prevent_locked_meeting_dates()
returns trigger
language plpgsql
as $$
declare
  v_meeting_date date;
begin
  v_meeting_date := (new.started_at at time zone 'Asia/Jakarta')::date;
  if exists (
    select 1 from public.attendance_date_locks l
    where l.lock_type = 'meeting'
      and l.is_active = true
      and v_meeting_date between l.start_date and l.end_date
  ) then
    raise exception 'Tanggal absensi rapat dikunci: %', v_meeting_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_locked_meeting_dates on public.meeting_sessions;
create trigger trg_prevent_locked_meeting_dates
before insert or update of started_at on public.meeting_sessions
for each row execute function public.prevent_locked_meeting_dates();

create or replace function public.prevent_locked_meeting_backfill_dates()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.attendance_date_locks l
    where l.lock_type = 'meeting'
      and l.is_active = true
      and new.meeting_date between l.start_date and l.end_date
  ) then
    raise exception 'Tanggal pengajuan absensi rapat dikunci: %', new.meeting_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_locked_meeting_backfill_dates on public.meeting_backfill_requests;
create trigger trg_prevent_locked_meeting_backfill_dates
before insert or update of meeting_date on public.meeting_backfill_requests
for each row execute function public.prevent_locked_meeting_backfill_dates();
