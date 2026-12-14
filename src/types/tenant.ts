// Legacy RMS backend tenant types (used for restaurant/branch/order scoping on api.ts)
export interface TenantItem {
  tenant_id: string;
  tenant_name: string;
  description?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantUpdatePayload {
  tenant_name?: string;
  description?: string | null;
}

// Enterprise Tenant Management API types (`https://api.fastteamdev.space/tenant/api/v1`)
export type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING' | string;
export type TenantBillingMode = 'SAAS' | 'ENTERPRISE' | 'PREPAID' | 'POSTPAID' | string;

export interface OrganizationLocation {
  label: string;
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  formattedAddress?: string;
  placeId?: string;
}

export interface OrganizationAdminAccount {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface OrganizationAdminSummary {
  id?: string;
  userId?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  userType?: string;
  role?: string;
  roles?: string[];
  emailVerified?: boolean;
  customRoleId?: string | null;
  tenantId?: string | null;
}

export interface OrganizationTenant {
  id: string;
  name: string;
  taxId?: string | null;
  location?: OrganizationLocation | null;
  status: TenantStatus;
  billingMode: TenantBillingMode;
  adminUser?: OrganizationAdminSummary | null;
  deleted?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface RegisterOrganizationPayload {
  name: string;
  taxId?: string;
  location: OrganizationLocation;
  status?: TenantStatus;
  billingMode: TenantBillingMode;
  adminUser: OrganizationAdminAccount;
}

export interface UpdateOrganizationPayload {
  name: string;
  taxId?: string | null;
  location?: OrganizationLocation | null;
  status?: TenantStatus;
  billingMode?: TenantBillingMode;
}

export interface PatchOrganizationPayload {
  name?: string;
  taxId?: string | null;
  location?: Partial<OrganizationLocation>;
  status?: TenantStatus;
  billingMode?: TenantBillingMode;
}

export interface PaginatedOrganizationsResult {
  items: OrganizationTenant[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NearbyOrganizationsParams {
  longitude: number;
  latitude: number;
  radiusInMeters: number;
}

export interface RegisterOrganizationResult {
  organization: OrganizationTenant;
  adminUser?: OrganizationAdminSummary | null;
  message?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  emailVerificationRequired?: boolean;
  assignedRole?: string | null;
  membershipCreated?: boolean | null;
}
