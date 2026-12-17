const BASE_DOMAIN = (import.meta.env.VITE_BASE_DOMAIN || 'localhost').toLowerCase();
const ADMIN_SUBDOMAIN = (import.meta.env.VITE_ADMIN_SUBDOMAIN || 'admin').toLowerCase();

const SINGLE_ORIGIN_FREE_SUFFIXES = [
  '.vercel.app',
  '.netlify.app',
  '.onrender.com',
  '.pages.dev',
  '.railway.app',
  '.fly.dev'
];

export function isSingleOriginHost(hostname = window.location.hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1') return true;
  if (host === BASE_DOMAIN || host === `www.${BASE_DOMAIN}`) return true;
  return SINGLE_ORIGIN_FREE_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function getPersistedSessionContext() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('sms_auth_session');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken) return null;
    if (parsed.realm === 'platform') return ADMIN_SUBDOMAIN;
    if (parsed.realm === 'tenant' && parsed.tenant?.subdomain) {
      return String(parsed.tenant.subdomain).toLowerCase();
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveFrontendContext(hostname = window.location.hostname) {
  const host = String(hostname).toLowerCase();

  // Support query/storage tenant switching on localhost & single-origin free cloud hosts (Vercel, Netlify, Render)
  if (isSingleOriginHost(host)) {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const queryTenant = params ? params.get('tenant') : null;
    if (queryTenant && typeof window !== 'undefined') {
      const normalizedQuery = queryTenant.trim().toLowerCase();
      if (normalizedQuery === 'public') {
        window.sessionStorage.removeItem('dev_subdomain_override');
        return { realm: 'public', subdomain: null };
      }
      window.sessionStorage.setItem('dev_subdomain_override', normalizedQuery);
    }

    const override =
      queryTenant ||
      (typeof window !== 'undefined' ? window.sessionStorage.getItem('dev_subdomain_override') : null) ||
      getPersistedSessionContext();

    if (override) {
      const normalized = override.trim().toLowerCase();
      if (normalized === ADMIN_SUBDOMAIN) {
        return { realm: 'platform', subdomain: ADMIN_SUBDOMAIN };
      }
      return { realm: 'tenant', subdomain: normalized };
    }
    return { realm: 'public', subdomain: null };
  }

  if (host === `${ADMIN_SUBDOMAIN}.${BASE_DOMAIN}` || host.startsWith(`${ADMIN_SUBDOMAIN}.`)) {
    return { realm: 'platform', subdomain: ADMIN_SUBDOMAIN };
  }

  const suffix = `.${BASE_DOMAIN}`;
  if (host.endsWith(suffix)) {
    const sub = host.slice(0, -suffix.length);
    if (sub && !sub.includes('.')) {
      return { realm: 'tenant', subdomain: sub };
    }
  }

  const parts = host.split('.');
  if (parts.length >= 2 && parts[0] !== 'www') {
    return { realm: 'tenant', subdomain: parts[0] };
  }

  return { realm: 'public', subdomain: null };
}

export function buildSubdomainUrl(subdomain, path = '/login') {
  const cleanSub = String(subdomain || '').trim().toLowerCase();
  const { protocol, port, hostname, origin } = window.location;
  if (isSingleOriginHost(hostname)) {
    if (!cleanSub) return `${origin}${path}`;
    const sep = path.includes('?') ? '&' : '?';
    return `${origin}${path}${sep}tenant=${encodeURIComponent(cleanSub)}`;
  }
  const portSegment = port ? `:${port}` : '';
  return `${protocol}//${cleanSub}.${BASE_DOMAIN}${portSegment}${path}`;
}
