-- Include the current admin-configured school logo in public slip verification.
drop function if exists public.verify_gaji_slip(text);

create function public.verify_gaji_slip(p_code text)
returns table(
  verification_code text,
  slip_id uuid,
  employee_name text,
  role text,
  employment_status text,
  period_month text,
  date_label text,
  total_pay bigint,
  status text,
  school_name text,
  foundation_treasurer_name text,
  foundation_treasurer_niy text,
  drive_link text,
  has_manual_signature boolean,
  treasurer_signature_url text,
  logo_data_url text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    v.verification_code,
    v.slip_id,
    v.employee_name,
    v.role,
    v.employment_status,
    v.period_month,
    v.date_label,
    v.total_pay,
    v.status,
    v.school_name,
    v.foundation_treasurer_name,
    v.foundation_treasurer_niy,
    v.drive_link,
    v.has_manual_signature,
    v.treasurer_signature_url,
    coalesce(s.logo_data_url, '')
  from public.slip_verifications v
  left join public.school_settings s on s.id = 'default'
  where upper(v.verification_code) = upper(trim(p_code))
  limit 1;
$$;

grant execute on function public.verify_gaji_slip(text) to anon, authenticated;
