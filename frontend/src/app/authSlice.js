import { createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'sms_auth_session';

function loadInitialSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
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
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ realm, accessToken, refreshToken, user, tenant, roles, permissions })
      );
    },
    updateTokens(state, action) {
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      const existing = loadInitialSession() || {};
      window.localStorage.setItem(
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
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }
});

export const { setSession, updateTokens, clearSession } = authSlice.actions;
export default authSlice.reducer;
