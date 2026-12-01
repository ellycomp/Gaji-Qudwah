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

  // Access to payroll data remains disabled until role checks and sheet schema
  // are implemented. Never trust a role sent by the client.
  try {
    const clients = await googleClients();
    return send(res, 501, {
      ok: false,
      error: "MODULE_NOT_READY",
      message: "Koneksi Google berhasil disiapkan, tetapi modul data belum diaktifkan.",
      uid: user.uid,
      configured: Boolean(clients.spreadsheetId && clients.rootFolderId)
    });
  } catch (err) {
    if (err.message === "GOOGLE_RESOURCES_NOT_CONFIGURED") {
      return send(res, 503, { ok: false, error: err.message, message: "ID Google Sheets dan folder Drive belum dikonfigurasi." });
    }
    console.error("Google API initialization failed", err);
    return send(res, 500, { ok: false, error: "BACKEND_ERROR" });
  }
});
