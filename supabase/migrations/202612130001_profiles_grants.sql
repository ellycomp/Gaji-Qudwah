-- Fix table privileges for authenticated profile lookup during Google sign-in.
-- Row Level Security policies still restrict which profile rows can be read/updated.
grant select on table public.profiles to authenticated;
grant update on table public.profiles to authenticated;
