import { describe, expect, it, beforeEach } from 'vitest';
import { isSingleOriginHost, resolveFrontendContext } from '../utils/tenantContext.js';

describe('resolveFrontendContext', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('resolves apex localhost to public realm', () => {
    expect(resolveFrontendContext('localhost')).toEqual({ realm: 'public', subdomain: null });
  });

  it('resolves admin subdomain to platform realm', () => {
    expect(resolveFrontendContext('admin.localhost')).toEqual({ realm: 'platform', subdomain: 'admin' });
  });

  it('resolves school subdomain to tenant realm', () => {
    expect(resolveFrontendContext('sunrise.localhost')).toEqual({ realm: 'tenant', subdomain: 'sunrise' });
  });

  it('supports free single-origin cloud hosts such as vercel.app and onrender.com', () => {
    expect(isSingleOriginHost('mysms.vercel.app')).toBe(true);
    expect(resolveFrontendContext('mysms.vercel.app')).toEqual({ realm: 'public', subdomain: null });
    window.sessionStorage.setItem('dev_subdomain_override', 'greenfield');
    expect(resolveFrontendContext('mysms.vercel.app')).toEqual({
      realm: 'tenant',
      subdomain: 'greenfield'
    });
    window.sessionStorage.setItem('dev_subdomain_override', 'admin');
    expect(resolveFrontendContext('mysms.vercel.app')).toEqual({
      realm: 'platform',
      subdomain: 'admin'
    });
  });

  it('does not fall back to a persisted localStorage auth session on single-origin hosts', () => {
    window.localStorage.setItem(
      'sms_auth_session',
      JSON.stringify({
        realm: 'tenant',
        accessToken: 'stale-token',
        tenant: { subdomain: 'sunrise' }
      })
    );
    expect(resolveFrontendContext('mysms.vercel.app')).toEqual({ realm: 'public', subdomain: null });
    expect(resolveFrontendContext('localhost')).toEqual({ realm: 'public', subdomain: null });
  });
});
