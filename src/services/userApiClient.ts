import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';
import { ensureFreshAccessToken, isTokenExpiredOrExpiring } from '@/lib/jwt';
import { TokenResponse } from '@/types/auth';

export const USER_API_BASE_URL =
  import.meta.env.VITE_USER_API_BASE_URL || 'https://api.fastteamdev.space/user/api/v1';

const AUTH_REFRESH_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

interface ApiStatusEnvelope {
  status?: string;
  message?: string | null;
  data?: unknown;
}

/**
 * Dedicated isolated HTTP client exclusively for Tenant User Management APIs (`/users/*`).
 * Does not reuse or share interceptors with the global `apiClient` or `roleApiClient`.
 */
export const userApiClient: AxiosInstance = axios.create({
  baseURL: USER_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 20000,
});

let isUserTokenRefreshing = false;
let userRefreshQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const flushUserRefreshQueue = (error: unknown, newToken: string | null = null) => {
  userRefreshQueue.forEach((pending) => {
    if (error) {
      pending.reject(error);
    } else if (newToken) {
      pending.resolve(newToken);
    }
  });
  userRefreshQueue = [];
};

userApiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await ensureFreshAccessToken(AUTH_REFRESH_BASE_URL);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

userApiClient.interceptors.response.use(
  (response) => {
    const payload = response.data as ApiStatusEnvelope | undefined;
    if (
      payload &&
      typeof payload === 'object' &&
      typeof payload.status === 'string' &&
      ['fail', 'error'].includes(payload.status.toLowerCase())
    ) {
      const apiErr = new Error(payload.message || 'Unable to complete team request.');
      (apiErr as any).response = response;
      return Promise.reject(apiErr);
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _userRetry?: boolean }) | undefined;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const corsMaskedExpiredAuth =
      !error.response && isTokenExpiredOrExpiring(TokenStorage.getAccessToken());
    if ((status === 401 || corsMaskedExpiredAuth) && !originalRequest._userRetry) {
      if (isUserTokenRefreshing) {
        return new Promise((resolve, reject) => {
          userRefreshQueue.push({
            resolve: (token: string) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
              }
              resolve(userApiClient(originalRequest));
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

      originalRequest._userRetry = true;
      isUserTokenRefreshing = true;

      try {
        const { data } = await axios.post<TokenResponse>(
          `${AUTH_REFRESH_BASE_URL}/auth/refresh`,
          { refresh_token: refreshToken },
          { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
        );

        if (!data?.access_token) {
          throw new Error('Session refresh did not return a new sign-in token.');
        }

        TokenStorage.setAccessToken(data.access_token, data.expires_in ?? undefined);
        if (data.refresh_token) {
          TokenStorage.setRefreshToken(data.refresh_token, data.refresh_expires_in ?? undefined);
        }

        flushUserRefreshQueue(null, data.access_token);
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
        }
        return userApiClient(originalRequest);
      } catch (refreshError) {
        flushUserRefreshQueue(refreshError, null);
        TokenStorage.clearAll();
        TokenStorage.notifyAuthExpired();
        return Promise.reject(refreshError);
      } finally {
        isUserTokenRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Extract clear restaurant-owner-friendly error messages without exposing raw Axios or technical jargon.
 */
export function extractUserApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong while updating your team. Please try again.'
): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as any;

    if (status === 422 && Array.isArray(data?.detail)) {
      return data.detail
        .map((item: any) => {
          const field = Array.isArray(item.loc)
            ? item.loc.filter((part: unknown) => part !== 'body').join(' ')
            : '';
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .filter(Boolean)
        .join('; ');
    }

    if (typeof data?.message === 'string' && data.message.trim()) {
      if (status === 401) {
        return 'Your sign-in session has expired. Please sign in again to manage employees.';
      }
      return data.message;
    }

    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return data.detail;
    }

    if (status === 400) {
      return 'Some employee details need attention. Please check the form fields and try again.';
    }
    if (status === 401) {
      return 'Please sign in again to manage your restaurant team.';
    }
    if (status === 403) {
      return 'You do not have permission to manage employees for this restaurant.';
    }
    if (status === 404) {
      return 'That employee record could not be found. It may have been removed.';
    }
    if (status === 409) {
      return 'An employee with this email address already exists.';
    }
    if (status && status >= 500) {
      return 'The team service is temporarily unavailable. Please try again shortly.';
    }

    if (error.code === 'ECONNABORTED') {
      return 'The request took too long to respond. Please check your connection and retry.';
    }
    if (error.code === 'ERR_NETWORK' || !error.response) {
      return 'Unable to reach the team service right now. Please check your internet connection.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
