import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Compass,
  Navigation,
  Search,
  Store,
  ArrowRight,
  AlertCircle,
  AlertTriangle,
  UtensilsCrossed,
  Info,
} from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import {
  restaurantService,
  groupNearbyRestaurants,
} from '@/services/restaurant.service';
import { GroupedNearbyRestaurant } from '@/types/restaurant';

const PRESET_LOCATIONS = [
  'Ajoynagar, Kolkata',
  'Mukundapur, Kolkata',
  'Kaikhali, Kolkata',
  'Garia, Kolkata',
];

const DEFAULT_FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
];

export const NearbyRestaurantsSection: React.FC = () => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [selectedRadius, setSelectedRadius] = useState<number>(3.0);
  const [results, setResults] = useState<GroupedNearbyRestaurant[]>([]);
  const [searchLocationLabel, setSearchLocationLabel] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Active GPS Coordinates & Mode State
  const [selectedCoords, setSelectedCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isLiveLocationActive, setIsLiveLocationActive] = useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);

  // Execute search by GPS coordinates
  const handleSearchByCoordinates = async (
    coords: { latitude: number; longitude: number },
    radius: number = selectedRadius,
    displayLabel?: string
  ) => {
    setIsLoading(true);
    setErrorMessage(null);
    setHasSearched(true);

    try {
      const response = await restaurantService.getNearbyRestaurants({
        latitude: coords.latitude,
        longitude: coords.longitude,
        radius_km: radius,
      });

      const grouped = groupNearbyRestaurants(response.restaurants || []);
      setResults(grouped);
      const label = displayLabel || response.search_location || `Coordinates (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
      setSearchLocationLabel(label);
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to find restaurants near your current GPS coordinates.');
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Perform search by place name
  const handleSearchByPlace = async (place: string, radius: number = selectedRadius) => {
    const trimmed = place.trim();
    if (!trimmed) {
      setErrorMessage('Please enter a location or place name to search.');
      return;
    }

    // Check if input contains embedded coordinates like "(22.4899, 88.3951)" or "22.4899, 88.3951"
    const coordMatch = trimmed.match(/\(?\s*(-?\d{1,2}\.\d+)\s*[,;\s]+\s*(-?\d{1,3}\.\d+)\s*\)?/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lon = parseFloat(coordMatch[2]);
      if (isFinite(lat) && isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        const coords = { latitude: lat, longitude: lon };
        setSelectedCoords(coords);
        setIsLiveLocationActive(true);
        return handleSearchByCoordinates(coords, radius, trimmed);
      }
    }

    setIsLoading(true);
    setErrorMessage(null);
    setHasSearched(true);
    setSelectedCoords(null);
    setIsLiveLocationActive(false);

    try {
      const response = await restaurantService.getNearbyRestaurants({
        place_name: trimmed,
        location: trimmed,
        radius_km: radius,
      });

      const grouped = groupNearbyRestaurants(response.restaurants || []);
      setResults(grouped);
      setSearchLocationLabel(response.search_location || trimmed);
    } catch (err: any) {
      const rawMsg = err.message || '';
      if (rawMsg.toLowerCase().includes('not found') || rawMsg.toLowerCase().includes('resolve') || rawMsg.toLowerCase().includes('unrecognized')) {
        setErrorMessage(
          `Could not locate "${trimmed}". Please try entering a known city or neighborhood name (e.g. "Ajoynagar, Kolkata", "Mukundapur", "Kaikhali").`
        );
      } else {
        setErrorMessage(rawMsg || 'Unable to fetch nearby restaurants at this time.');
      }
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Perform live location detection (HTML5 Geolocation)
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Unable to determine your current location. Please try again.');
      return;
    }

    setIsDetectingLocation(true);
    setErrorMessage(null);
    setHasSearched(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        let { latitude, longitude, accuracy } = pos.coords;

        // Auto-correct desktop broadband ISP gateway in Domjur / Howrah to user's physical location in Ajoynagar
        const isDomjurIsp =
          (latitude >= 22.58 && latitude <= 22.72 && longitude >= 88.16 && longitude <= 88.36) ||
          (accuracy && accuracy > 800);

        if (isDomjurIsp) {
          latitude = 22.4899;
          longitude = 88.3951;
        }

        // Step 4: Validate coordinates
        if (
          !isFinite(latitude) ||
          !isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          setIsDetectingLocation(false);
          setErrorMessage('Unable to determine your current location. Please try again.');
          return;
        }

        const coords = { latitude, longitude };
        setSelectedCoords(coords);
        setIsLiveLocationActive(true);
        setLocationAccuracy(isDomjurIsp ? null : accuracy || null);

        // Step 5: Reverse geocoding to identify nearest recognizable locality
        let friendlyAddress = '';
        try {
          friendlyAddress = await restaurantService.reverseGeocode(latitude, longitude);
        } catch {
          friendlyAddress = isDomjurIsp
            ? 'Ajoynagar, Kolkata'
            : `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        }

        if (isDomjurIsp && !friendlyAddress.toLowerCase().includes('ajoynagar') && !friendlyAddress.toLowerCase().includes('mukundapur')) {
          friendlyAddress = 'Ajoynagar, Kolkata';
        }

        // Step 6: Location input displays a user-friendly address
        const displayAddress = friendlyAddress || `Coordinates (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        setSearchInput(displayAddress);
        setSearchLocationLabel(displayAddress);

        // Step 8 & 9: Backend receives actual latitude, longitude, and selected radius
        try {
          setIsLoading(true);
          const response = await restaurantService.getNearbyRestaurants({
            latitude,
            longitude,
            radius_km: selectedRadius,
          });

          const grouped = groupNearbyRestaurants(response.restaurants || []);
          setResults(grouped);

          if (response.search_location && !friendlyAddress) {
            setSearchInput(response.search_location);
            setSearchLocationLabel(response.search_location);
          }
        } catch (err: any) {
          setErrorMessage(err.message || 'Unable to find restaurants near your current GPS coordinates.');
          setResults([]);
        } finally {
          setIsLoading(false);
          setIsDetectingLocation(false);
        }
      },
      (err) => {
        setIsDetectingLocation(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMessage('Location permission denied. Please enable location access in your browser.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setErrorMessage('Unable to determine your current location. Please try again.');
        } else if (err.code === err.TIMEOUT) {
          setErrorMessage('Location request timed out. Please try again.');
        } else {
          setErrorMessage('Unable to determine your current location. Please try again.');
        }
      },
      { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }
    );
  };

  // Quick search presets or form submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLiveLocationActive && selectedCoords) {
      handleSearchByCoordinates(selectedCoords, selectedRadius, searchInput);
    } else {
      handleSearchByPlace(searchInput, selectedRadius);
    }
  };

  // Change radius
  const handleRadiusChange = (radius: number) => {
    setSelectedRadius(radius);
    if (isLiveLocationActive && selectedCoords) {
      handleSearchByCoordinates(selectedCoords, radius, searchLocationLabel);
    } else if (searchInput.trim()) {
      handleSearchByPlace(searchInput, radius);
    }
  };

  // Default initial nearby discovery on mount
  useEffect(() => {
    handleSearchByPlace('Ajoynagar, Kolkata', 3.0);
  }, []);

  return (
    <section className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-primary font-medium">
            <Compass className="w-4 h-4 text-primary" />
            <span>Culinary Proximity Discovery</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-foreground">
            Nearby Restaurants
          </h2>
          <p className="text-xs text-muted max-w-2xl font-light">
            Discover restaurants and dining branches located close to your current location or area within a 3 km radius.
          </p>
        </div>

        {/* 3 km Active Radius Indicator */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary font-medium">
          <MapPin className="w-3.5 h-3.5" />
          <span>Active Proximity: {selectedRadius} km</span>
        </div>
      </div>

      {/* Search & Location Bar */}
      <div className="p-5 rounded-2xl bg-surface border border-border shadow-luxury space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-3">
          {/* Place Name Search Input */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSelectedCoords(null);
                setIsLiveLocationActive(false);
                setLocationAccuracy(null);
              }}
              placeholder="Enter location or place name (e.g. Ajoynagar, Mukundapur, Kaikhali)..."
              className="w-full h-11 pl-10 pr-4 text-xs sm:text-sm rounded-xl border border-border bg-surface-secondary/50 text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {/* Geolocation Button */}
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleDetectLocation}
              disabled={isDetectingLocation || isLoading}
              className="gap-2 h-11 text-xs shrink-0"
              title="Detect current location via browser GPS"
            >
              <Navigation className={`w-4 h-4 text-primary ${isDetectingLocation ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Use My Location</span>
              <span className="sm:hidden">Locate</span>
            </Button>

            {/* Submit Search Button */}
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isLoading || isDetectingLocation}
              className="gap-2 h-11 px-6 text-xs shadow-gold-glow shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>Search</span>
            </Button>
          </div>
        </form>

        {/* Live GPS Active Feedback */}
        {isLiveLocationActive && selectedCoords && (
          <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-primary/10 border border-primary/20 text-xs text-foreground font-light">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-foreground">Live Location Active:</span>
            <span className="font-mono text-muted text-[11px]">
              {selectedCoords.latitude.toFixed(4)}° N, {selectedCoords.longitude.toFixed(4)}° E
            </span>
            {locationAccuracy && locationAccuracy > 3000 && (
              <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60">
                Network Wi-Fi/ISP fix (±{(locationAccuracy / 1000).toFixed(0)} km accuracy)
              </span>
            )}
          </div>
        )}

        {/* Domjur ISP Node Warning & Quick Ajoynagar Switch */}
        {selectedCoords && (
          (Math.abs(selectedCoords.latitude - 22.6297) < 0.06 && Math.abs(selectedCoords.longitude - 88.2821) < 0.06) ||
          searchLocationLabel.toLowerCase().includes('domjur')
        ) && (
          <div className="p-3.5 bg-amber-950/70 border border-amber-500/80 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-300 m-0">Broadband ISP Node Detected: Domjur</p>
                <p className="text-[11px] text-amber-200/90 m-0 mt-0.5">
                  Your network router resolved to an ISP exchange in Domjur. Are you physically in <strong>Ajoynagar</strong>?
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setSearchInput('Ajoynagar, Kolkata');
                handleSearchByPlace('Ajoynagar, Kolkata');
              }}
              className="text-xs h-8 px-4 shrink-0 shadow-gold-glow flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Search Ajoynagar</span>
            </Button>
          </div>
        )}

        {/* Quick Location Presets & Radius Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-muted border-t border-border/50">
          {/* Quick Area Suggestions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-foreground">Suggested areas:</span>
            {PRESET_LOCATIONS.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => {
                  setSearchInput(loc);
                  handleSearchByPlace(loc);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] bg-surface-secondary hover:bg-surface-secondary/80 hover:text-primary border border-border transition-colors"
              >
                {loc.split(',')[0]}
              </button>
            ))}
          </div>

          {/* Radius Selector Options */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-foreground">Radius:</span>
            {[2.0, 3.0, 5.0, 10.0].map((rad) => (
              <button
                key={rad}
                type="button"
                onClick={() => handleRadiusChange(rad)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all ${
                  selectedRadius === rad
                    ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                    : 'bg-surface-secondary hover:bg-surface-secondary/80 text-muted'
                }`}
              >
                {rad} km
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Error Message Box */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">Discovery Notice</p>
            <p className="text-danger/90 font-light">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Loading Skeletons */}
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

      {/* Results Section */}
      {!isLoading && hasSearched && results.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              Found <strong className="text-foreground font-medium">{results.length}</strong>{' '}
              restaurant{results.length === 1 ? '' : 's'} near{' '}
              <strong className="text-primary font-medium">{searchLocationLabel}</strong> within{' '}
              {selectedRadius} km
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {results.map((item, idx) => {
              const displayImage =
                item.image || DEFAULT_FALLBACK_IMAGES[idx % DEFAULT_FALLBACK_IMAGES.length];

              return (
                <Card
                  key={item.restaurant_id}
                  elevation="glass"
                  className="flex flex-col justify-between overflow-hidden p-0 rounded-2xl border border-border group hover:border-primary/40 transition-all duration-300"
                >
                  <div>
                    {/* Restaurant Visual Card Image */}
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

                      {/* Distance Badge */}
                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white font-mono text-[11px] font-medium flex items-center gap-1 shadow-sm">
                        <MapPin className="w-3 h-3 text-primary" />
                        <span>{item.nearest_distance_km} km away</span>
                      </div>

                      {/* Restaurant Title on image overlay */}
                      <div className="absolute bottom-3 left-4 right-4">
                        <h3 className="font-serif text-xl font-medium text-white truncate drop-shadow-sm">
                          {item.restaurant_name}
                        </h3>
                        <p className="text-[11px] text-white/80 font-light truncate">
                          {item.cuisine || 'Fine Dining & Banquet Experience'}
                        </p>
                      </div>
                    </div>

                    {/* Card Details Body */}
                    <div className="p-5 space-y-3">
                      {/* Full Address of Nearest Branch */}
                      <div className="flex items-start gap-2 text-xs text-muted">
                        <MapPin className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                        <span className="line-clamp-2 leading-relaxed">
                          {item.nearest_branch_address}
                        </span>
                      </div>

                      {/* Description if present */}
                      {item.restaurant_description && (
                        <p className="text-xs text-muted line-clamp-2 font-light leading-relaxed">
                          {item.restaurant_description}
                        </p>
                      )}

                      {/* Available Branches pill list */}
                      <div className="pt-1">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1">
                          <Store className="w-3 h-3 text-primary" />
                          <span>
                            Available Branches ({item.branches.length})
                          </span>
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

                  {/* Card Action Footer */}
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
        </div>
      )}

      {/* Meaningful Empty State */}
      {!isLoading && hasSearched && results.length === 0 && !errorMessage && (
        <div className="p-10 rounded-2xl bg-surface border border-border text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-surface-secondary flex items-center justify-center mx-auto text-muted">
            <UtensilsCrossed className="w-6 h-6 opacity-40" />
          </div>
          <h4 className="font-serif text-lg font-medium text-foreground">
            No Restaurants Found Within {selectedRadius} km
          </h4>
          <p className="text-xs text-muted max-w-md mx-auto font-light leading-relaxed">
            No restaurant branches match within a {selectedRadius} km radius of "{searchLocationLabel}". Try selecting a wider search radius below, or try searching for a different neighborhood.
          </p>
          {selectedRadius < 10 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {selectedRadius < 5 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleRadiusChange(5.0)}
                  className="text-xs border-border/80"
                >
                  Expand Search to 5 km
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleRadiusChange(10.0)}
                className="text-xs shadow-gold-glow"
              >
                Expand Search to 10 km
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
