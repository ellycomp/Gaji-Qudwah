import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let stage = "initialization";
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Konfigurasi Supabase belum lengkap.", stage }, 500);
    stage = "verify_session";
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Sesi login tidak ditemukan.", stage }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const actor = authData.user;
    if (authError || !actor) return json({ error: "Sesi login tidak valid.", stage }, 401);
    stage = "verify_admin_role";
    const { data: profile, error: profileError } = await userClient.from("profiles").select("access_role").eq("id", actor.id).maybeSingle();
    if (profileError || profile?.access_role !== "admin") return json({ error: "Akses Admin Utama tidak terverifikasi.", stage }, 403);
    const isDirector = (actor.email ?? "").toLowerCase() === "ellysumantri86@gmail.com" || actor.app_metadata?.is_director === true;
    if (!isDirector) return json({ error: "Hanya Direktur yang boleh mengubah akun ini.", stage }, 403);
    stage = "validate_input";
    const body = await req.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return json({ error: "Alamat email tidak valid.", stage }, 400);
    if (password && (password.length < 8 || password.length > 72)) return json({ error: "Password harus 8 sampai 72 karakter.", stage }, 400);
    stage = "update_director_auth";
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const metadata = { ...(actor.app_metadata ?? {}), is_director: true };
    const updates: Record<string, unknown> = { email, email_confirm: true, app_metadata: metadata };
    if (password) updates.password = password;
    const { error: updateError } = await admin.auth.admin.updateUserById(actor.id, updates);
    if (updateError) return json({ error: "Gagal memperbarui akun Direktur: " + updateError.message, stage }, 400);
    stage = "sync_admin_directory";
    const oldEmail = (actor.email ?? "").toLowerCase();
    if (oldEmail !== email) {
      const { error: directoryError } = await admin.from("admin_users").update({ email }).ilike("email", oldEmail);
      if (directoryError) console.error("[manage-director-account] admin_users sync failed", directoryError);
    }
    return json({ success: true, email, requiresReLogin: oldEmail !== email });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[manage-director-account]", { stage, message });
    return json({ error: message || "Kesalahan internal.", stage }, 500);
  }
});
