import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export async function generateEmployeeIdCardsPdfBuffer({ tenant, settings, employees, template = 'classic' }) {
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

  for (let i = 0; i < employees.length; i += 1) {
    const entry = employees[i];
    const indexOnPage = i % 8;
    if (i > 0 && indexOnPage === 0) {
      doc.addPage();
    }

    const col = indexOnPage % 2;
    const row = Math.floor(indexOnPage / 2);
    const x = startX + col * (cardWidth + gapX);
    const y = startY + row * (cardHeight + gapY);

    doc.save();
    doc.roundedRect(x, y, cardWidth, cardHeight, 6).lineWidth(1).strokeColor('#cbd5e1').stroke();

    // Header band
    const bandColor = template === 'modern' ? accentColor : primaryColor;
    doc.roundedRect(x, y, cardWidth, 34, 6).fillColor(bandColor).fill();
    doc.rect(x, y + 20, cardWidth, 14).fillColor(bandColor).fill();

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

    // Employee photo box (or initials badge)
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
        .text(initials || 'EM', photoX, photoY + 21, { width: 48, align: 'center' });
    }

    // Employee details
    const infoX = x + 66;
    const fullName = [entry.firstName, entry.lastName].filter(Boolean).join(' ');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5).text(fullName, infoX, y + 43, {
      width: 120,
      ellipsis: true
    });

    doc.font('Helvetica').fontSize(7.2).fillColor('#334155');
    const joiningStr = entry.joiningDate ? new Date(entry.joiningDate).toISOString().slice(0, 10) : '—';
    const typeLabel = entry.staffType === 'teaching' ? 'Teaching' : 'Non-Teaching';

    doc.text(`Emp Code: ${entry.employeeCode}`, infoX, y + 57, { width: 120 });
    doc.text(`Role: ${entry.designation || '—'}`, infoX, y + 67, { width: 120, ellipsis: true });
    doc.text(`Dept: ${entry.department || 'General'} (${typeLabel})`, infoX, y + 77, { width: 120, ellipsis: true });
    doc.text(`Phone: ${entry.phone || '—'}`, infoX, y + 87, { width: 120 });
    doc.text(`Joined: ${joiningStr}`, infoX, y + 97, { width: 120 });

    // QR Code
    const qrPayload = JSON.stringify({
      t: String(tenant._id),
      e: String(entry._id),
      code: entry.employeeCode
    });
    const qrPngBuffer = await QRCode.toBuffer(qrPayload, { width: 46, margin: 1 });
    doc.image(qrPngBuffer, x + cardWidth - 54, y + 62, { width: 44, height: 44 });

    // Footer bar
    doc.rect(x, y + cardHeight - 20, cardWidth, 20).fillColor('#f8fafc').fill();
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(6.5)
      .text('STAFF IDENTITY CARD · AUTHORIZED PERSONNEL', x + 10, y + cardHeight - 13, {
        width: cardWidth - 20,
        align: 'center'
      });

    doc.restore();
  }

  doc.end();
  return new Promise((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
