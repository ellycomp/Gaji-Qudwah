const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { google } = require("googleapis");

initializeApp();

const cors = {
  "Access-Control-Allow-Origin": process.env.APP_ORIGIN || "https://ellycomp.github.io",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Vary": "Origin"
};

const ROLE = Object.freeze({
  DIREKTUR: "DIREKTUR",
  BENDAHARA: "BENDAHARA",
  KARYAWAN: "KARYAWAN"
});
const FULL_ACCESS_ROLES = new Set([ROLE.DIREKTUR, ROLE.BENDAHARA]);

function send(res, status, payload) {
  return res.status(status).set(cors).json(payload);
}

async function requireUser(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) throw new Error("AUTH_REQUIRED");
  return getAuth().verifyIdToken(match[1]);
}

async function googleClients() {
  const spreadsheetId = process.env.GAJI_SHEET_ID;
  const rootFolderId = process.env.GAJI_DRIVE_FOLDER_ID;
  if (!spreadsheetId || !rootFolderId) throw new Error("GOOGLE_RESOURCES_NOT_CONFIGURED");
  const auth = new google.auth.GoogleAuth({
    scopes: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/drive"
    ]
  });
  const client = await auth.getClient();
  return {
    sheets: google.sheets({ version: "v4", auth: client }),
    drive: google.drive({ version: "v3", auth: client }),
    spreadsheetId,
    rootFolderId
  };
}

// Role and employee mapping are read from the protected USERS sheet.
// Expected columns: uid | email | nama | role | employee_id | aktif
async function resolveAccess(user, clients) {
  const result = await clients.sheets.spreadsheets.values.get({
    spreadsheetId: clients.spreadsheetId,
    range: "USERS!A2:F"
  });
  const rows = result.data.values || [];
  const row = rows.find((item) => item[0] === user.uid);
  if (!row || String(row[5] || "").toUpperCase() !== "YA") {
    throw new Error("USER_NOT_ACTIVE");
  }
  const role = String(row[3] || "").trim().toUpperCase();
  if (!Object.values(ROLE).includes(role)) throw new Error("INVALID_ROLE");
  return {
    uid: user.uid,
    email: user.email || row[1] || "",
    name: row[2] || "",
    role,
    employeeId: row[4] || null,
    fullAccess: FULL_ACCESS_ROLES.has(role)
  };
}

function requireFullAccess(access) {
  if (!FULL_ACCESS_ROLES.has(access.role)) throw new Error("FORBIDDEN");
}

function requireOwnEmployee(access, requestedEmployeeId) {
  if (FULL_ACCESS_ROLES.has(access.role)) return;
  if (access.role !== ROLE.KARYAWAN || !access.employeeId ||
      access.employeeId !== requestedEmployeeId) {
    throw new Error("FORBIDDEN");
  }
}

exports.api = onRequest({ region: "asia-southeast2", cors: false }, async (req, res) => {
  res.set(cors);
  if (req.method === "OPTIONS") return res.status(204).send("");
  if (req.path === "/health" && req.method === "GET") {
    return send(res, 200, { ok: true, app: "Gaji Qudwah", backend: "Firebase Functions" });
  }

  let user;
  try {
    user = await requireUser(req);
  } catch (_) {
    return send(res, 401, { ok: false, error: "AUTH_REQUIRED", message: "Silakan login terlebih dahulu." });
  }

  try {
    const clients = await googleClients();
    const access = await resolveAccess(user, clients);

    if (req.path === "/me" && req.method === "GET") {
      return send(res, 200, {
        ok: true,
        user: {
          uid: access.uid,
          email: access.email,
          name: access.name,
          role: access.role,
          employeeId: access.employeeId
        }
      });
    }

    // The authorization policy is established, but payroll endpoints are
    // intentionally not exposed until the sheet schema and file ownership
    // checks are implemented and tested.
    if (req.path.startsWith("/admin/")) requireFullAccess(access);
    if (req.path.startsWith("/me/payroll") || req.path.startsWith("/me/slips")) {
      if (access.role !== ROLE.KARYAWAN && !access.fullAccess) throw new Error("FORBIDDEN");
      if (access.role === ROLE.KARYAWAN) requireOwnEmployee(access, access.employeeId);
    }

    return send(res, 501, {
      ok: false,
      error: "MODULE_NOT_READY",
      message: "Hak akses sudah ditetapkan; modul data penggajian belum diaktifkan."
    });
  } catch (err) {
    if (err.message === "GOOGLE_RESOURCES_NOT_CONFIGURED") {
      return send(res, 503, { ok: false, error: err.message, message: "ID Google Sheets dan folder Drive belum dikonfigurasi." });
    }
    if (err.message === "USER_NOT_ACTIVE") return send(res, 403, { ok: false, error: err.message, message: "Akun belum aktif atau belum terdaftar." });
    if (err.message === "INVALID_ROLE") return send(res, 403, { ok: false, error: err.message, message: "Peran akun belum valid." });
    if (err.message === "FORBIDDEN") return send(res, 403, { ok: false, error: err.message, message: "Anda tidak memiliki izin untuk mengakses data ini." });
    console.error("API request failed", err);
    return send(res, 500, { ok: false, error: "BACKEND_ERROR" });
  }
});
