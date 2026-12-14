import {
  extractTenantApiErrorMessage,
  tenantApiClient,
  TenantRequestConfig,
} from './tenantApiClient';
import {
  NearbyOrganizationsParams,
  OrganizationAdminSummary,
  OrganizationLocation,
  OrganizationTenant,
  PaginatedOrganizationsResult,
  PatchOrganizationPayload,
  RegisterOrganizationPayload,
  RegisterOrganizationResult,
  UpdateOrganizationPayload,
} from '@/types/tenant';

function unwrapData<T>(raw: any): T {
  if (raw && typeof raw === 'object' && 'data' in raw && raw.data !== undefined && raw.data !== null) {
    return raw.data as T;
  }
  return raw as T;
}

function normalizeLocation(raw: any): OrganizationLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const coords = Array.isArray(raw.coordinates) && raw.coordinates.length >= 2
    ? [Number(raw.coordinates[0]), Number(raw.coordinates[1])] as [number, number]
    : null;
  if (!coords || Number.isNaN(coords[0]) || Number.isNaN(coords[1])) {
    return null;
  }
  return {
    label: String(raw.label || 'Main Office'),
    type: 'Point',
    coordinates: coords,
    addressLine1: String(raw.addressLine1 || ''),
    addressLine2: raw.addressLine2 ? String(raw.addressLine2) : '',
    landmark: raw.landmark ? String(raw.landmark) : '',
    city: String(raw.city || ''),
    state: String(raw.state || ''),
    postalCode: String(raw.postalCode || ''),
    country: String(raw.country || ''),
    formattedAddress: raw.formattedAddress ? String(raw.formattedAddress) : '',
    placeId: raw.placeId ? String(raw.placeId) : undefined,
  };
}

function normalizeAdminSummary(raw: any): OrganizationAdminSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  // Security guarantee: never propagate any password property into client state
  return {
    id: raw.id ? String(raw.id) : raw.userId ? String(raw.userId) : undefined,
    userId: raw.userId ? String(raw.userId) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    firstName: raw.firstName ? String(raw.firstName) : undefined,
    lastName: raw.lastName ? String(raw.lastName) : undefined,
    userType: raw.userType ? String(raw.userType) : undefined,
    role: raw.role ? String(raw.role) : undefined,
    roles: Array.isArray(raw.roles) ? raw.roles.map(String) : undefined,
    emailVerified: typeof raw.emailVerified === 'boolean' ? raw.emailVerified : undefined,
    customRoleId: raw.customRoleId ?? undefined,
    tenantId: raw.tenantId ?? undefined,
  };
}

function normalizeOrganization(raw: any): OrganizationTenant {
  const source = raw?.tenant && typeof raw.tenant === 'object' ? raw.tenant : raw;
  return {
    id: String(source?.id || source?.tenantId || source?.tenant_id || source?._id || ''),
    name: String(source?.name || source?.tenantName || source?.tenant_name || ''),
    taxId: source?.taxId ?? null,
    location: normalizeLocation(source?.location),
    status: String(source?.status || 'ACTIVE'),
    billingMode: String(source?.billingMode || 'SAAS'),
    adminUser: normalizeAdminSummary(source?.adminUser || raw?.adminUser || raw?.admin),
    deleted: typeof source?.deleted === 'boolean' ? source.deleted : false,
    createdAt: source?.createdAt || null,
    updatedAt: source?.updatedAt || null,
  };
}

function sanitizeLocationPayload(loc: OrganizationLocation): OrganizationLocation {
  const clean: OrganizationLocation = {
    label: loc.label.trim(),
    type: 'Point',
    coordinates: [Number(loc.coordinates[0]), Number(loc.coordinates[1])],
    addressLine1: loc.addressLine1.trim(),
    city: loc.city.trim(),
    state: loc.state.trim(),
    postalCode: loc.postalCode.trim(),
    country: loc.country.trim(),
  };
  if (loc.addressLine2?.trim()) clean.addressLine2 = loc.addressLine2.trim();
  if (loc.landmark?.trim()) clean.landmark = loc.landmark.trim();
  if (loc.formattedAddress?.trim()) clean.formattedAddress = loc.formattedAddress.trim();
  if (loc.placeId?.trim()) clean.placeId = loc.placeId.trim();
  return clean;
}

/**
 * Isolated Enterprise Tenant & Organization Management Service (`tenantApiClient`).
 * Uses `https://api.fastteamdev.space/tenant/api/v1` and keeps `api.ts` completely separate.
 */
export const tenantService = {
  /**
   * API 1: Register Organization + Initial Administrator (`POST /tenants`).
   * Public onboarding call by default (omits Bearer token unless `withAuth` is explicitly set)
   * and NEVER includes `deleted: true`.
   */
  async registerOrganization(
    payload: RegisterOrganizationPayload,
    options?: { withAuth?: boolean }
  ): Promise<RegisterOrganizationResult> {
    const cleanBody: Record<string, unknown> = {
      name: payload.name.trim(),
      location: sanitizeLocationPayload(payload.location),
      status: payload.status || 'ACTIVE',
      billingMode: payload.billingMode || 'SAAS',
      adminUser: {
        email: payload.adminUser.email.trim().toLowerCase(),
        password: payload.adminUser.password,
        firstName: payload.adminUser.firstName.trim(),
        lastName: payload.adminUser.lastName.trim(),
      },
    };

    if (payload.taxId?.trim()) {
      cleanBody.taxId = payload.taxId.trim();
    }

    try {
      const config = {
        _skipAuth: !options?.withAuth,
      } as Partial<TenantRequestConfig>;

      const response = await tenantApiClient.post('/tenants', cleanBody, config);
      const envelope = response.data;
      const data = unwrapData<any>(envelope);
      const organization = normalizeOrganization(data);
      const adminUser =
        organization.adminUser ||
        normalizeAdminSummary(data?.adminUser || data?.admin || data?.user) || {
          email: payload.adminUser.email.trim().toLowerCase(),
          firstName: payload.adminUser.firstName.trim(),
          lastName: payload.adminUser.lastName.trim(),
        };

      const accessToken: string | null =
        data?.accessToken || data?.access_token || data?.tokens?.accessToken || data?.tokens?.access_token || null;
      const refreshToken: string | null =
        data?.refreshToken || data?.refresh_token || data?.tokens?.refreshToken || data?.tokens?.refresh_token || null;

      const message: string | null =
        (typeof envelope?.message === 'string' && envelope.message) ||
        (typeof data?.message === 'string' && data.message) ||
        null;

      const emailVerificationRequired = Boolean(
        data?.emailVerificationRequired ||
          adminUser?.emailVerified === false ||
          (message && /verif/i.test(message))
      );

      const assignedRole =
        adminUser?.role ||
        (Array.isArray(adminUser?.roles) && adminUser.roles.length > 0
          ? adminUser.roles.join(', ')
          : null);

      const membershipCreated =
        typeof data?.membershipCreated === 'boolean'
          ? data.membershipCreated
          : typeof adminUser?.tenantId === 'string'
            ? true
            : null;

      return {
        organization,
        adminUser,
        message,
        accessToken,
        refreshToken,
        emailVerificationRequired,
        assignedRole,
        membershipCreated,
      };
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 2: Get Organization Details (`GET /tenants/{id}`).
   */
  async getOrganizationById(id: string): Promise<OrganizationTenant> {
    if (!id?.trim()) {
      throw new Error('Organization ID is required.');
    }
    try {
      const response = await tenantApiClient.get(`/tenants/${encodeURIComponent(id.trim())}`);
      return normalizeOrganization(unwrapData<any>(response.data));
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 3: Update Organization Details (`PUT /tenants/{id}`).
   */
  async updateOrganization(id: string, payload: UpdateOrganizationPayload): Promise<OrganizationTenant> {
    if (!id?.trim()) {
      throw new Error('Organization ID is required.');
    }
    const cleanBody: Record<string, unknown> = {
      name: payload.name.trim(),
    };
    if (payload.taxId !== undefined) {
      cleanBody.taxId = payload.taxId ? payload.taxId.trim() : null;
    }
    if (payload.location) {
      cleanBody.location = sanitizeLocationPayload(payload.location);
    }
    if (payload.status) {
      cleanBody.status = payload.status;
    }
    if (payload.billingMode) {
      cleanBody.billingMode = payload.billingMode;
    }

    try {
      const response = await tenantApiClient.put(`/tenants/${encodeURIComponent(id.trim())}`, cleanBody);
      return normalizeOrganization(unwrapData<any>(response.data));
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 4: Partially Update Organization Details (`PATCH /tenants/{id}`).
   */
  async patchOrganization(id: string, payload: PatchOrganizationPayload): Promise<OrganizationTenant> {
    if (!id?.trim()) {
      throw new Error('Organization ID is required.');
    }
    const cleanBody: Record<string, unknown> = {};
    if (payload.name !== undefined) cleanBody.name = payload.name.trim();
    if (payload.taxId !== undefined) cleanBody.taxId = payload.taxId ? payload.taxId.trim() : null;
    if (payload.location !== undefined) cleanBody.location = payload.location;
    if (payload.status !== undefined) cleanBody.status = payload.status;
    if (payload.billingMode !== undefined) cleanBody.billingMode = payload.billingMode;

    try {
      const response = await tenantApiClient.patch(`/tenants/${encodeURIComponent(id.trim())}`, cleanBody);
      return normalizeOrganization(unwrapData<any>(response.data));
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 5: Get All Organizations (`GET /tenants?page=1&limit=10`) for authorized accounts.
   */
  async getAllOrganizations(page = 1, limit = 10): Promise<PaginatedOrganizationsResult> {
    try {
      const response = await tenantApiClient.get('/tenants', {
        params: { page, limit },
      });
      const raw = unwrapData<any>(response.data);
      const listRaw = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.items)
          ? raw.items
          : Array.isArray(raw?.tenants)
            ? raw.tenants
            : Array.isArray(raw?.organizations)
              ? raw.organizations
              : Array.isArray(raw?.content)
                ? raw.content
                : Array.isArray(raw?.results)
                  ? raw.results
                  : Array.isArray(raw?.rows)
                    ? raw.rows
                    : Array.isArray(raw?.data)
                      ? raw.data
                      : [];
      const items = listRaw.map(normalizeOrganization);
      const total = Number(
        raw?.total ?? raw?.totalElements ?? raw?.totalCount ?? items.length
      );
      const resolvedLimit = Number(raw?.limit ?? raw?.size ?? limit);
      const totalPages = Math.max(
        1,
        Number(raw?.totalPages ?? Math.ceil((total || 1) / (resolvedLimit || 10)))
      );

      return {
        items,
        page: Number(raw?.page ?? page),
        limit: resolvedLimit,
        total,
        totalPages,
      };
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 6: Soft-Delete Organization (`DELETE /tenants/{id}`) — platform administrators only.
   */
  async deleteOrganization(id: string): Promise<void> {
    if (!id?.trim()) {
      throw new Error('Organization ID is required.');
    }
    try {
      await tenantApiClient.delete(`/tenants/${encodeURIComponent(id.trim())}`);
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },

  /**
   * API 7: Find Nearby Organizations (`GET /tenants/nearby`).
   */
  async findNearbyOrganizations(
    params: NearbyOrganizationsParams
  ): Promise<OrganizationTenant[]> {
    try {
      const response = await tenantApiClient.get('/tenants/nearby', {
        params: {
          longitude: params.longitude,
          latitude: params.latitude,
          radiusInMeters: params.radiusInMeters,
        },
      });
      const raw = unwrapData<any>(response.data);
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.items)
          ? raw.items
          : Array.isArray(raw?.data)
            ? raw.data
            : [];
      return list.map(normalizeOrganization);
    } catch (err) {
      throw new Error(extractTenantApiErrorMessage(err));
    }
  },
};
