import { apiClient, extractErrorMessage } from './api';
import {
  BranchLocationRecord,
  LocationPublicConfig,
  LocationSuggestion,
  ReverseGeocodeData,
  SaveBranchLocationPayload,
} from '@/types/location';
import { NearbyRestaurantsResponse, SearchNearbyParams } from '@/types/restaurant';

export const locationService = {
  async getConfig(): Promise<LocationPublicConfig> {
    try {
      const response = await apiClient.get<{
        success: boolean;
        config: LocationPublicConfig;
      }>('/locations/config');
      return response.data.config;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async geocode(
    query: string,
    options?: {
      limit?: number;
      autocomplete?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<{ provider: string; results: LocationSuggestion[] }> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { provider: '', results: [] };
    }

    try {
      const response = await apiClient.get<{
        success: boolean;
        provider: string;
        total: number;
        results: LocationSuggestion[];
      }>('/locations/geocode', {
        params: {
          query: trimmed,
          limit: options?.limit ?? 6,
          autocomplete: options?.autocomplete ?? false,
        },
        signal: options?.signal,
      });
      return {
        provider: response.data.provider,
        results: response.data.results || [],
      };
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err;
      }
      throw new Error(extractErrorMessage(err));
    }
  },

  async reverseGeocode(
    latitude: number,
    longitude: number,
    signal?: AbortSignal
  ): Promise<ReverseGeocodeData> {
    try {
      const response = await apiClient.get<ReverseGeocodeData>(
        '/locations/reverse-geocode',
        {
          params: { latitude, longitude },
          signal,
        }
      );
      return response.data;
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err;
      }
      throw new Error(extractErrorMessage(err));
    }
  },

  async saveBranchLocation(
    branchId: string,
    payload: SaveBranchLocationPayload
  ): Promise<BranchLocationRecord> {
    try {
      const response = await apiClient.post<BranchLocationRecord>(
        `/branches/${encodeURIComponent(branchId)}/location`,
        payload
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getBranchLocation(branchId: string): Promise<BranchLocationRecord> {
    try {
      const response = await apiClient.get<BranchLocationRecord>(
        `/branches/${encodeURIComponent(branchId)}/location`
      );
      return response.data;
    } catch (err: any) {
      throw new Error(extractErrorMessage(err));
    }
  },

  async getNearbyRestaurants(
    params: SearchNearbyParams & { limit?: number; signal?: AbortSignal }
  ): Promise<NearbyRestaurantsResponse> {
    try {
      const queryParams: Record<string, any> = {
        radius_km: params.radius_km ?? 3,
      };
      if (params.place_name) {
        queryParams.place_name = params.place_name.trim();
      } else if (params.location) {
        queryParams.place_name = params.location.trim();
      }
      if (params.latitude !== undefined && params.longitude !== undefined) {
        queryParams.latitude = params.latitude;
        queryParams.longitude = params.longitude;
      }
      if (params.limit ?? params.page_size) {
        queryParams.limit = params.limit ?? params.page_size;
      }
      if (params.page) {
        queryParams.page = params.page;
      }

      const response = await apiClient.get<NearbyRestaurantsResponse>(
        '/restaurants/nearby',
        {
          params: queryParams,
          signal: params.signal,
        }
      );
      return response.data;
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err;
      }
      throw new Error(extractErrorMessage(err));
    }
  },
};
