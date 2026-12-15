import { jsPDF } from 'jspdf';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import {
  buildFallbackVerificationCode,
  DEFAULT_SETTINGS,
  formatPeriodMonthLong,
  formatRupiah,
  formatTodayDateLabel,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';
import { generateElectronicSignatureQrDataUrl, generatePayrollRecapSignatureQrDataUrl } from './qrSignature';

function getFoundationSignatory(settings: SchoolSettings) {
  return {
    name:
      settings.foundationTreasurerName?.trim() ||
      DEFAULT_SETTINGS.foundationTreasurerName,
    niy:
      settings.foundationTreasurerNiy?.trim() ||
      DEFAULT_SETTINGS.foundationTreasurerNiy,
    signatureUrl: settings.treasurerSignatureUrl?.trim() || '',
  };
}

function drawSignatureBlock(
  doc: jsPDF,
  sigX: number,
  y: number,
  dateLabel: string,
  settings: SchoolSettings,
  qrDataUrl?: string,
  verificationCode?: string,
  hasDriveLink?: boolean
) {
  const signatory = getFoundationSignatory(settings);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(64, 71, 82);
  doc.text(`Sungai Rengit, ${dateLabel}`, sigX, y);
  doc.text('Bendahara Yayasan,', sigX, y + 5);

  if (qrDataUrl && verificationCode) {
    // Hanya QR dan metadata penanda tangan; gambar tanda tangan manual tidak dicetak.
    try {
      doc.addImage(qrDataUrl, 'PNG', sigX, y + 8, 25, 25);
    } catch {
      // Skip QR if rendering fails
    }

    // Nama dan NIY diletakkan satu kolom dengan tempat/tanggal tanda tangan.
    // Teks status, kode, dan hash di samping QR tidak ditampilkan.
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(11, 28, 48);
    doc.text(signatory.name, sigX, y + 39);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(64, 71, 82);
    doc.text(`NIY. ${signatory.niy}`, sigX, y + 44);
    doc.setFontSize(7);
    doc.text(`Kode TTE: ${verificationCode}`, sigX, y + 49);
    return;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(11, 28, 48);
  doc.text(signatory.name, sigX, y + 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(64, 71, 82);
  doc.text(`NIY. ${signatory.niy}`, sigX, y + 31.5);
}

function fitText(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

async function loadSchoolLogoPng(logoDataUrl?: string): Promise<{ dataUrl: string; aspectRatio: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth || 800;
        canvas.height = image.naturalHeight || 1140;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas logo tidak tersedia');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          aspectRatio: canvas.width / canvas.height,
        });
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error('Lambang SIT Qudwah gagal dimuat'));
    image.src = logoDataUrl || SCHOOL_LOGO_DATA_URL;
  });
}

export async function downloadPayslipPdf(
  record: PayrollRecord,
  settings: SchoolSettings
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  let y = 20;

  const verificationCode =
    record.verificationCode?.trim() ||
    buildFallbackVerificationCode(record.id, record.periodMonth);

  const qrDataUrl = await generateElectronicSignatureQrDataUrl({
    verificationCode,
    manualSignatureUrl: settings.treasurerSignatureUrl,
  });

  // Header band
  doc.setFillColor(0, 94, 164);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Gunakan lambang SIT Qudwah yang sama dengan website.
  const schoolLogo = await loadSchoolLogoPng(settings.logoDataUrl);
  const logoHeight = 22;
  const logoWidth = logoHeight * schoolLogo.aspectRatio;
  doc.addImage(schoolLogo.dataUrl, 'PNG', margin, y - 2, logoWidth, logoHeight);

  // Nama sekolah dan judul digeser ke kanan mengikuti posisi lambang.
  const schoolName = settings.schoolName || DEFAULT_SETTINGS.schoolName;
  doc.setTextColor(11, 28, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(schoolName, margin + 28, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(64, 71, 82);
  doc.text('SLIP PEMBAYARAN GAJI & HONORARIUM', margin + 28, y + 11);

  // Status & Unique Code on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(
    record.status === 'Lunas' ? 0 : 140,
    record.status === 'Lunas' ? 110 : 76,
    record.status === 'Lunas' ? 28 : 0
  );
  doc.text(`STATUS: ${record.status.toUpperCase()}`, pageWidth - margin, y + 5.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(64, 71, 82);
  doc.text(`No. Slip: ${verificationCode}`, pageWidth - margin, y + 11, {
    align: 'right',
  });

  y += 22;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  // Employee metadata box
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 26, 3, 3, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(112, 119, 131);
  doc.text('Nama Penerima', margin + 5, y + 7);
  doc.text('Kategori / Status', margin + 5, y + 19);
  doc.text('Periode Gaji', pageWidth / 2 + 5, y + 7);
  doc.text('Tanggal Hitung', pageWidth / 2 + 5, y + 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(11, 28, 48);
  doc.text(record.employeeName, margin + 5, y + 12.5);
  doc.text(`${record.role} - ${record.employmentStatus}`, margin + 5, y + 23.5);
  doc.text(formatPeriodMonthLong(record.periodMonth), pageWidth / 2 + 5, y + 12.5);
  doc.text(record.dateLabel, pageWidth / 2 + 5, y + 23.5);

  y += 36;

  // Table header
  doc.setFillColor(234, 241, 255);
  doc.rect(margin, y, pageWidth - margin * 2, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 94, 164);
  doc.text('Komponen Penerimaan', margin + 4, y + 6);
  doc.text('Nominal', pageWidth - margin - 4, y + 6, { align: 'right' });

  y += 12;

  const teachingDays = record.teachingDays ?? 0;
  const teachingDailyRate = record.teachingDailyRate ?? 0;
  const workHours = record.workHours ?? 0;
  const workRate = record.workRate ?? 0;
  const honorMengajar = record.teachingHours * record.teachingRate;
  const honorHarian = teachingDays * teachingDailyRate;
  const honorJamKerja = workHours * workRate;
  const honorRapat = record.meetingHours * record.meetingRate;

  const rows: { label: string; sub?: string; value: number }[] = [
    { label: 'Gaji Pokok', value: record.baseSalary },
    { label: 'Tunjangan', value: record.allowance },
    {
      label: 'Honor Jam Pelajaran',
      sub: `${record.teachingHours} jam x ${formatRupiah(record.teachingRate)}`,
      value: honorMengajar,
    },
    ...(teachingDays > 0 || teachingDailyRate > 0
      ? [{
          label: record.role === 'Karyawan' ? 'Honor Hari Kerja Karyawan' : 'Honor Hari Mengajar',
          sub: `${teachingDays} hari x ${formatRupiah(teachingDailyRate)}`,
          value: honorHarian,
        }]
      : []),
    ...(workHours > 0 || workRate > 0
      ? [{
          label: 'Honor Jam Kerja Karyawan',
          sub: `${workHours} jam x ${formatRupiah(workRate)}`,
          value: honorJamKerja,
        }]
      : []),
    {
      label: 'Honor Rapat',
      sub: `${record.meetingHours} jam x ${formatRupiah(record.meetingRate)}`,
      value: honorRapat,
    },
    { label: 'Honor Lembur', value: record.overtimePay },
    { label: 'Honor Kegiatan', value: record.activityPay },
    { label: 'Bonus', value: record.bonusPay ?? 0 },
  ];

  rows.forEach((row) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(11, 28, 48);
    doc.text(row.label, margin + 4, y + 4);

    if (row.sub) {
      doc.setFontSize(8.5);
      doc.setTextColor(112, 119, 131);
      doc.text(row.sub, margin + 4, y + 8.5);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 28, 48);
    doc.text(formatRupiah(row.value), pageWidth - margin - 4, y + 4, {
      align: 'right',
    });

    y += row.sub ? 12 : 9;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 2, pageWidth - margin, y - 2);
  });

  y += 4;

  // Total Box
  doc.setFillColor(200, 255, 192);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 14, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 110, 28);
  doc.text('TOTAL GAJI DITERIMA', margin + 5, y + 9);
  doc.setFontSize(13);
  doc.text(formatRupiah(record.totalPay), pageWidth - margin - 5, y + 9, {
    align: 'right',
  });

  y += 24;

  // Left verification instructions box + QR signature verification only
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, 88, 36, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 94, 164);
  doc.text('Verifikasi Tanda Tangan Elektronik', margin + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(64, 71, 82);
  doc.text(`No. Unik Slip: ${verificationCode}`, margin + 4, y + 13);
  doc.text('Pindai QR Code di sebelah kanan untuk', margin + 4, y + 19);
  doc.text('memverifikasi keaslian slip gaji dan', margin + 4, y + 23.5);
  doc.text('mengakses tautan arsip Google Drive.', margin + 4, y + 28);
  if (record.driveLink) {
    doc.setTextColor(0, 110, 28);
    doc.text('Status: Arsip Google Drive Tertaut', margin + 4, y + 33);
  }

  const sigX = pageWidth - margin - 68;
  drawSignatureBlock(
    doc,
    sigX,
    y,
    record.dateLabel,
    settings,
    qrDataUrl,
    verificationCode,
    Boolean(record.driveLink)
  );

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(112, 119, 131);
  doc.text(
    `Dicetak melalui GajiKu Sekolah • ${schoolName} • Kode Verifikasi: ${verificationCode}`,
    margin,
    282
  );

  const safeName = record.employeeName
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`Slip_Gaji_${safeName || 'Pegawai'}_${record.periodMonth}.pdf`);
}

export function downloadMonthlyRecapPdf(
  periodMonth: string,
  records: PayrollRecord[],
  settings: SchoolSettings,
  returnBlob?: false
): Promise<void>;
export function downloadMonthlyRecapPdf(
  periodMonth: string,
  records: PayrollRecord[],
  settings: SchoolSettings,
  returnBlob: true
): Promise<Blob>;
export async function downloadMonthlyRecapPdf(
  periodMonth: string,
  records: PayrollRecord[],
  settings: SchoolSettings,
  returnBlob = false
): Promise<void | Blob> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 269
  const schoolName = settings.schoolName || DEFAULT_SETTINGS.schoolName;
  const periodLabel = formatPeriodMonthLong(periodMonth);

  const sortedRecords = [...records].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'Guru' ? -1 : 1;
    return a.employeeName.localeCompare(b.employeeName, 'id');
  });

  const totals = sortedRecords.reduce(
    (acc, r) => {
      const honorMengajar = r.teachingHours * r.teachingRate;
      const honorRapat = r.meetingHours * r.meetingRate;
      const lemburKegiatan = r.overtimePay + r.activityPay;
      return {
        baseSalary: acc.baseSalary + r.baseSalary,
        allowance: acc.allowance + r.allowance,
        honorMengajar: acc.honorMengajar + honorMengajar,
        honorRapat: acc.honorRapat + honorRapat,
        lemburKegiatan: acc.lemburKegiatan + lemburKegiatan,
        bonusPay: acc.bonusPay + (r.bonusPay ?? 0),
        totalPay: acc.totalPay + r.totalPay,
        guruCount: acc.guruCount + (r.role === 'Guru' ? 1 : 0),
        karyawanCount: acc.karyawanCount + (r.role === 'Karyawan' ? 1 : 0),
        lunasCount: acc.lunasCount + (r.status === 'Lunas' ? 1 : 0),
        draftCount: acc.draftCount + (r.status === 'Draft' ? 1 : 0),
      };
    },
    {
      baseSalary: 0,
      allowance: 0,
      honorMengajar: 0,
      honorRapat: 0,
      lemburKegiatan: 0,
      bonusPay: 0,
      totalPay: 0,
      guruCount: 0,
      karyawanCount: 0,
      lunasCount: 0,
      draftCount: 0,
    }
  );

  // Column definitions summing to 269mm
  const cols = [
    { key: 'no', label: 'No', width: 9, align: 'center' as const },
    { key: 'name', label: 'Nama Pegawai', width: 45, align: 'left' as const },
    { key: 'status', label: 'Status', width: 25, align: 'left' as const },
    { key: 'base', label: 'Gaji Pokok', width: 24, align: 'right' as const },
    { key: 'allow', label: 'Tunjangan', width: 22, align: 'right' as const },
    { key: 'teach', label: 'H. Mengajar', width: 23, align: 'right' as const },
    { key: 'meet', label: 'H. Rapat', width: 20, align: 'right' as const },
    { key: 'extra', label: 'Lembur & Keg.', width: 24, align: 'right' as const },
    { key: 'bonus', label: 'Bonus', width: 24, align: 'right' as const },
    { key: 'total', label: 'Total Gaji', width: 30, align: 'right' as const },
    { key: 'ket', label: 'Ket.', width: 18, align: 'center' as const },
  ];

  const colPositions: number[] = [];
  let cursorX = margin;
  cols.forEach((col) => {
    colPositions.push(cursorX);
    cursorX += col.width;
  });

  const drawPageHeader = (isContinuation: boolean): number => {
    doc.setFillColor(0, 94, 164);
    doc.rect(0, 0, pageWidth, 5, 'F');

    let y = 12;

    if (!isContinuation) {
      try {
        doc.addImage(SCHOOL_LOGO_DATA_URL, 'PNG', margin, y - 1, 16, 16);
      } catch {
        // Skip image if unavailable
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(11, 28, 48);
      doc.text(schoolName, margin + 20, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(0, 94, 164);
      doc.text('REKAPITULASI GAJI & HONORARIUM BULANAN', margin + 20, y + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(64, 71, 82);
      doc.text(`Periode: ${periodLabel}`, margin + 20, y + 15);

      // Summary info on top right
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(64, 71, 82);
      doc.text(
        `Total Pegawai: ${sortedRecords.length} (${totals.guruCount} Guru, ${totals.karyawanCount} Karyawan) • ${totals.lunasCount} Lunas${totals.draftCount > 0 ? `, ${totals.draftCount} Draft` : ''}`,
        pageWidth - margin,
        y + 5,
        { align: 'right' }
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 110, 28);
      doc.text(
        `Total: ${formatRupiah(totals.totalPay)}`,
        pageWidth - margin,
        y + 12,
        { align: 'right' }
      );

      y += 20;
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, y, pageWidth - margin, y);
      y += 5;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(11, 28, 48);
      doc.text(
        `${schoolName} — Rekapitulasi Gaji (${periodLabel}) (Lanjutan)`,
        margin,
        y + 3
      );
      y += 8;
    }

    return y;
  };

  const drawTableHeader = (y: number): number => {
    doc.setFillColor(234, 241, 255);
    doc.rect(margin, y, contentWidth, 9, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, contentWidth, 9, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(0, 94, 164);

    cols.forEach((col, i) => {
      const x = colPositions[i];
      if (col.align === 'center') {
        doc.text(col.label, x + col.width / 2, y + 5.8, { align: 'center' });
      } else if (col.align === 'right') {
        doc.text(col.label, x + col.width - 2, y + 5.8, { align: 'right' });
      } else {
        doc.text(col.label, x + 2, y + 5.8);
      }
    });

    return y + 9;
  };

  let y = drawPageHeader(false);
  y = drawTableHeader(y);

  const rowHeight = 8.5;
  const maxRowY = pageHeight - 20;

  sortedRecords.forEach((rec, index) => {
    if (y + rowHeight > maxRowY) {
      doc.addPage();
      y = drawPageHeader(true);
      y = drawTableHeader(y);
    }

    const honorMengajar = rec.teachingHours * rec.teachingRate;
    const honorRapat = rec.meetingHours * rec.meetingRate;
    const lemburKegiatan = rec.overtimePay + rec.activityPay;
    const bonusPay = rec.bonusPay ?? 0;

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    const textY = y + 5.7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(11, 28, 48);

    // No
    doc.text(String(index + 1), colPositions[0] + cols[0].width / 2, textY, {
      align: 'center',
    });

    // Nama Pegawai
    doc.setFont('helvetica', 'bold');
    doc.text(
      fitText(doc, rec.employeeName, cols[1].width - 4),
      colPositions[1] + 2,
      textY
    );

    // Status
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(64, 71, 82);
    doc.text(
      fitText(doc, `${rec.role} · ${rec.employmentStatus}`, cols[2].width - 4),
      colPositions[2] + 2,
      textY
    );

    // Numbers
    doc.setTextColor(11, 28, 48);
    doc.text(formatRupiah(rec.baseSalary), colPositions[3] + cols[3].width - 2, textY, {
      align: 'right',
    });
    doc.text(formatRupiah(rec.allowance), colPositions[4] + cols[4].width - 2, textY, {
      align: 'right',
    });
    doc.text(formatRupiah(honorMengajar), colPositions[5] + cols[5].width - 2, textY, {
      align: 'right',
    });
    doc.text(formatRupiah(honorRapat), colPositions[6] + cols[6].width - 2, textY, {
      align: 'right',
    });
    doc.text(formatRupiah(lemburKegiatan), colPositions[7] + cols[7].width - 2, textY, {
      align: 'right',
    });

    doc.text(formatRupiah(bonusPay), colPositions[8] + cols[8].width - 2, textY, {
      align: 'right',
    });

    // Total
    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(rec.totalPay), colPositions[9] + cols[9].width - 2, textY, {
      align: 'right',
    });

    // Ket (Status)
    doc.setTextColor(
      rec.status === 'Lunas' ? 0 : 140,
      rec.status === 'Lunas' ? 110 : 76,
      rec.status === 'Lunas' ? 28 : 0
    );
    doc.text(rec.status, colPositions[10] + cols[10].width / 2, textY, {
      align: 'center',
    });

    y += rowHeight;
  });

  // Totals Summary Row
  const totalRowHeight = 10;
  if (y + totalRowHeight > maxRowY) {
    doc.addPage();
    y = drawPageHeader(true);
    y = drawTableHeader(y);
  }

  doc.setFillColor(200, 255, 192);
  doc.rect(margin, y, contentWidth, totalRowHeight, 'F');
  doc.setDrawColor(134, 239, 172);
  doc.rect(margin, y, contentWidth, totalRowHeight, 'S');

  const totalTextY = y + 6.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(0, 110, 28);
  doc.text(
    `TOTAL (${sortedRecords.length} Pegawai)`,
    colPositions[1] + 2,
    totalTextY
  );
  doc.text(formatRupiah(totals.baseSalary), colPositions[3] + cols[3].width - 2, totalTextY, {
    align: 'right',
  });
  doc.text(formatRupiah(totals.allowance), colPositions[4] + cols[4].width - 2, totalTextY, {
    align: 'right',
  });
  doc.text(formatRupiah(totals.honorMengajar), colPositions[5] + cols[5].width - 2, totalTextY, {
    align: 'right',
  });
  doc.text(formatRupiah(totals.honorRapat), colPositions[6] + cols[6].width - 2, totalTextY, {
    align: 'right',
  });
  doc.text(formatRupiah(totals.lemburKegiatan), colPositions[7] + cols[7].width - 2, totalTextY, {
    align: 'right',
  });
  doc.setFontSize(9);
  doc.text(formatRupiah(totals.bonusPay), colPositions[8] + cols[8].width - 2, totalTextY, {
    align: 'right',
  });
  doc.text(formatRupiah(totals.totalPay), colPositions[9] + cols[9].width - 2, totalTextY, {
    align: 'right',
  });

  y += totalRowHeight + 10;

  // Signature area — ensure enough space for QR TTE, signatory name, NIY and code.
  if (y + 56 > pageHeight - 14) {
    doc.addPage();
    y = drawPageHeader(true) + 4;
  }

  const sigX = pageWidth - margin - 68;
  const signedAt = formatTodayDateLabel();
  const signatory = getFoundationSignatory(settings);
  const recapQrDataUrl = await generatePayrollRecapSignatureQrDataUrl({
    schoolName,
    periodMonth,
    employeeCount: sortedRecords.length,
    totalPay: totals.totalPay,
    signatoryName: signatory.name,
    signatoryNiy: signatory.niy,
    signedAt,
    manualSignatureUrl: signatory.signatureUrl,
  });
  const recapSignatureCode = `REKAP-${periodMonth.replace('-', '')}`;
  drawSignatureBlock(doc, sigX, y, signedAt, settings, recapQrDataUrl, recapSignatureCode);

  // Page Footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(112, 119, 131);
    doc.text(
      `Dicetak melalui GajiKu Sekolah • ${schoolName}`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Halaman ${i} dari ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  const safeSchool = schoolName
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  if (returnBlob) return doc.output('blob');
  doc.save(`Rekap_Gaji_Bulanan_${periodMonth}_${safeSchool || 'Sekolah'}.pdf`);
}
