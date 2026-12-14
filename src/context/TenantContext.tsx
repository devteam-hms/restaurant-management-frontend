import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { OrganizationTenant, TenantItem, TenantUpdatePayload } from '@/types/tenant';
import { rmsTenantService } from '@/services/rmsTenant.service';
import { tenantService } from '@/services/tenant.service';
import { userService } from '@/services/user.service';
import { useAuth } from './AuthContext';
import { TokenStorage } from '@/lib/token-storage';
import { extractTenantClaimsFromToken } from '@/lib/jwt';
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
  const loadedTenantIdRef = useRef<string | null>(null);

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
        const tokenClaims = extractTenantClaimsFromToken(TokenStorage.getAccessToken());
        let particularId =
          targetTenantId ||
          user?.tenant_id ||
          TokenStorage.getCurrentTenantId() ||
          tokenClaims.tenantId ||
          null;
        let fallbackName = user?.tenant_name || tokenClaims.tenantName || null;

        // 1. Resolve the user's particular tenantId from /users/my-profile if not yet known from claims/user
        if (!particularId) {
          try {
            const myProfile = await userService.getMyProfile();
            if (myProfile?.tenantId) {
              particularId = myProfile.tenantId;
            }
            if (myProfile?.tenantName && !fallbackName) {
              fallbackName = myProfile.tenantName;
            }
          } catch {
            // /users/my-profile may be unavailable; continue with available context
          }
        }

        // 2. Check local RMS tenant store for the user's particular tenant (only fall back to first local tenant if particularId is still null)
        const listRes = await rmsTenantService.getTenants({ limit: 50 });
        if (listRes.data && listRes.data.length > 0) {
          const matched = particularId
            ? listRes.data.find((t) => t.tenant_id === particularId)
            : listRes.data[0];

          if (matched) {
            loadedTenantIdRef.current = matched.tenant_id;
            setTenant(matched);
            TokenStorage.setCurrentTenantId(matched.tenant_id);

            if (user && (user.tenant_id !== matched.tenant_id || user.tenant_name !== matched.tenant_name)) {
              updateCurrentUserProfile({
                tenant_id: matched.tenant_id,
                tenant_name: matched.tenant_name,
              });
            }

            // Opportunistically enrich enterprise organization profile via GET /tenants/{id}
            tenantService
              .getOrganizationById(matched.tenant_id)
              .then((org) => setOrganization(org))
              .catch(() => setOrganization(null));

            return matched;
          }
        }

        // 3. Fetch the exact particular tenant by ID via GET /tenants/{id} (never GET all)
        if (particularId) {
          TokenStorage.setCurrentTenantId(particularId);
          try {
            const org = await tenantService.getOrganizationById(particularId);
            setOrganization(org);
            const bridged: TenantItem = {
              tenant_id: org.id || particularId,
              tenant_name: org.name || fallbackName || 'Restaurant Business',
              created_at: org.createdAt || new Date().toISOString(),
              updated_at: org.updatedAt || new Date().toISOString(),
            };
            loadedTenantIdRef.current = bridged.tenant_id;
            setTenant(bridged);
            TokenStorage.setCurrentTenantId(bridged.tenant_id);
            if (user && (user.tenant_id !== bridged.tenant_id || user.tenant_name !== bridged.tenant_name)) {
              updateCurrentUserProfile({
                tenant_id: bridged.tenant_id,
                tenant_name: bridged.tenant_name,
              });
            }
            // Provision external tenant/user into local RMS backend if not yet synced
            void rmsTenantService.syncExternalTenant?.(bridged.tenant_id);
            return bridged;
          } catch {
            if (fallbackName) {
              const bridged: TenantItem = {
                tenant_id: particularId,
                tenant_name: fallbackName,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              loadedTenantIdRef.current = bridged.tenant_id;
              setTenant(bridged);
              if (user && (user.tenant_id !== bridged.tenant_id || user.tenant_name !== bridged.tenant_name)) {
                updateCurrentUserProfile({
                  tenant_id: bridged.tenant_id,
                  tenant_name: bridged.tenant_name,
                });
              }
              return bridged;
            }
          }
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
      loadedTenantIdRef.current = null;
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
      if (user.tenant_id && loadedTenantIdRef.current === user.tenant_id && tenant) {
        return;
      }
      loadTenantProfile(user.tenant_id);
    } else {
      loadedTenantIdRef.current = null;
      setTenant(null);
    }
  }, [isAuthenticated, user?.id, user?.keycloak_id, user?.tenant_id, tenant, loadTenantProfile]);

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
