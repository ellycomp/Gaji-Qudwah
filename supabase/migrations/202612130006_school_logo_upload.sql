alter table public.school_settings
  add column if not exists logo_data_url text not null default '';
