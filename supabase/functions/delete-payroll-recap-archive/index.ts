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
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (![url, anon, service].every(Boolean)) {
      return json({ error: "Secret Supabase belum lengkap." }, 500);
    }
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Sesi login tidak ditemukan." }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const user = authData.user;
    if (authError || !user || (user.email ?? "").toLowerCase() !== "ellysumantri86@gmail.com") {
      return json({ error: "Hanya Admin Utama yang dapat menghapus arsip rekap." }, 403);
    }
    const { archiveId } = await req.json();
    if (typeof archiveId !== "string" || !archiveId) return json({ error: "ID arsip tidak valid." }, 400);
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: archive, error: archiveError } = await admin.from("payroll_recap_archives")
      .select("id, owner_id, drive_link").eq("id", archiveId).eq("owner_id", user.id).maybeSingle();
    if (archiveError || !archive) return json({ error: "Arsip tidak ditemukan." }, 404);
    if (archive.drive_link) {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
      const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN")!;
      if (![clientId, clientSecret, refreshToken].every(Boolean)) {
        return json({ error: "Secret Google OAuth belum lengkap untuk menghapus salinan Drive." }, 500);
      }
      const match = archive.drive_link.match(/[-\w]{20,}/);
      if (match?.[0]) {
        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
        });
        const token = await tokenRes.json();
        if (!tokenRes.ok || !token.access_token) return json({ error: "Gagal autentikasi Google Drive untuk menghapus PDF." }, 502);
        const driveRes = await fetch(`https://www.googleapis.com/drive/v3/files/${match[0]}`, {
          method: "DELETE", headers: { Authorization: `Bearer ${token.access_token}` },
        });
        if (!driveRes.ok && driveRes.status !== 404) {
          const detail = await driveRes.text();
          return json({ error: "Gagal menghapus salinan PDF di Google Drive: " + detail }, 502);
        }
      }
    }
    const { error: rowDeleteError } = await admin.from("payroll_recap_archives").delete().eq("id", archive.id);
    if (rowDeleteError) return json({ error: "Gagal menghapus data arsip: " + rowDeleteError.message }, 500);
    return json({ success: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Gagal menghapus arsip." }, 500);
  }
});
