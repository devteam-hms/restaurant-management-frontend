import { apiClient, extractErrorMessage } from './api';
import {
  LoginPayload,
  RefreshTokenPayload,
  TokenResponse,
  AuthUser,
  TenantSignupPayload,
  TenantSignupResponse,
} from '@/types/auth';
import { TokenStorage } from '@/lib/token-storage';
import { extractTenantClaimsFromToken } from '@/lib/jwt';
import { normalizeRoles } from '@/lib/permissions';
import { rmsTenantService } from './rmsTenant.service';
import { tenantService } from './tenant.service';
import { userService } from './user.service';
import { INITIAL_CUSTOMERS, INITIAL_STAFF_USERS } from './mockData';

export const authService = {
  /**
   * Authenticate user with Keycloak credentials via backend POST /auth/login
   */
  async login(payload: LoginPayload, selectedRoleType?: 'customer' | 'admin'): Promise<TokenResponse> {
    try {
      const response = await apiClient.post<TokenResponse>('/auth/login', {
        username: payload.username || (payload.email && !payload.email.includes('@') ? payload.email : undefined),
        email: payload.email && payload.email.includes('@') ? payload.email : undefined,
        password: payload.password,
      });
      const data = response.data;

      if (data.access_token) {
        TokenStorage.setAccessToken(data.access_token, data.expires_in);
        if (data.refresh_token) {
          TokenStorage.setRefreshToken(
            data.refresh_token,
            data.refresh_expires_in || 604800
          );
        }

        const rawRoles = data.user?.roles || [];
        const normalizedRoles = normalizeRoles(rawRoles, selectedRoleType);
        const tokenTenant = extractTenantClaimsFromToken(data.access_token);

        let userObj: AuthUser = {
          id: data.user?.id || null,
          keycloak_id: data.user?.keycloak_id || '',
          email: data.user?.email || payload.email || null,
          username: data.user?.username || payload.username || null,
          name: data.user?.name || (payload.email ? payload.email.split('@')[0] : 'Administrator'),
          roles: normalizedRoles,
          tenant_id: data.user?.tenant_id || tokenTenant.tenantId || null,
          tenant_name: data.user?.tenant_name || tokenTenant.tenantName || null,
          custom_role_id: (data.user as any)?.custom_role_id || null,
          custom_role_name: (data.user as any)?.custom_role_name || null,
        };

        if (userObj.tenant_id) {
          TokenStorage.setCurrentTenantId(userObj.tenant_id);
        }

        // If user is staff/owner/admin, resolve their particular tenant organization
        const isStaff = userObj.roles?.some((r) =>
          ['CUSTOMER', 'OWNER', 'MANAGER', 'STAFF', 'SUPER_ADMIN', 'SUPERADMIN'].includes(r.toUpperCase())
        );

        if (isStaff) {
          if (!userObj.tenant_id) {
            try {
              const tenantRes = await rmsTenantService.getTenants({ page: 1, limit: 1 });
              if (tenantRes.data && tenantRes.data.length > 0) {
                const activeTenant = tenantRes.data[0];
                userObj = {
                  ...userObj,
                  tenant_id: activeTenant.tenant_id,
                  tenant_name: activeTenant.tenant_name,
                };
                TokenStorage.setCurrentTenantId(activeTenant.tenant_id);
              }
            } catch (tErr) {
              console.warn('Could not load tenant during login:', tErr);
            }
          }

          if (!userObj.tenant_id) {
            try {
              const profile = await userService.getMyProfile();
              if (profile) {
                userObj = {
                  ...userObj,
                  name: profile.fullName || userObj.name,
                  tenant_id: profile.tenantId || userObj.tenant_id || null,
                  tenant_name: profile.tenantName || userObj.tenant_name || null,
                };
              }
            } catch {
              // User profile service unavailable or unprovisioned; continue cleanly
            }
          }

          if (userObj.tenant_id) {
            TokenStorage.setCurrentTenantId(userObj.tenant_id);
            if (!userObj.tenant_name) {
              try {
                const org = await tenantService.getOrganizationById(userObj.tenant_id);
                if (org?.name) {
                  userObj = { ...userObj, tenant_name: org.name };
                }
              } catch {
                // Keep resolved tenant_id cleanly if organization lookup fails
              }
            }
          }
        }

        TokenStorage.setUser(userObj);
        if (selectedRoleType) TokenStorage.setSelectedRoleType(selectedRoleType);

        return {
          ...data,
          user: userObj,
        };
      }
      return data;
    } catch (error: any) {
      const isNetworkErr = error?.code === 'ERR_NETWORK' || !error.response;
      const enableMock = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';

      if (isNetworkErr && enableMock) {
        console.warn('Backend server offline. Initiating interactive demo authentication fallback.');
        return this.demoLogin(payload, selectedRoleType);
      }
      throw new Error(extractErrorMessage(error));
    }
  },

  /**
   * Demo fallback login simulating Keycloak credentials when backend server is completely unreachable
   */
  demoLogin(payload: LoginPayload, selectedRoleType?: 'customer' | 'admin'): TokenResponse {
    const identifier = (payload.email || payload.username || '').toLowerCase();

    if (selectedRoleType === 'admin') {
      if (identifier.includes('customer')) {
        throw new Error('Access Denied: This account only has Customer permissions and cannot access the Restaurant Management Portal.');
      }
      let tenant_id = 'tenant-rms-001';
      let tenant_name = 'RMS Hospitality Group';
      let staffName = 'Rajiv Malhotra (Executive Director)';
      let staffRole = 'OWNER';

      const staff = INITIAL_STAFF_USERS.find((s) => s.email.toLowerCase() === identifier);
      if (staff) {
        tenant_id = staff.tenant_id;
        staffName = staff.name;
        staffRole = staff.role;
      } else {
        const slug = identifier.split('@')[0].replace(/[^a-z0-9]/g, '-');
        tenant_id = `tenant-${slug}`;
        tenant_name = `${slug.toUpperCase()} Dining Enterprise`;
        staffName = `${identifier.split('@')[0].toUpperCase()} (Executive)`;
        staffRole = 'OWNER';
      }

      const authUser: AuthUser = {
        id: `user-${identifier.split('@')[0]}`,
        keycloak_id: `kc-${identifier.split('@')[0]}`,
        email: identifier.includes('@') ? identifier : `${identifier}@rms.com`,
        username: identifier.split('@')[0],
        roles: [staffRole, 'CUSTOMER'],
        name: staffName,
        tenant_id: tenant_id,
        tenant_name: tenant_name,
        branch_id: 'branch-001',
      };

      const tokenRes: TokenResponse = {
        access_token: `mock_jwt_admin_${Date.now()}`,
        refresh_token: `mock_refresh_${Date.now()}`,
        token_type: 'Bearer',
        expires_in: 3600,
        user: authUser,
      };

      TokenStorage.setAccessToken(tokenRes.access_token, tokenRes.expires_in);
      TokenStorage.setRefreshToken(tokenRes.refresh_token || '', 86400);
      TokenStorage.setUser(authUser);
      TokenStorage.setCurrentTenantId(tenant_id);
      if (selectedRoleType) TokenStorage.setSelectedRoleType(selectedRoleType);

      return tokenRes;
    } else {
      const customer = INITIAL_CUSTOMERS.find(c => c.email.toLowerCase() === identifier) || INITIAL_CUSTOMERS[0];
      const authUser: AuthUser = {
        id: customer.id,
        keycloak_id: `kc-${customer.id}`,
        email: customer.email,
        username: customer.name.toLowerCase().replace(/\s+/g, '.'),
        roles: ['END_USER'],
        name: customer.name,
        avatar: customer.avatar,
      };

      const tokenRes: TokenResponse = {
        access_token: `mock_jwt_customer_${Date.now()}`,
        refresh_token: `mock_refresh_${Date.now()}`,
        token_type: 'Bearer',
        expires_in: 3600,
        user: authUser,
      };

      TokenStorage.setAccessToken(tokenRes.access_token, tokenRes.expires_in);
      TokenStorage.setRefreshToken(tokenRes.refresh_token || '', 86400);
      TokenStorage.setUser(authUser);
      if (selectedRoleType) TokenStorage.setSelectedRoleType(selectedRoleType);

      return tokenRes;
    }
  },

  /**
   * Refresh access token via backend POST /auth/refresh
   */
  async refreshToken(payload: RefreshTokenPayload): Promise<TokenResponse> {
    const response = await apiClient.post<TokenResponse>('/auth/refresh', payload);
    const data = response.data;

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
    }
    return data;
  },

  /**
   * Register a new restaurant tenant organization and initial owner account via POST /tenants/signup
   */
  async signupTenant(payload: TenantSignupPayload): Promise<TenantSignupResponse> {
    try {
      const response = await apiClient.post<TenantSignupResponse>('/tenants/signup', payload);
      return response.data;
    } catch (error: any) {
      const isNetworkErr = error?.code === 'ERR_NETWORK' || !error.response;
      const enableMock = import.meta.env.VITE_ENABLE_MOCK_FALLBACK === 'true';
      if (isNetworkErr && enableMock) {
        const mockTenantId = `tenant-${Date.now().toString(36)}`;
        const mockUserId = `user-${Date.now().toString(36)}`;
        return {
          message: 'Tenant registration successful',
          tenant_id: mockTenantId,
          user_id: mockUserId,
        };
      }
      throw new Error(extractErrorMessage(error));
    }
  },

  /**
   * Clear credentials and purge tenant cache on logout
   */
  logout(): void {
    TokenStorage.clearAll();
    rmsTenantService.clearAllTenantData();
  },

  /**
   * Get current stored authenticated user profile
   */
  getCurrentUser(): AuthUser | null {
    return TokenStorage.getUser();
  },

  /**
   * Refresh current user profile from storage/token
   */
  async getCurrentUserFromServer(): Promise<AuthUser | null> {
    return TokenStorage.getUser();
  },

  /**
   * Check if user is currently authenticated
   */
  isAuthenticated(): boolean {
    return !!TokenStorage.getAccessToken();
  },
};
