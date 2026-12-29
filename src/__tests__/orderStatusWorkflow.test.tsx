import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import orderReducer from '@/store/slices/orderSlice';
import restaurantReducer from '@/store/slices/restaurantSlice';
import branchReducer from '@/store/slices/branchSlice';
import menuReducer from '@/store/slices/menuSlice';
import billReducer from '@/store/slices/billSlice';
import taxReducer from '@/store/slices/taxSlice';
import customerReducer from '@/store/slices/customerSlice';
import cartReducer from '@/store/slices/cartSlice';

import { AdminOrdersPage } from '@/pages/admin/AdminOrdersPage';
import { CustomerOrdersPage } from '@/pages/customer/CustomerOrdersPage';
import { orderService } from '@/services/order.service';
import { restaurantService } from '@/services/restaurant.service';
import { branchService } from '@/services/branch.service';
import { billService } from '@/services/bill.service';
import { OrderItemResponseModel, VALID_STATUS_TRANSITIONS } from '@/types/order';

const mockSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('motion/react', () => {
  const ReactActual = require('react');
  const makeMotion = (tag: string) =>
    ReactActual.forwardRef(
      (
        { children, whileTap: _wt, whileHover: _wh, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: any,
        ref: any
      ) => ReactActual.createElement(tag, { ...rest, ref }, children)
    );
  return {
    motion: new Proxy({}, { get: (_target, prop: string) => makeMotion(prop) }),
    AnimatePresence: ({ children }: any) => ReactActual.createElement(ReactActual.Fragment, null, children),
  };
});

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    success: mockSuccess,
    error: mockToastError,
  }),
}));

vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({
    tenant: { tenant_id: 'tenant_1', tenant_name: 'Royal Group' },
    tenantId: 'tenant_1',
    isLoading: false,
    error: null,
    refreshTenant: vi.fn(),
    updateTenant: vi.fn(),
  }),
}));

vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'dark',
    setTheme: vi.fn(),
    toggleTheme: vi.fn(),
  }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user_owner_1',
      keycloak_id: 'kc_owner_1',
      email: 'owner@rms.com',
      username: 'owner@rms.com',
      name: 'Restaurant Owner',
      roles: ['OWNER'],
      tenant_id: 'tenant_1',
      tenant_name: 'Royal Group',
    },
    isAuthenticated: true,
    isLoading: false,
    selectedRoleType: 'admin',
    setSelectedRoleType: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    updateCurrentUserProfile: vi.fn(),
  }),
}));

function makeTestStore() {
  return configureStore({
    reducer: {
      orders: orderReducer,
      restaurants: restaurantReducer,
      branches: branchReducer,
      menus: menuReducer,
      bills: billReducer,
      taxes: taxReducer,
      customers: customerReducer,
      cart: cartReducer,
    },
  });
}

const SAMPLE_ORDERS: OrderItemResponseModel[] = [
  {
    id: 'order_placed_1',
    tenant_id: 'tenant_1',
    restaurant_id: 'rest_1',
    branch_id: 'branch_1',
    customer_id: 'cust_1',
    customer_name: 'Rohan Das',
    items: [
      {
        menu_id: 'menu_1',
        menu_name: 'Mutton Kosha',
        quantity: 1,
        unit_price: 520,
        subtotal: 520,
      },
    ],
    total_amount: 520,
    order_status: 'PLACED',
    payment_status: 'PENDING',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'order_done_2',
    tenant_id: 'tenant_1',
    restaurant_id: 'rest_1',
    branch_id: 'branch_1',
    customer_id: 'cust_2',
    customer_name: 'Meera Sen',
    items: [
      {
        menu_id: 'menu_2',
        menu_name: 'Shorshe Ilish',
        quantity: 1,
        unit_price: 680,
        subtotal: 680,
      },
    ],
    total_amount: 680,
    order_status: 'COMPLETED',
    payment_status: 'PAID',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

describe('RMS Simplified Order Status Workflow (PLACED -> COMPLETED)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(restaurantService, 'getRestaurants').mockResolvedValue({
      data: [{ restaurant_id: 'rest_1', restaurant_name: 'Debi Choudhurani', tenant_id: 'tenant_1' } as any],
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
    });
    vi.spyOn(branchService, 'getBranches').mockResolvedValue({
      data: [{ branch_id: 'branch_1', branch_name: 'Park Street', restaurant_id: 'rest_1', city: 'Kolkata' } as any],
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
    });
    vi.spyOn(billService, 'getBills').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 100,
      total_pages: 1,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defines strict PLACED -> COMPLETED transitions without CONFIRMED, PREPARING, or READY', () => {
    expect(VALID_STATUS_TRANSITIONS).toEqual({
      PLACED: ['COMPLETED'],
      COMPLETED: [],
    });
  });

  it('shows only ALL, PLACED, COMPLETED tabs on AdminOrdersPage, completes PLACED order without altering payment_status, and locks COMPLETED', async () => {
    let ordersState = SAMPLE_ORDERS.map((o) => ({ ...o }));

    vi.spyOn(orderService, 'getOrders').mockImplementation(async () => ({
      data: ordersState.map((o) => ({ ...o })),
      total: ordersState.length,
      page: 1,
      limit: 50,
      total_pages: 1,
    }));

    const updateSpy = vi
      .spyOn(orderService, 'updateOrder')
      .mockImplementation(async (orderId, payload) => {
        ordersState = ordersState.map((o) =>
          o.id === orderId
            ? {
                ...o,
                ...(payload.order_status ? { order_status: payload.order_status } : {}),
                ...(payload.payment_status ? { payment_status: payload.payment_status } : {}),
              }
            : o
        );
        return { ...ordersState.find((o) => o.id === orderId)! };
      });

    const store = makeTestStore();
    render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminOrdersPage />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('order_placed_1')).toBeTruthy();
      expect(screen.getByText('order_done_2')).toBeTruthy();
    });

    // Only ALL, PLACED, COMPLETED tabs exist — never CONFIRMED, PREPARING, READY
    expect(screen.getByRole('button', { name: 'ALL' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PLACED' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'COMPLETED' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'CONFIRMED' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'PREPARING' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'READY' })).toBeNull();

    // Filter tabs work cleanly
    fireEvent.click(screen.getByRole('button', { name: 'PLACED' }));
    expect(screen.getByText('order_placed_1')).toBeTruthy();
    expect(screen.queryByText('order_done_2')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'COMPLETED' }));
    expect(screen.queryByText('order_placed_1')).toBeNull();
    expect(screen.getByText('order_done_2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'ALL' }));
    expect(screen.getByText('order_placed_1')).toBeTruthy();

    // Only PLACED row shows COMPLETE; COMPLETED row shows Completed indicator (and 1 COMPLETE button total)
    const completeBtns = screen.getAllByRole('button', { name: 'COMPLETE' });
    expect(completeBtns).toHaveLength(1);

    // Search works alongside simplified status workflow
    const searchInput = screen.getByPlaceholderText(/Search by ID, guest, or dish/i);
    fireEvent.change(searchInput, { target: { value: 'Mutton' } });
    expect(screen.getByText('order_placed_1')).toBeTruthy();
    expect(screen.queryByText('order_done_2')).toBeNull();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Click COMPLETE -> ConfirmDialog -> sends ONLY { order_status: 'COMPLETED' } without changing payment_status
    fireEvent.click(screen.getByRole('button', { name: 'COMPLETE' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Confirm Complete' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Complete' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('order_placed_1', {
        order_status: 'COMPLETED',
      });
    });

    // After backend responds, payment_status on order_placed_1 remains PENDING and COMPLETE button disappears
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'COMPLETE' })).toBeNull();
      expect(screen.getByText(/Pending/i)).toBeTruthy();
    });
  });

  it('does not fake frontend completion when backend rejects PLACED -> COMPLETED transition', async () => {
    vi.spyOn(orderService, 'getOrders').mockResolvedValue({
      data: [{ ...SAMPLE_ORDERS[0] }],
      total: 1,
      page: 1,
      limit: 50,
      total_pages: 1,
    });
    vi.spyOn(orderService, 'updateOrder').mockRejectedValue(
      new Error("Invalid order status transition from 'PLACED' to 'COMPLETED'")
    );

    const store = makeTestStore();
    render(
      <Provider store={store}>
        <MemoryRouter>
          <AdminOrdersPage />
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('order_placed_1')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'COMPLETE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Complete' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'Order Completion Failed',
        "Invalid order status transition from 'PLACED' to 'COMPLETED'"
      );
    });
    // COMPLETE button remains available because status stayed PLACED
    expect(screen.getByRole('button', { name: 'COMPLETE' })).toBeTruthy();
  });

  it('shows only ALL, PLACED, COMPLETED tabs on CustomerOrdersPage', async () => {
    vi.spyOn(orderService, 'getOrders').mockResolvedValue({
      data: SAMPLE_ORDERS.map((o) => ({ ...o })),
      total: 2,
      page: 1,
      limit: 50,
      total_pages: 1,
    });

    render(
      <MemoryRouter>
        <CustomerOrdersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('order_placed_1')).toBeTruthy();
    });

    expect(screen.getByRole('button', { name: 'ALL' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PLACED' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'COMPLETED' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'CONFIRMED' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'PREPARING' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'READY' })).toBeNull();
  });
});
