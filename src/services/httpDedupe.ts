import { AxiosInstance, AxiosRequestConfig } from 'axios';
import { TokenStorage } from '@/lib/token-storage';

const serializeParams = (params: unknown): string => {
  if (!params || typeof params !== 'object') {
    return params ? String(params) : '';
  }
  const entries = Object.entries(params as Record<string, unknown>)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(entries);
};

const buildGetDedupKey = (
  scope: string,
  baseURL: string,
  url: string,
  config?: AxiosRequestConfig
): string => {
  const token = TokenStorage.getAccessToken() || '';
  const responseType = config?.responseType || '';
  return `${scope}|${baseURL}|${url}|${serializeParams(config?.params)}|${responseType}|${token.slice(-16)}`;
};

/**
 * Coalesces concurrent identical in-flight GET requests on an Axios instance.
 * Requests that supply an `AbortSignal` bypass coalescing so per-caller cancellation works cleanly.
 */
export function attachGetDeduplication(client: AxiosInstance, scope = 'default'): void {
  const inFlightGetRequests = new Map<string, Promise<any>>();
  const originalGet = client.get.bind(client);

  client.get = ((url: string, config?: AxiosRequestConfig) => {
    if (config?.signal) {
      return originalGet(url, config);
    }
    const baseURL = config?.baseURL ?? client.defaults.baseURL ?? '';
    const key = buildGetDedupKey(scope, baseURL, url, config);
    const existing = inFlightGetRequests.get(key);
    if (existing) {
      return existing;
    }
    const requestPromise = originalGet(url, config).finally(() => {
      inFlightGetRequests.delete(key);
    });
    inFlightGetRequests.set(key, requestPromise);
    return requestPromise;
  }) as typeof client.get;
}
