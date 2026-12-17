import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { seedPlatformData } from '../../src/database/seedPlatform.js';
import { provisionSchoolTenant } from '../../src/modules/tenants/onboarding.service.js';
import { Role } from '../../src/modules/roles/role.model.js';
import { TenantRepository } from '../../src/repositories/TenantRepository.js';
import { env } from '../../src/config/env.js';

const app = createApp();

describe('Multi-Tenant Data & Auth Isolation', () => {
  it('blocks cross-tenant token usage, object ID manipulation, and realm confusion', async () => {
    await seedPlatformData();

    await provisionSchoolTenant({
      schoolName: 'Sunrise School',
      subdomain: 'sunrise',
      schoolEmail: 'info@sunrise.edu',
      adminFirstName: 'Alice',
      adminEmail: 'alice@sunrise.edu',
      adminPassword: 'Password@123'
    });

    const schoolB = await provisionSchoolTenant({
      schoolName: 'Green Valley School',
      subdomain: 'greenvalley',
      schoolEmail: 'info@greenvalley.edu',
      adminFirstName: 'Bob',
      adminEmail: 'bob@greenvalley.edu',
      adminPassword: 'Password@123'
    });

    const loginA = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'sunrise.localhost:5000')
      .send({ email: 'alice@sunrise.edu', password: 'Password@123' });
    const tokenA = loginA.body.data.accessToken;

    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'greenvalley.localhost:5000')
      .send({ email: 'bob@greenvalley.edu', password: 'Password@123' });
    const tokenB = loginB.body.data.accessToken;

    // 1. School A creates a custom role
    const roleARes = await request(app)
      .post('/api/v1/roles')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Sunrise Bursar', permissions: ['fees:view', 'fees:create'] });
    expect(roleARes.status).toBe(201);
    const roleAId = roleARes.body.data._id;

    // 2. School A token sent to School B subdomain MUST be rejected
    const crossHostRes = await request(app)
      .get('/api/v1/roles')
      .set('Host', 'greenvalley.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(crossHostRes.status).toBe(403);
    expect(crossHostRes.body.error.code).toBe('CROSS_TENANT_FORBIDDEN');

    // 3. School B queries using its own token + manipulated Role ObjectId from School A -> 404 Not Found
    const idorUpdateRes = await request(app)
      .patch(`/api/v1/roles/${roleAId}`)
      .set('Host', 'greenvalley.localhost:5000')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Hacked Role' });
    expect(idorUpdateRes.status).toBe(404);

    const idorDeleteRes = await request(app)
      .delete(`/api/v1/roles/${roleAId}`)
      .set('Host', 'greenvalley.localhost:5000')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(idorDeleteRes.status).toBe(404);

    // 4. School A cannot access School B user via manipulated userId
    const idorUserRes = await request(app)
      .patch(`/api/v1/users/${schoolB.adminUser.id}/status`)
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'suspended' });
    expect(idorUserRes.status).toBe(404);

    // 5. School A cannot access platform routes from tenant subdomain
    const platformFromTenant = await request(app)
      .get('/api/v1/platform/tenants')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(platformFromTenant.status).toBe(403);

    // 6. Super Admin token cannot authenticate as tenant user
    const saLogin = await request(app)
      .post('/api/v1/platform/auth/login')
      .set('Host', 'admin.localhost:5000')
      .send({ email: env.SEED_SUPER_ADMIN_EMAIL, password: env.SEED_SUPER_ADMIN_PASSWORD });
    const saToken = saLogin.body.data.accessToken;

    const saOnTenant = await request(app)
      .get('/api/v1/auth/me')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${saToken}`);
    expect([401, 403]).toContain(saOnTenant.status);

    // 7. Origin subdomain vs X-Tenant-Subdomain mismatch rejected
    const mismatchRes = await request(app)
      .get('/api/v1/school/branding')
      .set('Host', 'api.localhost:5000')
      .set('Origin', 'http://sunrise.localhost:5173')
      .set('X-Tenant-Subdomain', 'greenvalley');
    expect(mismatchRes.status).toBe(403);

    // 8. Database plugin rejects queries without tenantId
    await expect(Role.find({})).rejects.toThrow(/Tenant isolation violation/);
    expect(() => new TenantRepository(Role, null)).toThrow(/requires a valid tenantId/);

    // 9. Verify School A data remains untouched
    const rolesA = await request(app)
      .get('/api/v1/roles')
      .set('Host', 'sunrise.localhost:5000')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(rolesA.body.data.some((r) => r._id === roleAId && r.name === 'Sunrise Bursar')).toBe(true);
  });
});
