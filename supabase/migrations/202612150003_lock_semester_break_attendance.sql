-- Kunci seluruh pencatatan absensi selama libur semester.
-- Berlaku untuk insert dan perubahan tanggal absensi, termasuk dari API langsung.
create or replace function public.prevent_semester_break_attendance()
returns trigger
language plpgsql
as $$
begin
  if new.attendance_date >= date '2026-12-17'
     and new.attendance_date <= date '2027-01-05' then
    raise exception 'Absensi dikunci selama libur semester (17 Desember 2026 sampai 5 Januari 2027).'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_semester_break_attendance
  on public.attendance_records;

create trigger trg_prevent_semester_break_attendance
before insert or update of attendance_date
on public.attendance_records
for each row
execute function public.prevent_semester_break_attendance();
