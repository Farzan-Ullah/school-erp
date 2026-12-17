import axios from 'axios';
import { store } from '../app/store.js';
import { clearSession, updateTokens } from '../app/authSlice.js';
import { resolveFrontendContext } from '../utils/tenantContext.js';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  timeout: 65000,
  headers: {
    'Content-Type': 'application/json'
  }
});

let refreshPromise = null;

apiClient.interceptors.request.use((config) => {
  const { auth } = store.getState();
  const { realm, subdomain } = resolveFrontendContext();

  if (auth.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  if (realm === 'tenant' && subdomain) {
    config.headers['X-Tenant-Subdomain'] = subdomain;
  } else if (realm === 'platform') {
    config.headers['X-Tenant-Subdomain'] = 'admin';
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      const { auth } = store.getState();
      if (!auth.refreshToken) {
        store.dispatch(clearSession());
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          const refreshPath =
            auth.realm === 'platform' ? '/platform/auth/refresh' : '/auth/refresh';
          const { realm, subdomain } = resolveFrontendContext();
          refreshPromise = axios
            .post(
              `${baseURL}${refreshPath}`,
              { refreshToken: auth.refreshToken },
              {
                headers:
                  realm === 'tenant' && subdomain
                    ? { 'X-Tenant-Subdomain': subdomain }
                    : realm === 'platform'
                      ? { 'X-Tenant-Subdomain': 'admin' }
                      : {}
              }
            )
            .then((res) => {
              const { accessToken, refreshToken } = res.data.data;
              store.dispatch(updateTokens({ accessToken, refreshToken }));
              return accessToken;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const newAccessToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        store.dispatch(clearSession());
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong') {
  return error?.response?.data?.error?.message || error?.message || fallback;
}
