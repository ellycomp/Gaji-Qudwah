import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let stage = "initialization";
  try {
    stage = "read_environment";
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) {
      console.error("[manage-employee-account] Missing environment variable", {
        hasUrl: !!url, hasAnonKey: !!anon, hasServiceRoleKey: !!service,
      });
      return json({ error: "Konfigurasi Supabase belum lengkap.", stage }, 500);
    }

    stage = "verify_session";
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Sesi login tidak ditemukan.", stage }, 401);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const actor = authData.user;
    if (authError || !actor || ((actor.email ?? "").toLowerCase() !== "ellysumantri86@gmail.com" && actor.app_metadata?.is_director !== true)) {
      return json({ error: "Hanya akun Direktur (Admin Utama) yang boleh mengubah akun guru dan karyawan.", stage }, 403);
    }

    stage = "verify_admin_role";
    const { data: profile, error: profileError } = await userClient
      .from("profiles").select("access_role").eq("id", actor.id).maybeSingle();
    if (profileError) {
      console.error("[manage-employee-account] Profile lookup failed", profileError);
      return json({ error: "Gagal memeriksa hak akses: " + profileError.message, stage }, 500);
    }
    if (profile?.access_role !== "admin") {
      return json({ error: "Akses Admin Utama tidak terverifikasi.", stage }, 403);
    }

    stage = "validate_input";
    const body = await req.json();
    const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!employeeId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "ID pegawai atau email tidak valid.", stage }, 400);
    }
    if (password.length < 8 || password.length > 72) {
      return json({ error: "Password harus terdiri dari 8 sampai 72 karakter.", stage }, 400);
    }

    stage = "load_employee";
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: employee, error: employeeError } = await admin
      .from("employees").select("id,email,full_name").eq("id", employeeId).maybeSingle();
    if (employeeError) {
      console.error("[manage-employee-account] Employee lookup failed", employeeError);
      return json({ error: "Gagal membaca data pegawai: " + employeeError.message, stage }, 500);
    }
    if (!employee) return json({ error: "Data guru/karyawan tidak ditemukan.", stage }, 404);

    // Prevent accidentally changing the Director's own login when a staff record
    // currently shares the Director's email address.
    if ((employee.email ?? "").toLowerCase() === (actor.email ?? "").toLowerCase()) {
      return json({
        error: "Email pegawai ini sama dengan email login Direktur. Demi keamanan, akun ini tidak dapat diubah melalui fitur pengelolaan akun pegawai.",
        stage,
      }, 409);
    }

    stage = "check_duplicate_employee_email";
    const { data: duplicate, error: dupError } = await admin
      .from("employees").select("id").ilike("email", email).neq("id", employeeId).maybeSingle();
    if (dupError) {
      console.error("[manage-employee-account] Duplicate employee email check failed", dupError);
      return json({ error: "Gagal memeriksa email pegawai: " + dupError.message, stage }, 500);
    }
    if (duplicate) return json({ error: "Email tersebut sudah digunakan pegawai lain.", stage }, 409);

    stage = "find_auth_user";
    let matched: any = null;
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 500 });
      if (error) {
        console.error("[manage-employee-account] Auth user listing failed", error);
        return json({ error: "Gagal mencari akun autentikasi: " + error.message, stage }, 500);
      }
      const users = data.users ?? [];
      matched = users.find((u) =>
        (u.email ?? "").toLowerCase() === (employee.email ?? "").toLowerCase()
      ) ?? null;
      const target = users.find((u) => (u.email ?? "").toLowerCase() === email);
      if (target && target.id !== matched?.id) {
        return json({ error: "Email login baru sudah digunakan akun lain.", stage }, 409);
      }
      if (matched || users.length < 500) break;
    }

    stage = matched ? "update_auth_user" : "create_auth_user";
    if (matched) {
      const { error } = await admin.auth.admin.updateUserById(matched.id, {
        email, email_confirm: true, password,
      });
      if (error) {
        console.error("[manage-employee-account] Auth user update failed", error);
        return json({ error: "Gagal memperbarui akun login: " + error.message, stage }, 400);
      }
    } else {
      const { error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: {
          full_name: employee.full_name,
          employee_id: employee.id,
          account_managed_by: "director",
        },
      });
      if (error) {
        console.error("[manage-employee-account] Auth user creation failed", error);
        return json({ error: "Gagal membuat akun login: " + error.message, stage }, 400);
      }
    }

    stage = "update_employee_email";
    const { error: updateError } = await admin.from("employees").update({ email }).eq("id", employeeId);
    if (updateError) {
      console.error("[manage-employee-account] Employee email update failed", updateError);
      return json({
        error: "Akun login berhasil diperbarui, tetapi email daftar pegawai gagal diperbarui: " + updateError.message,
        stage,
      }, 500);
    }

    stage = "sync_payroll_email";
    const { error: payrollError } = await admin.from("payroll_records")
      .update({ recipient_email: email }).eq("employee_id", employeeId);
    if (payrollError) {
      console.error("[manage-employee-account] Payroll email sync failed", payrollError);
    }

    console.log("[manage-employee-account] Success", {
      employeeId, stage, payrollEmailSynced: !payrollError,
    });
    return json({
      success: true,
      email,
      employeeName: employee.full_name,
      payrollEmailSynced: !payrollError,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[manage-employee-account] Unhandled failure", { stage, message });
    return json({ error: message || "Kesalahan internal.", stage }, 500);
  }
});
