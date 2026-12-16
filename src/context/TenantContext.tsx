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
  const inFlightLoadRef = useRef<{ key: string; promise: Promise<TenantItem | null> } | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const tenantRef = useRef(tenant);
  tenantRef.current = tenant;

  const loadTenantProfile = useCallback(
    async (targetTenantId?: string | null, force = false): Promise<TenantItem | null> => {
      const currentUser = userRef.current;
      if (!isAuthenticated || !currentUser) return null;

      const hasAdminRole = currentUser.roles?.some((r) =>
        ['CUSTOMER', 'OWNER', 'MANAGER', 'STAFF', 'SUPER_ADMIN', 'SUPERADMIN'].includes(r.toUpperCase())
      );

      if (!hasAdminRole) {
        setTenant(null);
        return null;
      }

      const requestKey = `${currentUser.id || currentUser.keycloak_id || 'anon'}:${targetTenantId || 'auto'}`;
      if (!force && inFlightLoadRef.current && inFlightLoadRef.current.key === requestKey) {
        return inFlightLoadRef.current.promise;
      }

      const run = async (): Promise<TenantItem | null> => {
        setIsLoading(true);
        setError(null);

        try {
          const latestUser = userRef.current;
          const tokenClaims = extractTenantClaimsFromToken(TokenStorage.getAccessToken());
          let particularId =
            targetTenantId ||
            latestUser?.tenant_id ||
            TokenStorage.getCurrentTenantId() ||
            tokenClaims.tenantId ||
            null;
          let fallbackName = latestUser?.tenant_name || tokenClaims.tenantName || null;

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

          // 2. When particularId is known, fetch directly via GET https://api.fastteamdev.space/tenant/api/v1/tenants/{id}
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

              const activeUser = userRef.current;
              if (
                activeUser &&
                (activeUser.tenant_id !== bridged.tenant_id || activeUser.tenant_name !== bridged.tenant_name)
              ) {
                updateCurrentUserProfile({
                  tenant_id: bridged.tenant_id,
                  tenant_name: bridged.tenant_name,
                });
              }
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

                const activeUser = userRef.current;
                if (
                  activeUser &&
                  (activeUser.tenant_id !== bridged.tenant_id || activeUser.tenant_name !== bridged.tenant_name)
                ) {
                  updateCurrentUserProfile({
                    tenant_id: bridged.tenant_id,
                    tenant_name: bridged.tenant_name,
                  });
                }
                return bridged;
              }
            }
          }

          // 3. Fallback only when particularId could not be resolved from claims or profile
          const listRes = await rmsTenantService.getTenants({ limit: 50 });
          if (listRes.data && listRes.data.length > 0) {
            const matched = listRes.data[0];
            loadedTenantIdRef.current = matched.tenant_id;
            setTenant(matched);
            TokenStorage.setCurrentTenantId(matched.tenant_id);

            const activeUser = userRef.current;
            if (
              activeUser &&
              (activeUser.tenant_id !== matched.tenant_id || activeUser.tenant_name !== matched.tenant_name)
            ) {
              updateCurrentUserProfile({
                tenant_id: matched.tenant_id,
                tenant_name: matched.tenant_name,
              });
            }

            tenantService
              .getOrganizationById(matched.tenant_id)
              .then((org) => setOrganization(org))
              .catch(() => setOrganization(null));

            return matched;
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
          if (inFlightLoadRef.current?.key === requestKey) {
            inFlightLoadRef.current = null;
          }
          setIsLoading(false);
        }
      };

      const promise = run();
      inFlightLoadRef.current = { key: requestKey, promise };
      return promise;
    },
    [isAuthenticated, updateCurrentUserProfile]
  );

  const userRolesKey = user?.roles?.join('|') || '';

  // Sync tenant when user identity or session changes
  useEffect(() => {
    if (!isAuthenticated || !user) {
      loadedTenantIdRef.current = null;
      inFlightLoadRef.current = null;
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
      if (
        tenantRef.current &&
        loadedTenantIdRef.current &&
        (!user.tenant_id || loadedTenantIdRef.current === user.tenant_id)
      ) {
        return;
      }
      void loadTenantProfile(user.tenant_id);
    } else {
      loadedTenantIdRef.current = null;
      inFlightLoadRef.current = null;
      setTenant(null);
    }
  }, [isAuthenticated, user?.id, user?.keycloak_id, user?.tenant_id, userRolesKey, loadTenantProfile]);

  const refreshTenant = useCallback(async (): Promise<TenantItem | null> => {
    return loadTenantProfile(activeTenantId, true);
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
