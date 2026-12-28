import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return json({error:"Konfigurasi Supabase belum lengkap."},500);
  const authorization=req.headers.get("Authorization");if(!authorization)return json({error:"Sesi login tidak ditemukan."},401);
  const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:authData,error:authError}=await userClient.auth.getUser();const actor=authData.user;
  if(authError||!actor||(actor.email??"").toLowerCase()!=="ellysumantri86@gmail.com")return json({error:"Hanya akun Direktur (Admin Utama) yang boleh mengubah akun guru dan karyawan."},403);
  const {data:profile,error:profileError}=await userClient.from("profiles").select("access_role").eq("id",actor.id).maybeSingle();
  if(profileError||profile?.access_role!=="admin")return json({error:"Akses Admin Utama tidak terverifikasi."},403);
  const body=await req.json();const employeeId=typeof body.employeeId==="string"?body.employeeId:"";const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";const password=typeof body.password==="string"?body.password:"";
  if(!employeeId||!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return json({error:"ID pegawai atau email tidak valid."},400);
  if(password.length<8||password.length>72)return json({error:"Password harus terdiri dari 8 sampai 72 karakter."},400);
  const admin=createClient(url,service,{auth:{persistSession:false}});
  const {data:employee,error:employeeError}=await admin.from("employees").select("id,email,full_name").eq("id",employeeId).maybeSingle();
  if(employeeError)return json({error:"Gagal membaca data pegawai: "+employeeError.message},500);if(!employee)return json({error:"Data guru/karyawan tidak ditemukan."},404);
  const {data:duplicate,error:dupError}=await admin.from("employees").select("id").ilike("email",email).neq("id",employeeId).maybeSingle();
  if(dupError)return json({error:dupError.message},500);if(duplicate)return json({error:"Email tersebut sudah digunakan pegawai lain."},409);
  let matched:any=null;
  for(let page=1;page<=20;page++){const {data,error}=await admin.auth.admin.listUsers({page,perPage:500});if(error)return json({error:"Gagal mencari akun autentikasi: "+error.message},500);
   const users=data.users??[];matched=users.find(u=>(u.email??"").toLowerCase()===(employee.email??"").toLowerCase())??null;
   const target=users.find(u=>(u.email??"").toLowerCase()===email);if(target&&target.id!==matched?.id)return json({error:"Email login baru sudah digunakan akun lain."},409);
   if(matched||users.length<500)break;
  }
  if(matched){const {error}=await admin.auth.admin.updateUserById(matched.id,{email,email_confirm:true,password});if(error)return json({error:"Gagal memperbarui akun login: "+error.message},400);}
  else{const {error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:employee.full_name,employee_id:employee.id,account_managed_by:"director"}});if(error)return json({error:"Gagal membuat akun login: "+error.message},400);}
  const {error:updateError}=await admin.from("employees").update({email}).eq("id",employeeId);
  if(updateError)return json({error:"Akun login berhasil diperbarui, tetapi email daftar pegawai gagal diperbarui: "+updateError.message},500);
  const {error:payrollError}=await admin.from("payroll_records").update({recipient_email:email}).eq("employee_id",employeeId);
  if(payrollError)console.error("Sinkronisasi email slip gagal:",payrollError);
  return json({success:true,email,employeeName:employee.full_name,payrollEmailSynced:!payrollError});
 }catch(error){console.error("manage-employee-account:",error);return json({error:error instanceof Error?error.message:"Kesalahan internal."},500);}
});
