export type RoleUserType = 'TENANT_USER' | string;

export interface FeaturePermission {
  id: string;
  description: string;
}

export interface FeatureGroup {
  featureKey: string;
  featureDisplayName: string;
  serviceName: string;
  permissions: FeaturePermission[];
}

export interface RolePermission {
  id: string;
  description?: string;
  featureKey?: string;
  featureDisplayName?: string;
  serviceName?: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  userType: RoleUserType;
  permissions: string[];
  permissionDetails?: RolePermission[];
  tenantId?: string | null;
  isSystem?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CreateRolePayload {
  name: string;
  description: string;
  userType: 'TENANT_USER';
  permissions: string[];
}

export interface UpdateRolePayload {
  name: string;
  description: string;
  userType?: RoleUserType;
  permissions: string[];
}

export interface RoleApiResponse<T = unknown> {
  status: 'success' | 'fail' | 'error' | string;
  message?: string | null;
  data: T;
}
