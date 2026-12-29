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
    return {
      active_provider: 'nominatim',
      search_min_length: 3,
      search_debounce_ms: 400,
      default_search_radius_km: 3,
      max_search_radius_km: 10,
      supported_radii_km: [2, 3, 5, 10],
      carto_tiles_url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      default_center: [22.5726, 88.3639],
      max_zoom: 19,
    };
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
        total: number;
        results: Array<{
          display_name: string;
          latitude: number;
          longitude: number;
          street_address?: string | null;
          locality?: string | null;
          city?: string | null;
          state?: string | null;
          pincode?: string | null;
          country?: string | null;
        }>;
      }>('/restaurants/geocode-search', {
        params: {
          query: trimmed,
          limit: options?.limit ?? 6,
        },
        signal: options?.signal,
      });

      const mapped: LocationSuggestion[] = (response.data.results || []).map((item) => {
        const displayName = item.display_name || '';
        return {
          display_name: displayName,
          formatted_address: displayName,
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
          provider: 'nominatim',
          provider_matched: true,
          address: {
            street: item.street_address || '',
            locality: item.locality || '',
            city: item.city || '',
            state: item.state || '',
            pincode: item.pincode || '',
            country: item.country || 'India',
            formatted_address: displayName,
          },
        };
      });

      return {
        provider: 'nominatim',
        results: mapped,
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
      const response = await apiClient.get<{
        success: boolean;
        locality: string;
        latitude: number;
        longitude: number;
      }>('/restaurants/reverse-geocode', {
        params: { latitude, longitude },
        signal,
      });

      const rawLocality = response.data.locality || `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
      const parts = rawLocality.split(',').map((p) => p.trim()).filter(Boolean);
      return {
        success: Boolean(response.data.success ?? true),
        provider: 'nominatim',
        latitude: response.data.latitude ?? latitude,
        longitude: response.data.longitude ?? longitude,
        formatted_address: rawLocality,
        locality: parts[0] || rawLocality,
        provider_matched: true,
        address: {
          street: '',
          locality: parts[0] || rawLocality,
          city: parts.length > 2 ? parts[1] : '',
          state: parts[parts.length - 1] || '',
          pincode: '',
          country: 'India',
          formatted_address: rawLocality,
        },
      };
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
