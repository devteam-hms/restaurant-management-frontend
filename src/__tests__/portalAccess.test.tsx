import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { TokenStorage } from '@/lib/token-storage';
import { isTenantAdmin, isCustomerAuthorized } from '@/lib/permissions';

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

    it('allows tenant admins and blocks END_USER accounts from Admin Portal access', () => {
        expect(isTenantAdmin(['OWNER'])).toBe(true);
        expect(isTenantAdmin(['MANAGER'])).toBe(true);
        expect(isTenantAdmin(['STAFF'])).toBe(true);
        expect(isTenantAdmin(['TENANT_ADMIN'])).toBe(true);
        expect(isTenantAdmin(['END_USER'])).toBe(false);
        expect(isCustomerAuthorized(['END_USER'])).toBe(true);
        expect(isCustomerAuthorized(['OWNER'])).toBe(false);
        // Legacy CUSTOMER tokens must fail closed and not silently gain portal access
        expect(isTenantAdmin(['CUSTOMER'])).toBe(false);
        expect(isCustomerAuthorized(['CUSTOMER'])).toBe(false);
    });
});

