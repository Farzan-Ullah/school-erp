import { createSlice } from '@reduxjs/toolkit';
import { isSingleOriginHost } from '../utils/tenantContext.js';

const STORAGE_KEY = 'sms_auth_session';

function getAuthStorage() {
  if (typeof window === 'undefined') return null;
  // On single-origin hosts (e.g. *.vercel.app, localhost), isolate sessions per tab via sessionStorage
  // so opening the bare link in a new tab does not auto-open the previously logged-in tenant.
  return isSingleOriginHost() ? window.sessionStorage : window.localStorage;
}

function loadInitialSession() {
  try {
    const storage = getAuthStorage();
    if (!storage) return null;
    if (isSingleOriginHost()) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const persisted = typeof window !== 'undefined' ? loadInitialSession() : null;

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    realm: persisted?.realm || null,
    accessToken: persisted?.accessToken || null,
    refreshToken: persisted?.refreshToken || null,
    user: persisted?.user || null,
    tenant: persisted?.tenant || null,
    roles: persisted?.roles || [],
    permissions: persisted?.permissions || []
  },
  reducers: {
    setSession(state, action) {
      const { realm, accessToken, refreshToken, user, tenant = null, roles = [], permissions = [] } =
        action.payload;
      state.realm = realm;
      state.accessToken = accessToken;
      state.refreshToken = refreshToken;
      state.user = user;
      state.tenant = tenant;
      state.roles = roles;
      state.permissions = permissions;
      getAuthStorage()?.setItem(
        STORAGE_KEY,
        JSON.stringify({ realm, accessToken, refreshToken, user, tenant, roles, permissions })
      );
    },
    updateTokens(state, action) {
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      const existing = loadInitialSession() || {};
      getAuthStorage()?.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...existing,
          accessToken: state.accessToken,
          refreshToken: state.refreshToken
        })
      );
    },
    clearSession(state) {
      state.realm = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.user = null;
      state.tenant = null;
      state.roles = [];
      state.permissions = [];
      getAuthStorage()?.removeItem(STORAGE_KEY);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    }
  }
});

export const { setSession, updateTokens, clearSession } = authSlice.actions;
export default authSlice.reducer;
