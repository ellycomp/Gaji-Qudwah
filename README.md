# Gaji Qudwah

Aplikasi penggajian internal SIT Qudwah. Target platform: web, Android, dan iOS.

## Arsitektur yang disepakati
- Google Sheets: database awal.
- Google Drive: dokumen, slip gaji, laporan, dan backup.
- Google Apps Script: backend/API.
- Flutter: aplikasi web dan mobile (tahap berikutnya).

## Inisialisasi database
Gunakan akun pusat penyimpanan **arsipadm.qudwah@gmail.com**.

1. Login ke [Google Apps Script](https://script.google.com/) menggunakan akun tersebut.
2. Buat project baru bernama **Gaji Qudwah**.
3. Salin isi file `Code.gs` dari repository ini ke editor Apps Script.
4. Simpan project.
5. Pilih fungsi `setupGajiQudwah`, lalu klik **Run/Jalankan**.
6. Setujui izin Google Drive dan Google Sheets yang diminta.
7. Buka **Execution log/Log eksekusi** untuk mendapatkan tautan spreadsheet dan folder utama.

Fungsi setup aman dijalankan ulang: jika database sudah tercatat pada Script Properties, fungsi tidak membuat database duplikat.

## Struktur database
USERS, PEGAWAI, JABATAN, GAJI_POKOK, KOMPONEN_GAJI, ABSENSI, PENGGAJIAN, DETAIL_GAJI, RIWAYAT_AKTIVITAS, PENGATURAN.

## Keamanan
- Jangan membagikan spreadsheet database kepada seluruh pegawai.
- Jangan menaruh password atau token rahasia di dalam spreadsheet atau kode frontend.
- Akses pegawai nantinya harus dibatasi di backend berdasarkan akun dan pegawai_id.
- Slip gaji hanya boleh diakses oleh pegawai terkait dan petugas yang berwenang.
- Buat backup berkala sebelum perubahan skema atau proses penggajian.

## Catatan
Tahap ini hanya membuat fondasi folder dan tabel. Rumus penggajian, autentikasi, API, dan aplikasi Flutter belum diaktifkan. Aturan gaji harus ditetapkan dan diuji sebelum transaksi nyata diproses.
