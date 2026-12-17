import PDFDocument from 'pdfkit';

export async function generateReportCardsPdfBuffer({ tenant, settings, examination, results = [] }) {
  const doc = new PDFDocument({ size: 'A4', margin: 36 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));

  const schoolName = settings?.schoolName || tenant?.name || 'School ERP';
  const schoolAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const primaryColor = settings?.branding?.primaryColor || '#0f172a';

  results.forEach((resDoc, index) => {
    if (index > 0) doc.addPage();

    const student = resDoc.studentId;
    const studentName = [student?.firstName, student?.middleName, student?.lastName]
      .filter(Boolean)
      .join(' ');

    // Header
    doc.rect(36, 36, 523, 56).fillColor(primaryColor).fill();
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text(schoolName, 48, 46, { width: 499, align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(9)
      .text(schoolAddress || `${tenant?.subdomain}.yourschoolerp.com`, 48, 67, {
        width: 499,
        align: 'center'
      });

    doc.moveDown(2.2);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(`PROGRESS REPORT CARD — ${examination.name.toUpperCase()}`, { align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#475569')
      .text(`Academic Session: ${examination.academicSessionId?.name || ''}`, { align: 'center' });

    doc.moveDown(1);
    const infoTop = doc.y;
    doc.font('Helvetica').fontSize(9.5).fillColor('#0f172a');
    doc.text(`Student Name: ${studentName}`, 36, infoTop);
    doc.text(`Admission No: ${student?.admissionNumber || ''}`, 360, infoTop);
    doc.text(
      `Class & Section: ${resDoc.classId?.name || ''} - ${resDoc.sectionId?.name || ''}`,
      36,
      infoTop + 16
    );
    doc.text(`Roll Number: ${student?.rollNumber ?? '—'}`, 360, infoTop + 16);

    // Subject Marks Table
    let y = infoTop + 44;
    doc.rect(36, y, 523, 22).fillColor('#f1f5f9').fill();
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
    doc.text('Subject', 44, y + 7);
    doc.text('Max Marks', 260, y + 7, { width: 70, align: 'right' });
    doc.text('Obtained', 345, y + 7, { width: 70, align: 'right' });
    doc.text('Grade', 430, y + 7, { width: 50, align: 'center' });
    doc.text('Remark', 485, y + 7, { width: 70 });

    y += 26;
    doc.font('Helvetica').fontSize(9);
    for (const sm of resDoc.subjectMarks || []) {
      doc.text(sm.subjectId?.name || 'Subject', 44, y, { width: 205 });
      doc.text(String(sm.maxMarks), 260, y, { width: 70, align: 'right' });
      doc.text(sm.isAbsent ? 'AB' : String(sm.obtainedMarks), 345, y, { width: 70, align: 'right' });
      doc.text(sm.grade || '—', 430, y, { width: 50, align: 'center' });
      doc.text(sm.remark || '—', 485, y, { width: 70 });
      y += 20;
      doc.moveTo(36, y - 4).lineTo(559, y - 4).strokeColor('#e2e8f0').stroke();
    }

    // Summary box
    y += 12;
    doc.rect(36, y, 523, 44).fillColor('#f8fafc').fill();
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5);
    doc.text(`Total: ${resDoc.totalObtainedMarks} / ${resDoc.totalMaxMarks}`, 48, y + 10);
    doc.text(`Percentage: ${resDoc.percentage}%`, 230, y + 10);
    doc.text(`Overall Grade: ${resDoc.overallGrade || '—'}`, 400, y + 10);

    doc.font('Helvetica').fontSize(8.5).fillColor('#334155');
    doc.text(
      `Attendance: ${resDoc.attendancePresentDays} / ${resDoc.attendanceTotalDays} days`,
      48,
      y + 27
    );

    if (resDoc.teacherComment) {
      doc.text(`Class Teacher Remarks: ${resDoc.teacherComment}`, 36, y + 60, { width: 523 });
    }

    // Signatures
    doc.font('Helvetica').fontSize(8.5).fillColor('#475569');
    doc.text('Class Teacher Signature', 48, 760);
    doc.text('Principal Signature', 430, 760);
  });

  doc.end();

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}
