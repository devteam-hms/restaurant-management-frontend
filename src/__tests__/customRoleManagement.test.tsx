import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { apiClient } from '@/services/api';
import { ROLE_API_BASE_URL, roleApiClient } from '@/services/roleApiClient';
import { roleService, clearFeaturesCache } from '@/services/role.service';
import { TokenStorage } from '@/lib/token-storage';
import { AdminRolesPage } from '@/pages/admin/AdminRolesPage';
import { FeatureGroup, Role } from '@/types/role';

const mockSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('motion/react', () => {
  const ReactActual = require('react');
  const makeMotion = (tag: string) =>
    ReactActual.forwardRef(
      (
        { children, whileTap: _wt, whileHover: _wh, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: any,
        ref: any
      ) => ReactActual.createElement(tag, { ...rest, ref }, children)
    );
  return {
    motion: new Proxy({}, { get: (_target, prop: string) => makeMotion(prop) }),
    AnimatePresence: ({ children }: any) => ReactActual.createElement(ReactActual.Fragment, null, children),
  };
});

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    success: mockSuccess,
    error: mockToastError,
  }),
}));

vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({
    tenant: {
      tenant_id: 'tenant_1',
      tenant_name: 'Royal Group',
    },
    tenantId: 'tenant_1',
    isLoading: false,
    error: null,
    refreshTenant: vi.fn(),
    updateTenant: vi.fn(),
  }),
}));

vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'dark',
    setTheme: vi.fn(),
    toggleTheme: vi.fn(),
  }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user_owner_1',
      keycloak_id: 'kc_owner_1',
      email: 'owner@rms.com',
      username: 'owner@rms.com',
      name: 'Restaurant Owner',
      roles: ['OWNER'],
      tenant_id: 'tenant_1',
      tenant_name: 'Royal Group',
    },
    isAuthenticated: true,
    isLoading: false,
    selectedRoleType: 'admin',
    setSelectedRoleType: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    updateCurrentUserProfile: vi.fn(),
  }),
}));

const SAMPLE_FEATURES: FeatureGroup[] = [
  {
    featureKey: 'MENU_MANAGEMENT',
    featureDisplayName: 'Menu Management',
    serviceName: 'rms-core-service',
    permissions: [
      { id: 'MENU_VIEW', description: 'View Menu Items' },
      { id: 'MENU_CREATE', description: 'Create Menu Items' },
    ],
  },
  {
    featureKey: 'ORDER_OPERATIONS',
    featureDisplayName: 'Order Operations',
    serviceName: 'rms-core-service',
    permissions: [
      { id: 'ORDER_VIEW', description: 'View Kitchen Orders' },
      { id: 'ORDER_UPDATE', description: 'Update Order Preparation Status' },
    ],
  },
];

describe('Custom Role Management — Features Catalog, Client Isolation & CRUD UI', () => {
  const defaultRoleAdapter = roleApiClient.defaults.adapter;
  const defaultGlobalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    clearFeaturesCache();
    localStorage.clear();
  });

  afterEach(() => {
    roleApiClient.defaults.adapter = defaultRoleAdapter;
    apiClient.defaults.adapter = defaultGlobalAdapter;
    clearFeaturesCache();
    vi.restoreAllMocks();
  });

  it('fetches /features via roleApiClient, caches per session, and keeps global apiClient untouched', async () => {
    expect(roleApiClient).not.toBe(apiClient);
    expect(ROLE_API_BASE_URL).toBe('https://api.fastteamdev.space/user/api/v1');

    TokenStorage.setAccessToken('jwt-feature-test-token');

    const globalRequests: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      globalRequests.push(config.url || '');
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };

    const captured: Array<{ method?: string; url?: string; params?: any; data?: any; auth?: string }> = [];
    roleApiClient.defaults.adapter = async (config) => {
      captured.push({
        method: (config.method || 'get').toUpperCase(),
        url: config.url,
        params: config.params,
        data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
        auth: String(config.headers?.Authorization || ''),
      });

      if (config.url === '/features') {
        return {
          data: {
            status: 'success',
            message: 'Features fetched successfully',
            data: SAMPLE_FEATURES,
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }

      if (config.url === '/roles/tenant' && (config.method || 'get').toLowerCase() === 'get') {
        return {
          data: {
            status: 'success',
            data: [
              {
                id: 'role-uuid-101',
                name: 'Kitchen Lead',
                description: 'Manages orders',
                userType: 'TENANT_USER',
                permissions: ['ORDER_VIEW'],
              },
            ],
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }

      if (config.url === '/roles/') {
        return {
          data: {
            status: 'success',
            data: {
              id: config.params?.id,
              name: 'Kitchen Lead',
              description: 'Manages orders',
              userType: 'TENANT_USER',
              permissions: ['ORDER_VIEW'],
            },
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }

      return {
        data: {
          status: 'success',
          data: {
            id: 'role-uuid-202',
            ...(typeof config.data === 'string' ? JSON.parse(config.data) : config.data),
          },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    // 1. Call getAllFeatures twice: second call must hit cache without duplicate HTTP call
    const featuresFirst = await roleService.getAllFeatures();
    const featuresSecond = await roleService.getAllFeatures();
    expect(featuresFirst).toEqual(SAMPLE_FEATURES);
    expect(featuresSecond).toEqual(SAMPLE_FEATURES);
    expect(captured.filter((c) => c.url === '/features')).toHaveLength(1);

    // Force refresh bypasses cache
    await roleService.getAllFeatures({ forceRefresh: true });
    expect(captured.filter((c) => c.url === '/features')).toHaveLength(2);

    // Role CRUD endpoints
    await roleService.getAllTenantRoles();
    await roleService.getRoleById('role-uuid-101');
    await roleService.createRole({
      name: 'Shift Lead',
      description: 'Oversees shift',
      userType: 'TENANT_USER',
      permissions: ['MENU_VIEW', 'ORDER_UPDATE'],
    });
    await roleService.updateRole('role-uuid-202', {
      name: 'Shift Manager',
      description: 'Updated description',
      permissions: ['MENU_VIEW', 'ORDER_VIEW', 'ORDER_UPDATE'],
    });
    await roleService.deleteRole('role-uuid-202');

    // Global apiClient must stay completely untouched
    expect(globalRequests).toEqual([]);
    captured.forEach((req) => {
      expect(req.auth).toBe('Bearer jwt-feature-test-token');
    });
  });

  it('normalizes 401 and 403 Role/Features API errors into clear messages', async () => {
    roleApiClient.defaults.adapter = async (config) => {
      const err: any = new Error('Request failed with status code 403');
      err.isAxiosError = true;
      err.config = config;
      err.response = {
        status: 403,
        data: { status: 'fail', message: 'Forbidden for tenant feature catalog', data: null },
      };
      throw err;
    };

    await expect(roleService.getAllFeatures()).rejects.toThrow(
      'Forbidden for tenant feature catalog'
    );
  });

  it('supports grouped dynamic features, feature-level Select All, preserving selections across tabs, and full CRUD', async () => {
    let serverRoles: Role[] = [
      {
        id: 'uuid-role-1',
        name: 'Floor Host',
        description: 'Handles order visibility',
        userType: 'TENANT_USER',
        permissions: ['ORDER_VIEW'],
      },
    ];

    vi.spyOn(roleService, 'getAllFeatures').mockResolvedValue(SAMPLE_FEATURES);
    vi.spyOn(roleService, 'getAllTenantRoles').mockImplementation(async () => [...serverRoles]);
    vi.spyOn(roleService, 'getRoleById').mockImplementation(async (id) => {
      const found = serverRoles.find((r) => r.id === id);
      if (!found) throw new Error('Not found');
      return { ...found };
    });
    vi.spyOn(roleService, 'createRole').mockImplementation(async (payload) => {
      const created: Role = { id: 'uuid-role-2', ...payload };
      serverRoles = [...serverRoles, created];
      return created;
    });
    vi.spyOn(roleService, 'updateRole').mockImplementation(async (id, payload) => {
      serverRoles = serverRoles.map((r) => (r.id === id ? { ...r, ...payload } : r));
      return serverRoles.find((r) => r.id === id)!;
    });
    vi.spyOn(roleService, 'deleteRole').mockImplementation(async (id) => {
      serverRoles = serverRoles.filter((r) => r.id !== id);
    });

    render(
      <MemoryRouter>
        <AdminRolesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Floor Host')).toBeTruthy();
    });

    // Open Create Role modal -> verifies dynamic features & descriptions loaded from /features
    fireEvent.click(screen.getByRole('button', { name: /Create Role/i }));
    await waitFor(() => {
      expect(screen.getByText('View Menu Items')).toBeTruthy();
      expect(screen.getAllByText('View Kitchen Orders').length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.change(screen.getByPlaceholderText(/Kitchen Shift Lead/i), {
      target: { value: 'Menu & Kitchen Lead' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Describe the responsibilities/i), {
      target: { value: 'Handles menus and kitchen updates' },
    });

    // Filter to Menu Management feature tab and click Select All for that feature
    fireEvent.click(screen.getByRole('button', { name: /Menu Management/i }));
    const selectAllInFeatureButtons = screen.getAllByRole('button', { name: 'Select All' });
    // Feature-level Select All button inside card header
    fireEvent.click(selectAllInFeatureButtons[1]);
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('2 selected');

    // Switch to Order Operations tab -> previous 2 selections MUST be preserved
    fireEvent.click(screen.getByRole('button', { name: /Order Operations/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('2 selected');
    fireEvent.click(screen.getByRole('button', { name: /Update Order Preparation Status/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('3 selected');

    // Submit Create -> sends exact permission IDs
    fireEvent.click(screen.getByRole('button', { name: /Create Custom Role/i }));
    await waitFor(() => {
      expect(roleService.createRole).toHaveBeenCalledWith({
        name: 'Menu & Kitchen Lead',
        description: 'Handles menus and kitchen updates',
        userType: 'TENANT_USER',
        permissions: ['MENU_VIEW', 'MENU_CREATE', 'ORDER_UPDATE'],
      });
      expect(screen.getByText('Menu & Kitchen Lead')).toBeTruthy();
    });

    // Edit existing role -> loads via getRoleById, preserves selection, updates via PUT
    const editButtons = screen.getAllByRole('button', { name: /Edit/i });
    fireEvent.click(editButtons[0]);
    await waitFor(() => {
      expect(roleService.getRoleById).toHaveBeenCalledWith('uuid-role-1');
    });
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('1 selected');
    fireEvent.click(screen.getByRole('button', { name: /Create Menu Items/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('2 selected');
    fireEvent.click(screen.getByRole('button', { name: /Save Role Changes/i }));

    await waitFor(() => {
      expect(roleService.updateRole).toHaveBeenCalledWith('uuid-role-1', {
        name: 'Floor Host',
        description: 'Handles order visibility',
        userType: 'TENANT_USER',
        permissions: ['ORDER_VIEW', 'MENU_CREATE'],
      });
    });

    // Delete role via confirmation modal
    const deleteButtons = screen.getAllByRole('button', { name: /Delete/i });
    fireEvent.click(deleteButtons[0]);
    await waitFor(() => {
      expect(screen.getByText(/Delete Custom Role/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Role' }));

    await waitFor(() => {
      expect(roleService.deleteRole).toHaveBeenCalledWith('uuid-role-1');
      expect(screen.queryByText('Floor Host')).toBeNull();
    });
  });
});
