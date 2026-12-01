# Gaji Qudwah

Aplikasi penggajian internal SIT Qudwah untuk website, Android, dan iOS.

## Arsitektur
- **GitHub**: repositori kode sumber dan workflow build.
- **Flutter**: satu basis kode untuk web, Android, dan iOS.
- **Firebase Authentication**: identitas dan login pengguna.
- **Firebase Cloud Functions**: backend aman sebagai penghubung aplikasi ke Google APIs.
- **Google Sheets**: database awal.
- **Google Drive**: dokumen, slip gaji, laporan, dan backup.
- **Akun pemilik data**: arsipadm.qudwah@gmail.com.

Aplikasi tidak menggunakan Google Apps Script dan tidak menggunakan Cloudflare Workers.

## Peringatan biaya Firebase
Cloud Functions memerlukan paket **Blaze** (akun Cloud Billing tertaut) untuk deployment. Paket Blaze tetap memiliki kuota tanpa biaya untuk penggunaan tertentu, tetapi bukan jaminan biaya Rp0: penggunaan yang melewati kuota, penyimpanan image/container, build, atau layanan terkait dapat menimbulkan tagihan. Jangan aktifkan billing sebelum pemilik proyek memahami dan menyetujui risikonya. Lihat [Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) dan [Cloud Functions FAQ](https://firebase.google.com/docs/functions/faq-and-troubleshooting).

## Koneksi Google
Backend memakai identitas service account runtime Firebase/Google Cloud untuk mengakses Sheets dan Drive API. Bagikan hanya spreadsheet database dan folder aplikasi kepada email service account dengan izin minimum yang diperlukan. Jangan membagikan seluruh Drive atau akun Google pemilik.

Konfigurasi server yang diperlukan:
- `GAJI_SHEET_ID`: ID spreadsheet database.
- `GAJI_DRIVE_FOLDER_ID`: ID folder induk dokumen.
- `APP_ORIGIN`: origin website yang diizinkan oleh CORS.

Jangan pernah menyimpan service-account JSON, private key, token, atau password di GitHub atau aplikasi Flutter. Gunakan konfigurasi/secret server yang aman.

## Struktur data yang direncanakan
USERS, PEGAWAI, JABATAN, GAJI_POKOK, KOMPONEN_GAJI, ABSENSI, PENGGAJIAN, DETAIL_GAJI, RIWAYAT_AKTIVITAS, PENGATURAN.

## Keamanan wajib
- Semua endpoint data harus memverifikasi Firebase ID token.
- Backend harus mengambil peran pengguna dari sumber tepercaya, bukan dari data yang dikirim frontend.
- Pegawai hanya boleh membaca profil, slip, dan riwayat gajinya sendiri.
- Direktur dan bendahara mendapat hak akses sesuai kewenangan.
- Terapkan audit log, backup, validasi input, dan proteksi terhadap akses lintas pegawai.
- Jangan gunakan data gaji nyata sebelum autentikasi, otorisasi, dan pengujian selesai.

## Matriks hak akses\n| Fitur | Direktur | Bendahara | Karyawan |\n|---|---:|---:|---:|\n| Melihat seluruh data pegawai | Ya | Ya | Tidak |\n| Mengelola data dan komponen gaji | Ya | Ya | Tidak |\n| Memproses penggajian | Ya | Ya | Tidak |\n| Melihat seluruh riwayat penggajian | Ya | Ya | Tidak |\n| Melihat riwayat penggajian sendiri | Ya | Ya | Ya |\n| Mengunduh slip gaji sendiri | Ya | Ya | Ya |\n| Mengunduh slip milik pegawai lain | Ya | Ya | Tidak |\n\nIdentitas pengguna dipetakan melalui tab `USERS` dengan kolom: `uid`, `email`, `nama`, `role`, `employee_id`, `aktif`. Nilai role yang digunakan: `DIREKTUR`, `BENDAHARA`, `KARYAWAN`; kolom `aktif` harus bernilai `YA`.\n\n## Status saat ini
Kerangka Flutter dan backend Firebase sudah disiapkan. Endpoint backend baru menyediakan pemeriksaan kesehatan dan validasi token; akses data penggajian sengaja belum diaktifkan. Spreadsheet dan folder Drive belum tersambung. Jangan masukkan data sensitif pada tahap ini.
