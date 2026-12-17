import PDFDocument from 'pdfkit';

export async function generateFeeReceiptPdfBuffer({
  tenant,
  settings,
  receipt,
  payment,
  student,
  allocations = []
}) {
  const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 28 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));

  const schoolName = settings?.schoolName || tenant?.name || 'School ERP';
  const schoolAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const currency = settings?.currency || 'INR';

  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor('#0f172a')
    .text(schoolName, { align: 'center' });

  if (schoolAddress) {
    doc.font('Helvetica').fontSize(8.5).fillColor('#475569').text(schoolAddress, { align: 'center' });
  }

  doc.moveDown(0.5);
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#1e293b')
    .text(`FEE RECEIPT (${receipt.status.toUpperCase()})`, { align: 'center' });

  doc.moveDown(0.6);
  doc.font('Helvetica').fontSize(9).fillColor('#0f172a');

  const topY = doc.y;
  doc.text(`Receipt No: ${receipt.receiptNumber}`, 28, topY);
  doc.text(`Date: ${new Date(payment.paymentDate).toLocaleDateString()}`, 360, topY);

  const studentName = [student?.firstName, student?.middleName, student?.lastName].filter(Boolean).join(' ');
  doc.text(`Student: ${studentName} (${student?.admissionNumber || ''})`, 28, topY + 16);
  doc.text(`Payment Method: ${String(payment.paymentMethod).toUpperCase()}`, 360, topY + 16);

  doc.moveDown(1.8);
  const tableTop = doc.y;
  doc.rect(28, tableTop, 535, 20).fillColor('#f1f5f9').fill();
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
  doc.text('Fee Installment / Description', 36, tableTop + 6);
  doc.text(`Allocated (${currency})`, 460, tableTop + 6, { width: 95, align: 'right' });

  let y = tableTop + 26;
  doc.font('Helvetica').fontSize(8.5);
  for (const alloc of allocations) {
    const title = alloc.installmentId?.title || 'Fee Installment';
    doc.text(title, 36, y, { width: 410 });
    doc.text(Number(alloc.allocatedAmount).toFixed(2), 460, y, { width: 95, align: 'right' });
    y += 18;
  }

  doc.moveTo(28, y + 4).lineTo(563, y + 4).strokeColor('#cbd5e1').stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .text(`Total Paid: ${currency} ${Number(payment.amount).toFixed(2)}`, 360, y + 12, {
      width: 195,
      align: 'right'
    });

  if (payment.remarks) {
    doc.font('Helvetica').fontSize(8).fillColor('#475569').text(`Remarks: ${payment.remarks}`, 28, y + 14);
  }

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#64748b')
    .text('This is a computer-generated receipt.', 28, 360, { align: 'center', width: 535 });

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
