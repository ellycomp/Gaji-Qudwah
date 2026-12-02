/**
 * Gaji Qudwah — Google Sheets API
 * Deploy as Web App: Execute as USER_DEPLOYING; access ANYONE.
 * Existing seven-sheet schema is preserved. No sample data is inserted.
 */
const SPREADSHEET_ID = "18cVDoHUIjgOLwJmr8oNydhx0eF7jveXariyuvYF60RU";
const EMAIL_ADMIN_UTAMA = "ellysumantri86@gmail.com";

const SHEETS = {
  settings: "PENGATURAN",
  admins: "ADMIN",
  access: "AKSES_PEGAWAI",
  employees: "PEGAWAI",
  payroll: "PENGGAJIAN",
  verification: "VERIFIKASI_SLIP",
  logs: "LOG_AKTIVITAS"
};

function doPost(e) {
  try {
    const input = parseInput_(e);
    const action = String(input.action || "");
    if (!input.token) return jsonResponse({ok:false,message:"Token Firebase tidak ditemukan."});
    const user = verifyFirebaseToken(input.token);
    if (!user || !user.emailVerified) return jsonResponse({ok:false,message:"Token Firebase tidak valid atau email belum terverifikasi."});
    const email = norm_(user.email);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const access = getAccess_(ss, email);
    const p = input.payload && typeof input.payload === "object" ? input.payload : input;

    if (action === "cekAkses") {
      return jsonResponse(access ? {ok:true,allowed:true,userType:access.type,email:email,employeeId:access.employeeId||"",fullName:access.fullName||"",role:access.role||access.roleLabel||""} : {ok:true,allowed:false,email:email,message:"Email belum terdaftar dalam sistem."});
    }
    if (!access) return jsonResponse({ok:false,message:"Akses ditolak. Email belum terdaftar."});

    let result;
    switch (action) {
      case "sinkronisasiDataAwal":
        requireAdmin_(access);
        result = {ok:true,message:"Pemeriksaan koneksi berhasil. Tidak ada data contoh yang dibuat."};
        break;
      case "daftarPegawai":
        requireAdmin_(access); result = {ok:true,data:readObjects_(ss,SHEETS.employees)}; break;
      case "ambilPengaturan":
        requireAdmin_(access); result = {ok:true,data:readObjects_(ss,SHEETS.settings)[0]||{}}; break;
      case "simpanPengaturan":
        requireAdmin_(access); result = {ok:true,data:upsert_(ss,SHEETS.settings,"id",Object.assign({id:"default"},p))}; break;
      case "daftarPenggajian":
        requireAdmin_(access); result = {ok:true,data:readObjects_(ss,SHEETS.payroll)}; break;
      case "riwayatGajiSaya":
        result = {ok:true,data:readObjects_(ss,SHEETS.payroll).filter(r=>norm_(r.recipientEmail)===email)}; break;
      case "daftarAdmin":
        requireAdmin_(access); result = {ok:true,data:readObjects_(ss,SHEETS.admins)}; break;
      case "simpanPenggajian":
        requireAdmin_(access); result = savePayroll_(ss,p,email); break;
      case "hapusPenggajian":
        requireAdmin_(access); deleteBy_(ss,SHEETS.payroll,"id",p.id); if(p.verificationCode) deleteBy_(ss,SHEETS.verification,"verificationCode",p.verificationCode); result={ok:true}; break;
      case "ambilVerifikasiSlip":
        result={ok:true,data:readObjects_(ss,SHEETS.verification).find(r=>String(r.verificationCode)===String(p.code||input.code))||null}; break;
      case "simpanPegawai":
        requireAdmin_(access); result=saveEmployee_(ss,p,email); break;
      case "hapusPegawai":
        requireAdmin_(access); deleteBy_(ss,SHEETS.employees,"id",p.id); if(p.email) deleteBy_(ss,SHEETS.access,"email",norm_(p.email)); result={ok:true}; break;
      case "simpanAdmin":
        requireAdmin_(access); result=saveAdmin_(ss,p,email); break;
      case "hapusAdmin":
        requireAdmin_(access); if(norm_(p.email)===EMAIL_ADMIN_UTAMA) throw new Error("Admin Utama tidak dapat dihapus."); if(norm_(p.email)===email) throw new Error("Anda tidak dapat menghapus akun Anda sendiri."); deleteBy_(ss,SHEETS.admins,"email",norm_(p.email)); result={ok:true}; break;
      default: return jsonResponse({ok:false,message:"Aksi belum didukung: "+action});
    }
    log_(ss,user.localId,email,action,JSON.stringify(p).slice(0,500),p.id||p.verificationCode||"");
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ok:false,message:err && err.message ? err.message : String(err)});
  }
}

/** JSONP GET adapter. Only one doGet is intentionally defined. */
function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  const callback = String(params.callback || "");
  if (!/^gajiQudwahCallback_[a-zA-Z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput("Callback tidak valid").setMimeType(ContentService.MimeType.TEXT);
  }
  try {
    const result = doPost({postData:{contents:JSON.stringify(params)}});
    return ContentService.createTextOutput(callback+"("+result.getContent()+");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  } catch (err) {
    return ContentService.createTextOutput(callback+"("+JSON.stringify({ok:false,message:String(err.message||err)})+");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
}

function parseInput_(e) {
  let raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
  let obj = raw ? JSON.parse(raw) : (e && e.parameter ? e.parameter : {});
  if (obj.payload && typeof obj.payload === "string") {
    try { obj.payload = JSON.parse(obj.payload); } catch (_) { throw new Error("Format payload tidak valid."); }
  }
  return obj || {};
}
function jsonResponse(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function norm_(v) { return String(v||"").trim().toLowerCase(); }
function verifyFirebaseToken(idToken) {
  const key=PropertiesService.getScriptProperties().getProperty("FIREBASE_API_KEY");
  if(!key) throw new Error("FIREBASE_API_KEY belum diatur di Script Properties.");
  const url="https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(key);
  const res=UrlFetchApp.fetch(url,{method:"post",contentType:"application/json",payload:JSON.stringify({idToken:idToken}),muteHttpExceptions:true});
  const data=JSON.parse(res.getContentText());
  if(res.getResponseCode()!==200||!data.users||!data.users.length) return null;
  const u=data.users[0]; return {localId:u.localId,email:u.email,emailVerified:!!u.emailVerified};
}
function sheet_(ss,name) {
  const sh=ss.getSheetByName(name);
  if(!sh) throw new Error("Sheet "+name+" tidak ditemukan.");
  return sh;
}
function readObjects_(ss,name) {
  const sh=sheet_(ss,name), values=sh.getDataRange().getValues();
  if(values.length<2) return [];
  const heads=values[0].map(String);
  return values.slice(1).filter(r=>r.some(v=>v!=="")).map(r=>{
    const o={}; heads.forEach((h,i)=>o[h]=r[i] instanceof Date?r[i].toISOString():r[i]); return o;
  });
}
function getAccess_(ss,email) {
  const admin=readObjects_(ss,SHEETS.admins).find(r=>norm_(r.email)===email);
  if(admin) return Object.assign({type:"ADMIN"},admin);
  const staff=readObjects_(ss,SHEETS.access).find(r=>norm_(r.email)===email);
  return staff ? Object.assign({type:"PEGAWAI"},staff) : null;
}
function requireAdmin_(access) { if(!access||access.type!=="ADMIN") throw new Error("Aksi ini hanya dapat dilakukan Admin."); }
function upsert_(ss,name,key,obj) {
  const sh=sheet_(ss,name), headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const idx=headers.indexOf(key); if(idx<0) throw new Error("Kolom kunci "+key+" tidak ditemukan pada "+name);
  const values=sh.getDataRange().getValues(), target=String(obj[key]||"");
  let row=-1; for(let i=1;i<values.length;i++) if(String(values[i][idx])===target){row=i+1;break;}
  const out=headers.map(h=>Object.prototype.hasOwnProperty.call(obj,h)?obj[h]:(row>0?values[row-1][headers.indexOf(h)]:""));
  if(row<0){sh.appendRow(out);row=sh.getLastRow();}else sh.getRange(row,1,1,headers.length).setValues([out]);
  const result={}; headers.forEach((h,i)=>result[h]=out[i]); return result;
}
function deleteBy_(ss,name,key,value) {
  const sh=sheet_(ss,name), vals=sh.getDataRange().getValues(), heads=vals[0].map(String), ix=heads.indexOf(key);
  if(ix<0) throw new Error("Kolom "+key+" tidak ditemukan.");
  for(let i=vals.length-1;i>=1;i--) if(String(vals[i][ix])===String(value)) sh.deleteRow(i+1);
}
function savePayroll_(ss,p,email) {
  if(!p.id) p.id=Utilities.getUuid();
  p.updatedAt=new Date().toISOString(); if(!p.createdAt) p.createdAt=p.updatedAt;
  const saved=upsert_(ss,SHEETS.payroll,"id",p);
  if(p.verificationCode) {
    const settings=readObjects_(ss,SHEETS.settings)[0]||{};
    const v={verificationCode:p.verificationCode,slipId:p.id,employeeName:p.employeeName,role:p.role,employmentStatus:p.employmentStatus,periodMonth:p.periodMonth,dateLabel:p.dateLabel,totalPay:p.totalPay,status:p.status,schoolName:settings.schoolName||"",foundationTreasurerName:settings.foundationTreasurerName||"",foundationTreasurerNiy:settings.foundationTreasurerNiy||"",driveLink:p.driveLink||"",hasManualSignature:!!settings.treasurerSignatureUrl,treasurerSignatureUrl:settings.treasurerSignatureUrl||"",updatedAt:p.updatedAt};
    upsert_(ss,SHEETS.verification,"verificationCode",v);
  }
  return {ok:true,data:saved};
}
function saveEmployee_(ss,p,email) {
  if(!p.id) p.id=Utilities.getUuid();
  p.email=norm_(p.email); p.updatedAt=new Date().toISOString(); if(!p.createdAt) p.createdAt=p.updatedAt;
  const saved=upsert_(ss,SHEETS.employees,"id",p);
  if(p.email) upsert_(ss,SHEETS.access,"email",{email:p.email,employeeId:p.id,fullName:p.fullName,role:p.role,addedByEmail:email,updatedAt:p.updatedAt,createdAt:p.createdAt});
  return {ok:true,data:saved};
}
function saveAdmin_(ss,p,email) {
  p.email=norm_(p.email); if(!p.email) throw new Error("Email admin wajib diisi.");
  if(!p.createdAt) p.createdAt=new Date().toISOString(); p.updatedAt=new Date().toISOString(); p.addedByEmail=email;
  return {ok:true,data:upsert_(ss,SHEETS.admins,"email",p)};
}
function log_(ss,uid,email,action,description,recordId) {
  const sh=sheet_(ss,SHEETS.logs); sh.appendRow([new Date(),uid,email,action,description,recordId]);
}
