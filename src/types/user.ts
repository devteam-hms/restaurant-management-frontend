// Legacy RMS invitation & membership types (preserved for invitation workflows)
export interface UserItem {
  user_id: string;
  tenant_id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  branch_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GetUsersParams {
  page?: number;
  limit?: number;
  tenant_id?: string;
  role?: string;
}

export interface InvitationAuditEvent {
  event_type: string;
  timestamp: string;
  description: string;
  actor?: string | null;
  metadata?: Record<string, any> | null;
}

export interface ManagedUserItem {
  user_id: string;
  invitation_id?: string | null;
  tenant_id: string;
  name: string;
  email: string;
  role: 'MANAGER' | 'STAFF' | 'END_USER' | 'OWNER' | string;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  invitation_status: 'INVITED' | 'PENDING' | 'ACCEPTED' | 'FAILED' | 'EXPIRED' | string;
  delivery_status: 'PENDING' | 'SENT' | 'FAILED' | string;
  delivery_error?: string | null;
  account_status: 'ACTIVE' | 'INACTIVE' | 'INVITED' | string;
  branch_id?: string | null;
  branch_name?: string | null;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  invited_by?: string | null;
  invited_by_name?: string | null;
  resend_count: number;
  last_resent_at?: string | null;
  invited_on?: string | null;
  accepted_on?: string | null;
  expires_at?: string | null;
  events: InvitationAuditEvent[];
}

export interface UserSummaryStats {
  total_users: number;
  managers: number;
  staff: number;
  customers: number;
  pending_invitations: number;
  accepted_invitations: number;
  failed_invitations: number;
  expired_invitations: number;
}

export interface GetManagedUsersParams {
  page?: number;
  limit?: number;
  role?: string;
  status?: string;
  search?: string;
}

export interface InviteUserPayload {
  full_name: string;
  email: string;
  role: 'MANAGER' | 'STAFF' | 'END_USER';
  custom_role_id?: string;
  custom_role_name?: string;
  restaurant_id?: string;
  branch_id?: string;
}

export interface CreateLocalEmployeePayload {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  role: 'MANAGER' | 'STAFF' | 'END_USER';
  custom_role_id?: string;
  custom_role_name?: string;
  restaurant_id?: string;
  branch_id?: string;
  sync_only?: boolean;
}

// Tenant User Management API types (`https://api.fastteamdev.space/user/api/v1/users/*`)
export interface TenantUserLocation {
  label?: string;
  type: 'Point';
  coordinates: [number, number];
  addressLine1?: string;
  addressLine2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  formattedAddress?: string;
  placeId?: string;
}

export interface TenantUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  userType: string;
  customRoleId?: string | null;
  customRoleName?: string | null;
  roleName?: string | null;
  status?: string | null;
  isActive?: boolean | null;
  location?: TenantUserLocation | null;
  restaurantName?: string | null;
  branchName?: string | null;
  tenantId?: string | null;
  tenantName?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CreateTenantUserPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  userType: 'TENANT_USER';
  customRoleId: string;
  location?: TenantUserLocation;
}

export interface UpdateTenantUserPayload {
  customRoleId?: string;
  firstName?: string;
  lastName?: string;
}

export interface TenantUsersPaginatedResult {
  items: TenantUser[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TenantUserApiResponse<T = unknown> {
  status: string;
  message?: string | null;
  data: T;
}
