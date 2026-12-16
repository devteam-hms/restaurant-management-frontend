import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '@/context/AuthContext';
import { TenantProvider, useTenant } from '@/context/TenantContext';
import { TokenStorage } from '@/lib/token-storage';
import { authService } from '@/services/auth.service';
import { userService } from '@/services/user.service';
import { rmsTenantService } from '@/services/rmsTenant.service';
import { tenantService } from '@/services/tenant.service';

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

const TenantProbe: React.FC = () => {
  const { tenant, tenantId, isLoading } = useTenant();
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="tenant-id">{tenantId || 'none'}</span>
      <span data-testid="tenant-name">{tenant?.tenant_name || 'none'}</span>
    </div>
  );
};

describe('TenantContext RCA-1 single-flight & loop prevention', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads tenant profile only once even under StrictMode when user.tenant_id is initially null', async () => {
    TokenStorage.setAccessToken('header.eyJzdWIiOiJ1MSJ9.sig', 3600);
    TokenStorage.setSelectedRoleType('admin');
    TokenStorage.setUser({
      id: 'u1',
      keycloak_id: 'u1',
      email: 'owner@rms.test',
      username: 'owner',
      name: 'Owner',
      roles: ['OWNER'],
      tenant_id: null,
      tenant_name: null,
    });

    vi.spyOn(authService, 'getCurrentUserFromServer').mockResolvedValue(null);
    const myProfileSpy = vi.spyOn(userService, 'getMyProfile').mockResolvedValue({
      id: 'u1',
      tenantId: 'tenant-123',
      tenantName: 'Saffron House',
    } as any);
    const getTenantsSpy = vi.spyOn(rmsTenantService, 'getTenants').mockResolvedValue({
      data: [
        {
          tenant_id: 'tenant-123',
          tenant_name: 'Saffron House',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total: 1,
    } as any);
    const getOrgSpy = vi.spyOn(tenantService, 'getOrganizationById').mockResolvedValue({
      id: 'tenant-123',
      name: 'Saffron House',
    } as any);

    render(
      <React.StrictMode>
        <AuthProvider>
          <TenantProvider>
            <TenantProbe />
          </TenantProvider>
        </AuthProvider>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('tenant-id').textContent).toBe('tenant-123');
    });

    expect(screen.getByTestId('tenant-name').textContent).toBe('Saffron House');
    expect(myProfileSpy).toHaveBeenCalledTimes(1);
    expect(getTenantsSpy).toHaveBeenCalledTimes(0);
    expect(getOrgSpy).toHaveBeenCalledTimes(1);
  });
});
