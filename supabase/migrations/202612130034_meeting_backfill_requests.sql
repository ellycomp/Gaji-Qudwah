-- Mekanisme Rapat Susulan SIT Qudwah
-- Pengajuan tersimpan terpisah; hanya setelah disetujui Admin dibuat sebagai sesi rapat selesai
-- sehingga billing payroll yang sudah ada tetap menghitung honor secara otomatis.

alter table public.meeting_sessions
  add column if not exists recording_type text not null default 'langsung'
    check (recording_type in ('langsung','susulan')),
  add column if not exists late_entry_reason text,
  add column if not exists verified_by_email text,
  add column if not exists verified_at timestamptz;

create table if not exists public.meeting_backfill_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  meeting_date date not null,
  duration_hours numeric(6,2) not null check (duration_hours > 0 and duration_hours <= 24),
  duration_minutes integer generated always as (round(duration_hours * 60)::integer) stored,
  participants jsonb not null check (jsonb_typeof(participants) = 'array' and jsonb_array_length(participants) > 0),
  reason text not null,
  created_by_email text not null default lower(coalesce(auth.jwt()->>'email','')),
  submitted_at timestamptz not null default now(),
  status text not null default 'Menunggu Verifikasi'
    check (status in ('Menunggu Verifikasi','Disetujui','Ditolak')),
  reviewed_by_email text,
  reviewed_at timestamptz,
  review_note text,
  created_meeting_id uuid references public.meeting_sessions(id) on delete set null
);

create index if not exists meeting_backfill_requests_status_date_idx
  on public.meeting_backfill_requests(status, meeting_date desc);

alter table public.meeting_backfill_requests enable row level security;

drop policy if exists "meeting backfill read operators" on public.meeting_backfill_requests;
create policy "meeting backfill read operators" on public.meeting_backfill_requests
for select to authenticated
using (
  public.is_gaji_admin()
  or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com'
);

drop policy if exists "meeting backfill submit operators" on public.meeting_backfill_requests;
create policy "meeting backfill submit operators" on public.meeting_backfill_requests
for insert to authenticated
with check (
  (public.is_gaji_admin() or lower(coalesce(auth.jwt()->>'email',''))='yudistiraelisabakti@gmail.com')
  and lower(created_by_email)=lower(coalesce(auth.jwt()->>'email',''))
  and status='Menunggu Verifikasi'
  and reviewed_by_email is null
  and reviewed_at is null
  and created_meeting_id is null
);

drop policy if exists "meeting backfill admin review" on public.meeting_backfill_requests;
create policy "meeting backfill admin review" on public.meeting_backfill_requests
for update to authenticated
using (public.is_gaji_admin() and status='Menunggu Verifikasi')
with check (
  public.is_gaji_admin()
  and status in ('Disetujui','Ditolak')
  and reviewed_by_email=lower(coalesce(auth.jwt()->>'email',''))
  and reviewed_at is not null
);

grant select, insert, update on public.meeting_backfill_requests to authenticated;

-- Sesi rapat susulan baru masuk ke meeting_sessions setelah Admin menyetujui.
create or replace function public.apply_approved_meeting_backfill()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meeting_id uuid;
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_participant jsonb;
begin
  if old.status <> 'Menunggu Verifikasi' or new.status <> 'Disetujui' then
    return new;
  end if;

  v_started_at := (new.meeting_date::timestamp + time '12:00') at time zone 'Asia/Jakarta';
  v_ended_at := v_started_at + make_interval(mins => new.duration_minutes);

  insert into public.meeting_sessions (
    title, started_at, ended_at, duration_minutes, status, created_by_email,
    recording_type, late_entry_reason, verified_by_email, verified_at
  ) values (
    new.title, v_started_at, v_ended_at, new.duration_minutes, 'Selesai',
    new.created_by_email, 'susulan', new.reason, new.reviewed_by_email, new.reviewed_at
  ) returning id into v_meeting_id;

  for v_participant in select value from jsonb_array_elements(new.participants)
  loop
    insert into public.meeting_participants(meeting_id, employee_email, employee_name)
    values (
      v_meeting_id,
      lower(trim(v_participant->>'employee_email')),
      trim(v_participant->>'employee_name')
    )
    on conflict (meeting_id, employee_email) do nothing;
  end loop;

  new.created_meeting_id := v_meeting_id;
  return new;
end;
$$;

drop trigger if exists trg_apply_approved_meeting_backfill on public.meeting_backfill_requests;
create trigger trg_apply_approved_meeting_backfill
before update of status on public.meeting_backfill_requests
for each row execute function public.apply_approved_meeting_backfill();
