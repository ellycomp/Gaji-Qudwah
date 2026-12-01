/**
 * Gaji Qudwah API — Cloudflare Workers
 * This first iteration exposes health only. Business endpoints intentionally
 * remain disabled until authentication, authorization, and Google API secrets
 * are configured. Never expose Google credentials to the Flutter client.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*", // Restrict to the deployed web origin before production.
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        app: "Gaji Qudwah",
        environment: env.ENVIRONMENT || "development",
        message: "API hidup. Modul data belum diaktifkan."
      });
    }

    return json({
      ok: false,
      error: "ENDPOINT_NOT_READY",
      message: "Endpoint ini belum tersedia. Login dan pemeriksaan hak akses harus selesai sebelum data penggajian dibuka."
    }, 501);
  }
};
