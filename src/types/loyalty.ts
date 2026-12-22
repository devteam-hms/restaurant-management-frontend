export type LoyaltyTransactionType = "EARN" | "REDEEM" | "REVERSAL" | "EXPIRE";
export type LoyaltyReferenceType = "REGISTRATION" | "BILL" | "BILL_REFUND" | "ADJUSTMENT";

export interface LoyaltyPolicy {
  id: string;
  tenant_id: string;
  restaurant_id?: string | null;
  registration_bonus_points: number;
  point_value_inr: number;
  min_redemption_points: number;
  max_redemption_points_per_bill?: number | null;
  allow_combine_with_other_discounts: boolean;
  points_expiry_days?: number | null;
  points_expiry_date?: string | null;
  whatsapp_reminders_enabled?: boolean;
  reminder_count?: number;
  reminder_days_after_registration?: number[];
  reminder_message_template?: string | null;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UpsertLoyaltyPolicyPayload {
  restaurant_id?: string | null;
  registration_bonus_points: number;
  point_value_inr: number;
  min_redemption_points: number;
  max_redemption_points_per_bill?: number | null;
  allow_combine_with_other_discounts: boolean;
  points_expiry_days?: number | null;
  points_expiry_date?: string | null;
  whatsapp_reminders_enabled?: boolean;
  reminder_count?: number;
  reminder_days_after_registration?: number[];
  reminder_message_template?: string | null;
}

export interface LoyaltyAccount {
  id: string;
  tenant_id: string;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  branch_id?: string | null;
  customer_id: string;
  points_balance: number;
  available_balance: number;
  reserved_points: number;
  total_earned: number;
  total_redeemed: number;
  total_reversed: number;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface LoyaltyTransaction {
  id: string;
  tenant_id: string;
  restaurant_id?: string | null;
  branch_id?: string | null;
  customer_id: string;
  transaction_type: LoyaltyTransactionType;
  points: number;
  reference_type: LoyaltyReferenceType;
  reference_id: string;
  discount_amount: number;
  description: string;
  created_at: string;
}

export interface CustomerLoyaltySummary {
  success: boolean;
  customer_id: string;
  tenant_id?: string | null;
  current_balance: number;
  available_balance: number;
  reserved_points: number;
  total_earned: number;
  total_redeemed: number;
  total_reversed: number;
  accounts: LoyaltyAccount[];
  policy?: LoyaltyPolicy | null;
  recent_transactions: LoyaltyTransaction[];
}

export interface RegistrationRewardResponse {
  success: boolean;
  awarded: boolean;
  already_awarded: boolean;
  points_awarded: number;
  message: string;
  account: LoyaltyAccount;
  transaction?: LoyaltyTransaction | null;
}

export interface BillLoyaltyEligibility {
  success: boolean;
  bill_id: string;
  tenant_id: string;
  restaurant_id: string;
  customer_id: string;
  available_balance: number;
  points_balance: number;
  reserved_points: number;
  already_redeemed_points: number;
  already_redeemed_discount: number;
  loyalty_status: string;
  eligible_bill_amount: number;
  max_redeemable_points: number;
  can_redeem: boolean;
  reason?: string | null;
  policy: LoyaltyPolicy;
}

export interface LoyaltyReminderSettings {
  tenant_id: string;
  restaurant_id?: string | null;
  whatsapp_reminders_enabled: boolean;
  whatsapp_live_configured: boolean;
  points_expiry_days?: number | null;
  points_expiry_date?: string | null;
  reminder_count: number;
  reminder_days_after_registration: number[];
  reminder_message_template?: string | null;
  point_value_inr: number;
  is_default: boolean;
  updated_at: string;
}

export interface LoyaltyReminderSettingsPayload {
  restaurant_id?: string | null;
  whatsapp_reminders_enabled: boolean;
  points_expiry_days?: number | null;
  points_expiry_date?: string | null;
  reminder_count: number;
  reminder_days_after_registration: number[];
  reminder_message_template?: string | null;
}

export interface LoyaltyReminderCohortCustomer {
  customer_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  registered_at: string;
  registration_date: string;
  points_balance: number;
  available_balance: number;
  expires_at?: string | null;
  expiry_date?: string | null;
  days_until_expiry?: number | null;
  is_expired: boolean;
  reminders_sent_count: number;
  max_reminders: number;
  last_reminded_at?: string | null;
  last_reminder_status?: string | null;
  eligible_for_whatsapp: boolean;
  ineligibility_reason?: string | null;
}

export interface LoyaltyReminderCohortGroup {
  registration_date: string;
  customer_count: number;
  eligible_whatsapp_count: number;
  total_available_points: number;
  expiry_date?: string | null;
  reminders_sent_total: number;
  scheduled_reminder_days: number[];
  customers: LoyaltyReminderCohortCustomer[];
}

export interface LoyaltyReminderCohortsResponse {
  success: boolean;
  tenant_id: string;
  restaurant_id?: string | null;
  settings: LoyaltyReminderSettings;
  total_cohorts: number;
  total_customers: number;
  total_eligible_whatsapp: number;
  cohorts: LoyaltyReminderCohortGroup[];
}

export interface BulkWhatsappReminderPayload {
  registration_date: string;
  restaurant_id?: string | null;
  customer_ids?: string[];
  respect_limit?: boolean;
}

export interface BulkWhatsappReminderItemResult {
  customer_id: string;
  customer_name: string;
  phone?: string | null;
  points_balance: number;
  status: 'SENT' | 'DRY_RUN' | 'SKIPPED' | 'FAILED';
  reminder_number?: number | null;
  message_id?: string | null;
  message_preview?: string | null;
  reason?: string | null;
}

export interface BulkWhatsappReminderResponse {
  success: boolean;
  registration_date: string;
  total_targeted: number;
  sent_count: number;
  dry_run_count: number;
  skipped_count: number;
  failed_count: number;
  message: string;
  results: BulkWhatsappReminderItemResult[];
}

export interface LoyaltyReminderLogItem {
  id: string;
  tenant_id: string;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  customer_id: string;
  customer_name: string;
  phone?: string | null;
  registration_date: string;
  points_balance: number;
  expiry_date?: string | null;
  reminder_number: number;
  days_after_registration: number;
  trigger_mode: string;
  channel: string;
  status: string;
  message_preview?: string | null;
  message_id?: string | null;
  error_message?: string | null;
  sent_at: string;
}
