import { userApiClient, extractUserApiErrorMessage } from './userApiClient';
import { BranchItem } from '@/types/branch';
import {
  CreateTenantUserPayload,
  TenantUser,
  TenantUserApiResponse,
  TenantUserLocation,
  TenantUsersPaginatedResult,
  UpdateTenantUserPayload,
} from '@/types/user';

function unwrapPayload<T = any>(responseData: TenantUserApiResponse<T> | T): any {
  if (
    responseData &&
    typeof responseData === 'object' &&
    'data' in (responseData as Record<string, any>)
  ) {
    return (responseData as TenantUserApiResponse<T>).data;
  }
  return responseData;
}

function normalizeLocation(raw: any): TenantUserLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const coords = Array.isArray(raw.coordinates) && raw.coordinates.length >= 2
    ? ([Number(raw.coordinates[0]), Number(raw.coordinates[1])] as [number, number])
    : undefined;

  if (!coords && !raw.label && !raw.city && !raw.formattedAddress && !raw.addressLine1) {
    return null;
  }

  return {
    type: 'Point',
    coordinates: coords || [0, 0],
    label: typeof raw.label === 'string' ? raw.label : undefined,
    addressLine1: typeof raw.addressLine1 === 'string' ? raw.addressLine1 : undefined,
    addressLine2: typeof raw.addressLine2 === 'string' ? raw.addressLine2 : undefined,
    landmark: typeof raw.landmark === 'string' ? raw.landmark : undefined,
    city: typeof raw.city === 'string' ? raw.city : undefined,
    state: typeof raw.state === 'string' ? raw.state : undefined,
    postalCode: typeof raw.postalCode === 'string' ? raw.postalCode : undefined,
    country: typeof raw.country === 'string' ? raw.country : undefined,
    formattedAddress: typeof raw.formattedAddress === 'string' ? raw.formattedAddress : undefined,
    placeId: typeof raw.placeId === 'string' ? raw.placeId : undefined,
  };
}

function normalizeTenantUser(raw: any): TenantUser {
  const firstName = String(raw?.firstName ?? raw?.first_name ?? '').trim();
  const lastName = String(raw?.lastName ?? raw?.last_name ?? '').trim();
  const combinedName = `${firstName} ${lastName}`.trim();
  const fullName = String(
    raw?.fullName ?? raw?.full_name ?? raw?.name ?? combinedName ?? raw?.email ?? ''
  ).trim();

  const customRoleObj =
    raw?.customRole && typeof raw.customRole === 'object' ? raw.customRole : null;
  const customRoleId =
    raw?.customRoleId ??
    raw?.custom_role_id ??
    customRoleObj?.id ??
    raw?.roleId ??
    null;
  const customRoleName =
    raw?.customRoleName ??
    raw?.custom_role_name ??
    customRoleObj?.name ??
    raw?.roleName ??
    (typeof raw?.role === 'string' ? raw.role : null);

  const rawStatus = raw?.status ?? raw?.accountStatus ?? raw?.account_status;
  const isActive =
    typeof raw?.isActive === 'boolean'
      ? raw.isActive
      : typeof raw?.active === 'boolean'
        ? raw.active
        : typeof rawStatus === 'string'
          ? rawStatus.toUpperCase() === 'ACTIVE'
          : null;

  const normalizedStatus =
    typeof rawStatus === 'string' && rawStatus.trim()
      ? rawStatus.trim().toUpperCase()
      : isActive === true
        ? 'ACTIVE'
        : isActive === false
          ? 'INACTIVE'
          : null;

  const location = normalizeLocation(raw?.location);
  const tenantObj = raw?.tenant && typeof raw.tenant === 'object' ? raw.tenant : null;
  const orgObj = raw?.organization && typeof raw.organization === 'object' ? raw.organization : null;
  const firstMembership = Array.isArray(raw?.memberships) ? raw.memberships[0] : null;
  const resolvedTenantId =
    raw?.tenantId ??
    raw?.tenant_id ??
    raw?.organizationId ??
    raw?.organization_id ??
    raw?.orgId ??
    tenantObj?.id ??
    tenantObj?.tenantId ??
    tenantObj?.tenant_id ??
    orgObj?.id ??
    firstMembership?.tenantId ??
    firstMembership?.tenant_id ??
    null;
  const resolvedTenantName =
    raw?.tenantName ??
    raw?.tenant_name ??
    raw?.organizationName ??
    tenantObj?.name ??
    tenantObj?.tenantName ??
    orgObj?.name ??
    null;

  return {
    id: String(raw?.id ?? raw?.userId ?? raw?._id ?? ''),
    email: String(raw?.email ?? ''),
    firstName: firstName || (fullName ? fullName.split(/\s+/)[0] : ''),
    lastName:
      lastName ||
      (fullName && fullName.split(/\s+/).length > 1
        ? fullName.split(/\s+/).slice(1).join(' ')
        : ''),
    fullName: fullName || String(raw?.email ?? 'Employee'),
    userType: String(raw?.userType ?? raw?.user_type ?? 'TENANT_USER'),
    customRoleId: customRoleId ? String(customRoleId) : null,
    customRoleName: customRoleName ? String(customRoleName) : null,
    roleName: customRoleName ? String(customRoleName) : null,
    status: normalizedStatus,
    isActive,
    location,
    restaurantName: raw?.restaurantName ?? raw?.restaurant_name ?? null,
    branchName: raw?.branchName ?? raw?.branch_name ?? location?.label ?? null,
    tenantId: resolvedTenantId ? String(resolvedTenantId) : null,
    tenantName: resolvedTenantName ? String(resolvedTenantName) : null,
    createdAt: raw?.createdAt ?? raw?.created_at ?? null,
    updatedAt: raw?.updatedAt ?? raw?.updated_at ?? null,
  };
}

/**
 * Build a validated `TenantUserLocation` object strictly from a real selected BranchItem.
 * Returns undefined if valid numeric coordinates are not available on the branch.
 */
export function buildUserLocationFromBranch(
  branch: BranchItem | null | undefined,
  restaurantName?: string | null
): TenantUserLocation | undefined {
  if (!branch) return undefined;

  const coords = branch.location?.coordinates;
  const hasGeoJsonCoords =
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(Number(coords[0])) &&
    Number.isFinite(Number(coords[1]));

  const hasLatLng =
    Number.isFinite(Number(branch.longitude)) &&
    Number.isFinite(Number(branch.latitude));

  const coordinates: [number, number] | undefined = hasGeoJsonCoords
    ? [Number(coords![0]), Number(coords![1])]
    : hasLatLng
      ? [Number(branch.longitude), Number(branch.latitude)]
      : undefined;

  if (!coordinates) return undefined;

  const label = restaurantName
    ? `${restaurantName} - ${branch.branch_name}`
    : branch.branch_name;

  return {
    label,
    type: 'Point',
    coordinates,
    ...(branch.street_address || branch.address
      ? { addressLine1: (branch.street_address || branch.address).trim() }
      : {}),
    ...(branch.locality ? { addressLine2: branch.locality.trim() } : {}),
    ...(branch.district ? { landmark: branch.district.trim() } : {}),
    ...(branch.city ? { city: branch.city.trim() } : {}),
    ...(branch.state ? { state: branch.state.trim() } : {}),
    ...(branch.pincode ? { postalCode: branch.pincode.trim() } : {}),
    ...(branch.country ? { country: branch.country.trim() } : {}),
    ...(branch.formatted_address
      ? { formattedAddress: branch.formatted_address.trim() }
      : {}),
    ...(branch.geocoding_place_id ? { placeId: branch.geocoding_place_id.trim() } : {}),
  };
}

/**
 * Isolated Tenant User Management API service (`userApiClient` -> `/users/*`).
 * Completely separate from `api.ts` and `roleApiClient.ts`.
 */
export const userService = {
  /**
   * Fetch paginated tenant employees.
   * GET /users/tenant?page=1&limit=10
   */
  async getAllTenantUsers(page = 1, limit = 10): Promise < TenantUsersPaginatedResult > {
      try {
          const response = await userApiClient.get<TenantUserApiResponse<any> | any>('/users/tenant', {
            params: { page, limit },
          });
      const unwrapped = unwrapPayload(response.data);

          const rawItems = Array.isArray(unwrapped)
            ? unwrapped
            : Array.isArray(unwrapped?.content)
              ? unwrapped.content
              : Array.isArray(unwrapped?.users)
                ? unwrapped.users
                : Array.isArray(unwrapped?.items)
                  ? unwrapped.items
                  : Array.isArray(unwrapped?.data)
                    ? unwrapped.data
                    : [];

          const items = rawItems.map(normalizeTenantUser).filter((u: TenantUser) => Boolean(u.id));

          const total =
            Number(
              unwrapped?.totalElements ??
              unwrapped?.total ??
              unwrapped?.totalCount ??
              unwrapped?.pagination?.total_records ??
              items.length
            ) || 0;

          const resolvedLimit = Number(unwrapped?.size ?? unwrapped?.limit ?? limit) || limit;
          const totalPages =
            Number(
              unwrapped?.totalPages ??
              unwrapped?.total_pages ??
              Math.ceil(total / resolvedLimit)
            ) || 1;

          return {
            items,
            page,
            limit: resolvedLimit,
            total,
            totalPages,
          };
        } catch (error) {
          throw new Error(extractUserApiErrorMessage(error, 'Failed to load team members.'));
        }
      },

      /**
       * Retrieve a single tenant employee by UUID.
       * GET /users/tenant/{id}
       */
  async getTenantUserById(id: string): Promise < TenantUser > {
            const cleanedId = id.trim();
            if(!cleanedId) {
              throw new Error('A valid employee ID is required.');
            }

    try {
      const response = await userApiClient.get<TenantUserApiResponse<any> | any>(
                  `/users/tenant/${encodeURIComponent(cleanedId)}`
                );
              const unwrapped = unwrapPayload(response.data);
              const rawUser = Array.isArray(unwrapped) ? unwrapped[0] : unwrapped;
              if (!rawUser || typeof rawUser !== 'object') {
                throw new Error('Employee details returned an empty response.');
              }
              return normalizeTenantUser(rawUser);
            } catch(error) {
              throw new Error(extractUserApiErrorMessage(error, 'Failed to load employee details.'));
            }
          },

            /**
             * Create a new tenant employee with assigned customRoleId.
             * POST /users/tenant
             */
              async createTenantUser(payload: CreateTenantUserPayload): Promise<TenantUser> {
                const body: CreateTenantUserPayload = {
                  email: payload.email.trim(),
                  password: payload.password,
                  firstName: payload.firstName.trim(),
                  lastName: payload.lastName.trim(),
                  userType: 'TENANT_USER',
                  customRoleId: payload.customRoleId.trim(),
                  ...(payload.location ? { location: payload.location } : {}),
                };

                try {
      const response = await userApiClient.post<TenantUserApiResponse<any> | any>(
                      '/users/tenant',
                      body
                    );
                  const unwrapped = unwrapPayload(response.data);
                  if (unwrapped && typeof unwrapped === 'object') {
                    return normalizeTenantUser(unwrapped);
                  }
                  return normalizeTenantUser({
                    id: '',
                    email: body.email,
                    firstName: body.firstName,
                    lastName: body.lastName,
                    userType: body.userType,
                    customRoleId: body.customRoleId,
                    location: body.location,
                  });
                } catch (error) {
                  throw new Error(extractUserApiErrorMessage(error, 'Unable to add employee.'));
                }
              },

              /**
               * Update a tenant employee (including customRoleId assignment).
               * PATCH /users/tenant/{id}
               */
  async updateTenantUser(id: string, payload: UpdateTenantUserPayload): Promise < TenantUser > {
                    const cleanedId = id.trim();
                    if(!cleanedId) {
                      throw new Error('A valid employee ID is required.');
                    }

                        const body: UpdateTenantUserPayload = {};
                        if (payload.customRoleId !== undefined) {
                          body.customRoleId = payload.customRoleId.trim();
                        }
                      if(payload.firstName !== undefined && payload.firstName.trim()) {
                    body.firstName = payload.firstName.trim();
                  }
                  if (payload.lastName !== undefined && payload.lastName.trim()) {
                    body.lastName = payload.lastName.trim();
                  }

                    try {
      const response = await userApiClient.patch<TenantUserApiResponse<any> | any>(
                          `/users/tenant/${encodeURIComponent(cleanedId)}`,
                          body
                        );
                      const unwrapped = unwrapPayload(response.data);
                      if (unwrapped && typeof unwrapped === 'object') {
                        return normalizeTenantUser(unwrapped);
                      }
                      return normalizeTenantUser({ id: cleanedId, ...body });
                    } catch(error) {
                      throw new Error(extractUserApiErrorMessage(error, 'Unable to update employee.'));
                    }
                  },

                    /**
                     * Delete a tenant employee by UUID.
                     * DELETE /users/tenant/{id}
                     */
  async deleteTenantUser(id: string): Promise < void> {
                          const cleanedId = id.trim();
                          if(!cleanedId) {
                            throw new Error('A valid employee ID is required.');
                          }

                            try {
                              await userApiClient.delete(`/users/tenant/${encodeURIComponent(cleanedId)}`);
                            } catch(error) {
                              throw new Error(extractUserApiErrorMessage(error, 'Unable to delete employee.'));
                            }
                          },

                            /**
                             * Retrieve the authenticated user's profile from User Service.
                             * GET /users/my-profile
                             */
                              async getMyProfile(): Promise<TenantUser | null> {
                                try {
      const response = await userApiClient.get<TenantUserApiResponse<any> | any>(
                                      '/users/my-profile'
                                    );
                                  const unwrapped = unwrapPayload(response.data);
                                  if (!unwrapped || typeof unwrapped !== 'object') return null;
                                  return normalizeTenantUser(unwrapped);
                                } catch (error) {
                                  throw new Error(extractUserApiErrorMessage(error, 'Unable to load your profile.'));
                                }
                              },
                            };
