-- Extend payroll recap archives with public verification identity and optional Google Drive URL.
alter table public.payroll_recap_archives
  add column if not exists verification_code text,
  add column if not exists drive_link text,
  add column if not exists signatory_name text,
  add column if not exists signatory_niy text,
  add column if not exists signed_at text;

create unique index if not exists payroll_recap_archives_verification_code_uidx
  on public.payroll_recap_archives (verification_code)
  where verification_code is not null;

create or replace function public.verify_payroll_recap(p_code text)
returns table (
  verification_code text,
  period_month text,
  school_name text,
  employee_count integer,
  total_pay numeric,
  file_name text,
  drive_link text,
  signatory_name text,
  signatory_niy text,
  signed_at text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select a.verification_code, a.period_month,
         coalesce((select s.school_name from public.school_settings s where s.id = 'default' limit 1), 'SIT Qudwah Sungai Rengit'),
         a.employee_count, a.total_pay, a.file_name, a.drive_link,
         a.signatory_name, a.signatory_niy, a.signed_at, a.created_at
  from public.payroll_recap_archives a
  where a.verification_code = upper(trim(p_code))
  limit 1;
$$;

grant execute on function public.verify_payroll_recap(text) to anon, authenticated;

drop policy if exists "Primary admin updates payroll recap archives" on public.payroll_recap_archives;
create policy "Primary admin updates payroll recap archives"
on public.payroll_recap_archives for update to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email','')) = 'ellysumantri86@gmail.com');
