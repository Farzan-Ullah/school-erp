import { env } from '../config/env.js';
import { Tenant } from '../modules/tenants/tenant.model.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';

function stripPort(hostHeader = '') {
  return String(hostHeader).split(':')[0].trim().toLowerCase();
}

export function extractDomainContext(hostname) {
  for (const base of env.TRUSTED_BASE_DOMAINS) {
    if (hostname === base || hostname === `www.${base}`) {
      return { trusted: true, baseDomain: base, subdomain: null };
    }
    const suffix = `.${base}`;
    if (hostname.endsWith(suffix)) {
      const sub = hostname.slice(0, -suffix.length);
      if (sub && !sub.includes('.')) {
        return { trusted: true, baseDomain: base, subdomain: sub };
      }
    }
  }
  return { trusted: false, baseDomain: null, subdomain: null };
}

const SHARED_PAAS_SUFFIXES = ['.vercel.app', '.netlify.app', '.onrender.com', '.pages.dev', '.railway.app', '.fly.dev'];

function isSharedPaasHost(hostname = '') {
  return SHARED_PAAS_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

export async function resolveHostContext(req, _res, next) {
  try {
    const rawHost = req.headers.host || req.hostname || '';
    const hostname = stripPort(rawHost);
    const domainInfo = extractDomainContext(hostname);

    if (!domainInfo.trusted) {
      return next(badRequest('Untrusted hostname', null, 'UNTRUSTED_HOST'));
    }

    let resolvedSubdomain = domainInfo.subdomain;
    const headerSubdomain = req.headers['x-tenant-subdomain']
      ? String(req.headers['x-tenant-subdomain']).trim().toLowerCase()
      : null;

    // Allow api.<baseDomain>, shared PaaS hostnames, or localhost apex to receive explicit subdomain header
    if ((!resolvedSubdomain || resolvedSubdomain === env.API_SUBDOMAIN || isSharedPaasHost(hostname)) && headerSubdomain) {
      // Cross-check Origin header if browser sent one on a dedicated wildcard custom domain
      const origin = req.headers.origin;
      if (origin) {
        try {
          const originHost = stripPort(new URL(origin).host);
          const originInfo = extractDomainContext(originHost);
          if (
            !isSharedPaasHost(originHost) &&
            originInfo.subdomain &&
            originInfo.subdomain !== env.API_SUBDOMAIN &&
            originInfo.subdomain !== headerSubdomain
          ) {
            return next(forbidden('Origin subdomain mismatch', 'SUBDOMAIN_ORIGIN_MISMATCH'));
          }
        } catch {
          return next(badRequest('Invalid Origin header', null, 'INVALID_ORIGIN'));
        }
      }
      resolvedSubdomain = headerSubdomain;
    }

    if (resolvedSubdomain === env.ADMIN_SUBDOMAIN) {
      req.realm = 'platform';
      req.tenant = null;
      return next();
    }

    if (!resolvedSubdomain || resolvedSubdomain === env.API_SUBDOMAIN) {
      req.realm = 'public';
      req.tenant = null;
      return next();
    }

    const tenant = await Tenant.findOne({ subdomain: resolvedSubdomain }).lean();
    if (!tenant) {
      return next(notFound(`School "${resolvedSubdomain}" not found`, 'TENANT_NOT_FOUND'));
    }

    req.realm = 'tenant';
    req.tenant = tenant;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requirePlatformRealm(req, _res, next) {
  if (req.realm === 'tenant') {
    return next(forbidden('Platform endpoints cannot be accessed from a school subdomain', 'PLATFORM_REALM_REQUIRED'));
  }
  if (req.realm !== 'platform' && env.NODE_ENV === 'production') {
    return next(forbidden('Admin subdomain required', 'PLATFORM_REALM_REQUIRED'));
  }
  return next();
}

export function requireActiveTenant(req, _res, next) {
  if (req.realm !== 'tenant' || !req.tenant) {
    return next(badRequest('Valid school subdomain is required', null, 'TENANT_CONTEXT_REQUIRED'));
  }
  if (req.tenant.status === 'suspended' || req.tenant.status === 'deactivated') {
    return next(
      forbidden(
        `This school account is currently ${req.tenant.status}. Please contact platform support.`,
        'TENANT_SUSPENDED'
      )
    );
  }
  return next();
}
