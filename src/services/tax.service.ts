import { apiClient, extractErrorMessage } from './api';
import { PaginatedResponse } from '@/types/api';
import { TokenStorage } from '@/lib/token-storage';
import {
  TaxConfigItem,
  CreateTaxConfigPayload,
  UpdateTaxConfigPayload,
} from '@/types/tax';

interface BackendTaxConfiguration {
  id?: string;
  _id?: string;
  tax_name: string;
  tax_percentage: number;
  description?: string | null;
  tenant_id?: string | null;
  branch_id?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

function mapBackendTax(item: BackendTaxConfiguration): TaxConfigItem {
  return {
    id: item.id || item._id || '',
    name: item.tax_name,
    tax_percentage: Number(item.tax_percentage ?? 0),
    description: item.description || undefined,
    is_active: Boolean(item.is_active),
    tenant_id: item.tenant_id ?? null,
    branch_id: item.branch_id ?? null,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function resolveTenantId(explicitTenantId?: string | null): string | undefined {
  const candidate = explicitTenantId ?? TokenStorage.getCurrentTenantId();
  if (
    candidate &&
    candidate.trim() !== '' &&
    candidate !== 'global' &&
    candidate !== 'tenant-rms-001'
  ) {
    return candidate.trim();
  }
  return undefined;
}

export const taxService = {
  /**
   * Fetch all tax configurations for the authenticated tenant from MongoDB.
   * GET /tax-configurations
   */
  async getTaxConfigs(params?: {
    tenant_id?: string;
    branch_id?: string;
    is_active?: boolean;
  }): Promise<TaxConfigItem[]> {
    try {
      const response = await apiClient.get<PaginatedResponse<BackendTaxConfiguration>>(
        '/tax-configurations',
        {
          params: {
            page: 1,
            limit: 100,
            tenant_id: params?.tenant_id || undefined,
            branch_id: params?.branch_id || undefined,
            is_active: params?.is_active,
          },
        }
      );
      return (response.data?.data || []).map(mapBackendTax);
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Resolve currently active tax configuration following backend precedence:
   * branch-specific -> tenant-wide -> global.
   */
  async getActiveTax(branchId?: string | null): Promise<TaxConfigItem | null> {
    const activeList = await this.getTaxConfigs({ is_active: true });
    if (branchId) {
      const branchMatch = activeList.find((t) => t.branch_id === branchId && t.is_active);
      if (branchMatch) return branchMatch;
    }
    const tenantWide = activeList.find((t) => !t.branch_id && t.tenant_id && t.is_active);
    if (tenantWide) return tenantWide;

    const globalRule = activeList.find((t) => !t.tenant_id && !t.branch_id && t.is_active);
    return globalRule || activeList[0] || null;
  },

  /**
   * Create a new active tax configuration in MongoDB.
   * If replace_existing is true and an active rule exists for the same scope, deactivates it first.
   * POST /tax-configurations
   */
  async createTaxConfig(payload: CreateTaxConfigPayload): Promise<TaxConfigItem> {
    try {
      const resolvedTenantId = resolveTenantId(payload.tenant_id);
      const targetBranchId = payload.branch_id?.trim() || undefined;

      if (payload.replace_existing) {
        const existingActive = await this.getTaxConfigs({
          tenant_id: resolvedTenantId,
          is_active: true,
        });
        const conflict = existingActive.find(
          (t) =>
            t.is_active &&
            (t.branch_id || undefined) === targetBranchId &&
            (resolvedTenantId ? t.tenant_id === resolvedTenantId : true)
        );
        if (conflict) {
          await apiClient.delete(`/tax-configurations/${encodeURIComponent(conflict.id)}`);
        }
      }

      const response = await apiClient.post<BackendTaxConfiguration>('/tax-configurations', {
        tax_name: payload.name.trim(),
        tax_percentage: Number(payload.tax_percentage),
        description: payload.description?.trim() || undefined,
        tenant_id: resolvedTenantId,
        branch_id: targetBranchId,
      });

      return mapBackendTax(response.data);
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Update an active tax configuration (or deactivate if is_active=false).
   * PUT /tax-configurations/{tax_id}
   */
  async updateTaxConfig(id: string, payload: UpdateTaxConfigPayload): Promise<TaxConfigItem> {
    try {
      const hasFieldUpdates =
        payload.name !== undefined ||
        payload.tax_percentage !== undefined ||
        payload.description !== undefined;

      let updated: BackendTaxConfiguration | null = null;
      if (hasFieldUpdates) {
        const response = await apiClient.put<BackendTaxConfiguration>(
          `/tax-configurations/${encodeURIComponent(id)}`,
          {
            tax_name: payload.name !== undefined ? payload.name.trim() : undefined,
            tax_percentage:
              payload.tax_percentage !== undefined ? Number(payload.tax_percentage) : undefined,
            description:
              payload.description !== undefined ? payload.description.trim() : undefined,
          }
        );
        updated = response.data;
      }

      if (payload.is_active === false) {
        await apiClient.delete(`/tax-configurations/${encodeURIComponent(id)}`);
        if (updated) {
          updated = { ...updated, is_active: false };
        } else {
          const all = await this.getTaxConfigs();
          const match = all.find((t) => t.id === id);
          if (match) return { ...match, is_active: false };
        }
      }

      if (updated) {
        return mapBackendTax(updated);
      }

      const refreshed = await apiClient.get<BackendTaxConfiguration>(
        `/tax-configurations/${encodeURIComponent(id)}`
      );
      return mapBackendTax(refreshed.data);
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Activate an archived tax configuration by deactivating any current active rule
   * in the same scope and creating an active rule with the archived parameters.
   */
  async activateTaxConfig(id: string): Promise<TaxConfigItem> {
    try {
      const targetRes = await apiClient.get<BackendTaxConfiguration>(
        `/tax-configurations/${encodeURIComponent(id)}`
      );
      const target = mapBackendTax(targetRes.data);

      if (target.is_active) {
        return target;
      }

      return await this.createTaxConfig({
        name: target.name,
        tax_percentage: target.tax_percentage,
        description: target.description,
        tenant_id: target.tenant_id || undefined,
        branch_id: target.branch_id || undefined,
        replace_existing: true,
      });
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Soft-deactivate a tax configuration in MongoDB.
   * DELETE /tax-configurations/{tax_id}
   */
  async deleteTaxConfig(id: string): Promise<{ message: string }> {
    try {
      const response = await apiClient.delete<{ message: string }>(
        `/tax-configurations/${encodeURIComponent(id)}`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
