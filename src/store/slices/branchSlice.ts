import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { branchService } from '@/services/branch.service';
import {
  BranchItem,
  CreateBranchPayload,
  UpdateBranchPayload,
} from '@/types/branch';

export interface BranchQueryParams {
  page?: number;
  limit?: number;
  restaurant_id?: string;
  tenant_id?: string;
  force?: boolean;
}

interface BranchState {
  items: BranchItem[];
  selectedBranch: BranchItem | null;
  selectedBranchId: string | null;
  total: number;
  isLoading: boolean;
  isSaving: boolean;
  hasLoaded: boolean;
  lastFetchedAt: number | null;
  lastQueryKey: string | null;
  error: string | null;
}

const BRANCH_CACHE_TTL_MS = 60_000;

const buildBranchQueryKey = (params?: BranchQueryParams): string =>
  JSON.stringify({
    page: params?.page ?? 1,
    limit: params?.limit ?? 50,
    restaurant_id: params?.restaurant_id ?? '',
    tenant_id: params?.tenant_id ?? '',
  });

const initialState: BranchState = {
  items: [],
  selectedBranch: null,
  selectedBranchId: null,
  total: 0,
  isLoading: false,
  isSaving: false,
  hasLoaded: false,
  lastFetchedAt: null,
  lastQueryKey: null,
  error: null,
};

export const fetchBranches = createAsyncThunk<
  Awaited<ReturnType<typeof branchService.getBranches>>,
  BranchQueryParams | undefined,
  { state: { branches: BranchState } }
>(
  'branches/fetchBranches',
  async (params, { rejectWithValue }) => {
    try {
      const { force: _force, ...apiParams } = params || {};
      const response = await branchService.getBranches(
        Object.keys(apiParams).length > 0 ? apiParams : undefined
      );
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to fetch branches');
    }
  },
  {
    condition: (params, { getState }) => {
      const { isLoading, hasLoaded, lastFetchedAt, lastQueryKey } = getState().branches;
      if (params?.force) return !isLoading;
      if (isLoading) return false;
      const nextKey = buildBranchQueryKey(params);
      if (
        hasLoaded &&
        lastQueryKey === nextKey &&
        lastFetchedAt !== null &&
        Date.now() - lastFetchedAt < BRANCH_CACHE_TTL_MS
      ) {
        return false;
      }
      return true;
    },
  }
);

export const createBranch = createAsyncThunk(
  'branches/createBranch',
  async (payload: CreateBranchPayload, { rejectWithValue }) => {
    try {
      const response = await branchService.createBranch(payload);
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to create branch');
    }
  }
);

export const updateBranch = createAsyncThunk(
  'branches/updateBranch',
  async (
    { id, payload }: { id: string; payload: UpdateBranchPayload; restaurantId?: string },
    { rejectWithValue }
  ) => {
    try {
      const response = await branchService.updateBranch(id, payload);
      return response;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to update branch');
    }
  }
);

export const deleteBranch = createAsyncThunk(
  'branches/deleteBranch',
  async (
    { id }: { id: string; restaurantId?: string },
    { rejectWithValue }
  ) => {
    try {
      await branchService.deleteBranch(id);
      return id;
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to delete branch');
    }
  }
);

export const branchSlice = createSlice({
  name: 'branches',
  initialState,
  reducers: {
    setSelectedBranch: (state, action: PayloadAction<BranchItem | null>) => {
      state.selectedBranch = action.payload;
      state.selectedBranchId = action.payload?.branch_id || null;
    },
    setSelectedBranchId: (state, action: PayloadAction<string | null>) => {
      state.selectedBranchId = action.payload;
      state.selectedBranch =
        state.items.find((b) => b.branch_id === action.payload) || null;
    },
    clearBranchError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchBranches
      .addCase(fetchBranches.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchBranches.fulfilled, (state, action) => {
        state.isLoading = false;
        state.items = action.payload.data;
        state.total = action.payload.total;
        state.hasLoaded = true;
        state.lastFetchedAt = Date.now();
        state.lastQueryKey = buildBranchQueryKey(action.meta.arg);
        if (!state.selectedBranchId && action.payload.data.length > 0) {
          state.selectedBranchId = action.payload.data[0].branch_id;
          state.selectedBranch = action.payload.data[0];
        } else if (state.selectedBranchId) {
          const match = action.payload.data.find((b) => b.branch_id === state.selectedBranchId);
          state.selectedBranch = match || action.payload.data[0] || null;
        }
      })
      .addCase(fetchBranches.rejected, (state, action) => {
        state.isLoading = false;
        state.error = (action.payload as string) || 'Failed to load branches';
      })
      // createBranch
      .addCase(createBranch.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(createBranch.fulfilled, (state, action) => {
        state.isSaving = false;
        const res = action.payload as any;
        const arg = action.meta.arg;
        const createdId = res?.branch_id || res?.id;
        if (createdId) {
          const item: BranchItem = {
            branch_id: createdId,
            restaurant_id: res?.restaurant_id || arg.restaurant_id,
            branch_name: res?.branch_name || arg.branch_name,
            address: res?.address || arg.address,
            street_address: res?.street_address ?? arg.street_address,
            locality: res?.locality ?? arg.locality,
            district: res?.district ?? arg.district,
            city: res?.city || arg.city,
            state: res?.state || arg.state,
            pincode: res?.pincode ?? arg.pincode,
            formatted_address: res?.formatted_address ?? arg.formatted_address,
            country: res?.country ?? arg.country,
            email: res?.email || arg.email,
            phone: res?.phone || arg.phone,
            latitude: res?.latitude ?? arg.latitude,
            longitude: res?.longitude ?? arg.longitude,
            location_source: res?.location_source ?? arg.location_source,
            gps_accuracy_meters: res?.gps_accuracy_meters ?? arg.gps_accuracy_meters,
            location_confirmed: res?.location_confirmed ?? arg.location_confirmed,
            geocoding_provider: res?.geocoding_provider ?? arg.geocoding_provider,
            geocoding_place_id: res?.geocoding_place_id ?? arg.geocoding_place_id,
            opening_hours: res?.opening_hours || arg.opening_hours || '12:00 – 23:30 (Daily)',
            capacity: res?.capacity || arg.capacity || 75,
            created_at: res?.created_at || new Date().toISOString(),
            updated_at: res?.updated_at || new Date().toISOString(),
          };
          if (!state.items.some((b) => b.branch_id === createdId)) {
            state.items = [item, ...state.items];
            state.total += 1;
          }
          if (!state.selectedBranchId) {
            state.selectedBranchId = item.branch_id;
            state.selectedBranch = item;
          }
        }
      })
      .addCase(createBranch.rejected, (state, action) => {
        state.isSaving = false;
        state.error = (action.payload as string) || 'Failed to create branch';
      })
      // updateBranch
      .addCase(updateBranch.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(updateBranch.fulfilled, (state, action) => {
        state.isSaving = false;
        const res = action.payload as any;
        const { id, payload } = action.meta.arg;
        const idx = state.items.findIndex((b) => b.branch_id === id);
        if (idx !== -1) {
          const existing = state.items[idx];
          state.items[idx] = {
            ...existing,
            ...payload,
            ...res,
            branch_id: id,
            updated_at: res?.updated_at || new Date().toISOString(),
          };
          if (state.selectedBranchId === id) {
            state.selectedBranch = state.items[idx];
          }
        }
      })
      .addCase(updateBranch.rejected, (state, action) => {
        state.isSaving = false;
        state.error = (action.payload as string) || 'Failed to update branch';
      })
      // deleteBranch
      .addCase(deleteBranch.fulfilled, (state, action) => {
        const before = state.items.length;
        state.items = state.items.filter((b) => b.branch_id !== action.payload);
        if (state.items.length < before) {
          state.total = Math.max(0, state.total - 1);
        }
        if (state.selectedBranchId === action.payload) {
          state.selectedBranchId = state.items[0]?.branch_id || null;
          state.selectedBranch = state.items[0] || null;
        }
      });
  },
});

export const { setSelectedBranch, setSelectedBranchId, clearBranchError } = branchSlice.actions;
export default branchSlice.reducer;
