import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export async function buildReportExcelBuffer({ schoolName, title, columns, rows }) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Report');

  sheet.addRow([schoolName]);
  sheet.addRow([title]);
  sheet.addRow([`Generated: ${new Date().toISOString()}`]);
  sheet.addRow([]);

  const headerRow = sheet.addRow(columns.map((c) => c.header));
  headerRow.font = { bold: true };

  for (const row of rows) {
    sheet.addRow(columns.map((c) => row[c.key] ?? ''));
  }

  columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width || 18;
  });

  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function buildReportPdfBuffer({ tenant, settings, title, columns, rows }) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));

  const schoolName = settings?.schoolName || tenant?.name || 'School ERP';
  const schoolAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const primaryColor = settings?.branding?.primaryColor || '#0f172a';

  doc.rect(32, 32, 778, 46).fillColor(primaryColor).fill();
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(14)
    .text(schoolName, 44, 41, { width: 754 });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .text(schoolAddress || `${tenant?.subdomain}.yourschoolerp.com`, 44, 59, { width: 754 });

  doc.moveDown(1.8);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text(title, 32, 92);
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#64748b')
    .text(`Generated on ${new Date().toLocaleString()} · Total Records: ${rows.length}`, 32, 108);

  const usableWidth = 778;
  const colWidth = Math.floor(usableWidth / Math.max(1, columns.length));
  let y = 128;

  const drawHeader = () => {
    doc.rect(32, y, usableWidth, 20).fillColor('#f1f5f9').fill();
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8);
    columns.forEach((col, idx) => {
      doc.text(col.header, 36 + idx * colWidth, y + 6, { width: colWidth - 6, ellipsis: true });
    });
    y += 24;
  };

  drawHeader();
  doc.font('Helvetica').fontSize(8).fillColor('#1e293b');

  for (const row of rows) {
    if (y > 540) {
      doc.addPage();
      y = 36;
      drawHeader();
      doc.font('Helvetica').fontSize(8).fillColor('#1e293b');
    }
    columns.forEach((col, idx) => {
      doc.text(String(row[col.key] ?? '—'), 36 + idx * colWidth, y, {
        width: colWidth - 6,
        ellipsis: true
      });
    });
    y += 18;
    doc.moveTo(32, y - 3).lineTo(810, y - 3).strokeColor('#e2e8f0').stroke();
  }

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
