import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { apiClient } from '@/services/api';
import { roleApiClient } from '@/services/roleApiClient';
import { userApiClient } from '@/services/userApiClient';
import { TENANT_API_BASE_URL, tenantApiClient } from '@/services/tenantApiClient';
import { tenantService } from '@/services/tenant.service';
import { locationService } from '@/services/locationService';
import { TokenStorage } from '@/lib/token-storage';
import { TenantRegistrationPage } from '@/pages/auth/TenantRegistrationPage';
import { OrganizationProfileSection } from '@/components/tenant/OrganizationProfileSection';
import { OrganizationTenant } from '@/types/tenant';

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

vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'dark',
    setTheme: vi.fn(),
    toggleTheme: vi.fn(),
  }),
}));

vi.mock('@/components/common/BackgroundVideo', () => ({
  BackgroundVideo: () => null,
}));

describe('Tenant Registration & Organization Management Suite', () => {
  const defaultTenantAdapter = tenantApiClient.defaults.adapter;
  const defaultGlobalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    tenantApiClient.defaults.adapter = defaultTenantAdapter;
    apiClient.defaults.adapter = defaultGlobalAdapter;
    vi.restoreAllMocks();
  });

  it('keeps tenantApiClient isolated, skips auth header on public POST /tenants, omits deleted, and attaches Bearer token on authenticated endpoints', async () => {
    expect(tenantApiClient).not.toBe(apiClient);
    expect(tenantApiClient).not.toBe(roleApiClient);
    expect(tenantApiClient).not.toBe(userApiClient);
    expect(TENANT_API_BASE_URL).toBe('https://api.fastteamdev.space/tenant/api/v1');

    // Simulate an unrelated stored token to verify public POST /tenants does NOT send it automatically
    TokenStorage.setAccessToken('existing-unrelated-token');

    const globalCalls: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      globalCalls.push(config.url || '');
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };

    const captured: Array<{
      method?: string;
      url?: string;
      data?: any;
      params?: any;
      auth?: string | null;
    }> = [];

    tenantApiClient.defaults.adapter = async (config) => {
      const authHeader = config.headers?.Authorization ? String(config.headers.Authorization) : null;
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
      captured.push({
        method: (config.method || 'get').toUpperCase(),
        url: config.url,
        data: body,
        params: config.params,
        auth: authHeader,
      });

      if (config.url === '/tenants' && config.method === 'post') {
        return {
          data: {
            status: 'success',
            data: {
              id: 'org-uuid-123',
              name: body.name,
              taxId: body.taxId,
              location: body.location,
              status: 'ACTIVE',
              billingMode: body.billingMode,
              adminUser: {
                id: 'admin-uuid-1',
                email: body.adminUser.email,
                firstName: body.adminUser.firstName,
                lastName: body.adminUser.lastName,
                role: 'TENANT_ADMIN',
              },
            },
          },
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
        };
      }

      if (config.url === '/tenants' && config.method === 'get') {
        return {
          data: {
            status: 'success',
            data: {
              items: [{ id: 'org-uuid-123', name: 'The Hindustan Sweets', status: 'ACTIVE', billingMode: 'SAAS' }],
              page: 1,
              limit: 10,
              total: 1,
              totalPages: 1,
            },
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }

      if (config.url === '/tenants/nearby') {
        return {
          data: {
            status: 'success',
            data: [{ id: 'org-uuid-999', name: 'Partner Kitchens', status: 'ACTIVE', billingMode: 'SAAS' }],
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
            id: 'org-uuid-123',
            name: body?.name || 'The Hindustan Sweets',
            status: 'ACTIVE',
            billingMode: 'SAAS',
            ...body,
          },
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const regResult = await tenantService.registerOrganization({
      name: 'The Hindustan Sweets',
      taxId: 'TAX-887766',
      status: 'ACTIVE',
      billingMode: 'SAAS',
      location: {
        label: 'Main Office',
        type: 'Point',
        coordinates: [88.3639, 22.5726],
        addressLine1: '10 Park Street',
        city: 'Kolkata',
        state: 'West Bengal',
        postalCode: '700016',
        country: 'India',
        formattedAddress: '10 Park Street, Kolkata, West Bengal 700016, India',
      },
      adminUser: {
        firstName: 'Aarav',
        lastName: 'Sen',
        email: 'aarav@hindustansweets.in',
        password: 'Password@123',
      },
    });

    expect(regResult.organization.id).toBe('org-uuid-123');
    expect(captured[0].auth).toBeNull();
    expect(captured[0].data.deleted).toBeUndefined();
    expect(captured[0].data.location.type).toBe('Point');
    expect(captured[0].data.location.coordinates).toEqual([88.3639, 22.5726]);

    // Subsequent authenticated Tenant API calls attach Bearer token
    await tenantService.getOrganizationById('org-uuid-123');
    await tenantService.patchOrganization('org-uuid-123', { name: 'Hindustan Sweets Pvt Ltd' });
    await tenantService.updateOrganization('org-uuid-123', { name: 'Hindustan Sweets Pvt Ltd', taxId: 'GST-NEW' });
    const pageRes = await tenantService.getAllOrganizations(1, 10);
    expect(pageRes.items).toHaveLength(1);
    const nearby = await tenantService.findNearbyOrganizations({
      longitude: 88.3639,
      latitude: 22.5726,
      radiusInMeters: 5000,
    });
    expect(nearby).toHaveLength(1);
    await tenantService.deleteOrganization('org-uuid-123');

    captured.slice(1).forEach((call) => {
      expect(call.auth).toBe('Bearer existing-unrelated-token');
    });
    expect(globalCalls).toEqual([]);
  });

  it('walks through all 4 steps of TenantRegistrationPage with geocoded coordinates and completes onboarding', async () => {
    vi.spyOn(locationService, 'geocode').mockResolvedValue({
      provider: 'nominatim',
      results: [
        {
          display_name: '10 Park Street, Kolkata, West Bengal, 700016, India',
          formatted_address: '10 Park Street, Kolkata, West Bengal, 700016, India',
          latitude: 22.5535,
          longitude: 88.3525,
          provider: 'nominatim',
          provider_matched: true,
          provider_place_id: 'place_kolkata_10',
          address: {
            street: '10 Park Street',
            locality: 'Park Street',
            city: 'Kolkata',
            state: 'West Bengal',
            pincode: '700016',
            country: 'India',
            formatted_address: '10 Park Street, Kolkata, West Bengal, 700016, India',
          },
        },
      ],
    });

    const registerSpy = vi.spyOn(tenantService, 'registerOrganization').mockResolvedValue({
      organization: {
        id: 'org-created-77',
        name: 'Royal Bengal Hospitality',
        taxId: 'GST-WB-2026',
        status: 'ACTIVE',
        billingMode: 'SAAS',
      },
      adminUser: {
        id: 'admin-77',
        email: 'owner@royalbengal.in',
        firstName: 'Rimi',
        lastName: 'Banerjee',
        role: 'TENANT_ADMIN',
      },
      assignedRole: 'TENANT_ADMIN',
      emailVerificationRequired: false,
      accessToken: null,
    });

    render(
      <MemoryRouter>
        <TenantRegistrationPage />
      </MemoryRouter>
    );

    // Step 1: Organization Details
    fireEvent.change(screen.getByPlaceholderText(/The Hindustan Sweets/i), {
      target: { value: 'Royal Bengal Hospitality' },
    });
    fireEvent.change(screen.getByPlaceholderText(/GSTIN/i), {
      target: { value: 'GST-WB-2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Office Address/i }));

    // Step 2: Organization Location via Geocoding search
    await waitFor(() => {
      expect(screen.getByText('Organization Location')).toBeTruthy();
    });

    const searchInput = screen.getByLabelText('Search location address');
    fireEvent.change(searchInput, { target: { value: 'Park Street Kolkata' } });

    await waitFor(() => {
      expect(screen.getByText(/10 Park Street, Kolkata/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByText(/10 Park Street, Kolkata/i));

    fireEvent.click(screen.getByRole('button', { name: /Continue to Admin Account/i }));

    // Step 3: Owner / Admin Account & mismatch check
    await waitFor(() => {
      expect(screen.getByText(/Owner \/ Administrator Account/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText('First name'), { target: { value: 'Rimi' } });
    fireEvent.change(screen.getByPlaceholderText('Last name'), { target: { value: 'Banerjee' } });
    fireEvent.change(screen.getByPlaceholderText(/owner@yourrestaurant.com/i), {
      target: { value: 'owner@royalbengal.in' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Create a strong password/i), {
      target: { value: 'Strong@123' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Re-enter password/i), {
      target: { value: 'Mismatch@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review & Confirm/i }));

    expect(screen.getByText(/Passwords do not match/i)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Re-enter password/i), {
      target: { value: 'Strong@123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Review & Confirm/i }));

    // Step 4: Review & Submit
    await waitFor(() => {
      expect(screen.getByText('Royal Bengal Hospitality')).toBeTruthy();
      expect(screen.getByText('owner@royalbengal.in')).toBeTruthy();
      expect(screen.queryByText('Strong@123')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: /Complete Registration/i }));

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Royal Bengal Hospitality',
          taxId: 'GST-WB-2026',
          status: 'ACTIVE',
          billingMode: 'SAAS',
          location: expect.objectContaining({
            type: 'Point',
            coordinates: [88.3525, 22.5535],
            city: 'Kolkata',
            placeId: 'place_kolkata_10',
          }),
          adminUser: {
            firstName: 'Rimi',
            lastName: 'Banerjee',
            email: 'owner@royalbengal.in',
            password: 'Strong@123',
          },
        })
      );
      expect(screen.getByText(/Royal Bengal Hospitality is Registered/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Sign In to Configure Your Restaurant/i })).toBeTruthy();
    });
  }, 15000);

  it('loads & patches OrganizationProfileSection and hides super-admin delete controls from ordinary owners', async () => {
    const sampleOrg: OrganizationTenant = {
      id: 'org-1',
      name: 'Kolkata Food Services',
      taxId: 'TAX-KOL-1',
      status: 'ACTIVE',
      billingMode: 'SAAS',
      location: {
        label: 'Main Office',
        type: 'Point',
        coordinates: [88.3639, 22.5726],
        addressLine1: '12 Salt Lake',
        city: 'Kolkata',
        state: 'West Bengal',
        postalCode: '700091',
        country: 'India',
      },
    };

    vi.spyOn(tenantService, 'getOrganizationById').mockResolvedValue(sampleOrg);
    const patchSpy = vi.spyOn(tenantService, 'patchOrganization').mockResolvedValue({
      ...sampleOrg,
      name: 'Kolkata Food Services Pvt Ltd',
    });

    render(
      <OrganizationProfileSection
        organizationId="org-1"
        isSuperAdmin={false}
      />
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Kolkata Food Services')).toBeTruthy();
    });

    // Directory & Soft Delete must NOT appear for ordinary owners
    expect(screen.queryByText(/Platform Organizations Directory/i)).toBeNull();
    expect(screen.queryByText(/Soft Delete/i)).toBeNull();

    fireEvent.change(screen.getByDisplayValue('Kolkata Food Services'), {
      target: { value: 'Kolkata Food Services Pvt Ltd' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Organization Profile/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('org-1', {
        name: 'Kolkata Food Services Pvt Ltd',
        taxId: 'TAX-KOL-1',
      });
    });
  });
});
