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

## Matriks hak akses\n| Fitur | Direktur | Bendahara | Karyawan |\n|---|---:|---:|---:|\n| Melihat seluruh data pegawai | Ya | Ya | Tidak |\n| Mengelola data dan komponen gaji | Ya | Ya | Tidak |\n| Memproses penggajian | Ya | Ya | Tidak |\n| Melihat seluruh riwayat penggajian | Ya | Ya | Tidak |\n| Melihat riwayat penggajian sendiri | Ya | Ya | Ya |\n| Mengunduh slip gaji sendiri | Ya | Ya | Ya |\n| Mengunduh slip milik pegawai lain | Ya | Ya | Tidak |\n\nIdentitas pengguna dipetakan melalui tab `USERS` dengan kolom: `uid`, `email`, `nama`, `role`, `employee_id`, `aktif`. Nilai role yang digunakan: `DIREKTUR`, `BENDAHARA`, `KARYAWAN`; kolom `aktif` harus bernilai `YA`.\n\nAPI awal yang disiapkan: `GET /health`, `GET /me`, `GET/POST /admin/employees`, `GET/POST /admin/components`, dan `GET /me/payroll`. Tab Google Sheets wajib dibuat dengan header: `USERS: uid,email,nama,role,employee_id,aktif`; `PEGAWAI: id,nama,jabatan,email,no_hp,status,tanggal_masuk,catatan`; `KOMPONEN_GAJI: id,nama,jenis,catatan,aktif`; `PENGGAJIAN: id,periode,employee_id,...,gaji_bersih,status`. Endpoint ini belum dapat digunakan sebelum Firebase Auth, Google Sheets API, service identity, dan konfigurasi `GAJI_SHEET_ID` selesai.\n\n## Tanda tangan elektronik dan verifikasi slip gaji

Setiap slip gaji memiliki **nomor/kode unik yang dibuat otomatis oleh sistem**. Kode tersebut menjadi identitas slip dan tidak boleh dapat diubah oleh pengguna.

Alur yang direncanakan:
1. Bendahara mengunggah atau memilih gambar tanda tangan manual resminya melalui panel yang dilindungi hak akses.
2. Sistem membuat PDF slip gaji dan menempatkan gambar tanda tangan bendahara pada area pengesahan.
3. Sistem membuat kode unik untuk slip, misalnya kode acak yang tidak berurutan dan sulit ditebak.
4. Sistem membuat satu QR Code pada PDF. QR Code berisi tautan ke halaman verifikasi resmi aplikasi, bukan sekadar tautan Drive mentah.
5. Saat QR dipindai, halaman verifikasi mengambil data dari backend dan mencocokkan kode unik, status slip, serta berkas PDF yang tercatat.
6. Halaman verifikasi menampilkan status **VALID** atau **TIDAK VALID**, nomor slip, nama pegawai (secukupnya), periode gaji, tanggal penerbitan, nama/jabatan penandatangan, dan tombol untuk membuka/mengunduh salinan slip yang terverifikasi sesuai kebijakan akses.

Untuk menjaga keaslian, backend menyimpan ID file Google Drive, kode unik, status, waktu penerbitan, dan hash SHA-256 PDF final. Pemeriksaan membandingkan hash berkas yang tersimpan dengan berkas yang diterbitkan. Jika slip dibatalkan atau diterbitkan ulang, status/kode versi lama ditandai tidak berlaku dan tidak boleh tetap tampil VALID.

**Catatan keamanan:** QR Code bukan tanda tangan digital tersertifikasi dan gambar tanda tangan manual yang ditempel pada PDF bukan tanda tangan elektronik tersertifikasi. Ini adalah mekanisme pengesahan visual dan verifikasi dokumen melalui sistem. Jangan membuat folder Drive atau tautan slip menjadi publik. Halaman verifikasi publik hanya menampilkan informasi minimum; akses ke PDF lengkap dapat dibatasi atau diberikan melalui tautan unduhan sementara dari backend.

## Status saat ini
Seluruh menu utama Flutter kini memiliki halaman antarmuka: Dashboard, Data Pegawai, Komponen Gaji, Penggajian, Slip Gaji, Laporan, dan Pengaturan. Form tambah pegawai dan komponen tersedia pada versi antarmuka terbaru, tetapi datanya hanya berada di memori selama sesi aplikasi dan hilang saat aplikasi dimuat ulang. Jika website masih menampilkan halaman lama, lakukan hard refresh atau hapus data situs karena browser dapat menyimpan bundle Flutter sebelumnya. Belum ada penyimpanan persisten, login Firebase, atau koneksi Google Sheets/Drive aktif. Proses perhitungan gaji dan penerbitan slip sengaja belum diaktifkan sampai aturan penggajian disepakati dan backend aman selesai. Jangan masukkan data pegawai atau nominal gaji sebenarnya pada versi ini.
