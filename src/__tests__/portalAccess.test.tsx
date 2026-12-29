import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import axios from 'axios';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { TenantProvider, useTenant } from '@/context/TenantContext';
import { TokenStorage } from '@/lib/token-storage';
import { isTokenExpiredOrExpiring } from '@/lib/jwt';
import { authService } from '@/services/auth.service';
import { rmsTenantService } from '@/services/rmsTenant.service';
import { roleApiClient } from '@/services/roleApiClient';
import { tenantService } from '@/services/tenant.service';
import { userService } from '@/services/user.service';
import { isTenantAdmin, isCustomerAuthorized, isOwner, hasPermission, normalizeRoles } from '@/lib/permissions';
import { PermissionEnum } from '@/types/permissions';

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/context/ToastContext', () => ({
    useToast: () => ({
        error: mockToastError,
        success: mockToastSuccess,
        warning: vi.fn(),
        info: vi.fn(),
    }),
}));

const AuthProbe: React.FC = () => {
    const { user, isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <div>loading</div>;
    return (
        <div>
            <span data-testid="auth-state">{isAuthenticated ? 'authenticated' : 'unauthenticated'}</span>
            <span data-testid="user-email">{user?.email || 'none'}</span>
        </div>
    );
};

describe('Session synchronization and portal access', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('clears React auth state immediately when TokenStorage.notifyAuthExpired fires', async () => {
        TokenStorage.setAccessToken('jwt-token-123');
        TokenStorage.setRefreshToken('refresh-token-123');
        TokenStorage.setSelectedRoleType('admin');
        TokenStorage.setUser({
            id: 'user_1',
            keycloak_id: 'kc_1',
            email: 'owner@rms.com',
            username: 'owner@rms.com',
            name: 'Owner',
            roles: ['OWNER'],
        });

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        expect(screen.getByTestId('auth-state').textContent).toBe('authenticated');
        expect(screen.getByTestId('user-email').textContent).toBe('owner@rms.com');

        await act(async () => {
            TokenStorage.clearAll();
            TokenStorage.notifyAuthExpired();
        });

        expect(screen.getByTestId('auth-state').textContent).toBe('unauthenticated');
        expect(screen.getByTestId('user-email').textContent).toBe('none');
        expect(mockToastError).toHaveBeenCalledWith(
            'Session Expired',
            'Your session has expired. Please sign in again.'
        );
    });

    it('allows CUSTOMER (Tenant Admin), OWNER, MANAGER, STAFF into Admin Portal and isolates END_USER to Dining Portal', () => {
        expect(isTenantAdmin(['CUSTOMER'])).toBe(true);
        expect(isOwner(['CUSTOMER'])).toBe(true);
        expect(hasPermission(['CUSTOMER'], PermissionEnum.MANAGE_TENANT)).toBe(true);
        expect(hasPermission(['CUSTOMER'], PermissionEnum.MANAGE_RESTAURANT)).toBe(true);
        expect(isCustomerAuthorized(['CUSTOMER'])).toBe(false);

        expect(isTenantAdmin(['OWNER'])).toBe(true);
        expect(isTenantAdmin(['MANAGER'])).toBe(true);
        expect(isTenantAdmin(['STAFF'])).toBe(true);
        expect(isTenantAdmin(['END_USER'])).toBe(false);
        expect(isCustomerAuthorized(['END_USER'])).toBe(true);
        expect(isCustomerAuthorized(['OWNER'])).toBe(false);

        const normalized = normalizeRoles([
            'CUSTOMER',
            'manage-account',
            'offline_access',
            'default-roles-erp-realm',
            'uma_authorization',
        ]);
        expect(normalized[0]).toBe('CUSTOMER');
        expect(normalized).not.toContain('offline_access');
        expect(normalized).not.toContain('default-roles-erp-realm');
    });

    it('permits CUSTOMER role into Admin Portal during login even when id and tenant_id are null', async () => {
        vi.spyOn(authService, 'login').mockImplementation(async () => {
            TokenStorage.setAccessToken('mock-kc-access');
            return {
                access_token: 'mock-kc-access',
                refresh_token: 'mock-kc-refresh',
                token_type: 'Bearer',
                expires_in: 3600,
                user: {
                    id: null,
                    keycloak_id: 'a4f133a3-5cd7-4e33-89d5-4f8abda9aed',
                    email: 'sneharoy@yopmail.com',
                    username: 'sneharoy@yopmail.com',
                    name: 'sneharoy@yopmail.com',
                    roles: [
                        'CUSTOMER',
                        'manage-account',
                        'manage-account-links',
                        'view-profile',
                        'offline_access',
                        'default-roles-erp-realm',
                        'uma_authorization',
                    ],
                    tenant_id: null,
                    tenant_name: null,
                },
            };
        });

        const LoginTrigger: React.FC = () => {
            const { login, user, isAuthenticated } = useAuth();
            return (
                <div>
                    <button onClick={() => void login({ email: 'sneharoy@yopmail.com', password: 'secret' }, 'admin')}>
                        Trigger Admin Login
                    </button>
                    <span data-testid="login-state">{isAuthenticated ? user?.roles.join(',') : 'logged_out'}</span>
                </div>
            );
        };

        render(
            <AuthProvider>
                <LoginTrigger />
            </AuthProvider>
        );

        await act(async () => {
            screen.getByText('Trigger Admin Login').click();
        });

        await waitFor(() => {
            expect(screen.getByTestId('login-state').textContent).toContain('CUSTOMER');
        });
        expect(mockToastError).not.toHaveBeenCalled();
    });

    it('resolves particular tenant via /users/my-profile + GET /tenants/{id} instead of getAllOrganizations', async () => {
        TokenStorage.setAccessToken('jwt-cust-admin');
        TokenStorage.setSelectedRoleType('admin');
        TokenStorage.setUser({
            id: null,
            keycloak_id: 'kc-sneha-1',
            email: 'sneharoy@yopmail.com',
            username: 'sneharoy@yopmail.com',
            name: 'Sneha Roy',
            roles: ['CUSTOMER'],
            tenant_id: null,
            tenant_name: null,
        });

        vi.spyOn(rmsTenantService, 'getTenants').mockResolvedValue({
            data: [],
            total: 0,
            page: 1,
            limit: 50,
            total_pages: 1,
        });
        vi.spyOn(userService, 'getMyProfile').mockResolvedValue({
            id: 'u-sneha-1',
            email: 'sneharoy@yopmail.com',
            firstName: 'Sneha',
            lastName: 'Roy',
            fullName: 'Sneha Roy',
            userType: 'CUSTOMER',
            tenantId: 'org-sneha-99',
        });
        const getOrgByIdSpy = vi.spyOn(tenantService, 'getOrganizationById').mockResolvedValue({
            id: 'org-sneha-99',
            name: "Sneha's Kitchen",
            status: 'ACTIVE',
            billingMode: 'SAAS',
        });
        const getAllOrgsSpy = vi.spyOn(tenantService, 'getAllOrganizations');

        const TenantProbe: React.FC = () => {
            const { tenant, organization } = useTenant();
            return (
                <div>
                    <span data-testid="resolved-tenant-name">{tenant?.tenant_name || 'none'}</span>
                    <span data-testid="resolved-org-id">{organization?.id || 'none'}</span>
                </div>
            );
        };

        render(
            <AuthProvider>
                <TenantProvider>
                    <TenantProbe />
                </TenantProvider>
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId('resolved-tenant-name').textContent).toBe("Sneha's Kitchen");
            expect(screen.getByTestId('resolved-org-id').textContent).toBe('org-sneha-99');
        });
        expect(getOrgByIdSpy).toHaveBeenCalledWith('org-sneha-99');
        expect(getAllOrgsSpy).not.toHaveBeenCalled();
    });

    it('proactively refreshes an expired JWT before calling roleApiClient endpoints', async () => {
        const makeJwtWithExp = (expSeconds: number) => {
            const hdr = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
            const pay = btoa(JSON.stringify({ sub: 'kc-1', exp: expSeconds }));
            return `${hdr}.${pay}.sig`;
        };
        const expiredJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) - 120);
        const freshJwt = makeJwtWithExp(Math.floor(Date.now() / 1000) + 600);

        expect(isTokenExpiredOrExpiring(expiredJwt)).toBe(true);
        expect(isTokenExpiredOrExpiring(freshJwt)).toBe(false);
        expect(isTokenExpiredOrExpiring('opaque-test-token')).toBe(false);

        TokenStorage.setAccessToken(expiredJwt);
        TokenStorage.setRefreshToken('valid-refresh-tok');

        const refreshSpy = vi.spyOn(axios, 'post').mockResolvedValue({
            data: {
                access_token: freshJwt,
                refresh_token: 'rotated-refresh-tok',
                token_type: 'Bearer',
                expires_in: 600,
            },
        });

        const defaultAdapter = roleApiClient.defaults.adapter;
        let seenAuthHeader = '';
        roleApiClient.defaults.adapter = async (config) => {
            seenAuthHeader = String(config.headers?.Authorization || '');
            return { data: { status: 'success', data: { id: 'role-1' } }, status: 201, statusText: 'Created', headers: {}, config };
        };

        try {
            await roleApiClient.post('/roles/tenant', {
                name: 'MANAGER',
                description: 'Can Manage User',
                userType: 'TENANT_USER',
                permissions: ['MANAGE_USER'],
            });
            expect(refreshSpy).toHaveBeenCalledTimes(1);
            expect(seenAuthHeader).toBe(`Bearer ${freshJwt}`);
            expect(TokenStorage.getAccessToken()).toBe(freshJwt);
        } finally {
            roleApiClient.defaults.adapter = defaultAdapter;
        }
    });
});

