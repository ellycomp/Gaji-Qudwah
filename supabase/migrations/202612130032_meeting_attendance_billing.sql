-- Absensi rapat dan billing honor rapat SIT Qudwah.
create table if not exists public.meeting_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Rapat',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  status text not null default 'Berlangsung' check (status in ('Berlangsung','Selesai')),
  created_by_email text not null default lower(coalesce(auth.jwt()->>'email','')),
  created_at timestamptz not null default now(),
  constraint meeting_end_after_start check (ended_at is null or ended_at >= started_at)
);
create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meeting_sessions(id) on delete cascade,
  employee_email text not null,
  employee_name text not null,
  unique(meeting_id, employee_email)
);
create index if not exists meeting_sessions_started_at_idx on public.meeting_sessions(started_at desc);
create unique index if not exists meeting_sessions_single_active_idx on public.meeting_sessions(status) where status='Berlangsung';
update public.school_settings set rate_rapat=2500 where id='default';
create index if not exists meeting_participants_email_idx on public.meeting_participants(employee_email, meeting_id);
alter table public.meeting_sessions enable row level security;
alter table public.meeting_participants enable row level security;

-- Staf TU Elisa dan admin boleh melihat daftar pegawai untuk memilih peserta rapat.
drop policy if exists "employees read admin or meeting operator" on public.employees;
create policy "employees read admin or meeting operator" on public.employees
for select to authenticated using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);

drop policy if exists "meeting sessions operator access" on public.meeting_sessions;
create policy "meeting sessions operator access" on public.meeting_sessions
for all to authenticated
using (public.is_gaji_admin() or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com')
with check (public.is_gaji_admin() or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com');

drop policy if exists "meeting participants operator access" on public.meeting_participants;
create policy "meeting participants operator access" on public.meeting_participants
for all to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
)
with check (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);

grant select, insert, update, delete on public.meeting_sessions to authenticated;
grant select, insert, update, delete on public.meeting_participants to authenticated;
grant select on public.employees to authenticated;

-- Durasi dibulatkan ke menit berikutnya; biaya dihitung proporsional per menit.
create or replace function public.finish_meeting_session()
returns trigger
language plpgsql
as $$
begin
  if new.ended_at is not null then
    new.status := 'Selesai';
    new.duration_minutes := greatest(0, ceil(extract(epoch from (new.ended_at - new.started_at)) / 60.0)::integer);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_finish_meeting_session on public.meeting_sessions;
create trigger trg_finish_meeting_session
before update of ended_at on public.meeting_sessions
for each row execute function public.finish_meeting_session();
