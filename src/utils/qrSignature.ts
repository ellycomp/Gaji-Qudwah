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
 * Menghasilkan QR Code Tanda Tangan Elektronik (TTE) sebagai Data URL PNG.
 * QR mengarah ke halaman verifikasi resmi slip gaji (?verify=KODE_UNIK)
 * yang memuat tautan Google Drive slip & tanda tangan manual Bendahara Yayasan.
 * Jika tanda tangan manual tersedia, miniatur tanda tangan disematkan di area
 * tengah QR dengan koreksi galat level H (30%) agar tetap terbaca pemindai.
 */
export async function generateElectronicSignatureQrDataUrl(params: {
  verificationCode: string;
  manualSignatureUrl?: string;
}): Promise<string> {
  const verifyUrl = buildSlipVerifyUrl(params.verificationCode);
  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  await QRCode.toCanvas(canvas, verifyUrl, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0B1C30',
      light: '#FFFFFF',
    },
  });

  if (params.manualSignatureUrl) {
    try {
      const sigImg = await loadImage(params.manualSignatureUrl);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Occupy a compact <=18% center area safely inside level-H tolerance
        const boxW = Math.round(size * 0.34);
        const boxH = Math.round(size * 0.22);
        const boxX = Math.round((size - boxW) / 2);
        const boxY = Math.round((size - boxH) / 2);

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 8);
        ctx.fill();

        ctx.strokeStyle = '#005EA4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2, 7);
        ctx.stroke();

        const pad = 6;
        const availW = boxW - pad * 2;
        const availH = boxH - pad * 2;
        const ratio = Math.min(availW / sigImg.width, availH / sigImg.height);
        const drawW = sigImg.width * ratio;
        const drawH = sigImg.height * ratio;
        const drawX = boxX + (boxW - drawW) / 2;
        const drawY = boxY + (boxH - drawH) / 2;
        ctx.drawImage(sigImg, drawX, drawY, drawW, drawH);
      }
    } catch {
      // Keep clean QR code if signature image fails to load
    }
  }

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
