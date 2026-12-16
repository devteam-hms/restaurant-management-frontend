import { apiClient, extractErrorMessage } from './api';
import { PaginatedResponse } from '@/types/api';
import {
  CreateLocalEmployeePayload,
  GetManagedUsersParams,
  InviteUserPayload,
  ManagedUserItem,
  UserItem,
  UserSummaryStats,
} from '@/types/user';

/**
 * RMS backend invitation and legacy member-management service (`api.ts`).
 * Preserves existing Keycloak invitation verification, acceptance, resend, and status flows.
 */
export const invitationService = {
  async getTenantUsers(
    tenantId: string,
    params: GetManagedUsersParams = {}
  ): Promise<PaginatedResponse<ManagedUserItem>> {
    if (!tenantId || tenantId.trim() === '' || tenantId === 'undefined' || tenantId === 'null') {
      const limit = params.limit || 50;
      const page = params.page || 1;
      return {
        data: [],
        total: 0,
        page,
        limit,
        total_pages: 1,
        pagination: { page, limit, total_records: 0, total_pages: 1 },
      };
    }
    try {
      const response = await apiClient.get<PaginatedResponse<ManagedUserItem>>(
        `/tenants/${encodeURIComponent(tenantId.trim())}/users`,
        {
          params: {
            page: params.page || 1,
            limit: params.limit || 50,
            role: params.role || undefined,
            status: params.status || undefined,
            search: params.search || undefined,
          },
        }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getTenantUsersSummary(tenantId: string): Promise<UserSummaryStats> {
    if (!tenantId || tenantId.trim() === '' || tenantId === 'undefined' || tenantId === 'null') {
      return {
        total_users: 0,
        managers: 0,
        staff: 0,
        customers: 0,
        pending_invitations: 0,
        accepted_invitations: 0,
        failed_invitations: 0,
        expired_invitations: 0,
      };
    }
    try {
      const response = await apiClient.get<UserSummaryStats>(
        `/tenants/${encodeURIComponent(tenantId.trim())}/users/summary`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async inviteUser(tenantId: string, payload: InviteUserPayload): Promise<any> {
    try {
      const response = await apiClient.post(
        `/tenants/${encodeURIComponent(tenantId)}/invitations`,
        {
          full_name: payload.full_name,
          email: payload.email,
          role: payload.role,
          custom_role_id: payload.custom_role_id || undefined,
          custom_role_name: payload.custom_role_name || undefined,
          restaurant_id: payload.restaurant_id || undefined,
          branch_id: payload.branch_id || undefined,
        }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async createEmployee(tenantId: string, payload: CreateLocalEmployeePayload): Promise<any> {
    try {
      const fullName = `${payload.first_name || ''} ${payload.last_name || ''}`.trim() || payload.email;
      const response = await apiClient.post(
        `/tenants/${encodeURIComponent(tenantId)}/invitations`,
        {
          full_name: fullName,
          email: payload.email,
          role: payload.role,
          custom_role_id: payload.custom_role_id || undefined,
          custom_role_name: payload.custom_role_name || undefined,
          restaurant_id: payload.restaurant_id || undefined,
          branch_id: payload.branch_id || undefined,
        }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async resendInvitation(tenantId: string, invitationId: string): Promise<any> {
    try {
      const response = await apiClient.post(
        `/tenants/${encodeURIComponent(tenantId)}/invitations/${encodeURIComponent(invitationId)}/resend`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateUserStatus(
    tenantId: string,
    userId: string,
    status: 'ACTIVE' | 'INACTIVE'
  ): Promise<any> {
    try {
      const response = await apiClient.patch(
        `/tenants/${encodeURIComponent(tenantId)}/users/${encodeURIComponent(userId)}/status`,
        { status }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateUserBranch(userId: string, branchId: string): Promise<UserItem> {
    try {
      const response = await apiClient.put<UserItem>(
        `/users/${encodeURIComponent(userId)}/branch`,
        { branch_id: branchId }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async deleteUser(userId: string): Promise<void> {
    try {
      await apiClient.delete(`/users/${encodeURIComponent(userId)}`);
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async verifyInvitation(token: string): Promise<{
    invitation_id: string;
    token: string;
    email: string;
    recipient_name?: string | null;
    role: string;
    custom_role_id?: string | null;
    custom_role_name?: string | null;
    tenant_id: string;
    tenant_name: string;
    restaurant_id?: string | null;
    restaurant_name?: string | null;
    branch_id?: string | null;
    branch_name?: string | null;
    status: string;
    is_expired: boolean;
    expires_at: string;
  }> {
    try {
      const response = await apiClient.get(
        `/invitations/verify/${encodeURIComponent(token.trim())}`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async acceptInvitation(
    token: string,
    payload: {
      password: string;
      full_name?: string;
      phone?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    email: string;
    role: string;
    custom_role_id?: string | null;
    custom_role_name?: string | null;
    tenant_id: string;
  }> {
    try {
      const response = await apiClient.post(
        `/invitations/${encodeURIComponent(token.trim())}/accept`,
        {
          password: payload.password,
          full_name: payload.full_name?.trim() || undefined,
          phone: payload.phone?.trim() || undefined,
        }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
