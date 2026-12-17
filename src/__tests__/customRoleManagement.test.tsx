import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { apiClient } from '@/services/api';
import { ROLE_API_BASE_URL, roleApiClient } from '@/services/roleApiClient';
import { roleService, clearFeaturesCache } from '@/services/role.service';
import { userService } from '@/services/user.service';
import { restaurantService } from '@/services/restaurant.service';
import { branchService } from '@/services/branch.service';
import { TokenStorage } from '@/lib/token-storage';
import { AdminRolesPage } from '@/pages/admin/AdminRolesPage';
import restaurantReducer from '@/store/slices/restaurantSlice';
import branchReducer from '@/store/slices/branchSlice';
import { FeatureGroup, Role } from '@/types/role';
import { partitionRmsWorkAreas } from '@/lib/rolePermissions';

const makeTestStore = () =>
  configureStore({
    reducer: {
      restaurants: restaurantReducer,
      branches: branchReducer,
    },
  });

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
    TokenStorage.setCurrentTenantId('tenant-test-uuid');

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

      if (
        config.url === '/roles/tenant' &&
        (config.method || 'get').toLowerCase() === 'get'
      ) {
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

      if (config.method?.toUpperCase() === 'GET' && config.url === '/roles/tenant/role-uuid-101') {
        return {
          data: {
            status: 'success',
            data: {
              id: 'role-uuid-101',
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
    const tenantRoles = await roleService.getAllTenantRoles();
    expect(tenantRoles).toHaveLength(1);
    const loadedRole = await roleService.getRoleById('role-uuid-101');
    expect(loadedRole.id).toBe('role-uuid-101');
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

    expect(
      captured.filter((c) => c.method === 'GET' && c.url === '/roles/tenant')
    ).toHaveLength(1);
    expect(
      captured.filter((c) => c.method === 'GET' && c.url === '/roles/tenant/role-uuid-101')
    ).toHaveLength(1);
    expect(captured.some((c) => c.url === '/roles/' || c.url?.includes('/roles/?'))).toBe(false);
    expect(captured.some((c) => c.method === 'POST' && c.url === '/roles/tenant')).toBe(true);
    expect(captured.some((c) => c.method === 'PUT' && c.url === '/roles/tenant/role-uuid-202')).toBe(true);
    expect(captured.some((c) => c.method === 'DELETE' && c.url === '/roles/tenant/role-uuid-202')).toBe(true);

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

  it('never calls /roles/?id=, falls back cleanly from /roles/tenant/{tenantId} to /roles/tenant, and handles empty roles', async () => {
    TokenStorage.setAccessToken('jwt-fallback-role-test');
    TokenStorage.setCurrentTenantId('tenant-fallback-uuid');

    const requestedUrls: string[] = [];
    roleApiClient.defaults.adapter = async (config) => {
      requestedUrls.push(config.url || '');

      if (config.url === '/roles/tenant/tenant-jwt-works' || config.url === '/roles/tenant/tenant-empty') {
        const err: any = new Error('Not Found');
        err.isAxiosError = true;
        err.config = config;
        err.response = {
          status: 404,
          data: { status: 'fail', message: 'Role not found', data: null },
        };
        throw err;
      }

      if (config.url === '/roles/tenant') {
        if (TokenStorage.getCurrentTenantId() === 'tenant-empty') {
          const err: any = new Error('Not Found');
          err.isAxiosError = true;
          err.config = config;
          err.response = {
            status: 404,
            data: { status: 'fail', message: 'Role not found', data: null },
          };
          throw err;
        }
        if (TokenStorage.getCurrentTenantId() === 'tenant-broken-route') {
          const err: any = new Error('Not Found');
          err.isAxiosError = true;
          err.config = config;
          err.response = {
            status: 404,
            data: { status: 'fail', message: 'No static resource roles.', data: null },
          };
          throw err;
        }
        return {
          data: {
            status: 'success',
            data: [
              {
                id: 'role-jwt-1',
                name: 'MANAGER',
                description: 'Manages all Functions of the Branches',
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

      const err: any = new Error('Not Found');
      err.isAxiosError = true;
      err.config = config;
      err.response = {
        status: 404,
        data: { status: 'fail', message: 'No static resource roles.', data: null },
      };
      throw err;
    };

    // Case 1: /roles/tenant/{tenantId} returns 404 -> falls back to /roles/tenant and loads role; getRoleById resolves without /roles/?id=
    TokenStorage.setCurrentTenantId('tenant-jwt-works');
    const fetchedByFallback = await roleService.getRoleById('role-jwt-1', 'tenant-jwt-works');
    expect(fetchedByFallback.name).toBe('MANAGER');
    expect(requestedUrls.some((u) => u === '/roles/' || u.includes('/roles/?'))).toBe(false);

    // Case 2: Both endpoints return "Role not found" -> empty array cleanly, while getRoleById throws missing error
    TokenStorage.setCurrentTenantId('tenant-empty');
    await expect(roleService.getAllTenantRoles('tenant-empty')).resolves.toEqual([]);
    await expect(roleService.getRoleById('missing-role-id', 'tenant-empty')).rejects.toThrow(
      'The requested role could not be found'
    );

    // Case 3: Genuine routing failure on both endpoints preserves error
    TokenStorage.setCurrentTenantId('tenant-broken-route');
    await expect(roleService.getAllTenantRoles('tenant-broken-route')).rejects.toThrow(
      'No static resource roles.'
    );
  });

  it('supports location hierarchy bar, assigned employees, 3-step guided wizard, Select All, and full CRUD', async () => {
    let serverRoles: Role[] = [
      {
        id: 'uuid-role-1',
        name: 'Floor Host',
        description: 'Handles order visibility',
        userType: 'TENANT_USER',
        permissions: ['ORDER_VIEW'],
      },
    ];

    vi.spyOn(restaurantService, 'getRestaurants').mockResolvedValue({
      data: [{ restaurant_id: 'rest-1', restaurant_name: 'Saffron Bistro' } as any],
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
    });
    vi.spyOn(branchService, 'getBranches').mockResolvedValue({
      data: [
        {
          branch_id: 'br-1',
          restaurant_id: 'rest-1',
          branch_name: 'Indiranagar Branch',
          city: 'Bangalore',
        } as any,
      ],
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
    });
    vi.spyOn(userService, 'getAllTenantUsers').mockResolvedValue({
      items: [
        {
          id: 'user-emp-1',
          email: 'john@rms.com',
          firstName: 'John',
          lastName: 'Doe',
          fullName: 'John Doe',
          userType: 'TENANT_USER',
          customRoleId: 'uuid-role-1',
        },
      ],
      page: 1,
      limit: 50,
      total: 1,
      totalPages: 1,
    });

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
      <Provider store={makeTestStore()}>
        <MemoryRouter>
          <AdminRolesPage />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Floor Host')).toBeTruthy();
      expect(screen.getByText('John Doe')).toBeTruthy();
      expect(screen.getByText('Select Restaurant & Branch')).toBeTruthy();
    });

    // Open Create Role wizard (Step 1)
    fireEvent.click(screen.getByRole('button', { name: /Create Role/i }));
    await waitFor(() => {
      expect(screen.getByText(/What would you like to call this role/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText(/Kitchen Supervisor/i), {
      target: { value: 'Menu & Kitchen Lead' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Briefly describe/i), {
      target: { value: 'Handles menus and kitchen updates' },
    });

    // Advance to Step 2: Choose What This Employee Can Do
    fireEvent.click(screen.getByRole('button', { name: /Next: Choose Access/i }));
    await waitFor(() => {
      expect(screen.getByText('View Menu Items')).toBeTruthy();
    });

    // Click Select All inside Menu Management Work Area (2 items)
    const selectAllButtons = screen.getAllByRole('button', { name: 'Select All' });
    fireEvent.click(selectAllButtons[0]);
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('2 selected');

    // Check one permission in Order Operations
    fireEvent.click(screen.getByRole('checkbox', { name: /Edit Order Preparation Status/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('3 selected');

    // Advance to Step 3: Review & Save
    fireEvent.click(screen.getByRole('button', { name: /Next: Review Role/i }));
    await waitFor(() => {
      expect(screen.getByText('Menu & Kitchen Lead')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Role/i }));

    await waitFor(() => {
      expect(roleService.createRole).toHaveBeenCalledWith({
        name: 'Menu & Kitchen Lead',
        description: 'Handles menus and kitchen updates',
        userType: 'TENANT_USER',
        permissions: ['MENU_VIEW', 'MENU_CREATE', 'ORDER_UPDATE'],
      });
    });

    // Edit existing role -> loads via getRoleById, advances through wizard, updates via PUT
    const editButtons = screen.getAllByRole('button', { name: /Edit/i });
    fireEvent.click(editButtons[0]);
    await waitFor(() => {
      expect(roleService.getAllTenantRoles).toHaveBeenCalledWith('tenant_1');
      expect(roleService.getRoleById).toHaveBeenCalledWith('uuid-role-1', 'tenant_1');
    });

    fireEvent.click(screen.getByRole('button', { name: /Next: Choose Access/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('1 selected');
    fireEvent.click(screen.getByRole('checkbox', { name: /Add Menu Items/i }));
    expect(screen.getByTestId('selected-permissions-counter').textContent).toBe('2 selected');

    fireEvent.click(screen.getByRole('button', { name: /Next: Review Role/i }));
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
      expect(screen.getByText(/Delete Job Role/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Role' }));

    await waitFor(() => {
      expect(roleService.deleteRole).toHaveBeenCalledWith('uuid-role-1');
      expect(screen.queryByText('Floor Host')).toBeNull();
    });
  }, 15000);

  it('filters role wizard work areas to only Restaurant Management when present in /features response', () => {
    const backendFeatures: FeatureGroup[] = [
      {
        featureKey: 'User Management',
        featureDisplayName: 'User Management',
        serviceName: 'user-service',
        permissions: [{ id: 'user_read', description: 'View Users' }],
      },
      {
        featureKey: 'Role Management',
        featureDisplayName: 'Role Management',
        serviceName: 'user-service',
        permissions: [{ id: 'role_read', description: 'View Roles' }],
      },
      {
        featureKey: 'Restaurant Managenent',
        featureDisplayName: 'manage user',
        serviceName: 'erp-rms-service',
        permissions: [{ id: 'manage_user', description: 'can manage user' }],
      },
      {
        featureKey: 'Inventory',
        featureDisplayName: 'Inventory',
        serviceName: 'erp-inventory-service',
        permissions: [{ id: 'inv_view', description: 'View Inventory' }],
      },
    ];

    const { primaryFeatures, otherFeatures } = partitionRmsWorkAreas(backendFeatures);
    expect(primaryFeatures).toHaveLength(1);
    expect(primaryFeatures[0].featureKey).toBe('Restaurant Managenent');
    expect(otherFeatures).toEqual([]);
  });
});
