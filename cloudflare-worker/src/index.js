const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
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

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "gaji-qudwah-api",
        status: "scaffold",
        message: "Worker aktif. Integrasi Firebase dan Google Sheets belum diaktifkan."
      });
    }

    // Fail closed until Firebase token verification, role checks,
    // and Google Sheets access are implemented and configured.
    return json({
      ok: false,
      error: "API belum dikonfigurasi."
    }, 503);
  }
};
