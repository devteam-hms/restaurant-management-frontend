import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Search,
  Crosshair,
  RotateCcw,
  Loader2,
  Check,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { geocodingService, GeocodingSearchResult } from '@/services/geocoding.service';

export interface LocationSelectedData {
  latitude: number;
  longitude: number;
  address?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
  displayName?: string;
}

interface LocationPickerMapProps {
  latitude?: number | null;
  longitude?: number | null;
  onLocationSelect: (data: LocationSelectedData) => void;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  height?: string;
}

// Custom luxury gold marker DivIcon matching RMS brand aesthetics
const createCustomMarkerIcon = () => {
  return L.divIcon({
    className: 'rms-map-marker-container',
    html: `
      <div style="position: relative; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center;">
        <div style="position: absolute; inset: -4px; border-radius: 50%; background: radial-gradient(circle, rgba(212,168,83,0.4) 0%, rgba(212,168,83,0) 70%);"></div>
        <div style="width: 26px; height: 26px; background: linear-gradient(135deg, #f5d78e 0%, #d4a853 50%, #9e7529 100%); border: 2.5px solid #ffffff; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); box-shadow: 0 4px 14px rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center;">
          <div style="width: 8px; height: 8px; background: #120e0a; border-radius: 50%; transform: rotate(45deg);"></div>
        </div>
      </div>
    `,
    iconSize: [38, 38],
    iconAnchor: [19, 36],
    popupAnchor: [0, -36],
  });
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude,
  longitude,
  onLocationSelect,
  defaultCenter = [22.5726, 88.3639], // Default Kolkata center
  defaultZoom = 13,
  height = '320px',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Search autocomplete state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodingSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const initialLat = typeof latitude === 'number' && !isNaN(latitude) ? latitude : null;
  const initialLon = typeof longitude === 'number' && !isNaN(longitude) ? longitude : null;

  const currentLat = initialLat ?? defaultCenter[0];
  const currentLon = initialLon ?? defaultCenter[1];

  // Reverse geocode and notify parent
  const handlePositionChanged = useCallback(
    async (lat: number, lon: number, displayNameHint?: string) => {
      // Validate boundaries
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        setStatusMessage('Coordinates are outside valid boundaries.');
        return;
      }

      setIsReverseGeocoding(true);
      setStatusMessage('Resolving address details...');

      try {
        const rev = await geocodingService.reverse(lat, lon);
        if (rev && rev.address) {
          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            address: rev.address.street_address || undefined,
            locality: rev.address.locality || undefined,
            city: rev.address.city || undefined,
            state: rev.address.state || undefined,
            pincode: rev.address.pincode || undefined,
            displayName: rev.display_name || displayNameHint,
          });
          setStatusMessage(`Location pinned: ${rev.address.locality || rev.address.city || 'Coordinates updated'}`);
        } else {
          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            displayName: displayNameHint,
          });
          setStatusMessage('Coordinates updated.');
        }
      } catch {
        onLocationSelect({
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lon.toFixed(6)),
        });
        setStatusMessage('Coordinates updated.');
      } finally {
        setIsReverseGeocoding(false);
      }
    },
    [onLocationSelect]
  );

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return; // Already initialized

    const initialPos: [number, number] = [currentLat, currentLon];
    const map = L.map(mapContainerRef.current, {
      center: initialPos,
      zoom: initialLat !== null && initialLon !== null ? 15 : defaultZoom,
      zoomControl: false,
    });

    // Custom OpenStreetMap CartoDB Positron / OSM standard tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    // Zoom control at bottom right
    L.control
      .zoom({
        position: 'bottomright',
      })
      .addTo(map);

    // Create custom draggable marker
    const marker = L.marker(initialPos, {
      icon: createCustomMarkerIcon(),
      draggable: true,
      autoPan: true,
    }).addTo(map);

    // Handle marker drag end
    marker.on('dragend', () => {
      const position = marker.getLatLng();
      handlePositionChanged(position.lat, position.lng);
    });

    // Handle map click to reposition marker
    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      map.panTo(e.latlng, { animate: true, duration: 0.5 });
      handlePositionChanged(e.latlng.lat, e.latlng.lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    // Invalidate size after modal render animation completes
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []); // Run once on mount

  // Sync external coordinate changes into map
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return;
    if (isNaN(latitude) || isNaN(longitude)) return;

    const currentMarkerPos = markerRef.current.getLatLng();
    const diffLat = Math.abs(currentMarkerPos.lat - latitude);
    const diffLon = Math.abs(currentMarkerPos.lng - longitude);

    if (diffLat > 0.0001 || diffLon > 0.0001) {
      const newPos: [number, number] = [latitude, longitude];
      markerRef.current.setLatLng(newPos);
      mapInstanceRef.current.panTo(newPos, { animate: true });
    }
  }, [latitude, longitude]);

  // Debounced search query
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const handler = setTimeout(async () => {
      try {
        const results = await geocodingService.search(searchQuery.trim(), 5);
        setSuggestions(results);
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Select suggestion from dropdown
  const handleSelectSuggestion = (item: GeocodingSearchResult) => {
    setSearchQuery(item.display_name);
    setShowSuggestions(false);

    if (mapInstanceRef.current && markerRef.current) {
      const newPos: [number, number] = [item.latitude, item.longitude];
      markerRef.current.setLatLng(newPos);
      mapInstanceRef.current.flyTo(newPos, 16, { animate: true, duration: 1.2 });
    }

    onLocationSelect({
      latitude: Number(item.latitude.toFixed(6)),
      longitude: Number(item.longitude.toFixed(6)),
      address: item.street_address || undefined,
      locality: item.locality || undefined,
      city: item.city || undefined,
      state: item.state || undefined,
      pincode: item.pincode || undefined,
      displayName: item.display_name,
    });

    setStatusMessage(`Moved to: ${item.locality || item.city || item.display_name.split(',')[0]}`);
  };

  // HTML5 "Use My Location"
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    setStatusMessage('Acquiring high-accuracy GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setGpsLoading(false);

        if (mapInstanceRef.current && markerRef.current) {
          const newPos: [number, number] = [lat, lon];
          markerRef.current.setLatLng(newPos);
          mapInstanceRef.current.flyTo(newPos, 16, { animate: true, duration: 1.0 });
        }

        handlePositionChanged(lat, lon);
      },
      (err) => {
        setGpsLoading(false);
        setStatusMessage(`Could not detect location: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  // Recenter to current coordinates or initial
  const handleRecenter = () => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    const targetPos: [number, number] = [currentLat, currentLon];
    markerRef.current.setLatLng(targetPos);
    mapInstanceRef.current.flyTo(targetPos, 15, { animate: true, duration: 0.8 });
  };

  return (
    <div className="space-y-3">
      {/* Search Input with Autocomplete */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#d4a853]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => {
              if (suggestions.length > 0) setShowSuggestions(true);
            }}
            placeholder="Search address, landmark, or area (e.g. Mukundapur, Kolkata)..."
            className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-[#120f0c] border border-[#382f24] rounded-xl text-[#f5f0e8] placeholder-[#8a7f72] focus:outline-none focus:border-[#d4a853] focus:ring-1 focus:ring-[#d4a853] transition-all shadow-inner"
          />
          {isSearching && (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#d4a853] animate-spin" />
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute z-[1000] mt-1.5 w-full bg-[#1c1712] border border-[#4a3f31] rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto divide-y divide-[#2e261d]">
            {suggestions.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                className="w-full px-4 py-2.5 text-left flex items-start gap-3 hover:bg-[#2e261d] transition-colors group"
              >
                <MapPin className="w-4 h-4 text-[#d4a853] mt-0.5 shrink-0 group-hover:scale-110 transition-transform" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-medium text-[#f5f0e8] truncate">
                    {item.locality || item.city || item.display_name.split(',')[0]}
                  </p>
                  <p className="text-[11px] text-[#9c8e7c] truncate">{item.display_name}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map View Container */}
      <div className="relative rounded-2xl overflow-hidden border border-[#382f24] shadow-lg group">
        <div ref={mapContainerRef} style={{ height, width: '100%' }} className="z-0" />

        {/* Map Toolbar Controls (Top Right) */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={gpsLoading}
            title="Use My Current Location"
            className="p-2.5 bg-[#17130f]/90 hover:bg-[#251e18] text-[#d4a853] border border-[#4a3f31] rounded-xl backdrop-blur-md shadow-md transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
          >
            {gpsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#d4a853]" />
            ) : (
              <Crosshair className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleRecenter}
            title="Recenter Map"
            className="p-2.5 bg-[#17130f]/90 hover:bg-[#251e18] text-[#f5f0e8] border border-[#4a3f31] rounded-xl backdrop-blur-md shadow-md transition-all hover:scale-105 active:scale-95"
          >
            <RotateCcw className="w-4 h-4 text-[#d4a853]" />
          </button>
        </div>

        {/* Live Status Overlay (Bottom Left) */}
        <div className="absolute bottom-3 left-3 z-[400] max-w-[75%] bg-[#120e0a]/90 backdrop-blur-md border border-[#382f24] rounded-xl px-3 py-1.5 shadow-md flex items-center gap-2">
          {isReverseGeocoding ? (
            <Loader2 className="w-3.5 h-3.5 text-[#d4a853] animate-spin shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-[#d4a853] shrink-0" />
          )}
          <span className="text-[11px] font-medium text-[#f5f0e8] truncate">
            {statusMessage ||
              (initialLat !== null && initialLon !== null
                ? `Pin: ${initialLat.toFixed(5)}°, ${initialLon.toFixed(5)}°`
                : 'Click map or drag pin to choose exact location')}
          </span>
        </div>

        {/* Draggable hint overlay at top center */}
        <div className="absolute top-3 left-3 z-[400] pointer-events-none bg-[#120e0a]/80 backdrop-blur-sm border border-[#2b241c] rounded-lg px-2.5 py-1 text-[10px] text-[#c9bcab]">
          💡 Click or drag marker to pinpoint branch
        </div>
      </div>

      {/* Coordinate & Status Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#9c8e7c]">
        <div className="flex items-center gap-2 font-mono">
          <span className="inline-flex items-center gap-1 bg-[#1a1510] border border-[#382f24] px-2 py-0.5 rounded-md text-[#d4a853]">
            Lat: {initialLat !== null ? initialLat.toFixed(5) : '—'}
          </span>
          <span className="inline-flex items-center gap-1 bg-[#1a1510] border border-[#382f24] px-2 py-0.5 rounded-md text-[#d4a853]">
            Lon: {initialLon !== null ? initialLon.toFixed(5) : '—'}
          </span>
        </div>
        <p className="text-[11px] text-[#786b5c]">Coordinates are verified for MongoDB 2dsphere proximity search</p>
      </div>
    </div>
  );
};
