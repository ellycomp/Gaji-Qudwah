import { jsPDF } from 'jspdf';
import { SCHOOL_LOGO_DATA_URL } from '../assets/schoolLogo';
import {
  formatPeriodMonthLong,
  formatRupiah,
  PayrollRecord,
  SchoolSettings,
} from '../types/payroll';

export function downloadPayslipPdf(
  record: PayrollRecord,
  settings: SchoolSettings
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  let y = 20;

  // Header band
  doc.setFillColor(0, 94, 164);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Logo
  try {
    doc.addImage(SCHOOL_LOGO_DATA_URL, 'PNG', margin, y - 2, 18, 18);
  } catch {
    // Skip image if unavailable
  }

  // School Name & Slip Title
  doc.setTextColor(11, 28, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(settings.schoolName || 'SIT Qudwah Sungai Rengit', margin + 22, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(64, 71, 82);
  doc.text('SLIP PEMBAYARAN GAJI & HONORARIUM', margin + 22, y + 11);

  // Status badge text on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(record.status === 'Lunas' ? 0 : 140, record.status === 'Lunas' ? 110 : 76, record.status === 'Lunas' ? 28 : 0);
  doc.text(`STATUS: ${record.status.toUpperCase()}`, pageWidth - margin, y + 8, {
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

  const honorMengajar = record.teachingHours * record.teachingRate;
  const honorRapat = record.meetingHours * record.meetingRate;

  const rows: { label: string; sub?: string; value: number }[] = [
    { label: 'Gaji Pokok', value: record.baseSalary },
    { label: 'Tunjangan', value: record.allowance },
    {
      label: 'Honor Mengajar',
      sub: `${record.teachingHours} jam x ${formatRupiah(record.teachingRate)}`,
      value: honorMengajar,
    },
    {
      label: 'Honor Rapat',
      sub: `${record.meetingHours} jam x ${formatRupiah(record.meetingRate)}`,
      value: honorRapat,
    },
    { label: 'Honor Lembur', value: record.overtimePay },
    { label: 'Honor Kegiatan', value: record.activityPay },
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

  y += 30;

  // Signature area
  const sigX = pageWidth - margin - 55;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(64, 71, 82);
  doc.text(`Sungai Rengit, ${record.dateLabel}`, sigX, y);
  doc.text('Bendahara Sekolah,', sigX, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 28, 48);
  doc.text(settings.treasurerName || 'Ibu Ratna', sigX, y + 26);

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(112, 119, 131);
  doc.text(
    `Dicetak melalui GajiKu Sekolah • ${settings.schoolName}`,
    margin,
    280
  );

  const safeName = record.employeeName
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`Slip_Gaji_${safeName || 'Pegawai'}_${record.periodMonth}.pdf`);
}
