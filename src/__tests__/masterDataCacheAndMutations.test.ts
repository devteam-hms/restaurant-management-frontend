import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import restaurantReducer, {
  fetchRestaurants,
  createRestaurant,
  updateRestaurant,
  deleteRestaurant,
} from '@/store/slices/restaurantSlice';
import branchReducer, {
  fetchBranches,
  createBranch,
  updateBranch,
  deleteBranch,
} from '@/store/slices/branchSlice';
import taxReducer, { fetchTaxes } from '@/store/slices/taxSlice';
import { restaurantService } from '@/services/restaurant.service';
import { branchService } from '@/services/branch.service';
import { taxService } from '@/services/tax.service';

const createTestStore = () =>
  configureStore({
    reducer: {
      restaurants: restaurantReducer,
      branches: branchReducer,
      taxes: taxReducer,
    },
  });

describe('RCA-3 & RCA-7: Redux condition cache guards & direct mutation state updates', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('reuses recently fetched restaurants within TTL, allows force refresh, and updates state without extra GET on mutations', async () => {
    const store = createTestStore();
    const getSpy = vi.spyOn(restaurantService, 'getRestaurants').mockResolvedValue({
      data: [
        {
          restaurant_id: 'r1',
          tenant_id: 't1',
          restaurant_name: 'Spice Villa',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 100,
    } as any);

    await store.dispatch(fetchRestaurants({ page: 1, limit: 100 }));
    await store.dispatch(fetchRestaurants({ page: 1, limit: 100 }));
    expect(getSpy).toHaveBeenCalledTimes(1);

    await store.dispatch(fetchRestaurants({ page: 1, limit: 100, force: true }));
    expect(getSpy).toHaveBeenCalledTimes(2);

    vi.spyOn(restaurantService, 'createRestaurant').mockResolvedValue({
      id: 'r2',
      tenant_id: 't1',
      name: 'Golden Fork',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    } as any);
    await store.dispatch(createRestaurant({ tenant_id: 't1', name: 'Golden Fork' }));
    expect(store.getState().restaurants.items.map((r) => r.restaurant_id)).toEqual(['r2', 'r1']);
    expect(getSpy).toHaveBeenCalledTimes(2);

    vi.spyOn(restaurantService, 'updateRestaurant').mockResolvedValue({
      id: 'r2',
      tenant_id: 't1',
      name: 'Golden Fork Prime',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-03T00:00:00Z',
    } as any);
    await store.dispatch(
      updateRestaurant({ id: 'r2', payload: { restaurant_name: 'Golden Fork Prime' } })
    );
    expect(store.getState().restaurants.items[0].restaurant_name).toBe('Golden Fork Prime');
    expect(getSpy).toHaveBeenCalledTimes(2);

    vi.spyOn(restaurantService, 'deleteRestaurant').mockResolvedValue(undefined as any);
    await store.dispatch(deleteRestaurant('r1'));
    expect(store.getState().restaurants.items.map((r) => r.restaurant_id)).toEqual(['r2']);
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('caches empty branch lists per query key, refetches when restaurant_id changes, and updates state on branch mutations', async () => {
    const store = createTestStore();
    const getBranchesSpy = vi
      .spyOn(branchService, 'getBranches')
      .mockResolvedValueOnce({ data: [], total: 0, page: 1, limit: 50 } as any)
      .mockResolvedValueOnce({
        data: [
          {
            branch_id: 'b1',
            restaurant_id: 'r2',
            branch_name: 'Downtown',
            address: '1 Main St',
            city: 'Kolkata',
            state: 'WB',
            email: 'b1@rms.test',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 50,
      } as any);

    await store.dispatch(fetchBranches({ restaurant_id: 'r1' }));
    await store.dispatch(fetchBranches({ restaurant_id: 'r1' }));
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);

    await store.dispatch(fetchBranches({ restaurant_id: 'r2' }));
    expect(getBranchesSpy).toHaveBeenCalledTimes(2);
    expect(store.getState().branches.items).toHaveLength(1);

    vi.spyOn(branchService, 'createBranch').mockResolvedValue({
      id: 'b2',
      restaurant_id: 'r2',
      branch_name: 'Uptown',
      address: '2 Park St',
      city: 'Kolkata',
      state: 'WB',
      email: 'b2@rms.test',
      phone: '9999999999',
      created_at: '2026-01-02T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    } as any);
    await store.dispatch(
      createBranch({
        restaurant_id: 'r2',
        branch_name: 'Uptown',
        address: '2 Park St',
        city: 'Kolkata',
        state: 'WB',
        email: 'b2@rms.test',
        phone: '9999999999',
      })
    );
    expect(store.getState().branches.items.map((b) => b.branch_id)).toEqual(['b2', 'b1']);
    expect(getBranchesSpy).toHaveBeenCalledTimes(2);

    vi.spyOn(branchService, 'updateBranch').mockResolvedValue({
      id: 'b2',
      restaurant_id: 'r2',
      branch_name: 'Uptown Hub',
    } as any);
    await store.dispatch(
      updateBranch({ id: 'b2', payload: { branch_name: 'Uptown Hub' } })
    );
    expect(store.getState().branches.items[0].branch_name).toBe('Uptown Hub');

    vi.spyOn(branchService, 'deleteBranch').mockResolvedValue(undefined as any);
    await store.dispatch(deleteBranch({ id: 'b1' }));
    expect(store.getState().branches.items.map((b) => b.branch_id)).toEqual(['b2']);
    expect(getBranchesSpy).toHaveBeenCalledTimes(2);
  });

  it('allows retry after failed fetchTaxes and caches successful tax fetches within TTL', async () => {
    const store = createTestStore();
    const getTaxesSpy = vi
      .spyOn(taxService, 'getTaxConfigs')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([]);

    await store.dispatch(fetchTaxes());
    expect(store.getState().taxes.hasLoaded).toBe(false);

    await store.dispatch(fetchTaxes());
    expect(getTaxesSpy).toHaveBeenCalledTimes(2);
    expect(store.getState().taxes.hasLoaded).toBe(true);

    await store.dispatch(fetchTaxes());
    expect(getTaxesSpy).toHaveBeenCalledTimes(2);
  });
});
