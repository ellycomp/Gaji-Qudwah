# Gaji Qudwah

Aplikasi penggajian internal SIT Qudwah untuk website, Android, dan iOS.

## Arsitektur yang dipilih
- **GitHub**: repositori kode sumber dan alur build/deploy.
- **Flutter**: satu basis kode untuk web, Android, dan iOS.
- **Website**: GitHub Pages untuk frontend statis.
- **Backend/API**: Cloudflare Workers (paket gratis, mengikuti batas kuota).
- **Database**: Google Sheets melalui Google Sheets API.
- **Dokumen**: Google Drive melalui Google Drive API.
- **Akun penyimpanan**: arsipadm.qudwah@gmail.com.

## Prinsip penting
Aplikasi tidak menggunakan Google Apps Script. Frontend tidak boleh mengakses Google Sheets/Drive dengan kredensial rahasia secara langsung. Semua permintaan data harus melewati backend API di Cloudflare Workers.

Kredensial Google disimpan sebagai secret di lingkungan backend, bukan di repository GitHub atau aplikasi Flutter. Spreadsheet dan folder Drive dibagikan secara terbatas kepada identitas layanan backend yang digunakan.

## Struktur data yang direncanakan
USERS, PEGAWAI, JABATAN, GAJI_POKOK, KOMPONEN_GAJI, ABSENSI, PENGGAJIAN, DETAIL_GAJI, RIWAYAT_AKTIVITAS, PENGATURAN.

## Keamanan wajib
- Jangan pernah menyimpan password, private key, token, atau kredensial Google di GitHub.
- Jangan memberikan akses langsung spreadsheet kepada seluruh pegawai.
- Backend wajib memeriksa identitas dan peran pengguna pada setiap permintaan.
- Pegawai hanya boleh membaca profil, slip, dan riwayat gajinya sendiri.
- Direktur dan bendahara mendapat hak akses sesuai kewenangannya.
- Terapkan pencatatan aktivitas dan backup berkala.
- Jangan memproses pembayaran atau menerbitkan slip final sebelum rumus penggajian disepakati dan diuji.

## Tahapan pembangunan
1. Menetapkan skema Google Sheets dan folder Google Drive.
2. Menyiapkan backend Cloudflare Workers dan koneksi Google APIs.
3. Membuat autentikasi dan pembatasan hak akses.
4. Membuat dashboard administrator dan modul pegawai.
5. Membuat perhitungan gaji, slip PDF, dan laporan.
6. Menyiapkan build web, Android, dan iOS.

## Status
Repository masih dalam tahap fondasi. Belum ada aplikasi produksi atau koneksi database aktif. Jangan memasukkan data gaji nyata sampai autentikasi, otorisasi, dan pengujian keamanan selesai.
