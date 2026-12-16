import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';
import {
  ensureFreshAccessToken,
  isTokenExpiredOrExpiring,
  refreshAccessTokenSingleFlight,
} from '@/lib/jwt';
import { RoleApiResponse } from '@/types/role';
import { attachGetDeduplication } from './httpDedupe';

export const ROLE_API_BASE_URL =
  import.meta.env.VITE_ROLE_API_BASE_URL || 'https://api.fastteamdev.space/user/api/v1';

const AUTH_REFRESH_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

/**
 * Completely isolated HTTP client exclusively for Custom Role Management APIs.
 * Does not reuse or share state/interceptors with the global `apiClient`.
 */
export const roleApiClient: AxiosInstance = axios.create({
  baseURL: ROLE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 20000,
});

attachGetDeduplication(roleApiClient, 'role');

// Isolated request interceptor: proactively refresh expiring tokens & attach Bearer token
roleApiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await ensureFreshAccessToken(AUTH_REFRESH_BASE_URL);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Isolated response interceptor: unwrap fail envelopes & handle 401 refresh safely
roleApiClient.interceptors.response.use(
  (response) => {
    const payload = response.data as Partial<RoleApiResponse> | undefined;
    if (
      payload &&
      typeof payload === 'object' &&
      typeof payload.status === 'string' &&
      ['fail', 'error'].includes(payload.status.toLowerCase())
    ) {
      const apiErr = new Error(payload.message || 'Role API returned an error response.');
      (apiErr as any).response = response;
      return Promise.reject(apiErr);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _roleRetry?: boolean }) | undefined;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const corsMaskedExpiredAuth =
      !error.response && isTokenExpiredOrExpiring(TokenStorage.getAccessToken());
    if ((status === 401 || corsMaskedExpiredAuth) && !originalRequest._roleRetry) {
      originalRequest._roleRetry = true;
      try {
        const newToken = await refreshAccessTokenSingleFlight(AUTH_REFRESH_BASE_URL);
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }
        return roleApiClient(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Extract clear, actionable error messages from Role API responses without exposing raw Axios internals.
 */
export function extractRoleApiErrorMessage(
  error: unknown,
  fallback = 'Unable to process role request. Please try again.'
): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as any;

    // FastAPI 422 validation errors
    if (status === 422 && Array.isArray(data?.detail)) {
      return data.detail
        .map((item: any) => {
          const field = Array.isArray(item.loc)
            ? item.loc.filter((part: unknown) => part !== 'body').join('.')
            : '';
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .filter(Boolean)
        .join('; ');
    }

    // Standard { status, message, data } or { detail } payload messages
    if (typeof data?.message === 'string' && data.message.trim()) {
      if (status === 401) {
        return 'Your session is missing, invalid, or expired. Please sign in again to manage roles.';
      }
      if (status === 403) {
        return data.message;
      }
      return data.message;
    }

    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return data.detail;
    }

    if (Array.isArray(data?.errors) && data.errors.length > 0) {
      return data.errors.map((e: any) => e?.message || String(e)).join('; ');
    }

    if (status === 400) {
      return 'Invalid role details provided. Please check the role name, description, and selected permissions.';
    }
    if (status === 401) {
      return 'Authentication required or session expired. Please sign in again.';
    }
    if (status === 403) {
      return 'Access denied: You do not have permission to manage roles for this tenant.';
    }
    if (status === 404) {
      return 'The requested role could not be found or may have already been deleted.';
    }
    if (status === 409) {
      return 'A role with this name already exists in your tenant.';
    }
    if (status && status >= 500) {
      return 'The Role Management service encountered a server error. Please try again shortly.';
    }

    if (error.code === 'ECONNABORTED') {
      return 'Role service request timed out. Please verify your connection and retry.';
    }
    if (error.code === 'ERR_NETWORK' || !error.response) {
      return 'Unable to reach Role Management service or authorization was blocked by the server (CORS / 401). Please sign in again or verify Role service access.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
