import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';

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

describe('School Default Master Data Seeding', () => {
  it('seeds every seedable module individually and idempotently on a standard all-features school', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('oakridge', 'admin@oakridge.edu', 'standard');

    const endpoints = [
      { post: '/api/v1/academic-sessions/seed-defaults', get: '/api/v1/academic-sessions' },
      { post: '/api/v1/classes/seed-defaults', get: '/api/v1/classes' },
      { post: '/api/v1/subjects/seed-defaults', get: '/api/v1/subjects' },
      { post: '/api/v1/periods/seed-defaults', get: '/api/v1/periods' },
      { post: '/api/v1/holidays/seed-defaults', get: '/api/v1/holidays' },
      { post: '/api/v1/roles/seed-defaults', get: '/api/v1/roles' },
      { post: '/api/v1/fees/categories/seed-defaults', get: '/api/v1/fees/categories' },
      { post: '/api/v1/accounts/seed-defaults', get: '/api/v1/accounts' },
      { post: '/api/v1/expense-categories/seed-defaults', get: '/api/v1/expense-categories' },
      { post: '/api/v1/inventory/categories/seed-defaults', get: '/api/v1/inventory/categories' },
      { post: '/api/v1/grading-systems/seed-defaults', get: '/api/v1/grading-systems' }
    ];

    // Add 1 custom teacher first, then verify /teachers/seed-defaults tops up to 20 idempotently
    const customEmp = await request(app)
      .post('/api/v1/employees')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        employeeCode: 'EMP001',
        firstName: 'Custom',
        lastName: 'Teacher',
        gender: 'male',
        phone: '+91-9800000001',
        designation: 'Teacher',
        staffType: 'teaching'
      });
    expect(customEmp.status).toBe(201);

    const seedTeachers1 = await request(app)
      .post('/api/v1/teachers/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(seedTeachers1.status).toBe(201);
    expect(seedTeachers1.body.data.createdCount).toBe(19);
    expect(seedTeachers1.body.data.totalTeachersCount).toBe(20);

    const seedTeachers2 = await request(app)
      .post('/api/v1/teachers/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(seedTeachers2.status).toBe(201);
    expect(seedTeachers2.body.data.createdCount).toBe(0);
    expect(seedTeachers2.body.data.totalTeachersCount).toBe(20);

    const teachersListRes = await request(app)
      .get('/api/v1/teachers')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(teachersListRes.status).toBe(200);
    expect(teachersListRes.body.data.length).toBe(20);

    for (const ep of endpoints) {
      const firstSeed = await request(app)
        .post(ep.post)
        .set('Host', schoolA.host)
        .set('Authorization', `Bearer ${schoolA.token}`);
      expect(firstSeed.status).toBe(201);
      expect(firstSeed.body.data).toBeTruthy();

      const secondSeed = await request(app)
        .post(ep.post)
        .set('Host', schoolA.host)
        .set('Authorization', `Bearer ${schoolA.token}`);
      expect([200, 201]).toContain(secondSeed.status);

      const listRes = await request(app)
        .get(ep.get)
        .set('Host', schoolA.host)
        .set('Authorization', `Bearer ${schoolA.token}`);
      expect(listRes.status).toBe(200);
      const list = Array.isArray(listRes.body.data)
        ? listRes.body.data
        : (listRes.body.data?.items || []);
      expect(list.length).toBeGreaterThan(0);
    }

    // Seed students across all 11 classes (Nursery-Class 8) & Sections A/B idempotently
    const seedStu1 = await request(app)
      .post('/api/v1/students/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ studentsPerSection: 2 });
    expect(seedStu1.status).toBe(201);
    expect(seedStu1.body.data.createdCount).toBe(44); // 11 classes * 2 sections * 2
    expect(seedStu1.body.data.sectionsCreatedCount).toBe(11);
    expect(seedStu1.body.data.totalStudentsCount).toBe(44);

    const seedStu2 = await request(app)
      .post('/api/v1/students/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({ studentsPerSection: 2 });
    expect(seedStu2.status).toBe(201);
    expect(seedStu2.body.data.createdCount).toBe(0);
    expect(seedStu2.body.data.totalStudentsCount).toBe(44);

    const stuListRes = await request(app)
      .get('/api/v1/students?limit=100')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(stuListRes.status).toBe(200);
    expect(stuListRes.body.data.length).toBe(44);
    const distinctClasses = new Set(stuListRes.body.data.map((s) => s.currentClassId?.code));
    const distinctSections = new Set(stuListRes.body.data.map((s) => s.currentSectionId?.name));
    expect(distinctClasses.size).toBe(11);
    expect(distinctSections.has('A')).toBe(true);
    expect(distinctSections.has('B')).toBe(true);
  });

  it('seeds all school defaults in one call, is idempotent, enforces RBAC, and preserves tenant isolation', async () => {
    await seedPlatformData();
    const schoolA = await setupSchool('riverdale', 'admin@riverdale.edu', 'standard');
    const schoolB = await setupSchool('hillcrest', 'admin@hillcrest.edu', 'standard');

    // Seed School A via unified endpoint
    const seedA1 = await request(app)
      .post('/api/v1/school/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(seedA1.status).toBe(201);
    expect(seedA1.body.data.sessionsCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.classesCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.subjectsCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.periodsCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.holidaysCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.feeCategoriesCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.accountsCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.expenseCategoriesCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.inventoryCategoriesCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.gradingSystemsCreated).toBeGreaterThan(0);
    expect(seedA1.body.data.teachersCreated).toBe(20);
    expect(seedA1.body.data.studentsCreated).toBe(66);

    // Repeat call on School A creates zero duplicates
    const seedA2 = await request(app)
      .post('/api/v1/school/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    expect(seedA2.status).toBe(201);
    expect(seedA2.body.data.sessionsCreated).toBe(0);
    expect(seedA2.body.data.classesCreated).toBe(0);
    expect(seedA2.body.data.subjectsCreated).toBe(0);
    expect(seedA2.body.data.periodsCreated).toBe(0);
    expect(seedA2.body.data.holidaysCreated).toBe(0);
    expect(seedA2.body.data.rolesCreated).toBe(0);
    expect(seedA2.body.data.feeCategoriesCreated).toBe(0);
    expect(seedA2.body.data.accountsCreated).toBe(0);
    expect(seedA2.body.data.expenseCategoriesCreated).toBe(0);
    expect(seedA2.body.data.inventoryCategoriesCreated).toBe(0);
    expect(seedA2.body.data.gradingSystemsCreated).toBe(0);
    expect(seedA2.body.data.teachersCreated).toBe(0);
    expect(seedA2.body.data.studentsCreated).toBe(0);

    // School B remains completely unseeded until it triggers its own seed
    const bClassesBefore = await request(app)
      .get('/api/v1/classes')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(bClassesBefore.status).toBe(200);
    expect(bClassesBefore.body.data.length).toBe(0);

    const seedB = await request(app)
      .post('/api/v1/school/seed-defaults')
      .set('Host', schoolB.host)
      .set('Authorization', `Bearer ${schoolB.token}`);
    expect(seedB.status).toBe(201);
    expect(seedB.body.data.classesCreated).toBe(seedA1.body.data.classesCreated);
    expect(seedB.body.data.feeCategoriesCreated).toBe(seedA1.body.data.feeCategoriesCreated);

    // RBAC check: teacher user in School A cannot run school-wide or fee seeding
    const rolesRes = await request(app)
      .get('/api/v1/roles')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`);
    const teacherRole = rolesRes.body.data.find((r) => r.slug === 'teacher');
    expect(teacherRole).toBeTruthy();

    const createTeacher = await request(app)
      .post('/api/v1/users')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${schoolA.token}`)
      .send({
        firstName: 'Tina',
        lastName: 'Teacher',
        email: 'tina@riverdale.edu',
        password: 'Password@123',
        roleIds: [teacherRole._id]
      });
    expect(createTeacher.status).toBe(201);

    const teacherLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', schoolA.host)
      .send({ email: 'tina@riverdale.edu', password: 'Password@123' });
    const teacherToken = teacherLogin.body.data.accessToken;

    const blockedSeed = await request(app)
      .post('/api/v1/school/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(blockedSeed.status).toBe(403);

    const blockedFeeSeed = await request(app)
      .post('/api/v1/fees/categories/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(blockedFeeSeed.status).toBe(403);

    const blockedTeacherSeed = await request(app)
      .post('/api/v1/teachers/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(blockedTeacherSeed.status).toBe(403);

    const blockedStudentSeed = await request(app)
      .post('/api/v1/students/seed-defaults')
      .set('Host', schoolA.host)
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(blockedStudentSeed.status).toBe(403);
  });
});
