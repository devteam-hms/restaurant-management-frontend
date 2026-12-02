import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LocationSearch } from '@/components/location/LocationSearch';
import { LocationMap } from '@/components/location/LocationMap';
import { CurrentLocationButton } from '@/components/location/CurrentLocationButton';
import { LocationAccuracy } from '@/components/location/LocationAccuracy';
import { LocationConfirmation } from '@/components/location/LocationConfirmation';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { locationService } from '@/services/locationService';
import {
  LocationPublicConfig,
  LocationSuggestion,
  NormalizedAddress,
} from '@/types/location';

export interface LocationSelectedData {
  latitude: number;
  longitude: number;
  address?: string;
  street_address?: string;
  locality?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  displayName?: string;
  formatted_address?: string;
  location_source?: 'gps' | 'search' | 'manual_pin';
  gps_accuracy_meters?: number | null;
  geocoding_provider?: string | null;
  geocoding_place_id?: string | null;
  provider_precision?: string | null;
  provider_confidence?: number | null;
  provider_matched?: boolean;
  isConfirmed?: boolean;
}

interface LocationPickerMapProps {
  latitude?: number | null;
  longitude?: number | null;
  onLocationSelect: (data: LocationSelectedData) => void;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  height?: string;
  isConfirmed?: boolean;
  onConfirmPin?: () => void;
  onUnlockPin?: () => void;
}

const EMPTY_ADDRESS: NormalizedAddress = {
  street: '',
  locality: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  formatted_address: '',
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude,
  longitude,
  onLocationSelect,
  defaultCenter = [22.5726, 88.3639],
  defaultZoom = 17,
  height = '320px',
  isConfirmed = false,
  onConfirmPin,
  onUnlockPin,
}) => {
  const [config, setConfig] = useState<LocationPublicConfig | null>(null);
  const [addressPreview, setAddressPreview] = useState<NormalizedAddress>(EMPTY_ADDRESS);
  const [source, setSource] = useState<'gps' | 'search' | 'manual_pin'>('manual_pin');
  const [providerPrecision, setProviderPrecision] = useState<string | null>(null);
  const [providerName, setProviderName] = useState<string | null>(null);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    accuracyAssessment,
    isLoading: gpsLoading,
    error: gpsError,
    detectLocation,
  } = useCurrentLocation();

  const {
    query,
    setQuery,
    suggestions,
    isLoading: isSearching,
    error: searchError,
    retry: retrySearch,
    clear: clearSearch,
  } = useLocationSearch({
    minLength: config?.search_min_length ?? 3,
    debounceMs: config?.search_debounce_ms ?? 400,
    limit: 6,
    autocomplete: true,
  });

  useEffect(() => {
    let active = true;
    locationService
      .getConfig()
      .then((cfg) => {
        if (active) setConfig(cfg);
      })
      .catch(() => {
        // Fallback defaults apply cleanly if config endpoint is unavailable
      });
    return () => {
      active = false;
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (reverseAbortRef.current) reverseAbortRef.current.abort();
    };
  }, []);

  const triggerReverseGeocode = useCallback(
    (
      lat: number,
      lon: number,
      nextSource: 'gps' | 'search' | 'manual_pin',
      accuracyVal: number | null
    ) => {
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (reverseAbortRef.current) reverseAbortRef.current.abort();

      setReverseError(null);
      setIsReverseGeocoding(true);

      reverseTimerRef.current = setTimeout(async () => {
        const controller = new AbortController();
        reverseAbortRef.current = controller;
        try {
          const rev = await locationService.reverseGeocode(lat, lon, controller.signal);
          setAddressPreview(rev.address);
          setProviderPrecision(rev.provider_precision || null);
          setProviderName(rev.provider || null);

          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            address: rev.address.street || undefined,
            street_address: rev.address.street || undefined,
            locality: rev.address.locality || undefined,
            city: rev.address.city || undefined,
            district: rev.address.district || undefined,
            state: rev.address.state || undefined,
            pincode: rev.address.pincode || undefined,
            displayName: rev.formatted_address,
            formatted_address: rev.formatted_address,
            location_source: nextSource,
            gps_accuracy_meters: accuracyVal,
            geocoding_provider: rev.provider,
            geocoding_place_id: rev.provider_place_id || null,
            provider_precision: rev.provider_precision || null,
            provider_confidence: rev.provider_confidence ?? null,
            provider_matched: rev.provider_matched,
            isConfirmed: false,
          });
        } catch (err: any) {
          if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
            return;
          }
          setReverseError(err?.message || 'Unable to reverse-geocode coordinates.');
          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            location_source: nextSource,
            gps_accuracy_meters: accuracyVal,
            provider_matched: false,
            isConfirmed: false,
          });
        } finally {
          setIsReverseGeocoding(false);
        }
      }, 250);
    },
    [onLocationSelect]
  );

  const handleSelectSuggestion = (item: LocationSuggestion) => {
    setQuery(item.formatted_address || item.display_name);
    setSource('search');
    setGpsAccuracy(null);
    setAddressPreview(item.address);
    setProviderPrecision(item.provider_precision || null);
    setProviderName(item.provider || null);
    setReverseError(null);

    onLocationSelect({
      latitude: Number(item.latitude.toFixed(6)),
      longitude: Number(item.longitude.toFixed(6)),
      address: item.address.street || undefined,
      street_address: item.address.street || undefined,
      locality: item.address.locality || undefined,
      city: item.address.city || undefined,
      district: item.address.district || undefined,
      state: item.address.state || undefined,
      pincode: item.address.pincode || undefined,
      displayName: item.formatted_address || item.display_name,
      formatted_address: item.formatted_address || item.display_name,
      location_source: 'search',
      gps_accuracy_meters: null,
      geocoding_provider: item.provider,
      geocoding_place_id: item.provider_place_id || null,
      provider_precision: item.provider_precision || null,
      provider_confidence: item.provider_confidence ?? null,
      provider_matched: item.provider_matched,
      isConfirmed: false,
    });
  };

  const handleUseCurrentLocation = async () => {
    const pos = await detectLocation();
    if (!pos) return;
    setSource('gps');
    setGpsAccuracy(pos.accuracy);
    triggerReverseGeocode(pos.latitude, pos.longitude, 'gps', pos.accuracy);
  };

  const handleMapCoordinateChange = useCallback(
    (lat: number, lon: number) => {
      if (isConfirmed) return;
      setSource('manual_pin');
      setGpsAccuracy(null);
      triggerReverseGeocode(lat, lon, 'manual_pin', null);
    },
    [isConfirmed, triggerReverseGeocode]
  );

  const handleConfirm = () => {
    if (onConfirmPin) {
      onConfirmPin();
    }
  };

  const handleUnlock = () => {
    if (onUnlockPin) {
      onUnlockPin();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-start">
        <div className="flex-1">
          <LocationSearch
            query={query}
            onQueryChange={setQuery}
            suggestions={suggestions}
            isLoading={isSearching}
            error={searchError}
            minLength={config?.search_min_length ?? 3}
            onSelect={handleSelectSuggestion}
            onRetry={retrySearch}
            onClear={clearSearch}
          />
        </div>
        <CurrentLocationButton
          isLoading={gpsLoading}
          onClick={handleUseCurrentLocation}
          label="Detect Current Location"
        />
      </div>

      {gpsError && (
        <div
          role="alert"
          className="px-3 py-2 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-center justify-between gap-2"
        >
          <span>{gpsError.message}</span>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="text-[11px] font-medium underline shrink-0"
          >
            Retry GPS
          </button>
        </div>
      )}

      {reverseError && (
        <div
          role="alert"
          className="px-3 py-2 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs"
        >
          {reverseError} You can still confirm the pin coordinates or edit the address fields below.
        </div>
      )}

      <LocationAccuracy
        assessment={source === 'gps' ? accuracyAssessment : null}
        providerPrecision={providerPrecision}
        providerName={providerName}
      />

      <LocationMap
        latitude={latitude ?? null}
        longitude={longitude ?? null}
        defaultCenter={config?.default_center ?? defaultCenter}
        zoom={defaultZoom}
        height={height}
        tileUrl={config?.carto_tiles_url}
        accuracyMeters={source === 'gps' ? gpsAccuracy : null}
        locked={isConfirmed}
        onCoordinateChange={handleMapCoordinateChange}
      />

      <LocationConfirmation
        latitude={latitude ?? null}
        longitude={longitude ?? null}
        address={addressPreview}
        isConfirmed={isConfirmed}
        isReverseGeocoding={isReverseGeocoding}
        source={source}
        onConfirm={handleConfirm}
        onUnlock={handleUnlock}
      />
    </div>
  );
};
