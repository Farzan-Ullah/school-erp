import ExcelJS from 'exceljs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';

const app = createApp();

async function setupSchoolAndLogin(subdomain, email) {
  const provisioned = await provisionSchoolTenant({
    schoolName: `${subdomain} Academy`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    adminFirstName: 'Principal',
    adminEmail: email,
    adminPassword: 'Password@123'
  });

  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Host', `${subdomain}.localhost:5000`)
    .send({ email, password: 'Password@123' });

  return {
    tenant: provisioned.tenant,
    token: loginRes.body.data.accessToken,
    host: `${subdomain}.localhost:5000`
  };
}

describe('Phase 2 Core School ERP', () => {
  it('manages academics (Nursery–Class 8), employees, students, promotions, and dashboard counts', async () => {
    await seedPlatformData();
    const { token, host } = await setupSchoolAndLogin('sunrise', 'admin@sunrise.edu');

    // 1. Academic session & seed Nursery-Class 8
    const sessRes = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '2026-2027',
        startDate: '2026-04-01',
        endDate: '2027-03-31',
        isCurrent: true
      });
    expect(sessRes.status).toBe(201);
    const sessionId = sessRes.body.data._id;

    const seedClsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(seedClsRes.status).toBe(201);
    expect(seedClsRes.body.data.length).toBe(11);

    const class1 = seedClsRes.body.data.find((c) => c.code === 'C1');
    const class2 = seedClsRes.body.data.find((c) => c.code === 'C2');

    const secRes = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const sec1A = secRes.body.data[0];

    const sec2Res = await request(app)
      .get(`/api/v1/sections?classId=${class2._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const sec2A = sec2Res.body.data[0];

    // 2. Subject & Employee + Teacher Assignment
    const subjRes = await request(app)
      .post('/api/v1/subjects')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Mathematics', code: 'MATH', type: 'core' });
    expect(subjRes.status).toBe(201);

    // Academics Full CRUD (Session, Class, Section, Subject, Period, Holiday)
    const tmpSess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2027-2028', startDate: '2027-04-01', endDate: '2028-03-31', isCurrent: false });
    expect(tmpSess.status).toBe(201);
    const patchSess = await request(app)
      .patch(`/api/v1/academic-sessions/${tmpSess.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'upcoming' });
    expect(patchSess.status).toBe(200);
    expect(patchSess.body.data.status).toBe('upcoming');
    expect(
      (
        await request(app)
          .delete(`/api/v1/academic-sessions/${tmpSess.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);

    const tmpClass = await request(app)
      .post('/api/v1/classes')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Pre-Nursery', code: 'PNUR', levelOrder: 0 });
    expect(tmpClass.status).toBe(201);
    const patchClass = await request(app)
      .patch(`/api/v1/classes/${tmpClass.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Playgroup' });
    expect(patchClass.status).toBe(200);
    expect(patchClass.body.data.name).toBe('Playgroup');

    const tmpSection = await request(app)
      .post('/api/v1/sections')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ classId: tmpClass.body.data._id, name: 'A', capacity: 25 });
    expect(tmpSection.status).toBe(201);
    const patchSection = await request(app)
      .patch(`/api/v1/sections/${tmpSection.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ capacity: 30 });
    expect(patchSection.status).toBe(200);
    expect(patchSection.body.data.capacity).toBe(30);
    expect(
      (
        await request(app)
          .delete(`/api/v1/sections/${tmpSection.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .delete(`/api/v1/classes/${tmpClass.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);

    const tmpSubj = await request(app)
      .post('/api/v1/subjects')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Art & Craft', code: 'ART', type: 'activity' });
    expect(tmpSubj.status).toBe(201);
    const patchSubj = await request(app)
      .patch(`/api/v1/subjects/${tmpSubj.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Visual Arts' });
    expect(patchSubj.status).toBe(200);
    expect(patchSubj.body.data.name).toBe('Visual Arts');
    expect(
      (
        await request(app)
          .delete(`/api/v1/subjects/${tmpSubj.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);

    const tmpPeriod = await request(app)
      .post('/api/v1/periods')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Assembly', order: 1, startTime: '08:00', endTime: '08:20', isBreak: true });
    expect(tmpPeriod.status).toBe(201);
    const patchPeriod = await request(app)
      .patch(`/api/v1/periods/${tmpPeriod.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ endTime: '08:25' });
    expect(patchPeriod.status).toBe(200);
    expect(patchPeriod.body.data.endTime).toBe('08:25');
    expect(
      (
        await request(app)
          .delete(`/api/v1/periods/${tmpPeriod.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);

    const tmpHoliday = await request(app)
      .post('/api/v1/holidays')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        title: 'Founders Day',
        startDate: '2026-08-10',
        endDate: '2026-08-10',
        type: 'school'
      });
    expect(tmpHoliday.status).toBe(201);
    const patchHoliday = await request(app)
      .patch(`/api/v1/holidays/${tmpHoliday.body.data._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Annual Founders Day' });
    expect(patchHoliday.status).toBe(200);
    expect(patchHoliday.body.data.title).toBe('Annual Founders Day');
    expect(
      (
        await request(app)
          .delete(`/api/v1/holidays/${tmpHoliday.body.data._id}`)
          .set('Host', host)
          .set('Authorization', `Bearer ${token}`)
      ).status
    ).toBe(200);

    const empRes = await request(app)
      .post('/api/v1/employees')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        employeeCode: 'EMP001',
        firstName: 'Meera',
        lastName: 'Nair',
        gender: 'female',
        phone: '9876500001',
        designation: 'Primary Teacher',
        staffType: 'teaching'
      });
    expect(empRes.status).toBe(201);
    const empId = empRes.body.data._id;

    const assignRes = await request(app)
      .post('/api/v1/teachers/assignments')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sessionId,
        teacherId: empId,
        classId: class1._id,
        sectionId: sec1A._id,
        subjectId: subjRes.body.data._id,
        isClassTeacher: true
      });
    expect(assignRes.status).toBe(201);

    // 3. Create Student + Guardian, then Promote
    const stuRes = await request(app)
      .post('/api/v1/students')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        admissionNumber: 'SUN-001',
        firstName: 'Rohan',
        lastName: 'Kapoor',
        dob: '2019-06-15',
        gender: 'male',
        bloodGroup: 'O+',
        currentSessionId: sessionId,
        currentClassId: class1._id,
        currentSectionId: sec1A._id,
        rollNumber: 1,
        guardian: {
          fatherName: 'Vikram Kapoor',
          primaryGuardianName: 'Vikram Kapoor',
          phone: '9811122233'
        }
      });
    expect(stuRes.status).toBe(201);
    const studentId = stuRes.body.data._id;

    // Dashboard overview reflects real student/employee/class counts
    const dashRes = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.totalStudents).toBe(1);
    expect(dashRes.body.data.totalEmployees).toBe(1);
    expect(dashRes.body.data.totalClasses).toBe(11);
    expect(dashRes.body.data.studentsByClass[0].students).toBe(1);

    // Promote student to Class 2
    const promoRes = await request(app)
      .post(`/api/v1/students/${studentId}/promote`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        toSessionId: sessionId,
        toClassId: class2._id,
        toSectionId: sec2A._id,
        newRollNumber: 3,
        promotionType: 'promoted'
      });
    expect(promoRes.status).toBe(200);
    expect(promoRes.body.data.student.currentClassId).toBe(class2._id);

    // Generate single Student ID Card PDF
    const idCardRes = await request(app)
      .get(`/api/v1/students/${studentId}/id-card`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(idCardRes.status).toBe(200);
    expect(idCardRes.headers['content-type']).toContain('application/pdf');
    expect(idCardRes.body.toString('utf8', 0, 4)).toBe('%PDF');

    // Enriched Student Profile View + Pagination + Full CRUD (update, guardian edit/unlink, archive)
    const listRes = await request(app)
      .get('/api/v1/students?page=1&limit=10')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta.total).toBe(1);
    expect(listRes.body.meta.totalPages).toBe(1);
    expect(listRes.body.data[0].primaryGuardian?.phone).toBe('9811122233');

    const patchRes = await request(app)
      .patch(`/api/v1/students/${studentId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ city: 'New Delhi', bloodGroup: 'O+', medicalNotes: 'None' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.city).toBe('New Delhi');

    const profileRes = await request(app)
      .get(`/api/v1/students/${studentId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.attendanceSummary).toBeDefined();
    expect(profileRes.body.data.feeSummary).toBeDefined();
    expect(Array.isArray(profileRes.body.data.examResults)).toBe(true);
    expect(profileRes.body.data.guardians.length).toBe(1);

    const guardianId = profileRes.body.data.guardians[0].guardianId._id;
    const editGuardianRes = await request(app)
      .patch(`/api/v1/students/${studentId}/guardians/${guardianId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ occupation: 'Engineer' });
    expect(editGuardianRes.status).toBe(200);
    expect(editGuardianRes.body.data.guardian.occupation).toBe('Engineer');

    const unlinkGuardianRes = await request(app)
      .delete(`/api/v1/students/${studentId}/guardians/${guardianId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(unlinkGuardianRes.status).toBe(200);

    const archiveRes = await request(app)
      .delete(`/api/v1/students/${studentId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(archiveRes.status).toBe(200);

    const afterArchiveRes = await request(app)
      .get(`/api/v1/students/${studentId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(afterArchiveRes.status).toBe(404);
  });

  it('validates bulk Excel import, rejects invalid/duplicate rows, generates error report & bulk ID cards, and enforces tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchoolAndLogin('sunrise', 'admin@sunrise.edu');
    const schoolB = await setupSchoolAndLogin('greenvalley', 'admin@greenvalley.edu');

    // Setup session & classes for School A
    const sessA = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });
    const sessionAId = sessA.body.data._id;

    await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);

    // Download template check
    const tplRes = await request(app)
      .get('/api/v1/students/import-template')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(tplRes.status).toBe(200);

    // Build custom XLSX with 2 valid rows, 1 duplicate admissionNumber, 1 unknown classCode
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Students');
    sheet.columns = [
      { header: 'admissionNumber', key: 'admissionNumber' },
      { header: 'firstName', key: 'firstName' },
      { header: 'lastName', key: 'lastName' },
      { header: 'dob', key: 'dob' },
      { header: 'gender', key: 'gender' },
      { header: 'classCode', key: 'classCode' },
      { header: 'sectionName', key: 'sectionName' },
      { header: 'guardianPhone', key: 'guardianPhone' }
    ];
    sheet.addRow({
      admissionNumber: 'IMP-001',
      firstName: 'Ananya',
      lastName: 'Verma',
      dob: '2018-02-10',
      gender: 'female',
      classCode: 'NUR',
      sectionName: 'A',
      guardianPhone: '9800011122'
    });
    sheet.addRow({
      admissionNumber: 'IMP-002',
      firstName: 'Kabir',
      lastName: 'Rao',
      dob: '2018-09-22',
      gender: 'male',
      classCode: 'C1',
      sectionName: 'A',
      guardianPhone: '9800011133'
    });
    // Duplicate in file
    sheet.addRow({
      admissionNumber: 'IMP-001',
      firstName: 'Dup',
      lastName: 'Row',
      dob: '2018-02-10',
      gender: 'male',
      classCode: 'NUR',
      sectionName: 'A'
    });
    // Invalid classCode
    sheet.addRow({
      admissionNumber: 'IMP-003',
      firstName: 'Bad',
      lastName: 'Class',
      dob: '2018-02-10',
      gender: 'female',
      classCode: 'C99',
      sectionName: 'A'
    });
    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());

    // Preview mode
    const previewRes = await request(app)
      .post('/api/v1/students/bulk-import')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .field('academicSessionId', sessionAId)
      .field('mode', 'preview')
      .attach('file', xlsxBuffer, 'students.xlsx');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.totalRows).toBe(4);
    expect(previewRes.body.data.validCount).toBe(2);
    expect(previewRes.body.data.errorCount).toBe(2);

    // Commit mode
    const commitRes = await request(app)
      .post('/api/v1/students/bulk-import')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .field('academicSessionId', sessionAId)
      .field('mode', 'commit')
      .attach('file', xlsxBuffer, 'students.xlsx');

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.successRows).toBe(2);
    expect(commitRes.body.data.failedRows).toBe(2);
    expect(commitRes.body.data.errorReportFileId).toBeTruthy();

    const jobId = commitRes.body.data._id;

    // Bulk ID Card Generation + Signed URL download
    const bulkIdRes = await request(app)
      .post('/api/v1/students/id-cards/bulk-generate')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ template: 'modern' });
    expect(bulkIdRes.status).toBe(201);
    expect(bulkIdRes.body.data.count).toBe(2);
    const signedUrl = bulkIdRes.body.data.downloadUrl;

    // School A can download its signed PDF
    const downloadA = await request(app).get(signedUrl).set('Host', schoolA.host);
    expect(downloadA.status).toBe(200);
    expect(downloadA.headers['content-type']).toContain('application/pdf');

    // Cross-tenant check: School B CANNOT download School A's signed PDF or import error report!
    const downloadB = await request(app).get(signedUrl).set('Host', schoolB.host);
    expect(downloadB.status).toBe(403);

    const errReportB = await request(app)
      .get(`/api/v1/students/import-jobs/${jobId}/error-report`)
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(errReportB.status).toBe(404);
  });
});
