export interface TenantRole {
  id: string;
  name: string;
  description: string;
  userType: string;
  tenantId?: string;
  permissions: string[];
  deleted?: boolean;
}

export interface CreateTenantRolePayload {
  name: string;
  description: string;
  userType: 'TENANT_USER';
  permissions: string[];
}

export interface UpdateTenantRolePayload extends CreateTenantRolePayload {
  tenantId: string;
  deleted: boolean;
}