import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Compass,
  Store,
  ArrowRight,
  AlertCircle,
  UtensilsCrossed,
  List,
  Map as MapIcon,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { CurrentLocationButton } from '@/components/location/CurrentLocationButton';
import { LocationSearch } from '@/components/location/LocationSearch';
import { LocationAccuracy } from '@/components/location/LocationAccuracy';
import { LocationMap } from '@/components/location/LocationMap';
import { NearbyRestaurantMap } from '@/components/location/NearbyRestaurantMap';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { useNearbyRestaurants } from '@/hooks/useNearbyRestaurants';
import { locationService } from '@/services/locationService';
import { LocationSuggestion } from '@/types/location';

const DEFAULT_FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
];

const RADIUS_OPTIONS = [2, 3, 5, 10];
const SAVED_LOCATION_KEY = 'rms_last_customer_location';

function saveUserLocation(latitude: number, longitude: number, label: string, mode: 'gps' | 'manual') {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        SAVED_LOCATION_KEY,
        JSON.stringify({ latitude, longitude, label, mode })
      );
    }
  } catch {
    // ignore storage errors
  }
}

function readSavedUserLocation(): {
  latitude: number;
  longitude: number;
  label: string;
  mode: 'gps' | 'manual';
} | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SAVED_LOCATION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        typeof parsed?.latitude === 'number' &&
        typeof parsed?.longitude === 'number'
      ) {
        return {
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          label: parsed.label || '',
          mode: parsed.mode === 'gps' ? 'gps' : 'manual',
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export const NearbyRestaurantsSection: React.FC = () => {
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showPinAdjuster, setShowPinAdjuster] = useState(false);
  const [selectedCoords, setSelectedCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [selectedMode, setSelectedMode] = useState<'gps' | 'manual'>('manual');
  const [selectedLabel, setSelectedLabel] = useState<string>('');

  const {
    location: gpsLocation,
    accuracyAssessment,
    isLoading: isDetectingGps,
    error: gpsError,
    detectLocation,
  } = useCurrentLocation();

  const {
    query,
    setQuery,
    suggestions,
    isLoading: isSearchingAddress,
    error: addressSearchError,
    retry: retryAddressSearch,
    clear: clearAddressSearch,
  } = useLocationSearch({ minLength: 3, debounceMs: 400, limit: 6, autocomplete: true });

  const {
    radiusKm,
    items,
    groupedResults,
    searchLocationLabel,
    isLoading,
    error: nearbyError,
    hasSearched,
    searchByCoordinates,
    searchByPlace,
    retry: retryNearby,
  } = useNearbyRestaurants(3);

  const handleUseMyLocation = async () => {
    const pos = await detectLocation();
    if (!pos) return;

    setSelectedCoords({ latitude: pos.latitude, longitude: pos.longitude });
    setSelectedMode('gps');

    let label = `Coordinates (${pos.latitude.toFixed(4)}, ${pos.longitude.toFixed(4)})`;
    try {
      const rev = await locationService.reverseGeocode(pos.latitude, pos.longitude);
      if (rev?.formatted_address) {
        label = rev.locality || rev.formatted_address;
        setQuery(rev.formatted_address);
      }
    } catch {
      // Keep coordinate label if reverse geocoding is unavailable
    }

    setSelectedLabel(label);
    saveUserLocation(pos.latitude, pos.longitude, label, 'gps');
    searchByCoordinates(pos.latitude, pos.longitude, radiusKm, label);
  };

  const handleSelectSuggestion = (item: LocationSuggestion) => {
    const label =
      item.address.locality ||
      item.address.city ||
      item.formatted_address ||
      item.display_name;
    setQuery(item.formatted_address || item.display_name);
    setSelectedCoords({ latitude: item.latitude, longitude: item.longitude });
    setSelectedMode('manual');
    setSelectedLabel(label);
    saveUserLocation(item.latitude, item.longitude, label, 'manual');
    searchByCoordinates(item.latitude, item.longitude, radiusKm, label);
  };

  const handleMapPinAdjust = async (lat: number, lon: number) => {
    setSelectedCoords({ latitude: lat, longitude: lon });
    setSelectedMode('manual');

    let label = `Coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    try {
      const rev = await locationService.reverseGeocode(lat, lon);
      if (rev?.formatted_address) {
        label = rev.locality || rev.formatted_address;
        setQuery(rev.formatted_address);
      }
    } catch {
      // Non-fatal
    }

    setSelectedLabel(label);
    saveUserLocation(lat, lon, label, 'manual');
    searchByCoordinates(lat, lon, radiusKm, label);
  };

  const handleManualSubmit = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSelectedCoords(null);
    setSelectedMode('manual');
    setSelectedLabel(trimmed);
    searchByPlace(trimmed, radiusKm);
  };

  const handleRadiusChange = (nextRadius: number) => {
    if (selectedCoords) {
      searchByCoordinates(
        selectedCoords.latitude,
        selectedCoords.longitude,
        nextRadius,
        selectedLabel || searchLocationLabel
      );
    } else if (query.trim()) {
      searchByPlace(query.trim(), nextRadius);
    } else {
      searchByCoordinates(22.5726, 88.3639, nextRadius, 'Nearby Area');
    }
  };

  useEffect(() => {
    let active = true;

    async function initializeLocation() {
      // 1. Auto-detect GPS if browser permission was already granted
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (!active) return;
          if (perm.state === 'granted') {
            await handleUseMyLocation();
            return;
          }
        } catch {
          // Permissions API unavailable; fall through
        }
      }

      // 2. Restore user's previously confirmed GPS or searched location
      const saved = readSavedUserLocation();
      if (saved && active) {
        setSelectedCoords({ latitude: saved.latitude, longitude: saved.longitude });
        setSelectedMode(saved.mode);
        setSelectedLabel(saved.label);
        if (saved.label) {
          setQuery(saved.label);
        }
        searchByCoordinates(saved.latitude, saved.longitude, 3, saved.label);
        return;
      }

      // 3. Otherwise perform an initial search without hardcoding a neighborhood in the input box
      if (active) {
        searchByCoordinates(22.5726, 88.3639, 3, 'Current Area');
      }
    }

    initializeLocation();

    return () => {
      active = false;
    };
    // Initial mount location discovery only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mapCenter: [number, number] = selectedCoords
    ? [selectedCoords.latitude, selectedCoords.longitude]
    : items.length > 0 &&
      typeof items[0].latitude === 'number' &&
      typeof items[0].longitude === 'number'
    ? [items[0].latitude, items[0].longitude]
    : [22.5726, 88.3639];

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary font-medium">
            <Compass className="w-4 h-4 text-primary" />
            <span>Proximity Discovery</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
            Nearby Restaurants
          </h2>
          <p className="text-xs text-muted max-w-2xl font-light">
            Detect your current position or search a street, locality, landmark, or PIN code. Distances shown are straight-line geographic distances.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary font-medium">
            <MapPin className="w-3.5 h-3.5" />
            <span>Radius: {radiusKm} km</span>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List View"
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              aria-label="Map View"
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'map'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted hover:text-foreground'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Map</span>
            </button>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-surface border border-border shadow-luxury space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-start">
          <div className="flex-1">
            <LocationSearch
              query={query}
              onQueryChange={setQuery}
              suggestions={suggestions}
              isLoading={isSearchingAddress}
              error={addressSearchError}
              onSelect={handleSelectSuggestion}
              onRetry={retryAddressSearch}
              onClear={clearAddressSearch}
              onSubmitSearch={handleManualSubmit}
            />
          </div>

          <div className="flex items-center gap-2">
            <CurrentLocationButton
              isLoading={isDetectingGps}
              onClick={handleUseMyLocation}
              label="Use My Location"
            />
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setShowPinAdjuster((prev) => !prev)}
              className="h-11 gap-1.5 text-xs shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
              <span>{showPinAdjuster ? 'Hide Pin Map' : 'Adjust on Map'}</span>
            </Button>
          </div>
        </div>

        {gpsError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <span>{gpsError.message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleUseMyLocation}
              className="gap-1.5 text-xs self-start sm:self-auto"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry GPS</span>
            </Button>
          </div>
        )}

        {selectedMode === 'gps' && gpsLocation && (
          <LocationAccuracy assessment={accuracyAssessment} />
        )}

        {selectedCoords && (
          <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-primary/10 border border-primary/20 text-xs text-foreground">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span className="font-medium">
              {selectedMode === 'gps' ? 'GPS Location Active:' : 'Selected Location:'}
            </span>
            <span>{selectedLabel || searchLocationLabel}</span>
            <span className="font-mono text-muted text-[11px]">
              ({selectedCoords.latitude.toFixed(4)}, {selectedCoords.longitude.toFixed(4)})
            </span>
          </div>
        )}

        {showPinAdjuster && (
          <LocationMap
            latitude={selectedCoords?.latitude ?? mapCenter[0]}
            longitude={selectedCoords?.longitude ?? mapCenter[1]}
            defaultCenter={mapCenter}
            zoom={15}
            height="280px"
            accuracyMeters={selectedMode === 'gps' ? gpsLocation?.accuracy ?? null : null}
            onCoordinateChange={handleMapPinAdjust}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-muted border-t border-border/50">
          <span className="text-[11px]">
            Select search radius (straight-line distance from selected point):
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {RADIUS_OPTIONS.map((rad) => (
              <button
                key={rad}
                type="button"
                onClick={() => handleRadiusChange(rad)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors ${
                  radiusKm === rad
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'bg-surface-secondary hover:bg-surface-secondary/80 text-muted'
                }`}
              >
                {rad} km
              </button>
            ))}
          </div>
        </div>
      </div>

      {nearbyError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="space-y-0.5">
              <p className="font-medium">Unable to load nearby restaurants</p>
              <p className="opacity-90">{nearbyError}</p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={retryNearby} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-2xl border border-border/60 bg-surface p-4 space-y-4">
              <LoadingSkeleton className="w-full h-44 rounded-xl" />
              <div className="space-y-2">
                <LoadingSkeleton className="h-5 w-3/4 rounded" />
                <LoadingSkeleton className="h-3 w-1/2 rounded" />
              </div>
              <LoadingSkeleton className="h-8 w-full rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && hasSearched && groupedResults.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              Found <strong className="text-foreground font-medium">{items.length}</strong>{' '}
              branch{items.length === 1 ? '' : 'es'} across{' '}
              <strong className="text-foreground font-medium">{groupedResults.length}</strong>{' '}
              restaurant{groupedResults.length === 1 ? '' : 's'} near{' '}
              <strong className="text-primary font-medium">{searchLocationLabel}</strong> within{' '}
              {radiusKm} km (straight-line distance)
            </span>
          </div>

          {viewMode === 'map' ? (
            <NearbyRestaurantMap
              center={mapCenter}
              radiusKm={radiusKm}
              branches={items}
              onSelectBranch={(b) =>
                navigate(
                  `/customer/explore?restaurant_id=${encodeURIComponent(
                    b.restaurant_id
                  )}&branch_id=${encodeURIComponent(b.branch_id)}`
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {groupedResults.map((item, idx) => {
                const displayImage =
                  item.image || DEFAULT_FALLBACK_IMAGES[idx % DEFAULT_FALLBACK_IMAGES.length];
                return (
                  <Card
                    key={item.restaurant_id}
                    elevation="glass"
                    className="flex flex-col justify-between overflow-hidden p-0 rounded-2xl border border-border group hover:border-primary/40 transition-all duration-300"
                  >
                    <div>
                      <div className="relative h-44 w-full overflow-hidden bg-surface-secondary">
                        <img
                          src={displayImage}
                          alt={item.restaurant_name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          onError={(e) => {
                            const fallback = DEFAULT_FALLBACK_IMAGES[0];
                            if ((e.target as HTMLImageElement).src !== fallback) {
                              (e.target as HTMLImageElement).src = fallback;
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-white font-mono text-[11px] font-medium flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-primary" />
                          <span>{item.nearest_distance_km} km away</span>
                        </div>

                        <div className="absolute bottom-3 left-4 right-4">
                          <h3 className="font-serif text-xl font-medium text-white truncate">
                            {item.restaurant_name}
                          </h3>
                          <p className="text-[11px] text-white/80 font-light truncate">
                            {item.cuisine || 'Fine Dining & Regional Cuisine'}
                          </p>
                        </div>
                      </div>

                      <div className="p-5 space-y-3">
                        <div className="flex items-start gap-2 text-xs text-muted">
                          <MapPin className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                          <span className="line-clamp-2 leading-relaxed">
                            {item.nearest_branch_address}
                          </span>
                        </div>

                        {item.restaurant_description && (
                          <p className="text-xs text-muted line-clamp-2 font-light leading-relaxed">
                            {item.restaurant_description}
                          </p>
                        )}

                        <div className="pt-1">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1">
                            <Store className="w-3 h-3 text-primary" />
                            <span>Nearby Branches ({item.branches.length})</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {item.branches.map((b) => (
                              <span
                                key={b.branch_id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-secondary border border-border text-[11px] text-foreground font-light"
                              >
                                <span>{b.branch_name || 'Branch'}</span>
                                <span className="font-mono text-muted text-[10px]">
                                  ({b.distance_km} km)
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 pt-0">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          navigate(
                            `/customer/explore?restaurant_id=${encodeURIComponent(
                              item.restaurant_id
                            )}&branch_id=${encodeURIComponent(item.nearest_branch_id)}`
                          )
                        }
                        className="w-full gap-2 shadow-gold-glow"
                      >
                        <span>View Restaurant & Menus</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!isLoading && hasSearched && groupedResults.length === 0 && !nearbyError && (
        <div className="p-10 rounded-2xl bg-surface border border-border text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-surface-secondary flex items-center justify-center mx-auto text-muted">
            <UtensilsCrossed className="w-6 h-6 opacity-50" />
          </div>
          <h4 className="font-serif text-lg font-medium text-foreground">
            No Restaurants Found Within {radiusKm} km
          </h4>
          <p className="text-xs text-muted max-w-md mx-auto font-light leading-relaxed">
            No active branches were found within {radiusKm} km of "{searchLocationLabel}". Expand the radius or search another neighborhood.
          </p>
          {radiusKm < 20 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {radiusKm < 5 && (
                <Button variant="outline" size="sm" onClick={() => handleRadiusChange(5)} className="text-xs">
                  Expand to 5 km
                </Button>
              )}
              {radiusKm < 10 && (
                <Button variant="outline" size="sm" onClick={() => handleRadiusChange(10)} className="text-xs">
                  Expand to 10 km
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => handleRadiusChange(20)} className="text-xs">
                Expand to 20 km
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
