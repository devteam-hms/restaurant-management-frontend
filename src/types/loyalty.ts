export type LoyaltyTransactionType = "EARN" | "REDEEM" | "REVERSAL";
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
