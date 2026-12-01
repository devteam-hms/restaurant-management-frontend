export interface NormalizedAddress {
  street: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  formatted_address: string;
  district?: string;
  building_name?: string;
}

export interface LocationMetadata {
  source: string;
  provider_place_id?: string | null;
  provider_precision?: string | null;
  provider_confidence?: number | null;
  provider_matched: boolean;
  owner_confirmed: boolean;
  last_updated?: string | null;
  gps_accuracy_meters?: number | null;
}

export interface LocationSuggestion {
  display_name: string;
  formatted_address: string;
  latitude: number;
  longitude: number;
  address: NormalizedAddress;
  provider: string;
  provider_place_id?: string | null;
  provider_precision?: string | null;
  provider_confidence?: number | null;
  provider_matched: boolean;
}

export interface ReverseGeocodeData {
  success: boolean;
  provider: string;
  latitude: number;
  longitude: number;
  formatted_address: string;
  locality: string;
  address: NormalizedAddress;
  provider_place_id?: string | null;
  provider_precision?: string | null;
  provider_confidence?: number | null;
  provider_matched: boolean;
}

export interface LocationPublicConfig {
  active_provider: string;
  search_min_length: number;
  search_debounce_ms: number;
  default_search_radius_km: number;
  max_search_radius_km: number;
  supported_radii_km: number[];
  carto_tiles_url: string;
  default_center: [number, number];
  max_zoom: number;
}

export interface SaveBranchLocationPayload {
  latitude: number;
  longitude: number;
  address: NormalizedAddress;
  owner_confirmed: boolean;
  source: string;
  provider_place_id?: string | null;
  provider_precision?: string | null;
  provider_confidence?: number | null;
  provider_matched?: boolean;
  gps_accuracy_meters?: number | null;
}

export interface BranchLocationRecord {
  success: boolean;
  branch_id: string;
  restaurant_id: string;
  branch_name: string;
  latitude?: number | null;
  longitude?: number | null;
  location?: { type: 'Point'; coordinates: [number, number] } | null;
  address: NormalizedAddress;
  location_metadata: LocationMetadata;
}

export type AccuracyTier = 'good' | 'refinement' | 'adjust' | 'manual_recommended';

export interface AccuracyAssessment {
  tier: AccuracyTier;
  label: string;
  guidance: string;
}
