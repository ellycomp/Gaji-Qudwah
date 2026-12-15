import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
    const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
    const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN")!;
    const folderId = Deno.env.get("GOOGLE_DRIVE_FOLDER_ID") || "1KdnFrXsjqGkqZawop4uzyCspb-t15rr_";

    if (![supabaseUrl, anonKey, serviceRoleKey, clientId, clientSecret, refreshToken, folderId].every(Boolean)) {
      return json({ error: "Konfigurasi Supabase atau Google Drive belum lengkap. Periksa Edge Function Secrets." }, 500);
    }

    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Sesi login tidak ditemukan." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const user = userData.user;
    if (userError || !user || (user.email ?? "").toLowerCase() !== "ellysumantri86@gmail.com") {
      return json({ error: "Hanya Admin Utama yang dapat mengunggah rekap ke Google Drive." }, 403);
    }

    const { archiveId } = await req.json();
    if (typeof archiveId !== "string" || !archiveId) return json({ error: "ID arsip tidak valid." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: archive, error: archiveError } = await admin
      .from("payroll_recap_archives")
      .select("id, owner_id, file_path, file_name")
      .eq("id", archiveId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (archiveError) {
      console.error("Gagal mencari arsip rekap:", archiveError);
      return json({
        error: "Database gagal mencari arsip rekap.",
        detail: archiveError.message,
        code: archiveError.code ?? null,
      }, 500);
    }
    if (!archive) {
      console.error("Arsip rekap tidak ditemukan untuk upload:", { archiveId, ownerId: user.id });
      return json({
        error: "Arsip rekap tidak ditemukan untuk ID tersebut atau bukan milik akun ini.",
        archiveId,
        ownerId: user.id,
      }, 404);
    }

    const { data: pdfBlob, error: downloadError } = await admin.storage
      .from("payroll-recaps")
      .download(archive.file_path);
    if (downloadError || !pdfBlob) return json({ error: "Gagal membaca PDF arsip: " + (downloadError?.message ?? "File tidak ditemukan") }, 500);

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const tokenJson = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenJson.access_token) {
      return json({ error: "Autentikasi Google Drive gagal: " + (tokenJson.error_description ?? tokenJson.error ?? tokenResponse.statusText) }, 502);
    }

    const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
    const boundary = "gajiku_recap_" + crypto.randomUUID();
    const metadata = {
      name: archive.file_name,
      mimeType: "application/pdf",
      parents: [folderId],
      description: "Arsip rekap gaji SIT Qudwah Sungai Rengit yang diunggah otomatis oleh GajiKu Sekolah.",
    };
    const encoder = new TextEncoder();
    const prefix = encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`
    );
    const suffix = encoder.encode(`\r\n--${boundary}--`);
    const multipart = new Uint8Array(prefix.length + pdfBytes.length + suffix.length);
    multipart.set(prefix, 0);
    multipart.set(pdfBytes, prefix.length);
    multipart.set(suffix, prefix.length + pdfBytes.length);

    const driveResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipart,
    });
    const driveFile = await driveResponse.json();
    if (!driveResponse.ok || !driveFile.id) {
      return json({ error: "Gagal mengunggah PDF ke Google Drive: " + (driveFile.error?.message ?? driveResponse.statusText) }, 502);
    }

    const permissionResponse = await fetch(
      `https://www.googleapis.com/drive/v3/files/${driveFile.id}/permissions?sendNotificationEmail=false`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenJson.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ type: "anyone", role: "reader" }),
      },
    );
    if (!permissionResponse.ok) {
      const permissionError = await permissionResponse.text();
      return json({ error: "PDF sudah terunggah, tetapi izin akses tautan gagal diatur: " + permissionError }, 502);
    }

    const driveLink = driveFile.webViewLink ?? `https://drive.google.com/file/d/${driveFile.id}/view`;
    const { error: updateError } = await admin
      .from("payroll_recap_archives")
      .update({ drive_link: driveLink })
      .eq("id", archive.id);
    if (updateError) return json({ error: "PDF terunggah ke Drive, tetapi tautan arsip gagal diperbarui: " + updateError.message, driveLink }, 500);

    return json({ success: true, driveLink, driveFileId: driveFile.id, fileName: driveFile.name });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Kesalahan internal saat mengunggah ke Google Drive." }, 500);
  }
});
