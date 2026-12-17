import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export async function generateIdCardsPdfBuffer({ tenant, settings, students, template = 'classic' }) {
  const doc = new PDFDocument({ size: 'A4', margin: 28 });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));

  const primaryColor = settings?.branding?.primaryColor || tenant?.branding?.primaryColor || '#0f172a';
  const accentColor = settings?.branding?.accentColor || tenant?.branding?.accentColor || '#2563eb';
  const schoolName = settings?.schoolName || tenant?.name || 'School ERP';
  const schoolAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');

  const cardWidth = 248;
  const cardHeight = 160;
  const gapX = 24;
  const gapY = 20;
  const startX = 36;
  const startY = 36;

  for (let i = 0; i < students.length; i += 1) {
    const entry = students[i];
    const indexOnPage = i % 8;
    if (i > 0 && indexOnPage === 0) {
      doc.addPage();
    }

    const col = indexOnPage % 2;
    const row = Math.floor(indexOnPage / 2);
    const x = startX + col * (cardWidth + gapX);
    const y = startY + row * (cardHeight + gapY);

    // Card frame
    doc.save();
    doc.roundedRect(x, y, cardWidth, cardHeight, 6).lineWidth(1).strokeColor('#cbd5e1').stroke();

    // Header band
    doc
      .roundedRect(x, y, cardWidth, 34, 6)
      .fillColor(template === 'modern' ? accentColor : primaryColor)
      .fill();
    doc
      .rect(x, y + 20, cardWidth, 14)
      .fillColor(template === 'modern' ? accentColor : primaryColor)
      .fill();

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(schoolName, x + 10, y + 7, { width: cardWidth - 20, ellipsis: true });

    doc
      .font('Helvetica')
      .fontSize(6.5)
      .text(schoolAddress || `${tenant.subdomain}.yourschoolerp.com`, x + 10, y + 20, {
        width: cardWidth - 20,
        ellipsis: true
      });

    // Student photo box (or initials placeholder)
    const photoX = x + 10;
    const photoY = y + 44;
    if (entry.photoBuffer) {
      try {
        doc.image(entry.photoBuffer, photoX, photoY, { width: 48, height: 58, fit: [48, 58] });
      } catch {
        doc.rect(photoX, photoY, 48, 58).strokeColor('#94a3b8').stroke();
      }
    } else {
      doc.rect(photoX, photoY, 48, 58).fillColor('#f1f5f9').fill();
      const initials = `${entry.firstName?.[0] || ''}${entry.lastName?.[0] || ''}`.toUpperCase();
      doc
        .fillColor('#475569')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text(initials || 'ST', photoX, photoY + 21, { width: 48, align: 'center' });
    }

    // Student details
    const infoX = x + 66;
    const fullName = [entry.firstName, entry.middleName, entry.lastName].filter(Boolean).join(' ');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5).text(fullName, infoX, y + 43, {
      width: 120,
      ellipsis: true
    });

    doc.font('Helvetica').fontSize(7.2).fillColor('#334155');
    const classLabel = [entry.currentClassId?.name, entry.currentSectionId?.name].filter(Boolean).join(' - ');
    const dobStr = entry.dob ? new Date(entry.dob).toISOString().slice(0, 10) : '—';

    doc.text(`Adm No: ${entry.admissionNumber}`, infoX, y + 57, { width: 120 });
    doc.text(`Class: ${classLabel || '—'}  Roll: ${entry.rollNumber ?? '—'}`, infoX, y + 67, { width: 120 });
    doc.text(`DOB: ${dobStr}  Blood: ${entry.bloodGroup || '—'}`, infoX, y + 77, { width: 120 });
    doc.text(`Session: ${entry.currentSessionId?.name || '—'}`, infoX, y + 87, { width: 120 });
    doc.text(`Guardian: ${entry.guardianPhone || '—'}`, infoX, y + 97, { width: 120 });

    // QR Code
    const qrPayload = JSON.stringify({
      t: String(tenant._id),
      s: String(entry._id),
      adm: entry.admissionNumber
    });
    const qrPngBuffer = await QRCode.toBuffer(qrPayload, { width: 46, margin: 1 });
    doc.image(qrPngBuffer, x + cardWidth - 54, y + 62, { width: 44, height: 44 });

    // Footer bar
    doc
      .rect(x, y + cardHeight - 20, cardWidth, 20)
      .fillColor('#f8fafc')
      .fill();
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(6.5)
      .text('STUDENT IDENTITY CARD · VALID FOR ACADEMIC SESSION', x + 10, y + cardHeight - 13, {
        width: cardWidth - 20,
        align: 'center'
      });

    doc.restore();
  }

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
