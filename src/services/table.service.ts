import { apiClient } from './api';
import { extractErrorMessage } from '@/utils/apiError';
import {
  BatchTableLayoutItem,
  CreateTableBookingPayload,
  CreateTablePayload,
  TableBookingItem,
  TableBookingStatus,
  TableItem,
  UpdateTableBookingPaymentPayload,
  UpdateTablePayload,
} from '@/types/table';

export const tableService = {
  async getTables(params: {
    branch_id: string;
    booking_date?: string;
    time_slot?: string;
  }): Promise<TableItem[]> {
    try {
      const response = await apiClient.get<TableItem[]>('/tables', { params });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async createTable(payload: CreateTablePayload): Promise<TableItem> {
    try {
      const response = await apiClient.post<TableItem>('/tables', payload);
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateTable(tableId: string, payload: UpdateTablePayload): Promise<TableItem> {
    try {
      const response = await apiClient.put<TableItem>(
        `/tables/${encodeURIComponent(tableId)}`,
        payload
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async saveLayout(branchId: string, tables: BatchTableLayoutItem[]): Promise<TableItem[]> {
    try {
      const response = await apiClient.put<TableItem[]>('/tables/layout', {
        branch_id: branchId,
        tables,
      });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async deleteTable(tableId: string): Promise<void> {
    try {
      await apiClient.delete(`/tables/${encodeURIComponent(tableId)}`);
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getBookings(params: {
    branch_id: string;
    booking_date?: string;
    status?: string;
    payment_method?: string;
  }): Promise<TableBookingItem[]> {
    try {
      const response = await apiClient.get<TableBookingItem[]>('/tables/bookings', { params });
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async bookTable(
    tableId: string,
    payload: CreateTableBookingPayload
  ): Promise<TableBookingItem> {
    try {
      const response = await apiClient.post<TableBookingItem>(
        `/tables/${encodeURIComponent(tableId)}/book`,
        payload
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateBookingStatus(
    bookingId: string,
    status: TableBookingStatus
  ): Promise<TableBookingItem> {
    try {
      const response = await apiClient.patch<TableBookingItem>(
        `/tables/bookings/${encodeURIComponent(bookingId)}/status`,
        { status }
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async updateBookingPayment(
    bookingId: string,
    payload: UpdateTableBookingPaymentPayload
  ): Promise<TableBookingItem> {
    try {
      const response = await apiClient.patch<TableBookingItem>(
        `/tables/bookings/${encodeURIComponent(bookingId)}/payment`,
        payload
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },
};
