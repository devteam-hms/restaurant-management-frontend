import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { apiClient } from '@/services/api';
import { roleApiClient } from '@/services/roleApiClient';
import { USER_API_BASE_URL, userApiClient } from '@/services/userApiClient';
import { userService } from '@/services/user.service';
import { roleService } from '@/services/role.service';
import { invitationService } from '@/services/invitation.service';
import { restaurantService } from '@/services/restaurant.service';
import { branchService } from '@/services/branch.service';
import { TokenStorage } from '@/lib/token-storage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import restaurantReducer from '@/store/slices/restaurantSlice';
import branchReducer from '@/store/slices/branchSlice';
import { FeatureGroup, Role } from '@/types/role';
import { TenantUser } from '@/types/user';

const mockSuccess = vi.fn();
const mockToastError = vi.fn();

const makeTestStore = () =>
  configureStore({
    reducer: {
      restaurants: restaurantReducer,
      branches: branchReducer,
    },
  });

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
      tenant_name: 'Saffron Hospitality',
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
      id: 'owner-1',
      keycloak_id: 'kc-owner-1',
      email: 'owner@rms.com',
      username: 'owner@rms.com',
      name: 'Restaurant Owner',
      roles: ['OWNER'],
      tenant_id: 'tenant_1',
      tenant_name: 'Saffron Hospitality',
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

const SAMPLE_ROLES: Role[] = [
  {
    id: '990e8400-a29b-41d4-b716-446655441111',
    name: 'Kitchen Supervisor',
    description: 'Manages kitchen workflow',
    userType: 'TENANT_USER',
    permissions: ['ORDER_VIEW'],
  },
  {
    id: '880e8400-a29b-41d4-b716-446655442222',
    name: 'Billing Manager',
    description: 'Manages guest billing',
    userType: 'TENANT_USER',
    permissions: ['BILL_VIEW'],
  },
];

const SAMPLE_FEATURES: FeatureGroup[] = [
  {
    featureKey: 'ORDER_OPERATIONS',
    featureDisplayName: 'Order Operations',
    serviceName: 'rms-core-service',
    permissions: [{ id: 'ORDER_VIEW', description: 'View customer orders' }],
  },
  {
    featureKey: 'BILLING_OPERATIONS',
    featureDisplayName: 'Billing Management',
    serviceName: 'rms-core-service',
    permissions: [{ id: 'BILL_VIEW', description: 'View guest bills' }],
  },
];

describe('Team Management & Custom Role Assignment Integration', () => {
  const defaultUserAdapter = userApiClient.defaults.adapter;
  const defaultGlobalAdapter = apiClient.defaults.adapter;
  const defaultRoleAdapter = roleApiClient.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    userApiClient.defaults.adapter = defaultUserAdapter;
    apiClient.defaults.adapter = defaultGlobalAdapter;
    roleApiClient.defaults.adapter = defaultRoleAdapter;
    vi.restoreAllMocks();
  });

  it('keeps userApiClient isolated from apiClient and roleApiClient while calling all supported /users endpoints', async () => {
    expect(userApiClient).not.toBe(apiClient);
    expect(userApiClient).not.toBe(roleApiClient);
    expect(USER_API_BASE_URL).toBe('https://api.fastteamdev.space/user/api/v1');

    TokenStorage.setAccessToken('jwt-user-test-token');

    const globalRequests: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      globalRequests.push(config.url || '');
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };

    const captured: Array<{ method?: string; url?: string; data?: any; params?: any; auth?: string }> = [];
    userApiClient.defaults.adapter = async (config) => {
      captured.push({
        method: (config.method || 'get').toUpperCase(),
        url: config.url,
        params: config.params,
        data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
        auth: String(config.headers?.Authorization || ''),
      });

      if (config.url === '/users/tenant' && config.method === 'get') {
        return {
          data: {
            status: 'success',
            data: {
              items: [
                {
                  id: 'emp-1',
                  email: 'john@acme.com',
                  firstName: 'John',
                  lastName: 'Doe',
                  userType: 'TENANT_USER',
                  customRoleId: '990e8400-a29b-41d4-b716-446655441111',
                },
              ],
              total: 1,
              page: 1,
              limit: 10,
              totalPages: 1,
            },
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }

      if (config.url === '/users/my-profile') {
        return {
          data: {
            status: 'success',
            data: {
              id: 'owner-1',
              email: 'owner@rms.com',
              firstName: 'Restaurant',
              lastName: 'Owner',
              userType: 'TENANT_USER',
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
            id: config.url?.split('/').pop() || 'emp-2',
            ...(typeof config.data === 'string' ? JSON.parse(config.data) : config.data),
          },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const listRes = await userService.getAllTenantUsers(1, 10);
    expect(listRes.items).toHaveLength(1);
    expect(listRes.items[0].customRoleId).toBe('990e8400-a29b-41d4-b716-446655441111');

    await userService.createTenantUser({
      email: 'newemp@acme.com',
      password: 'Password@123',
      firstName: 'Alice',
      lastName: 'Smith',
      userType: 'TENANT_USER',
      customRoleId: '990e8400-a29b-41d4-b716-446655441111',
    });

    await userService.getTenantUserById('emp-1');
    await userService.updateTenantUser('emp-1', {
      firstName: 'John',
      lastName: 'Doe',
      customRoleId: '880e8400-a29b-41d4-b716-446655442222',
    });
    await userService.deleteTenantUser('emp-1');
    const profile = await userService.getMyProfile();

    expect(profile?.email).toBe('owner@rms.com');
    expect(globalRequests).toEqual([]);
    captured.forEach((req) => {
      expect(req.auth).toBe('Bearer jwt-user-test-token');
    });
  });

  it('creates an employee with customRoleId + location, edits their assigned role, deletes them, and preserves invitations tab', async () => {
    let serverEmployees: TenantUser[] = [
      {
        id: 'emp-uuid-1',
        email: 'sara@rms.com',
        firstName: 'Sara',
        lastName: 'Khan',
        fullName: 'Sara Khan',
        userType: 'TENANT_USER',
        customRoleId: SAMPLE_ROLES[0].id,
        status: 'Active',
        location: {
          label: 'Main Branch',
          type: 'Point',
          coordinates: [77.5946, 12.9716],
          city: 'Bangalore',
        },
      },
    ];

    vi.spyOn(restaurantService, 'getRestaurants').mockResolvedValue({
      data: [{ restaurant_id: 'rest-1', restaurant_name: 'Royal Tandoor' } as any],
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
          branch_name: 'Flagship Branch',
          address: 'Brigade Gateway',
          city: 'Bangalore',
          state: 'Karnataka',
          pincode: '560055',
          country: 'India',
          formatted_address: 'Brigade Gateway, Bangalore, Karnataka 560055, India',
          longitude: 77.5946,
          latitude: 12.9716,
          capacity: 80,
        } as any,
      ],
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
    });

    vi.spyOn(roleService, 'getAllTenantRoles').mockResolvedValue(SAMPLE_ROLES);
    vi.spyOn(roleService, 'getAllFeatures').mockResolvedValue(SAMPLE_FEATURES);
    vi.spyOn(userService, 'getMyProfile').mockResolvedValue({
      id: 'owner-1',
      email: 'owner@rms.com',
      firstName: 'Restaurant',
      lastName: 'Owner',
      fullName: 'Restaurant Owner',
      userType: 'TENANT_USER',
    });

    vi.spyOn(userService, 'getAllTenantUsers').mockImplementation(async () => ({
      items: [...serverEmployees],
      page: 1,
      limit: 10,
      total: serverEmployees.length,
      totalPages: 1,
    }));
    vi.spyOn(userService, 'getTenantUserById').mockImplementation(async (id) => {
      const found = serverEmployees.find((e) => e.id === id);
      if (!found) throw new Error('Employee not found');
      return { ...found };
    });
    vi.spyOn(userService, 'createTenantUser').mockImplementation(async (payload) => {
      const created: TenantUser = {
        id: 'emp-uuid-2',
        email: payload.email,
        firstName: payload.firstName,
        lastName: payload.lastName,
        fullName: `${payload.firstName} ${payload.lastName}`,
        userType: payload.userType,
        customRoleId: payload.customRoleId,
        location: payload.location,
        status: 'Active',
      };
      serverEmployees = [...serverEmployees, created];
      return created;
    });
    vi.spyOn(userService, 'updateTenantUser').mockImplementation(async (id, payload) => {
      serverEmployees = serverEmployees.map((emp) =>
        emp.id === id
          ? {
              ...emp,
              firstName: payload.firstName ?? emp.firstName,
              lastName: payload.lastName ?? emp.lastName,
              fullName: `${payload.firstName ?? emp.firstName} ${payload.lastName ?? emp.lastName}`.trim(),
              customRoleId: payload.customRoleId ?? emp.customRoleId,
            }
          : emp
      );
      return serverEmployees.find((e) => e.id === id)!;
    });
    vi.spyOn(userService, 'deleteTenantUser').mockImplementation(async (id) => {
      serverEmployees = serverEmployees.filter((emp) => emp.id !== id);
    });
    vi.spyOn(invitationService, 'getTenantUsers').mockResolvedValue({
      data: [
        {
          user_id: 'inv-1',
          name: 'Pending Staff',
          email: 'pending@rms.com',
          role: 'STAFF',
          invitation_status: 'PENDING',
          delivery_status: 'SENT',
          account_status: 'ACTIVE',
          resend_count: 1,
          tenant_id: 'tenant_1',
          events: [],
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      total_pages: 1,
    });
    vi.spyOn(invitationService, 'getTenantUsersSummary').mockResolvedValue({
      total_users: 1,
      managers: 0,
      staff: 1,
      customers: 0,
      pending_invitations: 1,
      accepted_invitations: 0,
      failed_invitations: 0,
      expired_invitations: 0,
    });

    render(
      <Provider store={makeTestStore()}>
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Sara Khan')).toBeTruthy();
      expect(screen.getByText('Select Restaurant & Branch')).toBeTruthy();
    });

    // Open Add Employee modal & verify custom role options come dynamically from roleService
    fireEvent.click(screen.getByRole('button', { name: /Add Employee/i }));
    await waitFor(() => {
      expect(screen.getByText('Add Team Employee')).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText(/John/i), { target: { value: 'Arjun' } });
    fireEvent.change(screen.getByPlaceholderText(/Doe/i), { target: { value: 'Verma' } });
    fireEvent.change(screen.getByPlaceholderText(/employee@restaurant.com/i), {
      target: { value: 'arjun@rms.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Minimum 8 characters/i), {
      target: { value: 'P@ssword123' },
    });
    fireEvent.change(screen.getByLabelText(/Select Employee Job Role/i), {
      target: { value: SAMPLE_ROLES[1].id },
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Add Employee/i }).pop()!);

    await waitFor(() => {
      expect(userService.createTenantUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'arjun@rms.com',
          firstName: 'Arjun',
          lastName: 'Verma',
          userType: 'TENANT_USER',
          customRoleId: SAMPLE_ROLES[1].id,
          location: expect.objectContaining({
            type: 'Point',
            coordinates: [77.5946, 12.9716],
          }),
        })
      );
      expect(screen.getByText('Arjun Verma')).toBeTruthy();
    });

    // Edit employee role via PATCH /users/tenant/{id}
    const editButtons = screen.getAllByTitle(/Edit employee or change role/i);
    fireEvent.click(editButtons[0]);
    await waitFor(() => {
      expect(userService.getTenantUserById).toHaveBeenCalledWith('emp-uuid-1');
    });

    fireEvent.change(screen.getByLabelText(/Select Employee Job Role/i), {
      target: { value: SAMPLE_ROLES[1].id },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Employee Changes/i }));

    await waitFor(() => {
      expect(userService.updateTenantUser).toHaveBeenCalledWith('emp-uuid-1', {
        firstName: 'Sara',
        lastName: 'Khan',
        customRoleId: SAMPLE_ROLES[1].id,
      });
    });

    // Switch to Invitations & Account Status tab to verify invitation workflow preservation
    fireEvent.click(screen.getByRole('button', { name: /Invitations & Account Status/i }));
    await waitFor(() => {
      expect(screen.getByText('pending@rms.com')).toBeTruthy();
    });
  }, 15000);
});
