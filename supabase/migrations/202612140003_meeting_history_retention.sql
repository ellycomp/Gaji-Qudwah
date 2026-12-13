-- Extend 25-day retention to completed meeting history.
-- A meeting is removed only after every participant has a Lunas slip
-- for the month in which the meeting occurred, and 25 days have elapsed
-- since the latest such slip issuance for each participant.
-- Pending/live meetings and requests are retained.

create or replace function public.delete_expired_attendance_records()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted bigint := 0;
  v_count bigint := 0;
begin
  -- Attendance records: delete by employee and payroll period.
  with expired_periods as (
    select
      lower(p.recipient_email) as recipient_email,
      p.period_month,
      max(p.issued_at) as latest_issued_at
    from public.payroll_records p
    where p.status = 'Lunas'
      and p.recipient_email is not null
      and p.issued_at is not null
    group by lower(p.recipient_email), p.period_month
    having max(p.issued_at) <= now() - interval '25 days'
  ),
  deleted as (
    delete from public.attendance_records a
    using expired_periods e
    where lower(a.employee_email) = e.recipient_email
      and to_char(a.attendance_date, 'YYYY-MM') = e.period_month
    returning a.id
  )
  select count(*) into v_deleted from deleted;

  -- Completed meeting sessions are shared by their participants.
  -- Retain a session if even one participant has not yet reached the
  -- 25-day retention threshold for that meeting's month.
  with eligible_sessions as (
    select ms.id
    from public.meeting_sessions ms
    where ms.status = 'Selesai'
      and exists (
        select 1 from public.meeting_participants mp
        where mp.meeting_id = ms.id
      )
      and not exists (
        select 1
        from public.meeting_participants mp
        where mp.meeting_id = ms.id
          and not exists (
            select 1
            from public.payroll_records p
            where lower(p.recipient_email) = lower(mp.employee_email)
              and p.status = 'Lunas'
              and p.period_month = to_char(ms.started_at at time zone 'Asia/Jakarta', 'YYYY-MM')
              and p.issued_at is not null
            group by lower(p.recipient_email), p.period_month
            having max(p.issued_at) <= now() - interval '25 days'
          )
      )
  ),
  deleted as (
    delete from public.meeting_sessions ms
    using eligible_sessions e
    where ms.id = e.id
    returning ms.id
  )
  select count(*) into v_count from deleted;

  v_deleted := v_deleted + v_count;

  -- Remove approved backfill request history only when every listed
  -- participant's slip for the meeting month has passed the same threshold.
  with eligible_requests as (
    select br.id
    from public.meeting_backfill_requests br
    where br.status = 'Disetujui'
      and jsonb_array_length(br.participants) > 0
      and not exists (
        select 1
        from jsonb_array_elements(br.participants) participant
        where not exists (
          select 1
          from public.payroll_records p
          where lower(p.recipient_email) = lower(trim(participant.value->>'employee_email'))
            and p.status = 'Lunas'
            and p.period_month = to_char(br.meeting_date, 'YYYY-MM')
            and p.issued_at is not null
          group by lower(p.recipient_email), p.period_month
          having max(p.issued_at) <= now() - interval '25 days'
        )
      )
  ),
  deleted as (
    delete from public.meeting_backfill_requests br
    using eligible_requests e
    where br.id = e.id
    returning br.id
  )
  select count(*) into v_count from deleted;

  return v_deleted + v_count;
end;
$$;

revoke all on function public.delete_expired_attendance_records() from public, anon, authenticated;

-- Replace the existing daily job; no second overlapping cleanup job is created.
do $$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'cleanup-attendance-after-slip'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
end;
$$;

select cron.schedule(
  'cleanup-attendance-after-slip',
  '15 2 * * *',
  $$select public.delete_expired_attendance_records();$$
);
