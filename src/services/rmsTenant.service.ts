import { apiClient, extractErrorMessage } from './api';
import { tenantApiClient, extractTenantApiErrorMessage } from './tenantApiClient';
import { TenantItem, TenantUpdatePayload } from '@/types/tenant';
import { PaginatedResponse } from '@/types/api';
import { TokenStorage } from '@/lib/token-storage';

function getDemoTenantKey(tenantId: string): string {
  return `rms_demo_tenant_${tenantId}`;
}

/**
 * Local RMS backend tenant helper (`api.ts`).
 * Preserves existing restaurant, branch, billing, menu, and invitation tenant scoping.
 */
export const rmsTenantService = {
  async getTenants(params?: { page?: number; limit?: number }): Promise<PaginatedResponse<TenantItem>> {
    try {
      const page = params?.page || 1;
      const limit = params?.limit || 10;
      const response = await apiClient.get<PaginatedResponse<TenantItem>>('/tenants', {
        params: { page, limit },
      });
      return response.data;
    } catch (error: any) {
      const isNetworkErr = error?.code === 'ERR_NETWORK' || !error.response;
      const enableMock = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';
      if (isNetworkErr && enableMock) {
        const storedId = TokenStorage.getCurrentTenantId() || 'tenant-rms-001';
        const demo = this.getDemoTenant(storedId);
        return {
          data: [demo],
          total: 1,
          page: 1,
          limit: 10,
          total_pages: 1,
        };
      }
      throw new Error(extractErrorMessage(error));
    }
  },

  async getTenantById(tenantId: string): Promise<TenantItem> {
    if (!tenantId) {
      throw new Error('Tenant ID is required to fetch tenant profile');
    }

    try {
      const listRes = await this.getTenants({ limit: 50 });
      const match = listRes.data.find((t: TenantItem) => t.tenant_id === tenantId);
      if (match) return match;
      if (listRes.data.length > 0) return listRes.data[0];
      throw new Error(`Tenant '${tenantId}' not found`);
    } catch (error: any) {
      const isNetworkErr = error?.code === 'ERR_NETWORK' || !error.response;
      const enableMock = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';
      if (isNetworkErr && enableMock) {
        return this.getDemoTenant(tenantId);
      }
      throw new Error(extractErrorMessage(error));
    }
  },

  async syncExternalTenant(tenantId: string): Promise<TenantItem | null> {
    if (!tenantId) return null;
    try {
      const response = await apiClient.post<TenantItem>(
        `/tenants/${encodeURIComponent(tenantId)}/sync`
      );
      return response.data;
    } catch {
      return null;
    }
  },

  async updateTenant(tenantId: string, payload: TenantUpdatePayload): Promise<TenantItem> {
    if (!tenantId) {
      throw new Error('Tenant ID is required to update tenant profile');
    }

    try {
      const response = await tenantApiClient.put<any>(`/tenants/${encodeURIComponent(tenantId)}`, {
        name: payload.tenant_name,
        tenant_name: payload.tenant_name,
        description: payload.description,
      });
      const raw = response.data?.data ?? response.data;
      return {
        tenant_id: raw?.tenant_id || raw?.id || tenantId,
        tenant_name: raw?.tenant_name || raw?.name || payload.tenant_name || '',
        description: raw?.description ?? payload.description ?? null,
        created_at: raw?.created_at || raw?.createdAt || new Date().toISOString(),
        updated_at: raw?.updated_at || raw?.updatedAt || new Date().toISOString(),
      };
    } catch (error: any) {
      const isNetworkErr = error?.code === 'ERR_NETWORK' || !error.response;
      const enableMock = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';
      if (isNetworkErr && enableMock) {
        const current = this.getDemoTenant(tenantId);
        const updated: TenantItem = {
          ...current,
          ...payload,
          updated_at: new Date().toISOString(),
        };
        this.saveDemoTenant(updated);
        return updated;
      }
      throw new Error(extractTenantApiErrorMessage(error));
    }
  },

  getDemoTenant(tenantId: string): TenantItem {
    try {
      const saved = localStorage.getItem(getDemoTenantKey(tenantId));
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage failure
    }

    return {
      tenant_id: tenantId,
      tenant_name: 'Restaurant Organization',
      description: 'Multi-tenant restaurant business workspace',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  },

  saveDemoTenant(tenant: TenantItem): void {
    try {
      localStorage.setItem(getDemoTenantKey(tenant.tenant_id), JSON.stringify(tenant));
    } catch {
      // ignore storage failure
    }
  },

  clearAllTenantData(): void {
    try {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('rms_demo_tenant_')) {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // ignore storage error
    }
  },
};
