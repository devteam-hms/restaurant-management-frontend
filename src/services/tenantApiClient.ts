import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';
import { ensureFreshAccessToken, isTokenExpiredOrExpiring } from '@/lib/jwt';
import { TokenResponse } from '@/types/auth';

export const TENANT_API_BASE_URL =
  import.meta.env.VITE_TENANT_API_BASE_URL || 'https://api.fastteamdev.space/tenant/api/v1';

const AUTH_REFRESH_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export interface TenantRequestConfig extends InternalAxiosRequestConfig {
  _skipAuth?: boolean;
  _tenantRetry?: boolean;
}

interface ApiStatusEnvelope {
  status?: string;
  message?: string | null;
  data?: unknown;
}

/**
 * Dedicated isolated HTTP client exclusively for Tenant & Organization Management APIs (`/tenants/*`).
 * Never imports or reuses `apiClient`, `roleApiClient`, or `userApiClient`.
 */
export const tenantApiClient: AxiosInstance = axios.create({
  baseURL: TENANT_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 20000,
});

let isTenantTokenRefreshing = false;
let tenantRefreshQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const flushTenantRefreshQueue = (error: unknown, newToken: string | null = null) => {
  tenantRefreshQueue.forEach((pending) => {
    if (error) {
      pending.reject(error);
    } else if (newToken) {
      pending.resolve(newToken);
    }
  });
  tenantRefreshQueue = [];
};

tenantApiClient.interceptors.request.use(
  async (config: TenantRequestConfig) => {
    // Public registration must NOT automatically attach stale/unrelated user tokens
    if (config._skipAuth) {
      if (config.headers && 'Authorization' in config.headers) {
        delete (config.headers as Record<string, unknown>).Authorization;
      }
      return config;
    }

    const token = await ensureFreshAccessToken(AUTH_REFRESH_BASE_URL);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

tenantApiClient.interceptors.response.use(
  (response) => {
    const payload = response.data as ApiStatusEnvelope | undefined;
    if (
      payload &&
      typeof payload === 'object' &&
      typeof payload.status === 'string' &&
      ['fail', 'error'].includes(payload.status.toLowerCase())
    ) {
      const apiErr = new Error(payload.message || 'Unable to complete organization request.');
      (apiErr as any).response = response;
      return Promise.reject(apiErr);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as TenantRequestConfig | undefined;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    // Never trigger refresh/logout on public registration calls
    if (status === 401 && originalRequest._skipAuth) {
      return Promise.reject(error);
    }

    const corsMaskedExpiredAuth =
      !error.response &&
      !originalRequest._skipAuth &&
      isTokenExpiredOrExpiring(TokenStorage.getAccessToken());
    if ((status === 401 || corsMaskedExpiredAuth) && !originalRequest._tenantRetry) {
      if (isTenantTokenRefreshing) {
        return new Promise((resolve, reject) => {
          tenantRefreshQueue.push({
            resolve: (token: string) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
              }
              resolve(tenantApiClient(originalRequest));
            },
            reject: (err) => reject(err),
          });
        });
      }

      const refreshToken = TokenStorage.getRefreshToken();
      if (!refreshToken) {
        TokenStorage.clearAll();
        TokenStorage.notifyAuthExpired();
        return Promise.reject(error);
      }

      originalRequest._tenantRetry = true;
      isTenantTokenRefreshing = true;

      try {
        const refreshRes = await axios.post<TokenResponse>(
          `${AUTH_REFRESH_BASE_URL}/auth/refresh`,
          { refresh_token: refreshToken },
          { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
        );

        const newToken = refreshRes.data?.access_token;
        if (!newToken) {
          throw new Error('Token refresh failed.');
        }

        TokenStorage.setAccessToken(newToken, refreshRes.data.expires_in);
        if (refreshRes.data.refresh_token) {
          TokenStorage.setRefreshToken(
            refreshRes.data.refresh_token,
            refreshRes.data.refresh_expires_in || 604800
          );
        }

        flushTenantRefreshQueue(null, newToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }
        return tenantApiClient(originalRequest);
      } catch (refreshErr) {
        flushTenantRefreshQueue(refreshErr, null);
        TokenStorage.clearAll();
        TokenStorage.notifyAuthExpired();
        return Promise.reject(refreshErr);
      } finally {
        isTenantTokenRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractTenantApiErrorMessage(err: unknown): string {
  if (!err) return 'Something went wrong with your organization request.';

  const axiosErr = err as AxiosError<any> & { message?: string };
  if (axiosErr.code === 'ERR_NETWORK' || !axiosErr.response) {
    if (axiosErr.message && axiosErr.message !== 'Network Error') {
      return axiosErr.message;
    }
    return 'Unable to reach the organization service right now. Please check your connection and try again.';
  }

  const status = axiosErr.response.status;
  const data = axiosErr.response.data;

  const backendMsg =
    (typeof data?.message === 'string' && data.message.trim()) ||
    (typeof data?.detail === 'string' && data.detail.trim()) ||
    (typeof data?.error === 'string' && data.error.trim()) ||
    (Array.isArray(data?.errors) &&
      data.errors
        .map((item: any) => item?.message || item?.msg || (typeof item === 'string' ? item : ''))
        .filter(Boolean)
        .join(', ')) ||
    (typeof data === 'string' && data.trim()) ||
    '';

  if (status === 401) {
    return (
      backendMsg ||
      'Authorization is required by the organization service. Please sign in or confirm public onboarding access on the backend.'
    );
  }
  if (status === 403) {
    return (
      backendMsg ||
      'You do not have permission to view or change this organization.'
    );
  }
  if (status === 404) {
    return backendMsg || 'Organization profile could not be found.';
  }
  if (status === 409) {
    return (
      backendMsg ||
      'An organization or administrator account with these details already exists.'
    );
  }
  if (status === 400 || status === 422) {
    return (
      backendMsg ||
      'Some organization details need attention. Please review the highlighted fields.'
    );
  }
  if (status >= 500) {
    return backendMsg || 'The organization service encountered an unexpected error. Please try again.';
  }

  return backendMsg || axiosErr.message || 'Could not complete the organization request.';
}
