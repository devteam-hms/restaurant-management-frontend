import { apiClient, extractErrorMessage } from './api';
import { PaginatedResponse } from '@/types/api';
import {
  GetManagedUsersParams,
  GetUsersParams,
  InviteUserPayload,
  ManagedUserItem,
  UserItem,
  UserSummaryStats,
} from '@/types/user';

export const userService = {
  /**
   * Retrieve paginated user information
   * GET /users
   */
  async getUsers(params: GetUsersParams = {}): Promise<PaginatedResponse<UserItem>> {
    try {
      const response = await apiClient.get<PaginatedResponse<UserItem>>('/users', {
        params: {
          page: params.page || 1,
          limit: params.limit || 50,
          tenant_id: params.tenant_id,
          role: params.role,
        },
      });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Retrieve unified list of tenant users and invitations for Manage Users dashboard
   * GET /tenants/{tenant_id}/users
   */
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

  /**
   * Retrieve KPI summary statistics for tenant users and invitations
   * GET /tenants/{tenant_id}/users/summary
   */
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

  /**
   * Invite a new user (Manager / Staff / Customer) to a restaurant tenant
   * POST /tenants/{tenant_id}/invitations
   */
  async inviteUser(tenantId: string, payload: InviteUserPayload): Promise<any> {
    try {
      const response = await apiClient.post(
        `/tenants/${encodeURIComponent(tenantId)}/invitations`,
        {
          full_name: payload.full_name,
          email: payload.email,
          role: payload.role,
          restaurant_id: payload.restaurant_id || undefined,
          branch_id: payload.branch_id || undefined,
        }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Resend an invitation email and update audit history
   * POST /tenants/{tenant_id}/invitations/{invitation_id}/resend
   */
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

  /**
   * Update tenant user account status (ACTIVE or INACTIVE)
   * PATCH /tenants/{tenant_id}/users/{user_id}/status
   */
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

  /**
   * Change user assigned branch
   * PUT /users/{user_id}/branch
   */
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

  /**
   * Delete a user across MongoDB and Keycloak
   * DELETE /users/{user_id}
   */
  async deleteUser(userId: string): Promise<{ message: string }> {
    try {
      const response = await apiClient.delete<{ message: string }>(
        `/users/${encodeURIComponent(userId)}`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  /**
   * Publicly verify an invitation token before accepting credentials
   * GET /invitations/verify/{token}
   */
  async verifyInvitation(token: string): Promise<{
    invitation_id: string;
    token: string;
    email: string;
    recipient_name?: string | null;
    role: string;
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

  /**
   * Accept an invitation, configure initial password in Keycloak, and activate account
   * POST /invitations/{token}/accept
   */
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

