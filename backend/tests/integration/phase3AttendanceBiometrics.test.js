import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';
import { OfflineEventQueue } from '../../../biometric-service/local-agent/offlineQueue.js';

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

describe('Phase 3 Attendance & Biometric Integration', () => {
  it('marks student attendance, blocks duplicates without overwrite, supports correction & monthly percentage report', async () => {
    await seedPlatformData();
    const { token, host } = await setupSchool('sunrise', 'admin@sunrise.edu');

    const sess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });

    const clsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const class1 = clsRes.body.data.find((c) => c.code === 'C1');

    const secRes = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    const sec1A = secRes.body.data[0];

    const stu1 = await request(app)
      .post('/api/v1/students')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        admissionNumber: 'S-101',
        firstName: 'Maya',
        dob: '2018-04-10',
        gender: 'female',
        currentSessionId: sess.body.data._id,
        currentClassId: class1._id,
        currentSectionId: sec1A._id
      });

    const stu2 = await request(app)
      .post('/api/v1/students')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        admissionNumber: 'S-102',
        firstName: 'Dev',
        dob: '2018-05-12',
        gender: 'male',
        currentSessionId: sess.body.data._id,
        currentClassId: class1._id,
        currentSectionId: sec1A._id
      });

    // Day 1 bulk marking
    const markDay1 = await request(app)
      .post('/api/v1/student-attendance')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sess.body.data._id,
        classId: class1._id,
        sectionId: sec1A._id,
        date: '2026-12-10',
        records: [
          { studentId: stu1.body.data._id, status: 'present' },
          { studentId: stu2.body.data._id, status: 'absent', remarks: 'Sick' }
        ]
      });
    expect(markDay1.status).toBe(201);
    expect(markDay1.body.data.absentAlertsCount).toBe(1);

    // Duplicate marking on same date without allowOverwrite -> 409
    const dupRes = await request(app)
      .post('/api/v1/student-attendance')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({
        academicSessionId: sess.body.data._id,
        classId: class1._id,
        sectionId: sec1A._id,
        date: '2026-12-10',
        records: [{ studentId: stu1.body.data._id, status: 'absent' }]
      });
    expect(dupRes.status).toBe(409);

    // Correction on stu2 record
    const stu2RecId = markDay1.body.data.records.find((r) => r.studentId === stu2.body.data._id)._id;
    const corrRes = await request(app)
      .patch(`/api/v1/student-attendance/${stu2RecId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'late', remarks: 'Arrived at 9:15 AM' });
    expect(corrRes.status).toBe(200);
    expect(corrRes.body.data.status).toBe('late');

    // Monthly report
    const reportRes = await request(app)
      .get('/api/v1/student-attendance/report?fromDate=2026-12-01&toDate=2026-12-31')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.length).toBe(2);
    expect(reportRes.body.data[0].attendancePercent).toBe(100);
  });

  it('registers biometric devices, validates adapters, deduplicates punches, calculates working hours, handles offline retry, and enforces tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu');
    const schoolB = await setupSchool('greenvalley', 'admin@greenvalley.edu');

    // Create employee with biometricCode '101' in School A
    const empRes = await request(app)
      .post('/api/v1/employees')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeCode: 'EMP101',
        firstName: 'Kiran',
        lastName: 'Patel',
        gender: 'male',
        phone: '9876543210',
        designation: 'Science Teacher',
        biometricCode: '101'
      });
    expect(empRes.status).toBe(201);

    // Register ZKTeco device in School A
    const devRes = await request(app)
      .post('/api/v1/biometric/devices')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        name: 'Main Gate ZKTeco',
        manufacturer: 'zkteco',
        model: 'K40',
        serialNumber: 'ZK-001',
        ipAddress: '192.168.1.201',
        port: 4370,
        connectionMode: 'local_agent',
        timezone: 'Asia/Kolkata'
      });
    expect(devRes.status).toBe(201);
    const deviceId = devRes.body.data.device._id;
    const apiSecret = devRes.body.data.apiSecret;

    // Test adapter connection
    const connTest = await request(app)
      .post(`/api/v1/biometric/devices/${deviceId}/test-connection`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(connTest.status).toBe(200);
    expect(connTest.body.data.status.connected).toBe(true);

    // Reject invalid device secret
    const badSecret = await request(app)
      .post('/api/v1/biometric/events/ingest')
      .set('Host', schoolA.host)
      .set('X-Device-Id', deviceId)
      .set('X-Device-Secret', 'wrong_secret')
      .send({ events: [{ biometricCode: '101', punchTime: '2026-12-10T03:00:00.000Z', punchType: 'in' }] });
    expect(badSecret.status).toBe(401);

    // Cross-tenant device ingestion blocked (School B host with School A deviceId)
    const crossIngest = await request(app)
      .post('/api/v1/biometric/events/ingest')
      .set('Host', schoolB.host)
      .set('X-Device-Id', deviceId)
      .set('X-Device-Secret', apiSecret)
      .send({ events: [{ biometricCode: '101', punchTime: '2026-12-10T03:00:00.000Z', punchType: 'in' }] });
    expect(crossIngest.status).toBe(401);

    // Valid ingestion: IN at 08:30 IST (03:00Z), OUT at 16:30 IST (11:00Z), plus 1 duplicate, plus 1 unmapped code
    const eventsBatch = [
      { biometricCode: '101', punchTime: '2026-12-10T03:00:00.000Z', punchType: 'in' },
      { biometricCode: '101', punchTime: '2026-12-10T11:00:00.000Z', punchType: 'out' },
      { biometricCode: '101', punchTime: '2026-12-10T03:00:00.000Z', punchType: 'in' }, // duplicate
      { biometricCode: '999', punchTime: '2026-12-10T03:05:00.000Z', punchType: 'in' } // unmapped
    ];

    const ingestRes = await request(app)
      .post('/api/v1/biometric/events/ingest')
      .set('Host', schoolA.host)
      .set('X-Device-Id', deviceId)
      .set('X-Device-Secret', apiSecret)
      .send({ events: eventsBatch });

    expect(ingestRes.status).toBe(201);
    expect(ingestRes.body.data.fetchedCount).toBe(4);
    expect(ingestRes.body.data.insertedCount).toBe(3);
    expect(ingestRes.body.data.duplicateCount).toBe(1);
    expect(ingestRes.body.data.unmappedCount).toBe(1);

    // Verify daily StaffAttendance calculated 480 working minutes (8 hours)
    const staffAtt = await request(app)
      .get('/api/v1/staff-attendance?date=2026-12-10')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(staffAtt.status).toBe(200);
    expect(staffAtt.body.data.length).toBe(1);
    expect(staffAtt.body.data[0].source).toBe('biometric');
    expect(staffAtt.body.data[0].workingMinutes).toBe(480);

    // School B cannot see School A biometric devices or staff attendance
    const schoolBDevices = await request(app)
      .get('/api/v1/biometric/devices')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBDevices.body.data.length).toBe(0);

    // Test Local Agent OfflineEventQueue outage & retry recovery
    const tempQueueFile = path.join(os.tmpdir(), `sms-bio-queue-${Date.now()}.json`);
    const offlineQueue = new OfflineEventQueue(tempQueueFile);
    await offlineQueue.enqueue([{ biometricCode: '101', punchTime: '2026-12-11T03:00:00.000Z', punchType: 'in' }]);

    const failedFlush = await offlineQueue.flush(async () => {
      throw new Error('Network offline');
    });
    expect(failedFlush.remaining).toBe(1);

    const recoveredFlush = await offlineQueue.flush(async (events) => {
      const res = await request(app)
        .post('/api/v1/biometric/events/ingest')
        .set('Host', schoolA.host)
        .set('X-Device-Id', deviceId)
        .set('X-Device-Secret', apiSecret)
        .send({ events });
      expect(res.status).toBe(201);
    });
    expect(recoveredFlush.flushed).toBe(1);
    expect(recoveredFlush.remaining).toBe(0);
    await fs.unlink(tempQueueFile).catch(() => {});
  });
});
