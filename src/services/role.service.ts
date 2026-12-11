import axios, {
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';
import { extractErrorMessage } from './api';
import { TokenStorage } from '@/lib/token-storage';
import { TokenResponse } from '@/types/auth';
import {
  CreateTenantRolePayload,
  TenantRole,
  UpdateTenantRolePayload,
} from '@/types/role';

const ROLE_API_BASE_URL = 'https://api.fastteamdev.space/user/api/v1';
const ROLES_URL = '/roles';

const roleApiClient = axios.create({
  baseURL: ROLE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
});

let refreshPromise: Promise<string> | null = null;

roleApiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = TokenStorage.getAccessToken();
  // const token = "eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICI3bE5fb1lMdlJrX1g1WWgyNlNvMzNfQ3NRZlNiYWEyR29hS3hIcFpCNG9rIn0.eyJleHAiOjE3OTY5ODg1NTUsImlhdCI6MTc5Njk4ODI1NSwianRpIjoib25ydHJvOmY0NTdjOTZhLWZkMTYtNTY3ZC00ODc4LTVmNTdjNjNlMzJhYiIsImlzcyI6Imh0dHBzOi8va2V5Y2xvYWsuZmFzdHRlYW1kZXYuc3BhY2UvcmVhbG1zL2VycC1yZWFsbSIsImF1ZCI6WyJodHRwczovL2tleWNsb2FrLmZhc3R0ZWFtZGV2LnNwYWNlL2FkbWluL3JlYWxtcy9lcnAtcmVhbG0iLCJlcnAtYmFja2VuZC1jbGllbnQiLCJhY2NvdW50Il0sInN1YiI6IjVkZGI1N2YxLTNmYWUtNDkxNS04ZTQ1LTNhNzA5YzgwMWY4ZCIsInR5cCI6IkJlYXJlciIsImF6cCI6ImVycC1iYWNrZW5kLWNsaWVudCIsInNpZCI6InI5ZmZ4ek1UdmlqdkZ6UmJ0NzVyT3IxMCIsImFjciI6IjEiLCJhbGxvd2VkLW9yaWdpbnMiOlsiIl0sInJlYWxtX2FjY2VzcyI6eyJyb2xlcyI6WyJvZmZsaW5lX2FjY2VzcyIsImRlZmF1bHQtcm9sZXMtZXJwLXJlYWxtIiwidW1hX2F1dGhvcml6YXRpb24iXX0sInJlc291cmNlX2FjY2VzcyI6eyJlcnAtYmFja2VuZC1jbGllbnQiOnsicm9sZXMiOlsiQ1VTVE9NRVIiXX0sImFjY291bnQiOnsicm9sZXMiOlsibWFuYWdlLWFjY291bnQiLCJtYW5hZ2UtYWNjb3VudC1saW5rcyIsInZpZXctcHJvZmlsZSJdfX0sInNjb3BlIjoia2MtYWRtaW4tYXBpIHByb2ZpbGUgZW1haWwiLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZSwidXNlcl90eXBlIjoiU1lTVEVNX0FETUlOIiwibmFtZSI6IkFkbWluIERvZSIsInByZWZlcnJlZF91c2VybmFtZSI6ImFkbWluLmRvZUB5b3BtYWlsLmNvbSIsImdpdmVuX25hbWUiOiJBZG1pbiIsImZhbWlseV9uYW1lIjoiRG9lIiwiZW1haWwiOiJhZG1pbi5kb2VAeW9wbWFpbC5jb20ifQ.Ykuczwf29Dpylrw6d38budQccwT0YbKNRTx_Lo8pZY5tLTs9Sq7JuZEqZm16MjSy7NfpvUtHPtlFSA_72GVkLQpHdSDickgOjz0opbrYqQ6isc5CZd4rwJYPMOv76LPCSA6BN8dhpnXhL9wSgcwdTL3VzbWXm68lpcJEU_Douny2wfnjPLlDv94Jo2RMuBpXckqRR2TDOpwOh5pNvG5T3ZrNkL4CpRlSC2Td5EZsapEx6eeNy162RIyas3xvKqqDkdCJ1w5ClFVpbc6XdiK5d9rzE5uPctEehKwHNi_SBgHU_LwrOuFQ9xCppNJM_ThRWGFUFJzNo3Aq8hJ5bNTXlQ";
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

async function refreshRoleAccessToken(): Promise<string> {
  const refreshToken = TokenStorage.getRefreshToken();
  if (!refreshToken) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  const { data } = await axios.post<TokenResponse>(
    `${ROLE_API_BASE_URL}/auth/refresh`,
    { refresh_token: refreshToken },
    { headers: { 'Content-Type': 'application/json' }, timeout: 25000 }
  );
  if (!data.access_token) {
    throw new Error('The roles service did not return a refreshed access token.');
  }

  TokenStorage.setAccessToken(data.access_token, data.expires_in);
  if (data.refresh_token) {
    TokenStorage.setRefreshToken(data.refresh_token, data.refresh_expires_in || 604800);
  }
  if (data.user) {
    TokenStorage.setUser(data.user);
  }
  return data.access_token;
}

roleApiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (
      error.response?.status !== 401 ||
      !request ||
      request._retry ||
      request.url?.includes('/auth/refresh')
    ) {
      return Promise.reject(error);
    }

    request._retry = true;
    try {
      if (!refreshPromise) {
        refreshPromise = refreshRoleAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const token = await refreshPromise;
      request.headers.Authorization = `Bearer ${token}`;
      return roleApiClient(request);
    } catch (refreshError) {
      TokenStorage.clearAll();
      return Promise.reject(refreshError);
    }
  }
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRole(value: unknown): TenantRole {
  if (!isRecord(value)) {
    throw new Error('The roles service returned an invalid role.');
  }

  const id = typeof value.id === 'string'
    ? value.id
    : typeof value.roleId === 'string'
      ? value.roleId
      : '';
  if (!id || typeof value.name !== 'string') {
    throw new Error('The roles service returned a role without an ID or name.');
  }

  return {
    id,
    name: value.name,
    description: typeof value.description === 'string' ? value.description : '',
    userType: typeof value.userType === 'string' ? value.userType : 'TENANT_USER',
    tenantId: typeof value.tenantId === 'string'
      ? value.tenantId
      : typeof value.tenant_id === 'string'
        ? value.tenant_id
        : undefined,
    permissions: Array.isArray(value.permissions)
      ? value.permissions.filter((permission): permission is string => typeof permission === 'string')
      : [],
    deleted: typeof value.deleted === 'boolean' ? value.deleted : undefined,
  };
}

function extractRoleList(response: unknown): TenantRole[] {
  const root = isRecord(response) && 'data' in response ? response.data : response;
  const list = Array.isArray(root)
    ? root
    : isRecord(root)
      ? (Array.isArray(root.roles) ? root.roles : Array.isArray(root.items) ? root.items : undefined)
      : undefined;

  if (!list) {
    throw new Error('The roles service returned an invalid role list.');
  }
  return list.map(normalizeRole);
}

function extractRole(response: unknown): TenantRole {
  const role = isRecord(response) && 'data' in response ? response.data : response;
  return normalizeRole(role);
}

function getServiceError(error: unknown): Error {
  if (axios.isAxiosError(error) && error.code === 'ERR_NETWORK') {
    return new Error(`Unable to reach roles service at ${ROLE_API_BASE_URL}.`);
  }
  return new Error(extractErrorMessage(error));
}

export const roleService = {
  async getTenantRoles(): Promise<TenantRole[]> {
    try {
      const response = await roleApiClient.get<unknown>(`${ROLES_URL}/tenant`);
      return extractRoleList(response.data);
    } catch (error) {
      throw getServiceError(error);
    }
  },

  async getRoleById(roleId: string): Promise<TenantRole> {
    try {
      const response = await roleApiClient.get<unknown>(`${ROLES_URL}/`, {
        params: { id: roleId },
      });
      return extractRole(response.data);
    } catch (error) {
      throw getServiceError(error);
    }
  },

  async createTenantRole(payload: CreateTenantRolePayload): Promise<void> {
    try {
      console.log("Creating tenant role with payload:", payload); // Debugging payload before sending
      await roleApiClient.post(`${ROLES_URL}/tenant`, payload);
    } catch (error) {
      throw getServiceError(error);
    }
  },

  async updateTenantRole(
    roleId: string,
    payload: UpdateTenantRolePayload
  ): Promise<void> {
    try {
      await roleApiClient.put(`${ROLES_URL}/tenant/${encodeURIComponent(roleId)}`, payload);
    } catch (error) {
      throw getServiceError(error);
    }
  },

  async deleteTenantRole(roleId: string): Promise<void> {
    try {
      await roleApiClient.delete(`${ROLES_URL}/tenant/${encodeURIComponent(roleId)}`);
    } catch (error) {
      throw getServiceError(error);
    }
  },
};