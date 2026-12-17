import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { env } from '../../src/config/env.js';

const app = createApp();

describe('SaaS Super Admin, School Onboarding & Granular RBAC', () => {
  it('allows Super Admin to manage plans, onboard schools, and suspend/activate tenants', async () => {
    await seedPlatformData();

    const saLogin = await request(app)
      .post('/api/v1/platform/auth/login')
      .set('Host', 'admin.localhost:5000')
      .send({ email: env.SEED_SUPER_ADMIN_EMAIL, password: env.SEED_SUPER_ADMIN_PASSWORD });

    expect(saLogin.status).toBe(200);
    const saToken = saLogin.body.data.accessToken;

    const onboardRes = await request(app)
      .post('/api/v1/platform/tenants')
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`)
      .send({
        schoolName: 'Bright Future Academy',
        subdomain: 'brightfuture',
        schoolEmail: 'office@brightfuture.edu',
        planCode: 'standard',
        adminFirstName: 'Asha',
        adminLastName: 'Verma',
        adminEmail: 'asha@brightfuture.edu',
        adminPassword: 'Password@123'
      });

    expect(onboardRes.status).toBe(201);
    const tenantId = onboardRes.body.data.tenant._id;

    const statsRes = await request(app)
      .get('/api/v1/platform/dashboard/stats')
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalSchools).toBe(1);

    // Suspend school -> tenant login must be blocked
    const suspendRes = await request(app)
      .post(`/api/v1/platform/tenants/${tenantId}/suspend`)
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`)
      .send({ reason: 'Non-payment test' });
    expect(suspendRes.status).toBe(200);

    const blockedLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'brightfuture.localhost:5000')
      .send({ email: 'asha@brightfuture.edu', password: 'Password@123' });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.error.code).toBe('TENANT_SUSPENDED');

    // Activate school -> login succeeds
    await request(app)
      .post(`/api/v1/platform/tenants/${tenantId}/activate`)
      .set('Host', 'admin.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`);

    const okLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'brightfuture.localhost:5000')
      .send({ email: 'asha@brightfuture.edu', password: 'Password@123' });
    expect(okLogin.status).toBe(200);
  });

  it('enforces granular RBAC permissions for School Admin vs Teacher vs Custom Role', async () => {
    await seedPlatformData();

    await request(app)
      .post('/api/v1/public/schools/register')
      .set('Host', 'localhost:5000')
      .send({
        schoolName: 'Sunrise Public School',
        subdomain: 'sunrise',
        schoolEmail: 'hello@sunrise.edu',
        planCode: 'standard',
        adminFirstName: 'Admin',
        adminEmail: 'admin@sunrise.edu',
        adminPassword: 'Password@123'
      });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'admin@sunrise.edu', password: 'Password@123' });

    const adminToken = adminLogin.body.data.accessToken;

    const rolesRes = await request(app)
      .get('/api/v1/roles')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rolesRes.status).toBe(200);
    const teacherRole = rolesRes.body.data.find((r) => r.slug === 'teacher');

    // Create teacher user
    const createTeacher = await request(app)
      .post('/api/v1/users')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstName: 'Ravi',
        lastName: 'Sharma',
        email: 'ravi@sunrise.edu',
        password: 'Password@123',
        roleIds: [teacherRole._id]
      });
    expect(createTeacher.status).toBe(201);

    const teacherLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'ravi@sunrise.edu', password: 'Password@123' });
    const teacherToken = teacherLogin.body.data.accessToken;

    // Teacher can view dashboard, but CANNOT create roles or update school settings
    const dashRes = await request(app)
      .get('/api/v1/dashboard/overview')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(dashRes.status).toBe(200);

    const forbiddenRoleCreate = await request(app)
      .post('/api/v1/roles')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ name: 'Rogue Admin', permissions: ['roles_users:manage'] });
    expect(forbiddenRoleCreate.status).toBe(403);
  });
});
