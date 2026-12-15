-- Bonus tambahan untuk setiap penerima gaji (Guru maupun Karyawan).
alter table public.payroll_records
  add column if not exists bonus_pay bigint not null default 0
  check (bonus_pay >= 0);

-- Hitung ulang total record lama dengan bonus default nol agar konsisten.
update public.payroll_records
set bonus_pay = 0
where bonus_pay is null;
