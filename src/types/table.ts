export type TableShape = 'round' | 'square' | 'rectangle';

export type TableBookingStatus = 'BOOKED' | 'OCCUPIED' | 'COMPLETED' | 'CANCELLED';

export type TableBookingPaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'ONLINE';

export type TableBookingPaymentStatus = 'PENDING' | 'PAID' | 'REFUNDED';

export type TableSeatingType = 'EXCLUSIVE' | 'SHARED';

export type TableBookingSource = 'RESERVATION' | 'WALK_IN';

export type TableOccupancyStatus = 'AVAILABLE' | 'PARTIAL' | 'FULL';

export interface TableBookingItem {
  id: string;
  receipt_number?: string | null;
  table_id: string;
  table_number: string;
  floor_name: string;
  booking_name: string;
  booking_date: string;
  time_slot: string;
  duration_hours: number;
  guests: number;
  status: TableBookingStatus;
  seating_type?: TableSeatingType;
  seat_numbers?: number[];
  booking_source?: TableBookingSource;
  payment_method: TableBookingPaymentMethod;
  payment_status: TableBookingPaymentStatus;
  booking_amount: number;
  customer_phone?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TableItem {
  id: string;
  tenant_id: string;
  restaurant_id: string;
  branch_id: string;
  table_number: string;
  shape: TableShape;
  chairs: number;
  floor_name: string;
  pos_x: number;
  pos_y: number;
  rotation: number;
  allow_shared_seating?: boolean;
  is_active: boolean;
  is_booked: boolean;
  occupied_seats?: number;
  available_seats?: number;
  occupied_seat_numbers?: number[];
  occupancy_status?: TableOccupancyStatus;
  active_booking?: TableBookingItem | null;
  active_bookings?: TableBookingItem[];
  created_at: string;
  updated_at: string;
}

export interface CreateTablePayload {
  branch_id: string;
  table_number: string;
  shape: TableShape;
  chairs: number;
  floor_name: string;
  pos_x?: number;
  pos_y?: number;
  rotation?: number;
  allow_shared_seating?: boolean;
}

export interface UpdateTablePayload {
  table_number?: string;
  shape?: TableShape;
  chairs?: number;
  floor_name?: string;
  pos_x?: number;
  pos_y?: number;
  rotation?: number;
  allow_shared_seating?: boolean;
  is_active?: boolean;
}

export interface BatchTableLayoutItem {
  table_id: string;
  pos_x: number;
  pos_y: number;
  rotation: number;
  floor_name?: string;
}

export interface CreateTableBookingPayload {
  booking_name: string;
  customer_phone?: string;
  booking_date?: string;
  time_slot: string;
  duration_hours?: number;
  guests?: number;
  seating_type?: TableSeatingType;
  seat_numbers?: number[];
  booking_source?: TableBookingSource;
  payment_method?: TableBookingPaymentMethod;
  payment_status?: TableBookingPaymentStatus;
  booking_amount?: number;
  notes?: string;
}

export interface UpdateTableBookingPaymentPayload {
  payment_method?: TableBookingPaymentMethod;
  payment_status?: TableBookingPaymentStatus;
  booking_amount?: number;
}
