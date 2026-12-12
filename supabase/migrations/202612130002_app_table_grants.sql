-- Grant SQL privileges required by the Gaji-Qudwah frontend.
-- Row Level Security remains enabled and continues to decide which rows users may access.
grant select, insert, update, delete on table public.school_settings to authenticated;
grant select, insert, update, delete on table public.admin_users to authenticated;
grant select, insert, update, delete on table public.employees to authenticated;
grant select, insert, update, delete on table public.payroll_records to authenticated;
grant select, insert, update, delete on table public.slip_verifications to authenticated;
grant select, insert on table public.activity_logs to authenticated;
grant usage, select on sequence public.activity_logs_id_seq to authenticated;
