import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';
import { ensureFreshAccessToken } from '@/lib/jwt';
import { TokenResponse } from '@/types/auth';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
});

// Coalesce concurrent identical in-flight GET requests (e.g. StrictMode double-mounts)
const inFlightGetRequests = new Map<string, Promise<any>>();

const serializeParams = (params: unknown): string => {
  if (!params || typeof params !== 'object') {
    return params ? String(params) : '';
  }
  const entries = Object.entries(params as Record<string, unknown>)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(entries);
};

const buildGetDedupKey = (url: string, config?: AxiosRequestConfig): string => {
  const token = TokenStorage.getAccessToken() || '';
  const responseType = config?.responseType || '';
  return `${url}|${serializeParams(config?.params)}|${responseType}|${token.slice(-16)}`;
};

const originalGet = apiClient.get.bind(apiClient);
apiClient.get = ((url: string, config?: AxiosRequestConfig) => {
  if (config?.signal) {
    return originalGet(url, config);
  }
  const key = buildGetDedupKey(url, config);
  const existing = inFlightGetRequests.get(key);
  if (existing) {
    return existing;
  }
  const requestPromise = originalGet(url, config).finally(() => {
    inFlightGetRequests.delete(key);
  });
  inFlightGetRequests.set(key, requestPromise);
  return requestPromise;
}) as typeof apiClient.get;

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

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
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
              }
              resolve(apiClient(originalRequest));
            },
            reject: (err) => reject(err),
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = TokenStorage.getRefreshToken();
      if (!refreshToken) {
        isRefreshing = false;
        TokenStorage.clearAll();
        TokenStorage.notifyAuthExpired();
        return Promise.reject(error);
      }

      try {
        const { data } = await axios.post<TokenResponse>(
          `${API_BASE_URL}/auth/refresh`,
          { refresh_token: refreshToken },
          { headers: { 'Content-Type': 'application/json' } }
        );

        if (data.access_token) {
          TokenStorage.setAccessToken(data.access_token, data.expires_in);
          if (data.refresh_token) {
            TokenStorage.setRefreshToken(
              data.refresh_token,
              data.refresh_expires_in || 604800
            );
          }
          if (data.user) {
            TokenStorage.setUser(data.user);
          }

          processQueue(null, data.access_token);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
          }
          return apiClient(originalRequest);
        } else {
          throw new Error('No access token in refresh response');
        }
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        TokenStorage.clearAll();
        TokenStorage.notifyAuthExpired();
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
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

