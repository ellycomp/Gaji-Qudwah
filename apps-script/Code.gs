/**
 * Gaji Qudwah — Google Apps Script backend
 * Spreadsheet: DATABASE GAJI QUDWAH
 * Deploy as Web App: Execute as Me; access Anyone.
 */
const SPREADSHEET_ID = "18cVDoHUIjgOLwJmr8oNydhx0eF7jveXariyuvYF60RU";
const EMAIL_ADMIN_UTAMA = "ellysumantri86@gmail.com";
const SHEETS = {
  settings: "PENGATURAN", admins: "ADMIN", access: "AKSES_PEGAWAI",
  employees: "PEGAWAI", payroll: "PENGGAJIAN",
  verification: "VERIFIKASI_SLIP", logs: "LOG_AKTIVITAS"
};
const HEADERS = {
  PENGATURAN: ["id","schoolName","treasurerName","foundationTreasurerName","foundationTreasurerNiy","treasurerSignatureUrl","rateMengajar","rateRapat","seededInitialData","updatedAt"],
  ADMIN: ["email","fullName","roleLabel","signatureUrl","addedByEmail","createdAt","updatedAt"],
  AKSES_PEGAWAI: ["email","employeeId","fullName","role","addedByEmail","createdAt","updatedAt"],
  PEGAWAI: ["id","ownerId","fullName","email","role","employmentStatus","position","defaultBaseSalary","defaultAllowance","createdAt","updatedAt"],
  PENGGAJIAN: ["id","ownerId","employeeId","recipientEmail","employeeName","role","employmentStatus","baseSalary","allowance","teachingHours","meetingHours","teachingRate","meetingRate","overtimePay","activityPay","totalPay","periodMonth","dateLabel","status","verificationCode","driveLink","createdAt","updatedAt"],
  VERIFIKASI_SLIP: ["verificationCode","slipId","employeeName","role","employmentStatus","periodMonth","dateLabel","totalPay","status","schoolName","foundationTreasurerName","foundationTreasurerNiy","driveLink","hasManualSignature","treasurerSignatureUrl","createdAt","updatedAt"],
  LOG_AKTIVITAS: ["timestamp","uid","email","action","description","recordId"]
};

function doGet(e) {
  const p = e && e.parameter ? e.parameter : {};
  const cb = String(p.callback || "");
  if (!/^gajiQudwahCallback_[a-zA-Z0-9_]+$/.test(cb)) {
    return ContentService.createTextOutput("Callback tidak valid").setMimeType(ContentService.MimeType.TEXT);
  }
  try {
    const result = route_(p);
    return ContentService.createTextOutput(cb + "(" + jsonpSafe_(result) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  } catch (err) {
    return ContentService.createTextOutput(cb + "(" + jsonpSafe_({ok:false,message:err.message}) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
}
function jsonpSafe_(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
function doPost(e) {
  try {
    const p = JSON.parse(e && e.postData && e.postData.contents || "{}");
    return jsonResponse(route_(p));
  } catch (err) { return jsonResponse({ok:false,message:err.message}); }
}
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
function route_(p) {
  const action = String(p.action || "");
  // QR slip verification is intentionally public; return only the verification record.
  if (action === "getSlipVerification") {
    const code = String(p.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{8,40}$/.test(code)) return {ok:true,data:null};
    const row=findBy_("VERIFIKASI_SLIP","verificationCode",code);
    if (!row) return {ok:true,data:null};
    // Public QR page receives only fields it actually displays.
    const fields=["verificationCode","slipId","employeeName","role","employmentStatus","periodMonth","dateLabel","totalPay","status","schoolName","foundationTreasurerName","foundationTreasurerNiy","driveLink","hasManualSignature","treasurerSignatureUrl"];
    const safe={}; fields.forEach(k=>safe[k]=row[k]===undefined?"":row[k]);
    return {ok:true,data:safe};
  }
  const user = verifyFirebaseToken_(String(p.token || ""));
  if (!user) throw new Error("Token Firebase tidak valid atau kedaluwarsa.");
  const email = String(user.email || "").toLowerCase();
  const admin = isAdmin_(email);
  if (action === "cekAkses") {
    const staff = findBy_("AKSES_PEGAWAI","email",email);
    if (admin) {
      const a = findBy_("ADMIN","email",email) || {fullName:"Elly Sumantri, S.Pd.",roleLabel:"Admin Utama"};
      return {ok:true,allowed:true,userType:"ADMIN",email,fullName:a.fullName,role:a.roleLabel};
    }
    if (staff) return {ok:true,allowed:true,userType:"PEGAWAI",email,employeeId:staff.employeeId,fullName:staff.fullName,role:staff.role};
    return {ok:true,allowed:false,email,message:"Email belum terdaftar dalam sistem."};
  }
  if (!admin && !findBy_("AKSES_PEGAWAI","email",email)) throw new Error("Akses ditolak.");
  const staff = admin ? null : findBy_("AKSES_PEGAWAI","email",email);
  const isAdminOnly = ["uploadSignatureStart","uploadSignatureChunk","uploadSignatureFinish","sinkronisasiDataAwal","daftarPegawai","listPayroll","listEmployees","listAdmins","saveSettings","createPayroll","updatePayroll","deletePayroll","createEmployee","updateEmployee","deleteEmployee","importEmployees","saveAdmin","deleteAdmin","updateAdmin","syncSlipVerification"].includes(action);
  if (isAdminOnly && !admin) throw new Error("Hanya admin yang dapat melakukan tindakan ini.");
  switch (action) {
    case "uploadSignatureStart": return {ok:true,data:startSignatureUpload_(String(p.mime||""),Number(p.totalChunks||0))};
    case "uploadSignatureChunk": return {ok:true,data:storeSignatureChunk_(String(p.uploadId||""),Number(p.index),String(p.chunk||""))};
    case "uploadSignatureFinish": return {ok:true,data:finishSignatureUpload_(String(p.uploadId||""),Number(p.totalChunks||0))};
    case "sinkronisasiDataAwal": return {ok:true,data:setupDatabase()};
    case "daftarPegawai": case "listEmployees": return {ok:true,data:all_("PEGAWAI")};
    case "listAdmins": return {ok:true,data:all_("ADMIN")};
    case "getSettings": return {ok:true,data:getSettings_()};
    case "saveSettings": return {ok:true,data:saveSettings_(parse_(p.data))};
    case "listPayroll": return {ok:true,data:all_("PENGGAJIAN")};
    case "listMyPayroll": return {ok:true,data:all_("PENGGAJIAN").filter(x => String(x.recipientEmail||"").toLowerCase()===email)};
    case "createPayroll": return {ok:true,data:savePayroll_(parse_(p.data),false)};
    case "updatePayroll": return {ok:true,data:savePayroll_(parse_(p.data),true)};
    case "deletePayroll": return {ok:true,data:deletePayroll_(String(p.id||""),String(p.verificationCode||""))};
    case "syncSlipVerification": return {ok:true,data:syncVerification_(parse_(p.data))};
    case "createEmployee": return {ok:true,data:saveEmployee_(parse_(p.data),false,email)};
    case "updateEmployee": return {ok:true,data:saveEmployee_(parse_(p.data),true,email)};
    case "deleteEmployee": return {ok:true,data:deleteEmployee_(String(p.id||""))};
    case "importEmployees": return {ok:true,data:importEmployees_(parse_(p.data))};
    case "saveAdmin": return {ok:true,data:saveAdmin_(parse_(p.data),email)};
    case "updateAdmin": return {ok:true,data:updateAdmin_(parse_(p.data))};
    case "deleteAdmin": return {ok:true,data:deleteAdmin_(String(p.email||""),email)};
    default: throw new Error("Aksi tidak dikenal: " + action);
  }
}
/**
 * Temporary chunks are stored in Script Properties because JSONP GET URLs
 * must remain short. The final image is created in the script owner's Drive.
 */
function cleanupExpiredSignatureUploads_() {
  const props=PropertiesService.getScriptProperties();
  const all=props.getProperties(), now=Date.now(), maxAge=60*60*1000;
  Object.keys(all).forEach(key=>{
    if (!key.startsWith("SIG_META_")) return;
    let info={}; try { info=JSON.parse(all[key]); } catch (_) {}
    if (!info.createdAt || now-Number(info.createdAt)>maxAge) {
      const id=key.slice("SIG_META_".length);
      for(let i=0;i<40;i++) props.deleteProperty("SIG_CHUNK_"+id+"_"+i);
      props.deleteProperty(key);
    }
  });
}
function startSignatureUpload_(mime,totalChunks) {
  if (!["image/png","image/jpeg","image/webp"].includes(mime)) throw new Error("Format tanda tangan tidak didukung.");
  if (!Number.isInteger(totalChunks) || totalChunks<1 || totalChunks>40) throw new Error("Jumlah bagian gambar tidak valid.");
  cleanupExpiredSignatureUploads_();
  const id=Utilities.getUuid().replace(/-/g,"");
  const props=PropertiesService.getScriptProperties();
  props.setProperty("SIG_META_"+id,JSON.stringify({mime,totalChunks,createdAt:Date.now()}));
  return {uploadId:id};
}
function storeSignatureChunk_(id,index,chunk) {
  if (!/^[a-f0-9]{32}$/.test(id) || !Number.isInteger(index) || index<0 || index>=40 || !chunk || chunk.length>4000) throw new Error("Bagian gambar tidak valid.");
  const props=PropertiesService.getScriptProperties();
  const meta=props.getProperty("SIG_META_"+id);
  if (!meta) throw new Error("Sesi unggah tanda tangan tidak ditemukan atau kedaluwarsa.");
  const info=JSON.parse(meta);
  if (index>=info.totalChunks) throw new Error("Nomor bagian gambar tidak sesuai.");
  props.setProperty("SIG_CHUNK_"+id+"_"+index,chunk);
  return true;
}
function finishSignatureUpload_(id,totalChunks) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("ID unggahan tidak valid.");
  const props=PropertiesService.getScriptProperties();
  const metaKey="SIG_META_"+id, meta=props.getProperty(metaKey);
  if (!meta) throw new Error("Sesi unggah tanda tangan tidak ditemukan atau kedaluwarsa.");
  const info=JSON.parse(meta);
  if (!info.createdAt || Date.now()-Number(info.createdAt)>60*60*1000) {
    for(let i=0;i<40;i++) props.deleteProperty("SIG_CHUNK_"+id+"_"+i);
    props.deleteProperty(metaKey);
    throw new Error("Sesi unggah tanda tangan telah kedaluwarsa. Silakan unggah ulang.");
  }
  if (totalChunks!==info.totalChunks) throw new Error("Jumlah bagian gambar tidak cocok.");
  let base64="";
  for(let i=0;i<info.totalChunks;i++) {
    const part=props.getProperty("SIG_CHUNK_"+id+"_"+i);
    if (!part) throw new Error("Bagian gambar nomor "+(i+1)+" belum diterima.");
    base64+=part;
  }
  if (base64.length>80000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) throw new Error("Data gambar tanda tangan tidak valid atau terlalu besar.");
  const ext=info.mime==="image/jpeg"?"jpg":info.mime==="image/webp"?"webp":"png";
  const bytes=Utilities.base64Decode(base64);
  const file=DriveApp.createFile(Utilities.newBlob(bytes,info.mime,"TTD-Qudwah-"+id+"."+ext));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);
  for(let i=0;i<info.totalChunks;i++) props.deleteProperty("SIG_CHUNK_"+id+"_"+i);
  props.deleteProperty(metaKey);
  return {url:"https://drive.google.com/uc?export=view&id="+file.getId(),fileId:file.getId()};
}

function parse_(v) { if (typeof v === "string") { try { return JSON.parse(v); } catch (_) {} } return v || {}; }
function verifyFirebaseToken_(token) {
  if (!token) return null;
  const key = PropertiesService.getScriptProperties().getProperty("FIREBASE_API_KEY");
  if (!key) throw new Error("FIREBASE_API_KEY belum diatur di Script Properties.");
  const url = "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(key);
  const res = UrlFetchApp.fetch(url,{method:"post",contentType:"application/json",payload:JSON.stringify({idToken:token}),muteHttpExceptions:true});
  const obj = JSON.parse(res.getContentText());
  if (res.getResponseCode() !== 200 || !obj.users || !obj.users.length) return null;
  // Enforce the same verified-email requirement on the server, not only in the UI.
  if (obj.users[0].emailVerified !== true) return null;
  return obj.users[0];
}
function ss_() { return SpreadsheetApp.openById(SPREADSHEET_ID); }
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error("Tab " + name + " tidak ditemukan.");
  return sh;
}
function all_(name) {
  const sh=sheet_(name), values=sh.getDataRange().getValues();
  if (values.length<2) return [];
  const headers=values[0].map(String);
  return values.slice(1).filter(r=>r.some(v=>v!=="")).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i]); return o;
  });
}
function findBy_(name,key,value) { return all_(name).find(x=>String(x[key]||"").toLowerCase()===String(value||"").toLowerCase()) || null; }
function upsert_(name,key,value,obj) {
  const sh=sheet_(name), vals=sh.getDataRange().getValues(), headers=vals[0].map(String);
  let row=-1;
  for(let i=1;i<vals.length;i++) if(String(vals[i][headers.indexOf(key)]||"").toLowerCase()===String(value||"").toLowerCase()){row=i+1;break;}
  if(row<0) row=sh.getLastRow()+1;
  const old=row<=vals.length && row>1 ? vals[row-1] : [];
  const merged={}; headers.forEach((h,i)=>merged[h]=obj[h]!==undefined?obj[h]:(old[i]!==undefined?old[i]:""));
  sh.getRange(row,1,1,headers.length).setValues([headers.map(h=>merged[h]===undefined?"":merged[h])]);
  return merged;
}
function removeBy_(name,key,value) {
  const sh=sheet_(name), vals=sh.getDataRange().getValues(), headers=vals[0].map(String), idx=headers.indexOf(key);
  for(let i=vals.length-1;i>=1;i--) if(String(vals[i][idx]||"").toLowerCase()===String(value||"").toLowerCase()) sh.deleteRow(i+1);
  return true;
}
function isAdmin_(email) { return email===EMAIL_ADMIN_UTAMA || !!findBy_("ADMIN","email",email); }
function setupDatabase() {
  const ss=ss_();
  Object.keys(HEADERS).forEach(name=>{
    let sh=ss.getSheetByName(name); if(!sh) sh=ss.insertSheet(name);
    if(sh.getLastRow()===0) sh.getRange(1,1,1,HEADERS[name].length).setValues([HEADERS[name]]);
  });
  if(!findBy_("ADMIN","email",EMAIL_ADMIN_UTAMA)) upsert_("ADMIN","email",EMAIL_ADMIN_UTAMA,{email:EMAIL_ADMIN_UTAMA,fullName:"Elly Sumantri, S.Pd.",roleLabel:"Admin Utama",signatureUrl:"",addedByEmail:EMAIL_ADMIN_UTAMA,createdAt:new Date(),updatedAt:new Date()});
  if(!findBy_("PENGATURAN","id","default")) upsert_("PENGATURAN","id","default",{id:"default",schoolName:"SIT Qudwah Sungai Rengit",treasurerName:"Ibu Ratna",foundationTreasurerName:"Umi Laila Sari, S.Sos.I.",foundationTreasurerNiy:"1984201700005",treasurerSignatureUrl:"",rateMengajar:5000,rateRapat:2500,seededInitialData:true,updatedAt:new Date()});
  return {tabs:Object.keys(HEADERS)};
}
function getSettings_() { return findBy_("PENGATURAN","id","default") || {}; }
function saveSettings_(d) {
  d=d||{}; d.id="default"; d.updatedAt=new Date();
  return upsert_("PENGATURAN","id","default",d);
}
function savePayroll_(d,update) {
  d=d||{}; const id=String(d.id||Utilities.getUuid()); const now=new Date();
  d.id=id; d.updatedAt=now; if(!update) d.createdAt=now;
  const row=upsert_("PENGGAJIAN","id",id,d);
  if(d.verificationCode) syncVerification_(Object.assign({},d,{slipId:id}));
  log_("PAYROLL",update?"Ubah data penggajian":"Tambah data penggajian",id);
  return row;
}
function deletePayroll_(id,code) {
  removeBy_("PENGGAJIAN","id",id);
  if(code) removeBy_("VERIFIKASI_SLIP","verificationCode",code);
  log_("PAYROLL","Hapus data penggajian",id); return true;
}
function syncVerification_(d) {
  d=d||{}; const code=String(d.verificationCode||"").toUpperCase(); if(!code) throw new Error("Kode verifikasi kosong.");
  const settings=getSettings_();
  const v={verificationCode:code,slipId:d.slipId||d.id||"",employeeName:d.employeeName||"",role:d.role||"",employmentStatus:d.employmentStatus||"",periodMonth:d.periodMonth||"",dateLabel:d.dateLabel||"",totalPay:Number(d.totalPay||0),status:d.status||"",schoolName:d.schoolName||settings.schoolName||"",foundationTreasurerName:d.foundationTreasurerName||settings.foundationTreasurerName||"",foundationTreasurerNiy:d.foundationTreasurerNiy||settings.foundationTreasurerNiy||"",driveLink:d.driveLink||"",hasManualSignature:d.hasManualSignature===true || !!(d.treasurerSignatureUrl||settings.treasurerSignatureUrl),treasurerSignatureUrl:d.treasurerSignatureUrl||settings.treasurerSignatureUrl||"",updatedAt:new Date()};
  if(!findBy_("VERIFIKASI_SLIP","verificationCode",code)) v.createdAt=new Date();
  return upsert_("VERIFIKASI_SLIP","verificationCode",code,v);
}
function saveEmployee_(d,update,email) {
  d=d||{};
  const id=String(d.id||Utilities.getUuid()), now=new Date();
  const previous=update ? findBy_("PEGAWAI","id",id) : null;
  const oldEmail=String(previous && previous.email || "").trim().toLowerCase();
  d.id=id;
  d.email=String(d.email||"").trim().toLowerCase();
  // Never let one email silently transfer access from another employee.
  const existingAccess=d.email ? findBy_("AKSES_PEGAWAI","email",d.email) : null;
  if(existingAccess && String(existingAccess.employeeId||"")!==id) {
    throw new Error("Email tersebut sudah terhubung dengan pegawai lain.");
  }
  d.updatedAt=now;
  if(!update)d.createdAt=now;
  const row=upsert_("PEGAWAI","id",id,d);
  // Keep the access table synchronized when an employee's email changes.
  if(oldEmail && oldEmail!==d.email) removeBy_("AKSES_PEGAWAI","email",oldEmail);
  if(d.email) upsert_("AKSES_PEGAWAI","email",d.email,{
    email:d.email,employeeId:id,fullName:d.fullName||"",role:d.role||"Guru",
    addedByEmail:email,createdAt:(findBy_("AKSES_PEGAWAI","email",d.email)||{}).createdAt||now,updatedAt:now
  });
  // Keep historical payroll recipient details aligned with the employee profile.
  const payrollSheet=sheet_("PENGGAJIAN"), payrollValues=payrollSheet.getDataRange().getValues();
  if(payrollValues.length>1) {
    const headers=payrollValues[0].map(String);
    const idCol=headers.indexOf("employeeId"), emailCol=headers.indexOf("recipientEmail");
    const nameCol=headers.indexOf("employeeName"), updatedCol=headers.indexOf("updatedAt");
    for(let i=1;i<payrollValues.length;i++) {
      const sameId=idCol>=0 && String(payrollValues[i][idCol]||"")===id;
      const sameOldEmail=oldEmail && emailCol>=0 && String(payrollValues[i][emailCol]||"").toLowerCase()===oldEmail;
      const sameName=!payrollValues[i][idCol] && nameCol>=0 && String(payrollValues[i][nameCol]||"").trim().toLowerCase()===String(d.fullName||"").trim().toLowerCase();
      if(sameId||sameOldEmail||sameName) {
        if(idCol>=0) payrollSheet.getRange(i+1,idCol+1).setValue(id);
        if(emailCol>=0) payrollSheet.getRange(i+1,emailCol+1).setValue(d.email);
        if(updatedCol>=0) payrollSheet.getRange(i+1,updatedCol+1).setValue(now);
      }
    }
  }
  return row;
}
function deleteEmployee_(id) {
  const emp=findBy_("PEGAWAI","id",id); removeBy_("PEGAWAI","id",id);
  if(emp && emp.email) removeBy_("AKSES_PEGAWAI","email",String(emp.email).toLowerCase());
  return true;
}
function importEmployees_(items) {
  let n=0;
  const known=new Set(all_("PEGAWAI").map(x=>String(x.fullName||"").trim().toLowerCase()).filter(Boolean));
  (Array.isArray(items)?items:[]).forEach(x=>{
    const name=String(x.fullName||"").trim();
    const key=name.toLowerCase();
    if(!key || known.has(key)) return;
    saveEmployee_(x,false,EMAIL_ADMIN_UTAMA);
    known.add(key);
    n++;
  });
  return n;
}
function saveAdmin_(d,email) {
  d=d||{}; const key=String(d.email||"").toLowerCase(); if(!key) throw new Error("Email admin wajib diisi.");
  if(findBy_("ADMIN","email",key)) throw new Error("Email sudah terdaftar sebagai Admin.");
  return upsert_("ADMIN","email",key,{email:key,fullName:d.fullName||"",roleLabel:d.roleLabel||"Admin",signatureUrl:d.signatureUrl||"",addedByEmail:email,createdAt:new Date(),updatedAt:new Date()});
}
function updateAdmin_(d) {
  d=d||{}; const key=String(d.email||"").toLowerCase(); const old=findBy_("ADMIN","email",key); if(!old) throw new Error("Admin tidak ditemukan.");
  return upsert_("ADMIN","email",key,Object.assign({},old,d,{email:key,updatedAt:new Date()}));
}
function deleteAdmin_(target,current) {
  if(target===EMAIL_ADMIN_UTAMA) throw new Error("Admin Utama tidak dapat dihapus.");
  if(target===current) throw new Error("Anda tidak dapat menghapus akun sendiri.");
  removeBy_("ADMIN","email",target); return true;
}
function log_(action,description,id) {
  try {
    const email=String(Session.getActiveUser().getEmail()||"");
    sheet_("LOG_AKTIVITAS").appendRow([new Date(),"",email,action,description,id||""]);
  } catch(e) {}
}
