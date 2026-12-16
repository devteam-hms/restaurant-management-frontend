import axios from 'axios';
import { TokenStorage } from './token-storage';
import { TokenResponse } from '@/types/auth';

export function parseJwtPayload(token: string | null | undefined): Record<string, any> | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function extractTenantClaimsFromToken(token: string | null | undefined): {
  tenantId: string | null;
  tenantName: string | null;
} {
  const payload = parseJwtPayload(token);
  if (!payload) {
    return { tenantId: null, tenantName: null };
  }

  const rawId =
    payload.tenantId ??
    payload.tenant_id ??
    payload.organizationId ??
    payload.organization_id ??
    payload.org_id ??
    payload.tenant?.id ??
    null;

  const rawName =
    payload.tenantName ??
    payload.tenant_name ??
    payload.organizationName ??
    payload.tenant?.name ??
    null;

  return {
    tenantId: typeof rawId === 'string' && rawId.trim() ? rawId.trim() : null,
    tenantName: typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null,
  };
}

/**
 * Check whether a JWT access token has an `exp` claim that is expired (or within `bufferSeconds`).
 * Returns `false` for non-JWT / opaque test tokens without an `exp` claim.
 */
export function isTokenExpiredOrExpiring(
  token: string | null | undefined,
  bufferSeconds = 30
): boolean {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') {
    return false;
  }
  return Date.now() / 1000 >= payload.exp - bufferSeconds;
}

const DEFAULT_AUTH_REFRESH_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

let inFlightProactiveRefresh: Promise<string | null> | null = null;
let inFlightReactiveRefresh: Promise<string> | null = null;

/**
 * Single-flight reactive token refresh shared across all Axios clients (`apiClient`,
 * `roleApiClient`, `tenantApiClient`, `userApiClient`) so simultaneous 401s trigger
 * at most one `POST /auth/refresh` request.
 */
export async function refreshAccessTokenSingleFlight(
  refreshBaseUrl = DEFAULT_AUTH_REFRESH_BASE_URL
): Promise<string> {
  if (inFlightReactiveRefresh) {
    return inFlightReactiveRefresh;
  }

  const refreshToken = TokenStorage.getRefreshToken();
  if (!refreshToken) {
    TokenStorage.clearAll();
    TokenStorage.notifyAuthExpired();
    throw new Error('No refresh token available.');
  }

  inFlightReactiveRefresh = (async () => {
    try {
      const { data } = await axios.post<TokenResponse>(
        `${refreshBaseUrl}/auth/refresh`,
        { refresh_token: refreshToken },
        { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
      );

      if (!data?.access_token) {
        throw new Error('No access token in refresh response');
      }

      TokenStorage.setAccessToken(data.access_token, data.expires_in ?? undefined);
      if (data.refresh_token) {
        TokenStorage.setRefreshToken(
          data.refresh_token,
          data.refresh_expires_in ?? 604800
        );
      }
      if (data.user) {
        TokenStorage.setUser(data.user);
      }

      return data.access_token;
    } catch (refreshError) {
      TokenStorage.clearAll();
      TokenStorage.notifyAuthExpired();
      throw refreshError;
    } finally {
      inFlightReactiveRefresh = null;
    }
  })();

  return inFlightReactiveRefresh;
}

/**
 * Proactively refresh an expired/expiring access token using the stored refresh token.
 * Uses plain `axios.post` with a single-flight lock so isolated clients never import `apiClient`.
 */
export async function ensureFreshAccessToken(
  refreshBaseUrl = DEFAULT_AUTH_REFRESH_BASE_URL
): Promise<string | null> {
  if (inFlightReactiveRefresh) {
    try {
      return await inFlightReactiveRefresh;
    } catch {
      return TokenStorage.getAccessToken();
    }
  }

  const currentToken = TokenStorage.getAccessToken();
  if (!currentToken) return null;
  if (!isTokenExpiredOrExpiring(currentToken)) {
    return currentToken;
  }

  const refreshToken = TokenStorage.getRefreshToken();
  if (!refreshToken) {
    return currentToken;
  }

  if (inFlightProactiveRefresh) {
    return inFlightProactiveRefresh;
  }

  inFlightProactiveRefresh = (async () => {
    try {
      const { data } = await axios.post<TokenResponse>(
        `${refreshBaseUrl}/auth/refresh`,
        { refresh_token: refreshToken },
        { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
      );
      if (data?.access_token) {
        TokenStorage.setAccessToken(data.access_token, data.expires_in ?? undefined);
        if (data.refresh_token) {
          TokenStorage.setRefreshToken(
            data.refresh_token,
            data.refresh_expires_in ?? undefined
          );
        }
        return data.access_token;
      }
      return currentToken;
    } catch {
      return currentToken;
    } finally {
      inFlightProactiveRefresh = null;
    }
  })();

  return inFlightProactiveRefresh;
}
