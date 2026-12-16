import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { restaurantService } from '@/services/restaurant.service';
import {
  RestaurantItem,
  CreateRestaurantPayload,
  UpdateRestaurantPayload,
} from '@/types/restaurant';

export interface RestaurantQueryParams {
  page?: number;
  limit?: number;
  tenant_id?: string;
  force?: boolean;
}

interface RestaurantState {
  items: RestaurantItem[];
  selectedRestaurant: RestaurantItem | null;
  total: number;
  page: number;
  limit: number;
  isLoading: boolean;
  isSaving: boolean;
  hasLoaded: boolean;
  lastFetchedAt: number | null;
  lastQueryKey: string | null;
  error: string | null;
}

const RESTAURANT_CACHE_TTL_MS = 60_000;

const buildRestaurantQueryKey = (params?: RestaurantQueryParams): string =>
  JSON.stringify({
    page: params?.page ?? 1,
    limit: params?.limit ?? 50,
    tenant_id: params?.tenant_id ?? '',
  });

const initialState: RestaurantState = {
  items: [],
  selectedRestaurant: null,
  total: 0,
  page: 1,
  limit: 50,
  isLoading: false,
  isSaving: false,
  hasLoaded: false,
  lastFetchedAt: null,
  lastQueryKey: null,
  error: null,
};

export const fetchRestaurants = createAsyncThunk<
  Awaited<ReturnType<typeof restaurantService.getRestaurants>>,
  RestaurantQueryParams | undefined,
  { state: { restaurants: RestaurantState } }
>(
  'restaurants/fetchRestaurants',
  async (params, { rejectWithValue }) => {
    try {
      const { force: _force, ...apiParams } = params || {};
      const response = await restaurantService.getRestaurants(
        Object.keys(apiParams).length > 0 ? apiParams : undefined
      );
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to fetch restaurants');
    }
  },
  {
    condition: (params, { getState }) => {
      const { isLoading, hasLoaded, lastFetchedAt, lastQueryKey } = getState().restaurants;
      if (params?.force) return !isLoading;
      if (isLoading) return false;
      const nextKey = buildRestaurantQueryKey(params);
      if (
        hasLoaded &&
        lastQueryKey === nextKey &&
        lastFetchedAt !== null &&
        Date.now() - lastFetchedAt < RESTAURANT_CACHE_TTL_MS
      ) {
        return false;
      }
      return true;
    },
  }
);

export const fetchRestaurantById = createAsyncThunk(
  'restaurants/fetchRestaurantById',
  async (restaurantId: string, { rejectWithValue }) => {
    try {
      const response = await restaurantService.getRestaurantById(restaurantId);
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to fetch restaurant');
    }
  }
);

export const createRestaurant = createAsyncThunk(
  'restaurants/createRestaurant',
  async (payload: CreateRestaurantPayload, { rejectWithValue }) => {
    try {
      const response = await restaurantService.createRestaurant(payload);
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to create restaurant');
    }
  }
);

export const updateRestaurant = createAsyncThunk(
  'restaurants/updateRestaurant',
  async (
    { id, payload }: { id: string; payload: UpdateRestaurantPayload },
    { rejectWithValue }
  ) => {
    try {
      const response = await restaurantService.updateRestaurant(id, payload);
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to update restaurant');
    }
  }
);

export const deleteRestaurant = createAsyncThunk(
  'restaurants/deleteRestaurant',
  async (restaurantId: string, { rejectWithValue }) => {
    try {
      await restaurantService.deleteRestaurant(restaurantId);
      return restaurantId;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to delete restaurant');
    }
  }
);

export const restaurantSlice = createSlice({
  name: 'restaurants',
  initialState,
  reducers: {
    setSelectedRestaurant: (state, action: PayloadAction<RestaurantItem | null>) => {
      state.selectedRestaurant = action.payload;
    },
    clearRestaurantError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchRestaurants
      .addCase(fetchRestaurants.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchRestaurants.fulfilled, (state, action) => {
        state.isLoading = false;
        state.items = action.payload.data;
        state.total = action.payload.total;
        state.page = action.payload.page;
        state.limit = action.payload.limit;
        state.hasLoaded = true;
        state.lastFetchedAt = Date.now();
        state.lastQueryKey = buildRestaurantQueryKey(action.meta.arg);
      })
      .addCase(fetchRestaurants.rejected, (state, action) => {
        state.isLoading = false;
        state.error = (action.payload as string) || 'Failed to load restaurants';
      })
      // fetchRestaurantById
      .addCase(fetchRestaurantById.fulfilled, (state, action) => {
        state.selectedRestaurant = action.payload;
      })
      // createRestaurant
      .addCase(createRestaurant.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(createRestaurant.fulfilled, (state, action) => {
        state.isSaving = false;
        const res = action.payload as any;
        const arg = action.meta.arg;
        const createdId = res?.restaurant_id || res?.id;
        if (createdId) {
          const item: RestaurantItem = {
            restaurant_id: createdId,
            tenant_id: res?.tenant_id || arg.tenant_id,
            restaurant_name: res?.restaurant_name || res?.name || arg.name,
            description: res?.description ?? arg.description,
            image: res?.image ?? arg.image,
            cuisine: res?.cuisine ?? arg.cuisine,
            address: res?.address ?? arg.address,
            total_branches: res?.total_branches ?? 0,
            created_at: res?.created_at || new Date().toISOString(),
            updated_at: res?.updated_at || new Date().toISOString(),
          };
          if (!state.items.some((r) => r.restaurant_id === createdId)) {
            state.items = [item, ...state.items];
            state.total += 1;
          }
        }
      })
      .addCase(createRestaurant.rejected, (state, action) => {
        state.isSaving = false;
        state.error = (action.payload as string) || 'Failed to create restaurant';
      })
      // updateRestaurant
      .addCase(updateRestaurant.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(updateRestaurant.fulfilled, (state, action) => {
        state.isSaving = false;
        const res = action.payload as any;
        const { id, payload } = action.meta.arg;
        const idx = state.items.findIndex((r) => r.restaurant_id === id);
        if (idx !== -1) {
          const existing = state.items[idx];
          state.items[idx] = {
            ...existing,
            restaurant_name:
              res?.restaurant_name || res?.name || payload.restaurant_name || existing.restaurant_name,
            description: res?.description ?? payload.description ?? existing.description,
            image: res?.image ?? payload.image ?? existing.image,
            cuisine: res?.cuisine ?? payload.cuisine ?? existing.cuisine,
            updated_at: res?.updated_at || new Date().toISOString(),
          };
        }
        if (state.selectedRestaurant?.restaurant_id === id && idx !== -1) {
          state.selectedRestaurant = state.items[idx];
        }
      })
      .addCase(updateRestaurant.rejected, (state, action) => {
        state.isSaving = false;
        state.error = (action.payload as string) || 'Failed to update restaurant';
      })
      // deleteRestaurant
      .addCase(deleteRestaurant.fulfilled, (state, action) => {
        const before = state.items.length;
        state.items = state.items.filter((r) => r.restaurant_id !== action.payload);
        if (state.items.length < before) {
          state.total = Math.max(0, state.total - 1);
        }
        if (state.selectedRestaurant?.restaurant_id === action.payload) {
          state.selectedRestaurant = null;
        }
      });
  },
});

export const { setSelectedRestaurant, clearRestaurantError } = restaurantSlice.actions;
export default restaurantSlice.reducer;
