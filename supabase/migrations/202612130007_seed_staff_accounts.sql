-- Daftarkan akun Guru/Karyawan dari file Data Guru & Staff.xlsx.
-- Login aplikasi menggunakan Google OAuth; kolom Password pada Excel tidak digunakan.
-- Aman dijalankan ulang: email yang sama diperbarui, tidak dibuat duplikat.

insert into public.employees
  (full_name, email, role, employment_status, position, default_base_salary, default_allowance)
values
  ('Yudha Pratama, S.Pd.', 'yudhaplb94@gmail.com', 'Guru', 'Honorer', 'Guru', 300000, 0),
  ('Elisa Bakti Yudistira, S.Kom.', 'yudistiraelisabakti@gmail.com', 'Karyawan', 'Honorer', 'Staf TU', 400000, 0),
  ('Rosyidatul Alyah, S.Pd., Gr.', 'dilla.rosyi@gmail.com', 'Guru', 'Tetap', 'Guru', 600000, 0),
  ('Kurnia Ningsih, S.Pd.', 'ningsihkurnia14@gmail.com', 'Guru', 'Honorer', 'Guru', 100000, 0),
  ('Devita Septia Ningsih, S.Pd.', '55555devita@gmail.com', 'Guru', 'Kontrak', 'Guru', 0, 100000),
  ('Novita Sari, S.P.', 'pipit2199@gmail.com', 'Guru', 'Honorer', 'Guru', 300000, 0),
  ('Umi Laila Sari, S.Sos.I.', 'umilailasari@gmail.com', 'Karyawan', 'Tetap', 'Bendahara', 1500000, 0),
  ('Rizky Eka Febriyanti, S.Pd.', 'rizkyyekafebriyanti@gmail.com', 'Guru', 'Kontrak', 'Guru', 0, 100000),
  ('Eka Priyana', 'priyanaeka9@gmail.com', 'Guru', 'Tetap', 'Guru', 400000, 0),
  ('Marlinda, S.Pd.', 'marlinda1342022@gmail.com', 'Guru', 'Kontrak', 'Guru', 0, 100000)
on conflict (email) do update set
  full_name = excluded.full_name,
  role = excluded.role,
  employment_status = excluded.employment_status,
  position = excluded.position,
  default_base_salary = excluded.default_base_salary,
  default_allowance = excluded.default_allowance,
  updated_at = now();

-- Elly Sumantri adalah akun Admin/Bos sesuai file.
insert into public.admin_users (email, full_name, role_label, added_by_email)
values ('ellysumantri86@gmail.com', 'Elly Sumantri, S.Pd.', 'Admin Utama', 'ellysumantri86@gmail.com')
on conflict (email) do update set
  full_name = excluded.full_name,
  role_label = excluded.role_label,
  updated_at = now();
