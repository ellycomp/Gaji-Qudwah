const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-gaji-qudwah-worker": "active"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: JSON_HEADERS
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    // Temporary diagnostic: return a clear health response at both
    // / and /health so we can confirm which Worker version receives traffic.
    if (request.method === "GET") {
      return json({
        ok: true,
        service: "gaji-qudwah-api",
        status: "worker-active",
        path: url.pathname,
        message: "Cloudflare Worker aktif. Integrasi Firebase dan Google Sheets belum diaktifkan."
      });
    }

    return json({
      ok: false,
      error: "API belum dikonfigurasi."
    }, 503);
  }
};
