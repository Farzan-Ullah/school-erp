import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';

const app = createApp();

async function setupSchool(subdomain, email) {
  await provisionSchoolTenant({
    schoolName: `${subdomain} School`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    planCode: 'standard',
    adminFirstName: 'Admin',
    adminEmail: email,
    adminPassword: 'Password@123'
  });
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Host', `${subdomain}.localhost:5000`)
    .send({ email, password: 'Password@123' });
  return {
    token: loginRes.body.data.accessToken,
    host: `${subdomain}.localhost:5000`
  };
}

describe('Phase 6 Examinations, Homework, Announcements & Parent Portal Isolation', () => {
  it('manages exams, report cards, homework, notices, and enforces strict parent child-link isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu');
    const schoolB = await setupSchool('greenvalley', 'admin@greenvalley.edu');

    // Setup Session, Classes, Subject
    const sess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });
    const sessionId = sess.body.data._id;

    const clsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const class1 = clsRes.body.data.find((c) => c.code === 'C1');

    const secRes = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const sec1A = secRes.body.data[0];

    const subjRes = await request(app)
      .post('/api/v1/subjects')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Science', code: 'SCI' });
    const subjectId = subjRes.body.data._id;

    const mathRes = await request(app)
      .post('/api/v1/subjects')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: 'Mathematics', code: 'MATH' });
    const mathSubjectId = mathRes.body.data._id;

    // Create Student 1 (Parent A) and Student 2 (Unlinked) in School A
    const stu1Res = await request(app)
      .post('/api/v1/students')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        admissionNumber: 'P6-001',
        firstName: 'Diya',
        dob: '2018-07-01',
        gender: 'female',
        currentSessionId: sessionId,
        currentClassId: class1._id,
        currentSectionId: sec1A._id,
        guardian: {
          primaryGuardianName: 'Sunita Rao',
          phone: '9800001111',
          email: 'sunita@example.com'
        }
      });
    const stu1Id = stu1Res.body.data._id;

    const stu2Res = await request(app)
      .post('/api/v1/students')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        admissionNumber: 'P6-002',
        firstName: 'Other',
        lastName: 'Child',
        dob: '2018-08-01',
        gender: 'male',
        currentSessionId: sessionId,
        currentClassId: class1._id,
        currentSectionId: sec1A._id
      });
    const stu2Id = stu2Res.body.data._id;

    // Enable Parent Portal for Student 1's guardian
    const gListRes = await request(app)
      .get(`/api/v1/students/${stu1Id}/guardians`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const guardian1Id = gListRes.body.data[0].guardianId._id;

    const enablePortal = await request(app)
      .post(`/api/v1/students/${stu1Id}/guardians/${guardian1Id}/enable-portal`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ email: 'sunita@example.com', password: 'ParentPass@123' });
    expect(enablePortal.status).toBe(201);

    // Mark attendance for Diya
    await request(app)
      .post('/api/v1/student-attendance')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        academicSessionId: sessionId,
        classId: class1._id,
        sectionId: sec1A._id,
        date: '2026-12-10',
        records: [{ studentId: stu1Id, status: 'present' }]
      });

    // Create Examination & enter marks (initially status: scheduled -> marks_entered)
    const examRes = await request(app)
      .post('/api/v1/examinations')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        academicSessionId: sessionId,
        name: 'Mid Term 2026',
        examType: 'mid_term',
        classId: class1._id,
        startDate: '2026-10-01',
        endDate: '2026-10-10'
      });
    expect(examRes.status).toBe(201);
    const examId = examRes.body.data._id;

    const marksRes = await request(app)
      .post(`/api/v1/examinations/${examId}/results`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        results: [
          {
            studentId: stu1Id,
            teacherComment: 'Keep up the good work',
            subjectMarks: [{ subjectId, maxMarks: 100, obtainedMarks: 92 }]
          }
        ]
      });
    expect(marksRes.status).toBe(201);
    expect(marksRes.body.data[0].overallGrade).toBe('A+');
    expect(marksRes.body.data[0].attendancePresentDays).toBe(1);

    // Entering a second subject in a subsequent request merges and retains the first subject
    const marksRes2 = await request(app)
      .post(`/api/v1/examinations/${examId}/results`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        results: [
          {
            studentId: stu1Id,
            subjectMarks: [{ subjectId: mathSubjectId, maxMarks: 100, obtainedMarks: 88 }]
          }
        ]
      });
    expect(marksRes2.status).toBe(201);
    expect(marksRes2.body.data[0].subjectMarks.length).toBe(2);
    expect(marksRes2.body.data[0].totalMaxMarks).toBe(200);
    expect(marksRes2.body.data[0].totalObtainedMarks).toBe(180);
    expect(marksRes2.body.data[0].percentage).toBe(90);
    expect(marksRes2.body.data[0].overallGrade).toBe('A+');
    expect(marksRes2.body.data[0].teacherComment).toBe('Keep up the good work');

    // Publish Homework & Announcement
    await request(app)
      .post('/api/v1/homework')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        academicSessionId: sessionId,
        classId: class1._id,
        sectionId: sec1A._id,
        subjectId,
        title: 'Plant Cell Diagram',
        description: 'Draw and label a plant cell',
        dueDate: '2026-12-20'
      });

    await request(app)
      .post('/api/v1/announcements')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        title: 'Winter Break Notice',
        body: 'School closed Dec 25 – Jan 2',
        category: 'holiday',
        audience: 'parents'
      });

    // Parent logs in
    const parentLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', schoolA.host)
      .send({ email: 'sunita@example.com', password: 'ParentPass@123' });
    expect(parentLogin.status).toBe(200);
    const parentToken = parentLogin.body.data.accessToken;

    // Parent sees ONLY linked child Diya
    const childrenRes = await request(app)
      .get('/api/v1/parent/children')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(childrenRes.status).toBe(200);
    expect(childrenRes.body.data.length).toBe(1);
    expect(childrenRes.body.data[0]._id).toBe(stu1Id);

    // Unpublished exam results MUST NOT be visible to parent yet
    const unpublishedResults = await request(app)
      .get(`/api/v1/parent/children/${stu1Id}/results`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(unpublishedResults.body.data.length).toBe(0);

    // Publish exam -> now parent can view results & download Report Card PDF
    await request(app)
      .patch(`/api/v1/examinations/${examId}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ status: 'published' });

    const publishedResults = await request(app)
      .get(`/api/v1/parent/children/${stu1Id}/results`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(publishedResults.body.data.length).toBe(1);
    expect(publishedResults.body.data[0].subjectMarks.length).toBe(2);
    expect(publishedResults.body.data[0].percentage).toBe(90);

    const rcPdf = await request(app)
      .get(`/api/v1/parent/children/${stu1Id}/results/${examId}/report-card`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(rcPdf.status).toBe(200);
    expect(rcPdf.headers['content-type']).toContain('application/pdf');
    expect(rcPdf.body.toString('utf8', 0, 4)).toBe('%PDF');

    // Parent reads homework & announcements
    const hwRes = await request(app)
      .get(`/api/v1/parent/children/${stu1Id}/homework`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(hwRes.body.data.length).toBe(1);

    const noticeRes = await request(app)
      .get('/api/v1/parent/announcements')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(noticeRes.body.data.length).toBe(1);

    // SECURITY ISOLATION: Parent CANNOT access unlinked student stu2 in SAME school
    const unlinkedProfile = await request(app)
      .get(`/api/v1/parent/children/${stu2Id}/profile`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(unlinkedProfile.status).toBe(403);
    expect(unlinkedProfile.body.error.code).toBe('PARENT_ACCESS_DENIED');

    // SECURITY ISOLATION: Parent token CANNOT access School B
    const crossTenantParent = await request(app)
      .get('/api/v1/parent/children')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(crossTenantParent.status).toBe(403);

    // SECURITY ISOLATION: Parent CANNOT access School Admin endpoints (e.g. /students)
    const adminRouteAsParent = await request(app)
      .get('/api/v1/students')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(adminRouteAsParent.status).toBe(403);
  });
});
