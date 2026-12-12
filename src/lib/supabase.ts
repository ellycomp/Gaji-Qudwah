import { createClient } from '@supabase/supabase-js';

// Project Gaji-Qudwah. Publishable key memang dirancang untuk digunakan di browser;
// keamanan data tetap ditegakkan oleh Row Level Security (RLS) di PostgreSQL.
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://vuisnxtrrhbzptuzdodc.supabase.co';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  'sb_publishable_oHmNAMCfhYLLk3DgcyOg9Q_LnpppcSl';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
