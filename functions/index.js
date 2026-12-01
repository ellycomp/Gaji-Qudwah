const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { google } = require("googleapis");
const { randomUUID } = require("node:crypto");

initializeApp();

const ALLOWED_ORIGINS = new Set([
  "https://ellycomp.github.io",
  ...(process.env.APP_ORIGIN ? process.env.APP_ORIGIN.split(",").map((v) => v.trim()) : [])
]);
const ROLE = Object.freeze({ DIREKTUR: "DIREKTUR", BENDAHARA: "BENDAHARA", KARYAWAN: "KARYAWAN" });
const FULL_ACCESS_ROLES = new Set([ROLE.DIREKTUR, ROLE.BENDAHARA]);

function send(res, status, payload) {
  return res.status(status).json(payload);
}
function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) res.set("Access-Control-Allow-Origin", origin);
  res.set("Vary", "Origin");
  res.set("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type,Authorization");
}
async function requireUser(req) {
  const match = (req.headers.authorization || "").match(/^Bearer (.+)$/i);
  if (!match) throw new Error("AUTH_REQUIRED");
  return getAuth().verifyIdToken(match[1]);
}
async function googleClients() {
  const spreadsheetId = process.env.GAJI_SHEET_ID;
  if (!spreadsheetId) throw new Error("GOOGLE_SHEET_NOT_CONFIGURED");
  const auth = new google.auth.GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/spreadsheets"]
  });
  const client = await auth.getClient();
  return { sheets: google.sheets({ version: "v4", auth: client }), spreadsheetId };
}
async function resolveAccess(user, clients) {
  const result = await clients.sheets.spreadsheets.values.get({
    spreadsheetId: clients.spreadsheetId, range: "USERS!A2:F"
  });
  const row = (result.data.values || []).find((item) => item[0] === user.uid);
  if (!row || String(row[5] || "").toUpperCase() !== "YA") throw new Error("USER_NOT_ACTIVE");
  const role = String(row[3] || "").trim().toUpperCase();
  if (!Object.values(ROLE).includes(role)) throw new Error("INVALID_ROLE");
  return { uid:user.uid, email:user.email || row[1] || "", name:row[2] || "", role, employeeId:row[4] || null };
}
function requireFullAccess(access) {
  if (!FULL_ACCESS_ROLES.has(access.role)) throw new Error("FORBIDDEN");
}
async function readRows(clients, range) {
  const result = await clients.sheets.spreadsheets.values.get({
    spreadsheetId: clients.spreadsheetId, range
  });
  return result.data.values || [];
}
async function appendRow(clients, range, values) {
  return clients.sheets.spreadsheets.values.append({
    spreadsheetId: clients.spreadsheetId,
    range,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [values] }
  });
}
function clean(value) { return String(value ?? "").trim(); }
function apiError(res, err) {
  if (err.message === "AUTH_REQUIRED") return send(res,401,{ok:false,error:err.message,message:"Silakan login terlebih dahulu."});
  if (err.message === "USER_NOT_ACTIVE") return send(res,403,{ok:false,error:err.message,message:"Akun belum aktif atau belum terdaftar."});
  if (err.message === "INVALID_ROLE") return send(res,403,{ok:false,error:err.message,message:"Peran akun belum valid."});
  if (err.message === "FORBIDDEN") return send(res,403,{ok:false,error:err.message,message:"Anda tidak memiliki izin untuk tindakan ini."});
  if (err.message === "DIRECTOR_ONLY") return send(res,403,{ok:false,error:err.message,message:"Hanya Direktur yang dapat menyetujui pendaftaran."});
  if (err.message === "GOOGLE_SHEET_NOT_CONFIGURED") return send(res,503,{ok:false,error:err.message,message:"ID Google Sheets belum dikonfigurasi."});
  if (err.code === 400 || err.code === 404) return send(res,503,{ok:false,error:"SHEET_TAB_NOT_READY",message:"Tab atau rentang Google Sheets belum tersedia. Periksa nama tab dan baris judul."});
  console.error("Gaji Qudwah API error",err);
  return send(res,500,{ok:false,error:"BACKEND_ERROR",message:"Terjadi kesalahan pada server."});
}

exports.api = onRequest({ region:"asia-southeast2", cors:false, serviceAccount:"gaji-qudwah-server@aplikasi-gaji-556f3.iam.gserviceaccount.com" }, async (req,res) => {
  setCors(req,res);
  if (req.method === "OPTIONS") return res.status(204).send("");
  if (req.path === "/health" && req.method === "GET") {
    return send(res,200,{ok:true,app:"Gaji Qudwah",backend:"Firebase Functions"});
  }
  let user;
  try { user = await requireUser(req); }
  catch (err) { return apiError(res,err); }

  try {
    const clients = await googleClients();

    // Pendaftaran mandiri: akun baru hanya masuk antrean, belum memperoleh hak akses.
    if (req.path === "/register" && req.method === "POST") {
      const body = req.body || {};
      const name = clean(body.name);
      const requestedRole = clean(body.requestedRole).toUpperCase();
      if (!name || ![ROLE.BENDAHARA, ROLE.KARYAWAN].includes(requestedRole)) {
        return send(res,400,{ok:false,error:"VALIDATION_ERROR",message:"Nama dan pilihan Bendahara/Pegawai wajib diisi."});
      }
      const existing = await readRows(clients,"PENDAFTARAN!A2:G");
      if (existing.some(r => r[0] === user.uid && String(r[5]||"").toUpperCase() !== "DITOLAK")) {
        return send(res,409,{ok:false,error:"REGISTRATION_EXISTS",message:"Pendaftaran akun ini sudah tercatat."});
      }
      await appendRow(clients,"PENDAFTARAN!A:G",[
        user.uid,user.email||"",name,requestedRole,new Date().toISOString(),"MENUNGGU",""
      ]);
      return send(res,201,{ok:true,status:"MENUNGGU",message:"Pendaftaran diterima dan menunggu persetujuan Direktur."});
    }

    if (req.path === "/registration-status" && req.method === "GET") {
      const users = await readRows(clients,"USERS!A2:F");
      const active = users.find(r => r[0] === user.uid && String(r[5]||"").toUpperCase()==="YA");
      if (active) return send(res,200,{ok:true,status:"DISETUJUI"});
      const pending = await readRows(clients,"PENDAFTARAN!A2:G");
      const row = [...pending].reverse().find(r => r[0] === user.uid);
      return send(res,200,{ok:true,status:row ? String(row[5]||"MENUNGGU").toUpperCase() : "BELUM_MENDAFTAR"});
    }

    const access = await resolveAccess(user,clients);

    if (req.path === "/admin/registrations" && req.method === "GET") {
      if (access.role !== ROLE.DIREKTUR) throw new Error("DIRECTOR_ONLY");
      const rows = await readRows(clients,"PENDAFTARAN!A1:G");
      return send(res,200,{ok:true,registrations:rows.slice(1).filter(r=>r[0]&&String(r[5]||"").toUpperCase()==="MENUNGGU").map(r=>({
        uid:r[0],email:r[1]||"",name:r[2]||"",requestedRole:r[3]||"",date:r[4]||"",status:r[5]||"",note:r[6]||""
      }))});
    }

    if (req.path === "/admin/registrations" && req.method === "PATCH") {
      if (access.role !== ROLE.DIREKTUR) throw new Error("DIRECTOR_ONLY");
      const body=req.body||{}, uid=clean(body.uid), decision=clean(body.decision).toUpperCase();
      if (!uid || !["DISETUJUI","DITOLAK"].includes(decision)) {
        return send(res,400,{ok:false,error:"VALIDATION_ERROR",message:"UID dan keputusan DISETUJUI/DITOLAK wajib diisi."});
      }
      const rows=await readRows(clients,"PENDAFTARAN!A2:G");
      const index=rows.findIndex(r=>r[0]===uid && String(r[5]||"").toUpperCase()==="MENUNGGU");
      if(index<0) return send(res,404,{ok:false,error:"REGISTRATION_NOT_FOUND",message:"Pendaftaran menunggu tidak ditemukan."});
      const row=rows[index], note=clean(body.note);
      if(decision==="DISETUJUI"){
        const users=await readRows(clients,"USERS!A2:F");
        if(!users.some(r=>r[0]===uid)){
          const employeeId=row[3]==="KARYAWAN" ? "PGW-"+randomUUID().replace(/-/g,"").slice(0,12).toUpperCase() : "";
          await appendRow(clients,"USERS!A:F",[uid,row[1]||"",row[2]||"",row[3]||"",employeeId,"YA"]);
          if(employeeId) await appendRow(clients,"PEGAWAI!A:H",[employeeId,row[2]||"","",row[1]||"","","AKTIF","",""]);
        }
      }
      await clients.sheets.spreadsheets.values.update({
        spreadsheetId:clients.spreadsheetId,range:`PENDAFTARAN!F${index+2}:G${index+2}`,
        valueInputOption:"USER_ENTERED",requestBody:{values:[[decision,note]]}
      });
      return send(res,200,{ok:true,status:decision});
    }

    if (req.path === "/me" && req.method === "GET") {
      return send(res,200,{ok:true,user:{uid:access.uid,email:access.email,name:access.name,role:access.role,employeeId:access.employeeId}});
    }

    if (req.path === "/admin/employees" && req.method === "GET") {
      requireFullAccess(access);
      const rows = await readRows(clients,"PEGAWAI!A1:H");
      return send(res,200,{ok:true,employees:rows.slice(1).filter(r=>r[0]).map(r=>({
        id:r[0],name:r[1]||"",position:r[2]||"",email:r[3]||"",phone:r[4]||"",status:r[5]||"AKTIF",startDate:r[6]||"",notes:r[7]||""
      }))});
    }
    if (req.path === "/admin/employees" && req.method === "POST") {
      requireFullAccess(access);
      const body=req.body||{};
      const name=clean(body.name), position=clean(body.position);
      if (!name || !position) return send(res,400,{ok:false,error:"VALIDATION_ERROR",message:"Nama dan jabatan wajib diisi."});
      const id="PGW-"+randomUUID().replace(/-/g,"").slice(0,12).toUpperCase();
      await appendRow(clients,"PEGAWAI!A:H",[id,name,position,clean(body.email),clean(body.phone),"AKTIF",clean(body.startDate),clean(body.notes)]);
      return send(res,201,{ok:true,employee:{id,name,position,email:clean(body.email),phone:clean(body.phone),status:"AKTIF",startDate:clean(body.startDate),notes:clean(body.notes)}});
    }
    if (req.path === "/admin/components" && req.method === "GET") {
      requireFullAccess(access);
      const rows=await readRows(clients,"KOMPONEN_GAJI!A1:E");
      return send(res,200,{ok:true,components:rows.slice(1).filter(r=>r[0]).map(r=>({id:r[0],name:r[1]||"",type:r[2]||"",note:r[3]||"",active:r[4]||"YA"}))});
    }
    if (req.path === "/admin/components" && req.method === "POST") {
      requireFullAccess(access);
      const body=req.body||{}, name=clean(body.name), type=clean(body.type).toUpperCase();
      if (!name || !["TUNJANGAN","POTONGAN"].includes(type)) return send(res,400,{ok:false,error:"VALIDATION_ERROR",message:"Nama dan jenis komponen TUNJANGAN/POTONGAN wajib diisi."});
      const id="KMP-"+randomUUID().replace(/-/g,"").slice(0,12).toUpperCase();
      const note=clean(body.note);
      await appendRow(clients,"KOMPONEN_GAJI!A:E",[id,name,type,note,"YA"]);
      return send(res,201,{ok:true,component:{id,name,type,note,active:"YA"}});
    }

    if (req.path === "/me/payroll" && req.method === "GET") {
      if (!access.employeeId && !FULL_ACCESS_ROLES.has(access.role)) throw new Error("FORBIDDEN");
      const rows=await readRows(clients,"PENGGAJIAN!A1:H");
      const own=rows.slice(1).filter(r=>FULL_ACCESS_ROLES.has(access.role)||r[2]===access.employeeId);
      return send(res,200,{ok:true,payroll:own.map(r=>({id:r[0]||"",period:r[1]||"",employeeId:r[2]||"",netPay:r[6]||"",status:r[7]||""}))});
    }

    return send(res,404,{ok:false,error:"NOT_FOUND",message:"Endpoint tidak ditemukan."});
  } catch(err) { return apiError(res,err); }
});
