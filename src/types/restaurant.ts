export interface CreateRestaurantPayload {
  tenant_id: string;
  name: string;
  description?: string | null;
  image?: string;
  cuisine?: string;
  address?: string;
  rating?: number;
}

export interface UpdateRestaurantPayload {
  restaurant_name?: string;
  description?: string | null;
  image?: string;
  cuisine?: string;
}

export interface RestaurantItem {
  restaurant_id: string;
  tenant_id: string;
  restaurant_name: string;
  description?: string | null;
  image?: string;
  cuisine?: string;
  address?: string;
  rating?: number;
  total_branches?: number;
  created_at: string;
  updated_at: string;
}

export interface RestaurantResponse {
  id: string;
  tenant_id: string;
  name: string;
  description?: string | null;
  image?: string;
  cuisine?: string;
  created_at: string;
  updated_at: string;
}

export interface NearbyRestaurantItem {
  restaurant_id: string;
  restaurant_name: string;
  restaurant_description?: string | null;
  image?: string | null;
  image_url?: string | null;
  branch_id: string;
  branch_name?: string | null;
  branch_address: string;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_meters?: number | null;
  distance_km: number;
  distance_type?: string;
}

export interface NearbyRestaurantsResponse {
  success: boolean;
  message: string;
  search_location: string;
  search_radius_km: number;
  distance_type?: string;
  total_results: number;
  restaurants: NearbyRestaurantItem[];
}

export interface SearchNearbyParams {
  place_name?: string;
  location?: string;
  radius_km?: number;
  latitude?: number;
  longitude?: number;
  page?: number;
  page_size?: number;
}

export interface GroupedNearbyRestaurant {
  restaurant_id: string;
  restaurant_name: string;
  restaurant_description?: string | null;
  image?: string;
  cuisine?: string;
  nearest_distance_km: number;
  nearest_branch_address: string;
  nearest_branch_id: string;
  branches: Array<{
    branch_id: string;
    branch_name?: string | null;
    branch_address: string;
    city?: string | null;
    state?: string | null;
    distance_km: number;
  }>;
}

