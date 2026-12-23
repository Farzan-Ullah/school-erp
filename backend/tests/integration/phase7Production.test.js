import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';
import { env } from '../../src/config/env.js';

const app = createApp();

async function setupSchool(subdomain, email, planCode = 'standard') {
  const provisioned = await provisionSchoolTenant({
    schoolName: `${subdomain} School`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    planCode,
    adminFirstName: 'Admin',
    adminEmail: email,
    adminPassword: 'Password@123'
  });
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Host', `${subdomain}.localhost:5000`)
    .send({ email, password: 'Password@123' });
  return {
    tenant: provisioned.tenant,
    adminUser: provisioned.adminUser,
    token: loginRes.body.data.accessToken,
    host: `${subdomain}.localhost:5000`
  };
}

describe('Phase 7 Plan Gating, Multi-Channel Notifications & Branded Reports', () => {
  it('provides only Standard plan (2999/mo) with all features unlocked and enforces custom module gating upon upgrade', async () => {
    await seedPlatformData();

    // Super Admin verifies only the Standard plan (2999/mo) is active in public plans
    const publicPlansRes = await request(app).get('/api/v1/public/plans').set('Host', 'localhost:5000');
    expect(publicPlansRes.status).toBe(200);
    expect(publicPlansRes.body.data.length).toBe(1);
    expect(publicPlansRes.body.data[0].code).toBe('standard');
    expect(publicPlansRes.body.data[0].monthlyPrice).toBe(2999);
    expect(publicPlansRes.body.data[0].enabledModules).toEqual(
      expect.arrayContaining(['students', 'academics', 'attendance', 'biometrics', 'fees', 'accounts', 'inventory', 'transport', 'admissions', 'examinations', 'homework', 'reports', 'parent_portal'])
    );

    const saLogin = await request(app)
      .post('/api/v1/platform/auth/login')
      .set('Host', 'admin.localhost:5000')
      .send({ email: env.SEED_SUPER_ADMIN_EMAIL, password: env.SEED_SUPER_ADMIN_PASSWORD });
    const saToken = saLogin.body.data.accessToken;

    // Create a custom restricted plan to verify requireModule gating still enforces plan restrictions
    const restrictedRes = await request(app)
      .post('/api/v1/platform/plans')
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        code: 'limited_custom',
        name: 'Limited Custom',
        monthlyPrice: 999,
        annualPrice: 9990,
        maxStudents: 100,
        maxStaff: 20,
        storageAllowanceBytes: 1024 * 1024 * 1024,
        enabledModules: ['students', 'academics']
      });
    expect(restrictedRes.status).toBe(201);

    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu', 'limited_custom');

    const blockedTransport = await request(app)
      .get('/api/v1/transport/vehicles')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(blockedTransport.status).toBe(403);
    expect(blockedTransport.body.error.code).toBe('MODULE_NOT_IN_PLAN');

    // Upgrade Sunrise to Standard plan (2999/mo) -> unlocks all modules including Transport, Inventory & Biometrics
    const upgradeRes = await request(app)
      .post(`/api/v1/platform/subscriptions/${schoolA.tenant._id}/change-plan`)
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ planCode: 'standard', billingCycle: 'monthly' });
    expect(upgradeRes.status).toBe(200);

    const allowedTransport = await request(app)
      .get('/api/v1/transport/vehicles')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(allowedTransport.status).toBe(200);

    const allowedInventory = await request(app)
      .get('/api/v1/inventory/items')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(allowedInventory.status).toBe(200);

    const allowedBiometric = await request(app)
      .get('/api/v1/biometric/devices')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(allowedBiometric.status).toBe(200);

    // School subdomain tracks its own subscription plan, limits, usage, and SaaS invoices
    const schoolSubRes = await request(app)
      .get('/api/v1/school/subscription')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(schoolSubRes.status).toBe(200);
    expect(schoolSubRes.body.data.school.subdomain).toBe('sunrise');
    expect(schoolSubRes.body.data.plan.code).toBe('standard');
    expect(schoolSubRes.body.data.limits.maxStudents).toBe(2000);
    expect(schoolSubRes.body.data.usage.activeUsers).toBeGreaterThanOrEqual(1);

    // Super Admin tenant details includes student/staff/storage usage metrics
    const tenantDetailsRes = await request(app)
      .get(`/api/v1/platform/tenants/${schoolA.tenant._id}`)
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`);
    expect(tenantDetailsRes.status).toBe(200);
    expect(tenantDetailsRes.body.data.usage).toEqual(
      expect.objectContaining({
        memberCount: expect.any(Number),
        studentCount: expect.any(Number),
        staffCount: expect.any(Number),
        storageUsedBytes: expect.any(Number)
      })
    );
  });

  it('dispatches multi-channel notifications respecting tenant preferences and generates branded PDF/Excel reports with tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('sunrise', 'admin@sunrise.edu', 'standard');
    const schoolB = await setupSchool('greenvalley', 'admin@greenvalley.edu', 'standard');

    // Enable email notifications in School A settings (leave SMS disabled)
    await request(app)
      .patch('/api/v1/school/settings')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        notificationPreferences: {
          inAppEnabled: true,
          emailEnabled: true,
          smsEnabled: false,
          whatsappEnabled: false
        }
      });

    const dispatchRes = await request(app)
      .post('/api/v1/notifications/dispatch')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        recipientUserId: schoolA.adminUser.id,
        recipientEmail: 'admin@sunrise.edu',
        recipientPhone: '9876543210',
        title: 'Fee Due Reminder',
        message: 'Term 1 fees are due this week.',
        type: 'fee_due',
        channels: ['in_app', 'email', 'sms']
      });

    expect(dispatchRes.status).toBe(201);
    const logs = dispatchRes.body.data.logs;
    expect(logs.find((l) => l.channel === 'in_app').status).toBe('sent');
    expect(logs.find((l) => l.channel === 'email').status).toBe('sent');
    expect(logs.find((l) => l.channel === 'sms').status).toBe('skipped');

    // User fetches in-app notifications and marks as read
    const notifList = await request(app)
      .get('/api/v1/notifications')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(notifList.body.data.unreadCount).toBe(1);
    const notifId = notifList.body.data.items[0]._id;

    await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);

    const afterRead = await request(app)
      .get('/api/v1/notifications')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(afterRead.body.data.unreadCount).toBe(0);

    // Seed 1 student in School A for reports
    const sess = await request(app)
      .post('/api/v1/academic-sessions')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });

    const clsRes = await request(app)
      .post('/api/v1/classes/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const class1 = clsRes.body.data[0];

    const secRes = await request(app)
      .get(`/api/v1/sections?classId=${class1._id}`)
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);

    await request(app)
      .post('/api/v1/students')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        admissionNumber: 'REP-001',
        firstName: 'Zoya',
        dob: '2019-01-15',
        gender: 'female',
        currentSessionId: sess.body.data._id,
        currentClassId: class1._id,
        currentSectionId: secRes.body.data[0]._id
      });

    // JSON, XLSX, and PDF exports
    const jsonRep = await request(app)
      .get('/api/v1/reports/students?format=json')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(jsonRep.status).toBe(200);
    expect(jsonRep.body.data.rows.length).toBe(1);

    const xlsxRep = await request(app)
      .get('/api/v1/reports/students?format=xlsx')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsxRep.status).toBe(200);
    expect(xlsxRep.body.toString('utf8', 0, 2)).toBe('PK');

    const pdfRep = await request(app)
      .get('/api/v1/reports/students?format=pdf')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(pdfRep.status).toBe(200);
    expect(pdfRep.body.toString('utf8', 0, 4)).toBe('%PDF');

    // Cross-tenant isolation: School B report returns 0 students and 0 notification logs
    const schoolBRep = await request(app)
      .get('/api/v1/reports/students?format=json')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBRep.body.data.rows.length).toBe(0);

    const schoolBLogs = await request(app)
      .get('/api/v1/notifications/logs')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(schoolBLogs.body.data.length).toBe(0);
  });
});
