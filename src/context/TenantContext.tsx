import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { OrganizationTenant, TenantItem, TenantUpdatePayload } from '@/types/tenant';
import { rmsTenantService } from '@/services/rmsTenant.service';
import { tenantService } from '@/services/tenant.service';
import { useAuth } from './AuthContext';
import { TokenStorage } from '@/lib/token-storage';
import { toast } from '@/utils/toast';
import { extractErrorMessage } from '@/utils/apiError';

interface TenantContextValue {
  tenant: TenantItem | null;
  organization: OrganizationTenant | null;
  tenantId: string | null;
  isLoading: boolean;
  error: string | null;
  refreshTenant: () => Promise<TenantItem | null>;
  updateTenant: (payload: TenantUpdatePayload) => Promise<TenantItem>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export const TenantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, updateCurrentUserProfile } = useAuth();
  const [tenant, setTenant] = useState<TenantItem | null>(null);
  const [organization, setOrganization] = useState<OrganizationTenant | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Active resolved tenant ID
  const activeTenantId = tenant?.tenant_id || user?.tenant_id || TokenStorage.getCurrentTenantId() || null;

  const loadTenantProfile = useCallback(
    async (targetTenantId?: string | null): Promise<TenantItem | null> => {
      if (!isAuthenticated) return null;

      const hasAdminRole = user?.roles?.some((r) =>
        ['CUSTOMER', 'OWNER', 'MANAGER', 'STAFF', 'SUPER_ADMIN', 'SUPERADMIN'].includes(r.toUpperCase())
      );

      if (!hasAdminRole) {
        setTenant(null);
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        const listRes = await rmsTenantService.getTenants({ limit: 50 });
        if (listRes.data && listRes.data.length > 0) {
          const savedId = targetTenantId || user?.tenant_id || TokenStorage.getCurrentTenantId();
          const matched = (savedId && listRes.data.find(t => t.tenant_id === savedId)) || listRes.data[0];

          setTenant(matched);
          TokenStorage.setCurrentTenantId(matched.tenant_id);

          if (user && (user.tenant_id !== matched.tenant_id || user.tenant_name !== matched.tenant_name)) {
            updateCurrentUserProfile({
              tenant_id: matched.tenant_id,
              tenant_name: matched.tenant_name,
            });
          }

          // Opportunistically load enterprise organization profile via isolated tenantApiClient
          tenantService
            .getOrganizationById(matched.tenant_id)
            .then((org) => setOrganization(org))
            .catch(() => setOrganization(null));

          return matched;
        }

        // If no tenants found from RMS backend, resolve authenticated tenant_id strictly from user/session
        const fallbackId = targetTenantId || user?.tenant_id || TokenStorage.getCurrentTenantId();
        if (fallbackId) {
          try {
            const single = await rmsTenantService.getTenantById(fallbackId);
            setTenant(single);
            return single;
          } catch {
            // Fall back cleanly to enterprise tenant API when authenticated ID belongs to it
            const org = await tenantService.getOrganizationById(fallbackId);
            setOrganization(org);
            const bridged: TenantItem = {
              tenant_id: org.id,
              tenant_name: org.name,
              created_at: org.createdAt || new Date().toISOString(),
              updated_at: org.updatedAt || new Date().toISOString(),
            };
            setTenant(bridged);
            return bridged;
          }
        }

        try {
          const orgsRes = await tenantService.getAllOrganizations(1, 10);
          if (orgsRes.items && orgsRes.items.length > 0) {
            const org = orgsRes.items[0];
            setOrganization(org);
            const bridged: TenantItem = {
              tenant_id: org.id,
              tenant_name: org.name,
              created_at: org.createdAt || new Date().toISOString(),
              updated_at: org.updatedAt || new Date().toISOString(),
            };
            setTenant(bridged);
            TokenStorage.setCurrentTenantId(org.id);
            if (user && (user.tenant_id !== org.id || user.tenant_name !== org.name)) {
              updateCurrentUserProfile({
                tenant_id: org.id,
                tenant_name: org.name,
              });
            }
            return bridged;
          }
        } catch {
          // Enterprise organization lookup not available for this account; continue cleanly
        }

        setTenant(null);
        setOrganization(null);
        return null;
      } catch (err: any) {
        const msg = extractErrorMessage(err, 'Failed to retrieve tenant organization details');
        setError(msg);
        console.error('Error loading tenant profile:', err);
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [user, isAuthenticated, updateCurrentUserProfile]
  );

  // Sync tenant when user identity or session changes
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setTenant(null);
      setOrganization(null);
      setError(null);
      setIsLoading(false);
      rmsTenantService.clearAllTenantData();
      return;
    }

    const isStaffOrAdmin = user.roles.some((r) =>
      ['CUSTOMER', 'OWNER', 'MANAGER', 'STAFF', 'SUPER_ADMIN', 'SUPERADMIN'].includes(r.toUpperCase())
    );

    if (isStaffOrAdmin) {
      loadTenantProfile(user.tenant_id);
    } else {
      setTenant(null);
    }
  }, [isAuthenticated, user?.id, user?.tenant_id, loadTenantProfile]);

  const refreshTenant = useCallback(async (): Promise<TenantItem | null> => {
    return loadTenantProfile(activeTenantId);
  }, [loadTenantProfile, activeTenantId]);

  const handleUpdateTenant = useCallback(
    async (payload: TenantUpdatePayload): Promise<TenantItem> => {
      const targetId = activeTenantId;
      if (!targetId) {
        throw new Error('No active tenant organization identity found to update');
      }

      setIsLoading(true);
      try {
        const updated = await rmsTenantService.updateTenant(targetId, payload);
        setTenant(updated);
        updateCurrentUserProfile({ tenant_name: updated.tenant_name });
        return updated;
      } catch (err: any) {
        const msg = extractErrorMessage(err, 'Failed to save organization modifications');
        toast.error('Update Failed', msg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [activeTenantId, updateCurrentUserProfile]
  );

  return (
    <TenantContext.Provider
      value={{
        tenant,
        organization,
        tenantId: activeTenantId,
        isLoading,
        error,
        refreshTenant,
        updateTenant: handleUpdateTenant,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = (): TenantContextValue => {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant must be consumed within a <TenantProvider>');
  }
  return context;
};
