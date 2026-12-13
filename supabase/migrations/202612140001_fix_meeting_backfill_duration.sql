-- Perbaikan verifikasi rapat susulan.
-- Kolom generated meeting_backfill_requests.duration_minutes belum tersedia
-- (bernilai NULL) di dalam BEFORE UPDATE trigger. Hitung langsung dari duration_hours.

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
  v_duration_minutes integer;
  v_participant jsonb;
begin
  if old.status <> 'Menunggu Verifikasi' or new.status <> 'Disetujui' then
    return new;
  end if;

  -- Jangan membaca NEW.duration_minutes karena merupakan generated column
  -- dan belum dihitung saat BEFORE trigger berjalan.
  v_duration_minutes := greatest(1, round(new.duration_hours * 60)::integer);

  -- Waktu mulai default 12.00 WIB; durasi dihitung akurat dalam menit.
  v_started_at := (new.meeting_date::timestamp + time '12:00') at time zone 'Asia/Jakarta';
  v_ended_at := v_started_at + make_interval(mins => v_duration_minutes);

  insert into public.meeting_sessions (
    title, started_at, ended_at, duration_minutes, status, created_by_email,
    recording_type, late_entry_reason, verified_by_email, verified_at
  ) values (
    new.title, v_started_at, v_ended_at, v_duration_minutes, 'Selesai',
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
