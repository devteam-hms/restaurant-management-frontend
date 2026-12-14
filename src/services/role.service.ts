import { roleApiClient, extractRoleApiErrorMessage } from './roleApiClient';
import { TokenStorage } from '@/lib/token-storage';
import { extractTenantClaimsFromToken } from '@/lib/jwt';
import {
  CreateRolePayload,
  FeatureGroup,
  FeaturePermission,
  Role,
  RoleApiResponse,
  RolePermission,
  UpdateRolePayload,
} from '@/types/role';

function extractPermissionEntry(entry: unknown): {
  id: string;
  detail?: RolePermission;
} | null {
  if (typeof entry === 'string') {
    const id = entry.trim();
    return id ? { id } : null;
  }

  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, any>;
    const rawId = obj.id ?? obj.code ?? obj.name ?? obj.permission ?? obj.permissionName ?? obj.key;
    if (typeof rawId !== 'string' || !rawId.trim()) {
      return null;
    }
    const id = rawId.trim();
    const description =
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : undefined;
    const featureDisplayName =
      typeof obj.featureDisplayName === 'string' && obj.featureDisplayName.trim()
        ? obj.featureDisplayName.trim()
        : undefined;

    return {
      id,
      detail: description || featureDisplayName ? { id, description, featureDisplayName } : undefined,
    };
  }

  return null;
}

function normalizeRole(raw: any): Role {
  const permissionDetails: RolePermission[] = [];
  const permissionIds: string[] = [];
  const seenIds = new Set<string>();

  const rawPermissions = Array.isArray(raw?.permissions)
    ? raw.permissions
    : Array.isArray(raw?.permissionList)
      ? raw.permissionList
      : [];

  rawPermissions.forEach((entry: unknown) => {
    const parsed = extractPermissionEntry(entry);
    if (!parsed || seenIds.has(parsed.id)) return;
    seenIds.add(parsed.id);
    permissionIds.push(parsed.id);
    if (parsed.detail) {
      permissionDetails.push(parsed.detail);
    }
  });

  const resolvedId = String(raw?.id ?? raw?.roleId ?? raw?._id ?? '');

  return {
    id: resolvedId,
    name: String(raw?.name ?? raw?.roleName ?? ''),
    description: typeof raw?.description === 'string' ? raw.description : '',
    userType: String(raw?.userType ?? raw?.user_type ?? 'TENANT_USER'),
    permissions: permissionIds,
    permissionDetails: permissionDetails.length > 0 ? permissionDetails : undefined,
    tenantId: raw?.tenantId ?? raw?.tenant_id ?? null,
    isSystem: Boolean(raw?.isSystem ?? raw?.is_system ?? raw?.systemRole),
    createdAt: raw?.createdAt ?? raw?.created_at ?? null,
    updatedAt: raw?.updatedAt ?? raw?.updated_at ?? null,
  };
}

function normalizeFeaturePermission(raw: any): FeaturePermission | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawId = raw.id ?? raw.permissionId ?? raw.code ?? raw.name;
  if (typeof rawId !== 'string' || !rawId.trim()) return null;
  const id = rawId.trim();
  const description =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim()
      : id;
  return { id, description };
}

function normalizeFeatureGroup(raw: any): FeatureGroup | null {
  if (!raw || typeof raw !== 'object') return null;

  const featureKey = String(raw.featureKey ?? raw.key ?? raw.id ?? '').trim();
  const featureDisplayName = String(
    raw.featureDisplayName ?? raw.displayName ?? raw.name ?? featureKey
  ).trim();
  if (!featureDisplayName && !featureKey) return null;

  const serviceName = String(raw.serviceName ?? raw.service ?? '').trim();
  const seenPerms = new Set<string>();
  const permissions: FeaturePermission[] = [];

  const rawPerms = Array.isArray(raw.permissions) ? raw.permissions : [];
  rawPerms.forEach((item: unknown) => {
    const normalized = normalizeFeaturePermission(item);
    if (!normalized || seenPerms.has(normalized.id)) return;
    seenPerms.add(normalized.id);
    permissions.push(normalized);
  });

  return {
    featureKey: featureKey || featureDisplayName,
    featureDisplayName: featureDisplayName || featureKey,
    serviceName,
    permissions,
  };
}

function unwrapDataPayload<T = any>(responseData: RoleApiResponse<T> | T): any {
  if (
    responseData &&
    typeof responseData === 'object' &&
    'data' in (responseData as Record<string, any>)
  ) {
    return (responseData as RoleApiResponse<T>).data;
  }
  return responseData;
}

function extractArray(payload: any, keys: string[]): any[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  return [];
}

// Token-scoped in-memory feature catalog cache & in-flight deduplication
let cachedFeaturesData: FeatureGroup[] | null = null;
let cachedFeaturesTokenTail: string | null = null;
let inFlightFeaturesRequest: Promise<FeatureGroup[]> | null = null;
let inFlightTokenTail: string | null = null;

function getCurrentTokenKey(): string {
  const token = TokenStorage.getAccessToken() || '';
  return token ? token.slice(-24) : '';
}

export function clearFeaturesCache(): void {
  cachedFeaturesData = null;
  cachedFeaturesTokenTail = null;
  inFlightFeaturesRequest = null;
  inFlightTokenTail = null;
}

/**
 * API service for Custom Role Management and Dynamic Features Catalog.
 * Every request uses the isolated `roleApiClient` exclusively.
 */
function resolveActiveTenantId(tenantId?: string | null): string {
  const candidates = [
    tenantId,
    TokenStorage.getCurrentTenantId(),
    TokenStorage.getUser()?.tenant_id,
    extractTenantClaimsFromToken(TokenStorage.getAccessToken()).tenantId,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return '';
}

function isEmptyRoleListErrorMessage(message: string): boolean {
  return /\b(?:role|roles)\s+not\s+found\b/i.test(message) || /\bno\s+roles?\s+found\b/i.test(message);
}

function isMissingEndpointOrEmptyRoleError(error: unknown, message: string): boolean {
  const status = (error as any)?.response?.status;
  return (
    status === 404 ||
    isEmptyRoleListErrorMessage(message) ||
    /no\s+static\s+resource/i.test(message)
  );
}

async function fetchRolesFromPath(path: string): Promise<Role[]> {
  const response = await roleApiClient.get<RoleApiResponse<Role[]> | Role[]>(path);
  const unwrapped = unwrapDataPayload(response.data);
  return extractArray(unwrapped, ['roles', 'content', 'items', 'data'])
    .map(normalizeRole)
    .filter((r) => Boolean(r.id));
}

export const roleService = {
  /**
   * Fetch all features and their available permissions dynamically.
   * Reuses cached results per authenticated session unless `forceRefresh` is true.
   * GET /features
   */
  async getAllFeatures(options: { forceRefresh?: boolean } = {}): Promise<FeatureGroup[]> {
    const tokenKey = getCurrentTokenKey();
    const forceRefresh = Boolean(options.forceRefresh);

    if (!forceRefresh && cachedFeaturesData !== null && cachedFeaturesTokenTail === tokenKey) {
      return cachedFeaturesData;
    }

    if (!forceRefresh && inFlightFeaturesRequest && inFlightTokenTail === tokenKey) {
      return inFlightFeaturesRequest;
    }

    const request = (async () => {
      try {
        const response = await roleApiClient.get<RoleApiResponse<FeatureGroup[]> | FeatureGroup[]>(
          '/features'
        );
        const unwrapped = unwrapDataPayload(response.data);
        const normalized = extractArray(unwrapped, ['features', 'content', 'items', 'data'])
          .map(normalizeFeatureGroup)
          .filter((item): item is FeatureGroup => item !== null);

        cachedFeaturesData = normalized;
        cachedFeaturesTokenTail = tokenKey;
        return normalized;
      } catch (error) {
        throw new Error(
          extractRoleApiErrorMessage(error, 'Failed to load features and permissions catalog.')
        );
      } finally {
        if (inFlightTokenTail === tokenKey) {
          inFlightFeaturesRequest = null;
          inFlightTokenTail = null;
        }
      }
    })();

    inFlightFeaturesRequest = request;
    inFlightTokenTail = tokenKey;
    return request;
  },

  /**
   * Fetch all roles belonging to the authenticated tenant.
   * Primary: GET /roles/tenant/{tenantId}
   * Fallback: GET /roles/tenant (when backend resolves tenant from JWT or returns 404 on tenant path)
   */
  async getAllTenantRoles(tenantId?: string | null): Promise<Role[]> {
    const resolvedTenantId = resolveActiveTenantId(tenantId);

    if (resolvedTenantId) {
      try {
        return await fetchRolesFromPath(`/roles/tenant/${encodeURIComponent(resolvedTenantId)}`);
      } catch (primaryError) {
        const primaryMsg = extractRoleApiErrorMessage(primaryError, 'Failed to load tenant roles.');
        if (!isMissingEndpointOrEmptyRoleError(primaryError, primaryMsg)) {
          throw new Error(primaryMsg);
        }

        try {
          return await fetchRolesFromPath('/roles/tenant');
        } catch (fallbackError) {
          const fallbackMsg = extractRoleApiErrorMessage(fallbackError, primaryMsg);
          if (isEmptyRoleListErrorMessage(fallbackMsg)) {
            return [];
          }
          if (isEmptyRoleListErrorMessage(primaryMsg) && /no\s+static\s+resource/i.test(fallbackMsg)) {
            return [];
          }
          throw new Error(fallbackMsg);
        }
      }
    }

    try {
      return await fetchRolesFromPath('/roles/tenant');
    } catch (error) {
      const message = extractRoleApiErrorMessage(error, 'Failed to load tenant roles.');
      if (isEmptyRoleListErrorMessage(message)) {
        return [];
      }
      throw new Error(message);
    }
  },

  /**
   * Fetch a single role by its ID from the authenticated tenant's role list.
   * Uses GET /roles/tenant/{tenantId} (never `/roles/?id=...`).
   */
  async getRoleById(roleId: string, tenantId?: string | null): Promise<Role> {
    const cleanedId = roleId.trim();
    if (!cleanedId) {
      throw new Error('A valid role ID is required.');
    }

    try {
      const roles = await this.getAllTenantRoles(tenantId);
      const matchedRole = roles.find((role) => role.id === cleanedId);
      if (!matchedRole) {
        throw new Error('The requested role could not be found or may have already been deleted.');
      }
      return matchedRole;
    } catch (error) {
      throw new Error(extractRoleApiErrorMessage(error, 'Failed to load role details.'));
    }
  },

  /**
   * Create a new custom role for the authenticated tenant.
   * POST /roles/tenant
   */
  async createRole(payload: CreateRolePayload): Promise<Role> {
    const normalizedPayload: CreateRolePayload = {
      name: payload.name.trim(),
      description: payload.description.trim(),
      userType: 'TENANT_USER',
      permissions: Array.from(
        new Set(payload.permissions.map((p) => p.trim()).filter(Boolean))
      ),
    };

    try {
      const response = await roleApiClient.post<RoleApiResponse<Role> | Role>(
        '/roles/tenant',
        normalizedPayload
      );
      const unwrapped = unwrapDataPayload(response.data);
      if (unwrapped && typeof unwrapped === 'object') {
        return normalizeRole(unwrapped);
      }
      return {
        id: '',
        name: normalizedPayload.name,
        description: normalizedPayload.description,
        userType: normalizedPayload.userType,
        permissions: normalizedPayload.permissions,
      };
    } catch (error) {
      throw new Error(extractRoleApiErrorMessage(error, 'Failed to create custom role.'));
    }
  },

  /**
   * Update an existing custom role by ID.
   * PUT /roles/tenant/{roleId}
   */
  async updateRole(roleId: string, payload: UpdateRolePayload): Promise<Role> {
    const cleanedId = roleId.trim();
    if (!cleanedId) {
      throw new Error('A valid role ID is required to update a role.');
    }

    const normalizedPayload: UpdateRolePayload = {
      name: payload.name.trim(),
      description: payload.description.trim(),
      ...(payload.userType ? { userType: payload.userType } : { userType: 'TENANT_USER' }),
      permissions: Array.from(
        new Set(payload.permissions.map((p) => p.trim()).filter(Boolean))
      ),
    };

    try {
      const response = await roleApiClient.put<RoleApiResponse<Role> | Role>(
        `/roles/tenant/${encodeURIComponent(cleanedId)}`,
        normalizedPayload
      );
      const unwrapped = unwrapDataPayload(response.data);
      if (unwrapped && typeof unwrapped === 'object') {
        return normalizeRole(unwrapped);
      }
      return {
        id: cleanedId,
        name: normalizedPayload.name,
        description: normalizedPayload.description,
        userType: normalizedPayload.userType || 'TENANT_USER',
        permissions: normalizedPayload.permissions,
      };
    } catch (error) {
      throw new Error(extractRoleApiErrorMessage(error, 'Failed to update custom role.'));
    }
  },

  /**
   * Delete a custom role by ID.
   * DELETE /roles/tenant/{roleId}
   */
  async deleteRole(roleId: string): Promise<void> {
    const cleanedId = roleId.trim();
    if (!cleanedId) {
      throw new Error('A valid role ID is required to delete a role.');
    }

    try {
      await roleApiClient.delete(`/roles/tenant/${encodeURIComponent(cleanedId)}`);
    } catch (error) {
      throw new Error(extractRoleApiErrorMessage(error, 'Failed to delete custom role.'));
    }
  },
};
