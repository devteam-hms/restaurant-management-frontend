import { apiClient } from './api';
import { extractErrorMessage } from '@/utils/apiError';
import { PaginatedResponse } from '@/types/api';
import { BillItem } from '@/types/bill';
import {
  BillLoyaltyEligibility,
  CustomerLoyaltySummary,
  LoyaltyPolicy,
  LoyaltyTransaction,
  RegistrationRewardResponse,
  UpsertLoyaltyPolicyPayload,
} from '@/types/loyalty';

export const loyaltyService = {
  async claimRegistrationReward(payload: {
    branch_code?: string;
    branch_id?: string;
    restaurant_id?: string;
  }): Promise<RegistrationRewardResponse> {
    try {
      const response = await apiClient.post<RegistrationRewardResponse>(
        '/customers/me/loyalty/registration-reward',
        payload
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getMyLoyaltySummary(tenantId?: string): Promise<CustomerLoyaltySummary> {
    try {
      const response = await apiClient.get<CustomerLoyaltySummary>('/customers/me/loyalty', {
        params: tenantId ? { tenant_id: tenantId } : undefined,
      });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getMyLoyaltyTransactions(params?: {
    tenant_id?: string;
    transaction_type?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<LoyaltyTransaction>> {
    try {
      const response = await apiClient.get<PaginatedResponse<LoyaltyTransaction>>(
        '/customers/me/loyalty/transactions',
        { params }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getPolicy(params?: {
    tenant_id?: string;
    restaurant_id?: string;
  }): Promise<LoyaltyPolicy> {
    try {
      const response = await apiClient.get<LoyaltyPolicy>('/loyalty/policy', { params });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async upsertPolicy(
    payload: UpsertLoyaltyPolicyPayload,
    tenantId?: string
  ): Promise<LoyaltyPolicy> {
    try {
      const response = await apiClient.put<LoyaltyPolicy>('/loyalty/policy', payload, {
        params: tenantId ? { tenant_id: tenantId } : undefined,
      });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getBillLoyaltyEligibility(billId: string): Promise<BillLoyaltyEligibility> {
    try {
      const response = await apiClient.get<BillLoyaltyEligibility>(
        `/loyalty/bills/${encodeURIComponent(billId)}/eligibility`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async redeemPointsOnBill(
    billId: string,
    points: number,
    idempotencyKey?: string
  ): Promise<BillItem> {
    try {
      const response = await apiClient.post<any>(
        `/bills/${encodeURIComponent(billId)}/redeem-points`,
        {
          points: Number(points),
          idempotency_key: idempotencyKey || undefined,
        }
      );
      const d = response.data;
      const discountVal = Number(d.discount ?? d.discount_amount ?? 0);
      const taxVal = Number(d.tax ?? d.tax_amount ?? 0);
      const totalVal = Number(d.total_amount ?? d.final_amount ?? 0);
      const taxRateVal = Number(d.tax_rate ?? 0.05);
      return {
        ...d,
        discount: discountVal,
        discount_amount: discountVal,
        manual_discount: Number(d.manual_discount ?? 0),
        loyalty_points_redeemed: Number(d.loyalty_points_redeemed ?? 0),
        loyalty_discount: Number(d.loyalty_discount ?? 0),
        loyalty_point_value: d.loyalty_point_value ?? null,
        loyalty_status: d.loyalty_status || 'NONE',
        tax: taxVal,
        tax_amount: taxVal,
        tax_rate: taxRateVal,
        tax_percentage: Number((taxRateVal * 100).toFixed(2)),
        total_amount: totalVal,
        final_amount: totalVal,
      };
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
