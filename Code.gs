/**
 * GAJI QU DWAH — inisialisasi database
 * Jalankan setupGajiQudwah() satu kali dari akun arsipadm.qudwah@gmail.com.
 * Script membuat folder Drive dan spreadsheet beserta header tabel.
 */

const CONFIG = {
  APP_NAME: 'GAJI QU DWAH',
  ROOT_FOLDER: 'GAJI QU DWAH',
  SUBFOLDERS: [
    'DATABASE',
    'DATA PEGAWAI',
    'SLIP GAJI',
    'LAPORAN PENGGAJIAN',
    'DOKUMEN PENDUKUNG',
    'BACKUP DATABASE'
  ],
  SPREADSHEET_NAME: 'DATABASE GAJI QU DWAH'
};

const TABLES = {
  USERS: ['user_id', 'email', 'nama', 'role', 'pegawai_id', 'status', 'created_at', 'last_login'],
  PEGAWAI: ['pegawai_id', 'nip', 'nama_lengkap', 'email', 'no_hp', 'alamat', 'tanggal_masuk', 'status_kepegawaian', 'jabatan_id', 'status_aktif'],
  JABATAN: ['jabatan_id', 'nama_jabatan', 'keterangan', 'status_aktif'],
  GAJI_POKOK: ['gaji_id', 'pegawai_id', 'nominal', 'berlaku_mulai', 'berlaku_sampai', 'status'],
  KOMPONEN_GAJI: ['komponen_id', 'nama_komponen', 'jenis', 'metode', 'nominal_default', 'berlaku', 'keterangan'],
  ABSENSI: ['absensi_id', 'pegawai_id', 'tanggal', 'status_kehadiran', 'jam_masuk', 'jam_pulang', 'keterangan'],
  PENGGAJIAN: ['penggajian_id', 'periode_bulan', 'periode_tahun', 'tanggal_proses', 'tanggal_bayar', 'status', 'total_bruto', 'total_potongan', 'total_bersih', 'dibuat_oleh'],
  DETAIL_GAJI: ['detail_id', 'penggajian_id', 'pegawai_id', 'komponen_id', 'nama_komponen', 'jenis', 'nominal', 'keterangan'],
  RIWAYAT_AKTIVITAS: ['aktivitas_id', 'waktu', 'email_pengguna', 'aksi', 'modul', 'referensi_id', 'keterangan'],
  PENGATURAN: ['kunci', 'nilai', 'keterangan']
};

function setupGajiQudwah() {
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty('GAJI_QUDWAH_SPREADSHEET_ID');

  if (existingId) {
    const existing = SpreadsheetApp.openById(existingId);
    Logger.log('Database sudah pernah dibuat: ' + existing.getUrl());
    return { spreadsheetId: existingId, url: existing.getUrl(), alreadyCreated: true };
  }

  const root = getOrCreateFolder_(DriveApp.getRootFolder(), CONFIG.ROOT_FOLDER);
  const folders = {};
  CONFIG.SUBFOLDERS.forEach(name => {
    folders[name] = getOrCreateFolder_(root, name);
  });

  const ss = SpreadsheetApp.create(CONFIG.SPREADSHEET_NAME);
  const file = DriveApp.getFileById(ss.getId());
  file.moveTo(folders.DATABASE);

  const first = ss.getSheets()[0];
  first.setName(Object.keys(TABLES)[0]);
  writeHeader_(first, TABLES[Object.keys(TABLES)[0]]);

  Object.keys(TABLES).slice(1).forEach(name => {
    const sheet = ss.insertSheet(name);
    writeHeader_(sheet, TABLES[name]);
  });

  const settings = ss.getSheetByName('PENGATURAN');
  settings.appendRow(['NAMA_APLIKASI', CONFIG.APP_NAME, 'Nama aplikasi']);
  settings.appendRow(['ZONA_WAKTU', 'Asia/Jakarta', 'Zona waktu aplikasi']);
  settings.appendRow(['MATA_UANG', 'IDR', 'Mata uang']);
  settings.appendRow(['STATUS_SETUP', 'SELESAI', 'Status inisialisasi']);

  props.setProperty('GAJI_QUDWAH_SPREADSHEET_ID', ss.getId());
  props.setProperty('GAJI_QUDWAH_ROOT_FOLDER_ID', root.getId());
  Object.keys(folders).forEach(name => props.setProperty('FOLDER_' + name.replace(/[^A-Z0-9]/g, '_'), folders[name].getId()));

  Logger.log('SETUP BERHASIL');
  Logger.log('Spreadsheet: ' + ss.getUrl());
  Logger.log('Folder utama: ' + root.getUrl());

  return { spreadsheetId: ss.getId(), url: ss.getUrl(), rootFolderUrl: root.getUrl(), alreadyCreated: false };
}

function getOrCreateFolder_(parent, name) {
  const found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}

function writeHeader_(sheet, headers) {
  sheet.clear();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setWrap(true);
  sheet.autoResizeColumns(1, headers.length);
}
