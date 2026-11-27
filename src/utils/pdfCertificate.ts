import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CertificateRecord } from '../types';

export async function generateCertificateQrDataUrl(certificateCode: string): Promise<string> {
  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(certificateCode)}`;
  return QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: {
      dark: '#1F4A38',
      light: '#FAF8F5',
    },
  });
}

export async function downloadCertificatePdf(cert: CertificateRecord): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();

  // Warm ivory archival canvas
  doc.setFillColor(250, 248, 245);
  doc.rect(0, 0, width, height, 'F');

  // Forest green outer border & sage inner hairline
  doc.setDrawColor(31, 74, 56);
  doc.setLineWidth(3);
  doc.rect(28, 28, width - 56, height - 56);

  doc.setDrawColor(110, 143, 123);
  doc.setLineWidth(1);
  doc.rect(38, 38, width - 76, height - 76);

  // Institution & Portal Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(31, 74, 56);
  doc.text(
    `${(cert.institutionName || 'CEMS PARTNER INSTITUTION').toUpperCase()} · VERIFIED CREDENTIAL`,
    width / 2,
    84,
    { align: 'center' }
  );

  doc.setFont('times', 'bold');
  doc.setFontSize(34);
  doc.setTextColor(28, 30, 28);
  doc.text('Certificate of Participation', width / 2, 138, { align: 'center' });

  doc.setDrawColor(200, 100, 66); // Warm terracotta accent rule
  doc.setLineWidth(1.5);
  doc.line(width / 2 - 110, 155, width / 2 + 110, 155);

  // Recipient block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13.5);
  doc.setTextColor(92, 97, 92);
  doc.text('This formal credential is awarded to', width / 2, 198, { align: 'center' });

  doc.setFont('times', 'bolditalic');
  doc.setFontSize(32);
  doc.setTextColor(31, 74, 56);
  doc.text(cert.studentName, width / 2, 244, { align: 'center' });

  // Event & Achievement prose
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(48, 52, 48);
  const bodyLines = doc.splitTextToSize(
    `${cert.achievementText} Presented by ${cert.clubName} (${cert.institutionName}) for "${cert.eventTitle}". Verified attendance compliance: ${cert.attendancePercentage}%.`,
    width - 200
  );
  doc.text(bodyLines, width / 2, 290, { align: 'center' });

  // Authorized signature block (left)
  doc.setDrawColor(180, 174, 164);
  doc.setLineWidth(1);
  doc.line(88, 445, 285, 445);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(28, 30, 28);
  doc.text('Institution Head & Club President', 186, 463, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(92, 97, 92);
  doc.text(`Issued: ${cert.issueDate}`, 186, 480, { align: 'center' });

  // Metadata block (center)
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(28, 30, 28);
  doc.text(`ID: ${cert.certificateCode}`, width / 2, 452, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(31, 74, 56);
  doc.text(`Status: ${cert.status.toUpperCase()}`, width / 2, 470, { align: 'center' });

  // Verification QR (right)
  try {
    const qrDataUrl = await generateCertificateQrDataUrl(cert.certificateCode);
    doc.addImage(qrDataUrl, 'PNG', width - 190, 390, 96, 96);
    doc.setFontSize(8.5);
    doc.setTextColor(92, 97, 92);
    doc.text('Scan to Verify Authenticity', width - 142, 502, { align: 'center' });
  } catch {
    doc.setFontSize(9);
    doc.text(`Verify: ${cert.certificateCode}`, width - 142, 460, { align: 'center' });
  }

  doc.save(`${cert.certificateCode}-${cert.studentName.replace(/\s+/g, '_')}.pdf`);
}
