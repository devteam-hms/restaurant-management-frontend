import { useCallback, useState } from 'react';
import { AccuracyAssessment } from '@/types/location';

export interface CurrentLocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number | null;
}

export type GeolocationErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_COORDINATES';

export interface GeolocationErrorState {
  code: GeolocationErrorCode;
  message: string;
}

export function assessAccuracy(accuracyMeters: number | null): AccuracyAssessment | null {
  if (accuracyMeters === null || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
    return null;
  }
  if (accuracyMeters <= 50) {
    return {
      tier: 'good',
      label: `Good location estimate (+/- ${Math.round(accuracyMeters)} m)`,
      guidance: 'Pin estimate is close to your position. You may still refine it on the map.',
    };
  }
  if (accuracyMeters <= 100) {
    return {
      tier: 'refinement',
      label: `Location estimate may need refinement (+/- ${Math.round(accuracyMeters)} m)`,
      guidance: 'Move the marker or verify your neighborhood on the map if needed.',
    };
  }
  if (accuracyMeters <= 250) {
    return {
      tier: 'adjust',
      label: `Encourage manual adjustment (+/- ${Math.round(accuracyMeters)} m)`,
      guidance: 'Browser fix is approximate. Adjust the marker to your building or street.',
    };
  }
  const displayValue =
    accuracyMeters >= 1000
      ? `${(accuracyMeters / 1000).toFixed(1)} km`
      : `${Math.round(accuracyMeters)} m`;
  return {
    tier: 'manual_recommended',
    label: `Recommend manual location selection (+/- ${displayValue})`,
    guidance:
      'Your device reported a coarse network/ISP estimate. Search your locality or drag the pin manually for accurate results.',
  };
}

export interface UseCurrentLocationOptions {
  timeout?: number;
  enableHighAccuracy?: boolean;
  maximumAge?: number;
}

export function useCurrentLocation(options?: UseCurrentLocationOptions) {
  const [location, setLocation] = useState<CurrentLocationCoordinates | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<GeolocationErrorState | null>(null);

  const timeout = options?.timeout ?? 15000;
  const enableHighAccuracy = options?.enableHighAccuracy ?? true;
  const maximumAge = options?.maximumAge ?? 0;

  const detectLocation = useCallback((): Promise<CurrentLocationCoordinates | null> => {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const errState: GeolocationErrorState = {
          code: 'UNSUPPORTED',
          message: 'Browser geolocation is not supported. Please search for your location manually.',
        };
        setError(errState);
        setIsLoading(false);
        resolve(null);
        return;
      }

      setIsLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
          ) {
            const invalidErr: GeolocationErrorState = {
              code: 'INVALID_COORDINATES',
              message: 'Received invalid GPS coordinates from browser. Please select your location manually.',
            };
            setError(invalidErr);
            setIsLoading(false);
            resolve(null);
            return;
          }

          const captured: CurrentLocationCoordinates = {
            latitude,
            longitude,
            accuracy: Number.isFinite(accuracy) ? accuracy : null,
            timestamp: pos.timestamp || Date.now(),
          };
          // Privacy: kept strictly in React component state, never persisted automatically
          setLocation(captured);
          setIsLoading(false);
          resolve(captured);
        },
        (geoErr) => {
          let code: GeolocationErrorCode = 'POSITION_UNAVAILABLE';
          let message = 'Unable to determine your current location. Please search manually or retry.';

          if (geoErr.code === 1) {
            code = 'PERMISSION_DENIED';
            message =
              'Location permission was denied. Enable browser location access or search your address manually.';
          } else if (geoErr.code === 2) {
            code = 'POSITION_UNAVAILABLE';
            message =
              'Current location signal is unavailable. Please search your locality or select a point on the map.';
          } else if (geoErr.code === 3) {
            code = 'TIMEOUT';
            message =
              'Location detection timed out. Please retry or enter your location manually.';
          }

          setError({ code, message });
          setIsLoading(false);
          resolve(null);
        },
        {
          enableHighAccuracy,
          timeout,
          maximumAge,
        }
      );
    });
  }, [enableHighAccuracy, maximumAge, timeout]);

  const clearError = useCallback(() => setError(null), []);
  const reset = useCallback(() => {
    setLocation(null);
    setError(null);
    setIsLoading(false);
  }, []);

  return {
    location,
    accuracyAssessment: assessAccuracy(location?.accuracy ?? null),
    isLoading,
    error,
    detectLocation,
    retry: detectLocation,
    clearError,
    reset,
  };
}
