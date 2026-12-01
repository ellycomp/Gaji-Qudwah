// Gaji Qudwah Worker - Google Sheets connection check
// Release marker: trigger Cloudflare Git integration after reconnecting GitHub.
const SPREADSHEET_ID = "18cVDoHUIjgOLwJmr8oNydhx0eF7jveXariyuvYF60RU";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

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

function base64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function pemToArrayBuffer(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function createGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: SHEETS_SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );
  const assertion = unsigned + "." + base64url(new Uint8Array(signature));
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) {
    throw new Error("Google OAuth token exchange gagal: " + (result.error_description || result.error || response.status));
  }
  return result.access_token;
}

async function checkSpreadsheet(env) {
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    throw new Error("Secret GOOGLE_SERVICE_ACCOUNT_JSON belum tersedia pada Worker.");
  }
  let serviceAccount;
  try {
    serviceAccount = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  } catch {
    throw new Error("Isi GOOGLE_SERVICE_ACCOUNT_JSON bukan JSON yang valid.");
  }
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("JSON Service Account tidak memiliki client_email atau private_key.");
  }

  const accessToken = await createGoogleAccessToken(serviceAccount);
  const response = await fetch(
    "https://sheets.googleapis.com/v4/spreadsheets/" +
      encodeURIComponent(SPREADSHEET_ID) +
      "?fields=spreadsheetId,properties.title,sheets.properties.title",
    { headers: { authorization: "Bearer " + accessToken } }
  );
  const result = await response.json();
  if (!response.ok) {
    const reason = result.error?.message || ("HTTP " + response.status);
    throw new Error("Google Sheets menolak akses: " + reason);
  }
  return {
    ok: true,
    connected: true,
    spreadsheetId: result.spreadsheetId,
    spreadsheetTitle: result.properties?.title || "Tanpa judul",
    tabs: (result.sheets || []).map((sheet) => sheet.properties?.title).filter(Boolean),
    serviceAccount: serviceAccount.client_email,
    access: "read-only test"
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "authorization, content-type, x-internal-test-key",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({
        ok: true,
        service: "gaji-qudwah-api",
        status: "worker-active",
        path: url.pathname,
        message: "Worker aktif. Pemeriksaan koneksi Google Sheets tersedia di /sheets/check."
      });
    }

    if (request.method === "GET" && url.pathname === "/sheets/check") {
      if (!env.INTERNAL_API_KEY || request.headers.get("x-internal-test-key") !== env.INTERNAL_API_KEY) {
        return json({ ok: false, error: "Unauthorized" }, 401);
      }
      try {
        return json(await checkSpreadsheet(env));
      } catch (error) {
        return json({
          ok: false,
          connected: false,
          error: error instanceof Error ? error.message : "Pemeriksaan Google Sheets gagal."
        }, 502);
      }
    }

    return json({ ok: false, error: "Not found" }, 404);
  }
};
