import { apiClient, extractErrorMessage } from './api';

export interface GeocodingSearchResult {
  display_name: string;
  latitude: number;
  longitude: number;
  street_address?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

export interface ReverseGeocodeResult {
  success: boolean;
  locality: string;
  display_name: string;
  address: {
    street_address: string;
    locality: string;
    city: string;
    state: string;
    pincode: string;
    country: string;
  };
  latitude: number;
  longitude: number;
}

export const geocodingService = {
  /**
   * Search for geographical locations / addresses
   * GET /geocoding/search?query=...&limit=5
   */
  async search(query: string, limit: number = 5): Promise<GeocodingSearchResult[]> {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) return [];

    try {
      const response = await apiClient.get<{
        success: boolean;
        total: number;
        results: GeocodingSearchResult[];
      }>('/geocoding/search', {
        params: { query: trimmed, limit },
      });
      return response.data?.results || [];
    } catch {
      // Fallback directly to OpenStreetMap Nominatim if backend is unreachable or returns error
      try {
        const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(trimmed)}&format=jsonv2&addressdetails=1&limit=${limit}`;
        const res = await fetch(nominatimUrl, {
          headers: { 'Accept': 'application/json' },
        });
        if (!res.ok) return [];
        const items = await res.json();
        return (items || []).map((item: any) => {
          const addr = item.address || {};
          const road = addr.road || addr.pedestrian || addr.street || '';
          const houseNo = addr.house_number || '';
          const street = houseNo && road ? `${houseNo} ${road}` : (road || houseNo);
          const locality = addr.suburb || addr.neighbourhood || addr.subdivision || addr.quarter || addr.city_district || '';
          const city = addr.city || addr.town || addr.village || addr.municipality || '';
          const state = addr.state || addr.province || '';
          const pincode = addr.postcode || '';
          const country = addr.country || '';
          return {
            display_name: item.display_name,
            latitude: parseFloat(item.lat),
            longitude: parseFloat(item.lon),
            street_address: street,
            locality: locality || city,
            city,
            state,
            pincode,
            country,
          };
        });
      } catch {
        return [];
      }
    }
  },

  /**
   * Reverse geocode coordinates to structured address
   * GET /geocoding/reverse?latitude=...&longitude=...
   */
  async reverse(latitude: number, longitude: number): Promise<ReverseGeocodeResult | null> {
    try {
      const response = await apiClient.get<ReverseGeocodeResult>('/geocoding/reverse', {
        params: { latitude, longitude },
      });
      return response.data;
    } catch {
      // Fallback directly to OpenStreetMap Nominatim reverse endpoint
      try {
        const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=jsonv2&addressdetails=1`;
        const res = await fetch(nominatimUrl, {
          headers: { 'Accept': 'application/json' },
        });
        if (!res.ok) return null;
        const data = await res.json();
        const addr = data.address || {};
        const road = addr.road || addr.pedestrian || addr.street || '';
        const houseNo = addr.house_number || '';
        const street = houseNo && road ? `${houseNo} ${road}` : (road || houseNo);
        const locality = addr.suburb || addr.neighbourhood || addr.subdivision || addr.quarter || addr.city_district || '';
        const city = addr.city || addr.town || addr.village || addr.municipality || '';
        const state = addr.state || addr.province || '';
        const pincode = addr.postcode || '';
        const country = addr.country || '';

        return {
          success: true,
          locality: locality || city || `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
          display_name: data.display_name || '',
          address: {
            street_address: street,
            locality: locality || city,
            city,
            state,
            pincode,
            country,
          },
          latitude,
          longitude,
        };
      } catch {
        return null;
      }
    }
  },
};
