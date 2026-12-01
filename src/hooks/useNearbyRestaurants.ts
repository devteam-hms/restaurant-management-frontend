import { useCallback, useRef, useState } from 'react';
import { locationService } from '@/services/locationService';
import { groupNearbyRestaurants } from '@/services/restaurant.service';
import { GroupedNearbyRestaurant, NearbyRestaurantItem } from '@/types/restaurant';

export function useNearbyRestaurants(initialRadiusKm: number = 3) {
  const [radiusKm, setRadiusKm] = useState<number>(initialRadiusKm);
  const [items, setItems] = useState<NearbyRestaurantItem[]>([]);
  const [groupedResults, setGroupedResults] = useState<GroupedNearbyRestaurant[]>([]);
  const [searchLocationLabel, setSearchLocationLabel] = useState<string>('');
  const [distanceType, setDistanceType] = useState<string>('straight_line');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastParamsRef = useRef<
    | { mode: 'coords'; latitude: number; longitude: number; radius_km: number; label?: string }
    | { mode: 'place'; place_name: string; radius_km: number }
    | null
  >(null);

  const searchByCoordinates = useCallback(
    async (
      latitude: number,
      longitude: number,
      targetRadiusKm: number = radiusKm,
      displayLabel?: string
    ) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      lastParamsRef.current = {
        mode: 'coords',
        latitude,
        longitude,
        radius_km: targetRadiusKm,
        label: displayLabel,
      };

      setRadiusKm(targetRadiusKm);
      setIsLoading(true);
      setError(null);
      setHasSearched(true);

      try {
        const res = await locationService.getNearbyRestaurants({
          latitude,
          longitude,
          radius_km: targetRadiusKm,
          limit: 20,
          signal: controller.signal,
        });
        const list = res.restaurants || [];
        setItems(list);
        setGroupedResults(groupNearbyRestaurants(list));
        setDistanceType((res as any).distance_type || 'straight_line');
        setSearchLocationLabel(
          displayLabel ||
            res.search_location ||
            `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
        );
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        setError(err?.message || 'Unable to find nearby restaurants.');
        setItems([]);
        setGroupedResults([]);
      } finally {
        setIsLoading(false);
      }
    },
    [radiusKm]
  );

  const searchByPlace = useCallback(
    async (placeName: string, targetRadiusKm: number = radiusKm) => {
      const cleaned = placeName.trim();
      if (!cleaned) {
        setError('Please enter a location or place name to search.');
        return;
      }

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      lastParamsRef.current = {
        mode: 'place',
        place_name: cleaned,
        radius_km: targetRadiusKm,
      };

      setRadiusKm(targetRadiusKm);
      setIsLoading(true);
      setError(null);
      setHasSearched(true);

      try {
        const res = await locationService.getNearbyRestaurants({
          place_name: cleaned,
          radius_km: targetRadiusKm,
          limit: 20,
          signal: controller.signal,
        });
        const list = res.restaurants || [];
        setItems(list);
        setGroupedResults(groupNearbyRestaurants(list));
        setDistanceType((res as any).distance_type || 'straight_line');
        setSearchLocationLabel(res.search_location || cleaned);
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        setError(err?.message || 'Unable to fetch nearby restaurants.');
        setItems([]);
        setGroupedResults([]);
      } finally {
        setIsLoading(false);
      }
    },
    [radiusKm]
  );

  const retry = useCallback(() => {
    const last = lastParamsRef.current;
    if (!last) return;
    if (last.mode === 'coords') {
      searchByCoordinates(last.latitude, last.longitude, last.radius_km, last.label);
    } else {
      searchByPlace(last.place_name, last.radius_km);
    }
  }, [searchByCoordinates, searchByPlace]);

  return {
    radiusKm,
    setRadiusKm,
    items,
    groupedResults,
    searchLocationLabel,
    distanceType,
    isLoading,
    error,
    hasSearched,
    searchByCoordinates,
    searchByPlace,
    retry,
  };
}
