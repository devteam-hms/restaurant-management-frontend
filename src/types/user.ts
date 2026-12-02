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
  role: 'MANAGER' | 'STAFF' | 'CUSTOMER' | 'OWNER' | string;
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
  role: 'MANAGER' | 'STAFF' | 'CUSTOMER';
  restaurant_id?: string;
  branch_id?: string;
}

