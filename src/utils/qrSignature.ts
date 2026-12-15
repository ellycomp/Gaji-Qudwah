import QRCode from 'qrcode';
import { BLUEPRINT_LIMITS, buildSlipVerifyUrl } from '../types/payroll';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * QR memuat tautan verifikasi dan sidik jari SHA-256 dari file tanda tangan
 * manual. Gambar tanda tangan tidak pernah dimasukkan ke dalam QR.
 */
export async function generateElectronicSignatureQrDataUrl(params: {
  verificationCode: string;
  manualSignatureUrl?: string;
}): Promise<string> {
  const verifyUrl = buildSlipVerifyUrl(params.verificationCode);
  let signatureHash = 'TIDAK-TERSEDIA';
  if (params.manualSignatureUrl?.trim()) {
    const bytes = new TextEncoder().encode(params.manualSignatureUrl.trim());
    try {
      if (!globalThis.crypto?.subtle) throw new Error('SHA-256 tidak tersedia');
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      signatureHash = Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Jangan gagalkan pembuatan slip jika browser membatasi Web Crypto.
      signatureHash = 'HASH-TIDAK-TERSEDIA';
    }
  }
  const qrPayload = new URL(verifyUrl, window.location.origin);
  qrPayload.searchParams.set('signatureHash', signatureHash);
  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  await QRCode.toCanvas(canvas, qrPayload.toString(), {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0B1C30',
      light: '#FFFFFF',
    },
  });

  return canvas.toDataURL('image/png');
}

/**
 * Memproses file gambar atau kanvas tanda tangan menjadi PNG transparan ringan
 * sesuai batas penyimpanan Firestore.
 */
export async function processSignatureImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const maxW = 340;
    const maxH = 130;
    const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
    const w = Math.max(40, Math.round(img.width * ratio));
    const h = Math.max(24, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas tidak tersedia.');

    ctx.drawImage(img, 0, 0, w, h);
    // Make bright white background pixels transparent for clean overlay
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r > 235 && g > 235 && b > 235) {
        data[i + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length > BLUEPRINT_LIMITS.SIGNATURE_URL_MAX) {
      throw new Error('Ukuran gambar tanda tangan terlalu besar. Gunakan gambar yang lebih sederhana.');
    }
    return pngUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function exportDrawnSignatureCanvas(canvas: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = 340;
  out.height = 130;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  const dataUrl = out.toDataURL('image/png');
  if (dataUrl.length > BLUEPRINT_LIMITS.SIGNATURE_URL_MAX) {
    throw new Error('Ukuran tanda tangan terlalu besar.');
  }
  return dataUrl;
}


/**
 * QR TTE untuk rekap bulanan. Payload membawa identitas dokumen, ringkasan,
 * penanda tangan, dan hash SHA-256 agar isi yang ditandatangani dapat dikenali.
 */
export async function generatePayrollRecapSignatureQrDataUrl(params: {
  schoolName: string;
  periodMonth: string;
  employeeCount: number;
  totalPay: number;
  signatoryName: string;
  signatoryNiy: string;
  signedAt: string;
  manualSignatureUrl?: string;
}): Promise<string> {
  const canonicalPayload = [
    'GAJIKU-REKAP-PDF-V1',
    params.schoolName,
    params.periodMonth,
    String(params.employeeCount),
    String(Math.round(params.totalPay)),
    params.signatoryName,
    params.signatoryNiy,
    params.signedAt,
  ].join('|');
  const signatureMaterial = `${canonicalPayload}|${params.manualSignatureUrl?.trim() || 'TANPA-GAMBAR-TANDA-TANGAN'}`;
  let signatureHash = 'HASH-TIDAK-TERSEDIA';
  try {
    if (!globalThis.crypto?.subtle) throw new Error('Web Crypto tidak tersedia');
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(signatureMaterial));
    signatureHash = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    // QR tetap dapat dibuat; hash diberi penanda jika browser tidak mendukung SHA-256.
  }
  const payload = {
    jenis: 'Tanda Tangan Elektronik Rekap Gaji',
    aplikasi: 'GajiKu Sekolah',
    sekolah: params.schoolName,
    periode: params.periodMonth,
    jumlahPegawai: params.employeeCount,
    totalGaji: Math.round(params.totalPay),
    penandatangan: params.signatoryName,
    niy: params.signatoryNiy,
    tanggalTandaTangan: params.signedAt,
    algoritmaHash: 'SHA-256',
    hashDokumen: signatureHash,
  };
  return QRCode.toDataURL(JSON.stringify(payload), {
    width: 480,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#0B1C30', light: '#FFFFFF' },
  });
}
