import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';
import { ensureFreshAccessToken, refreshAccessTokenSingleFlight } from '@/lib/jwt';
import { attachGetDeduplication } from './httpDedupe';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
});

attachGetDeduplication(apiClient, 'api');

// Request Interceptor: attach Bearer access token (proactively refreshing expired tokens)
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const url = config.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/tenants/signup');

    const token = isAuthEndpoint
      ? TokenStorage.getAccessToken()
      : await ensureFreshAccessToken(API_BASE_URL);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: handle 401 token refresh & normalize errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const url = originalRequest.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/tenants/signup');

    if (status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        const newToken = await refreshAccessTokenSingleFlight(API_BASE_URL);
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }
        return apiClient(originalRequest);
      } catch (refreshErr) {
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Extracts a user-friendly error message from FastAPI error responses.
 */
export function extractErrorMessage(error: any): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data) {
      if (typeof data.detail === 'string') {
        return data.detail;
      }
      if (Array.isArray(data.detail)) {
        // FastAPI 422 validation errors array
        return data.detail
          .map((item: any) => {
            const loc = Array.isArray(item.loc)
              ? item.loc.filter((p: any) => p !== 'body').join('.')
              : '';
            return loc ? `${loc}: ${item.msg}` : item.msg;
          })
          .join(', ');
      }
      if (typeof data.message === 'string') {
        return data.message;
      }
    }

    if (error.response?.status === 401) {
      return 'Invalid credentials or your session has expired. Please log in again.';
    }
    if (error.response?.status === 403) {
      return 'Access denied: You do not have permission to perform this action.';
    }
    if (error.response?.status === 404) {
      return 'The requested resource was not found.';
    }
    if (error.response?.status === 409) {
      return (
        data?.detail ||
        'Resource conflict: Dependent records exist or duplicate entry detected.'
      );
    }
    if (error.response?.status === 502) {
      return 'Identity provider error: Unable to communicate with Keycloak.';
    }
    if (error.code === 'ERR_NETWORK') {
      return `Unable to reach backend service at ${API_BASE_URL}. Please ensure the backend server is running.`;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred. Please try again.';
}

