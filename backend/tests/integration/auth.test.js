import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';
import { env } from '../../src/config/env.js';

const app = createApp();

async function setupSchool(subdomain = 'sunrise', adminEmail = 'admin@sunrise.edu') {
  await seedPlatformData();
  const provisioned = await provisionSchoolTenant({
    schoolName: `${subdomain} Public School`,
    subdomain,
    schoolEmail: `info@${subdomain}.edu`,
    planCode: 'standard',
    adminFirstName: 'Principal',
    adminLastName: 'One',
    adminEmail,
    adminPassword: 'Password@123'
  });
  return provisioned;
}

describe('Tenant Authentication & Refresh Token Rotation', () => {
  it('logs in with valid credentials and rejects invalid password', async () => {
    await setupSchool('sunrise', 'principal@sunrise.edu');

    const badRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu', password: 'WrongPassword' });

    expect(badRes.status).toBe(401);

    const goodRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu', password: 'Password@123' });

    expect(goodRes.status).toBe(200);
    expect(goodRes.body.data.accessToken).toBeTruthy();
    expect(goodRes.body.data.refreshToken).toBeTruthy();
    expect(goodRes.body.data.tenant.subdomain).toBe('sunrise');
    expect(goodRes.body.data.permissions).toContain('roles_users:create');
  });

  it('rejects expired access tokens', async () => {
    const { adminUser, tenant } = await setupSchool('sunrise', 'principal@sunrise.edu');
    const expiredToken = jwt.sign(
      { sub: String(adminUser.id), tenantId: String(tenant._id), realm: 'tenant', tokenVersion: 0 },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
  });

  it('rotates refresh tokens and revokes the entire family upon token reuse', async () => {
    await setupSchool('sunrise', 'principal@sunrise.edu');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu', password: 'Password@123' });

    const refresh1 = loginRes.body.data.refreshToken;

    const rotRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Host', 'sunrise.localhost:5000')
      .send({ refreshToken: refresh1 });

    expect(rotRes.status).toBe(200);
    const refresh2 = rotRes.body.data.refreshToken;
    expect(refresh2).not.toBe(refresh1);

    // Reusing refresh1 must fail AND revoke refresh2!
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Host', 'sunrise.localhost:5000')
      .send({ refreshToken: refresh1 });

    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    const compromisedRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Host', 'sunrise.localhost:5000')
      .send({ refreshToken: refresh2 });

    expect(compromisedRes.status).toBe(401);
  });

  it('supports password reset and invalidates prior access tokens', async () => {
    await setupSchool('sunrise', 'principal@sunrise.edu');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu', password: 'Password@123' });

    const oldAccess = loginRes.body.data.accessToken;

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu' });

    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.resetToken;

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .set('Host', 'sunrise.localhost:5000')
      .send({ token: resetToken, newPassword: 'NewPassword@456' });

    expect(resetRes.status).toBe(200);

    // Old token invalidated via tokenVersion increment
    const meWithOldToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${oldAccess}`);
    expect(meWithOldToken.status).toBe(401);

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'principal@sunrise.edu', password: 'NewPassword@456' });
    expect(loginNew.status).toBe(200);
  });
});
