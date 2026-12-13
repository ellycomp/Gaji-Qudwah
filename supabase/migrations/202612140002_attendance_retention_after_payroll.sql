-- Hapus riwayat absensi 25 hari setelah slip gaji berstatus Lunas.
-- Hanya attendance_records untuk pegawai dan bulan slip terkait yang dihapus.
-- Data payroll_records, slip_verifications, serta riwayat rapat tidak dihapus.

alter table public.payroll_records
  add column if not exists issued_at timestamptz;

-- Untuk slip Lunas yang sudah ada sebelum fitur ini, gunakan created_at sebagai
-- tanggal penerbitan perkiraan agar masa tunggu tidak dimulai ulang.
update public.payroll_records
set issued_at = created_at
where status = 'Lunas' and issued_at is null;

create or replace function public.set_payroll_issued_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'Lunas' then
      new.issued_at := now();
    else
      new.issued_at := null;
    end if;
  else
    if new.status = 'Lunas' and old.status is distinct from 'Lunas' then
      new.issued_at := now();
    elsif new.status <> 'Lunas' then
      new.issued_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists set_payroll_issued_at_before_write on public.payroll_records;
create trigger set_payroll_issued_at_before_write
before insert or update of status on public.payroll_records
for each row execute function public.set_payroll_issued_at();

create index if not exists payroll_records_issued_period_employee_idx
  on public.payroll_records (lower(recipient_email), period_month, issued_at desc)
  where status = 'Lunas' and recipient_email is not null;

create or replace function public.delete_expired_attendance_records()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted bigint := 0;
begin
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

  return v_deleted;
end;
$$;

revoke all on function public.delete_expired_attendance_records() from public, anon, authenticated;

-- Supabase menyediakan pg_cron untuk menjalankan pembersihan otomatis setiap hari.
create extension if not exists pg_cron with schema pg_catalog;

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
