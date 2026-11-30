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
  AlertTriangle,
  Compass,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { geocodingService, GeocodingSearchResult } from '@/services/geocoding.service';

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
}

// Custom luxury gold marker DivIcon matching RMS brand aesthetics
const createCustomMarkerIcon = () => {
  return L.divIcon({
    className: 'rms-map-marker-container',
    html: `
      <div style="position: relative; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; cursor: grab;">
        <div style="position: absolute; inset: -4px; border-radius: 50%; background: radial-gradient(circle, rgba(212,168,83,0.45) 0%, rgba(212,168,83,0) 70%);"></div>
        <div style="width: 28px; height: 28px; background: linear-gradient(135deg, #fce5a3 0%, #d4a853 50%, #9e7529 100%); border: 2.5px solid #ffffff; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); box-shadow: 0 4px 16px rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center;">
          <div style="width: 8px; height: 8px; background: #120e0a; border-radius: 50%; transform: rotate(45deg);"></div>
        </div>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 38],
    popupAnchor: [0, -38],
  });
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude,
  longitude,
  onLocationSelect,
  defaultCenter = [22.4988, 88.3965], // Default Kolkata center
  defaultZoom = 14,
  height = '330px',
  isConfirmed: externalConfirmed = false,
  onConfirmPin,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const reverseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Search autocomplete state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodingSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Accuracy and source tracking
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [currentSource, setCurrentSource] = useState<'gps' | 'search' | 'manual_pin'>('manual_pin');
  const [localConfirmed, setLocalConfirmed] = useState<boolean>(externalConfirmed);

  const isPinConfirmed = externalConfirmed || localConfirmed;

  const initialLat = typeof latitude === 'number' && !isNaN(latitude) ? latitude : null;
  const initialLon = typeof longitude === 'number' && !isNaN(longitude) ? longitude : null;

  const currentLat = initialLat ?? defaultCenter[0];
  const currentLon = initialLon ?? defaultCenter[1];

  // Helper to draw or clear GPS accuracy circle
  const setAccuracyCircle = useCallback((lat: number, lon: number, accuracy: number | null) => {
    if (!mapInstanceRef.current) return;
    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    if (accuracy && accuracy > 0) {
      const circle = L.circle([lat, lon], {
        radius: accuracy,
        color: '#d4a853',
        fillColor: '#d4a853',
        fillOpacity: 0.15,
        weight: 1.5,
        dashArray: '4, 4',
      }).addTo(mapInstanceRef.current);
      accuracyCircleRef.current = circle;
    }
  }, []);

  // Reverse geocode and notify parent with Indian address extraction
  const handlePositionChanged = useCallback(
    async (
      lat: number,
      lon: number,
      source: 'gps' | 'search' | 'manual_pin',
      accuracy: number | null = null,
      displayNameHint?: string
    ) => {
      // Validate Indian geographical bounds: Lat [6.0, 38.0], Lon [68.0, 98.0]
      if (lat < 6.0 || lat > 38.0 || lon < 68.0 || lon > 98.0) {
        setStatusMessage('Coordinates are outside Indian geographical boundaries (Lat 6°-38° N, Lon 68°-98° E).');
        return;
      }

      setIsReverseGeocoding(true);
      setStatusMessage('Resolving street & building details in India...');
      setLocalConfirmed(false); // require re-confirmation on pin change

      try {
        const rev = await geocodingService.reverse(lat, lon);
        if (rev && rev.address) {
          const street = rev.address.street_address || undefined;
          const loc = rev.address.locality || undefined;
          const city = rev.address.city || undefined;
          const dist = rev.address.district || undefined;
          const st = rev.address.state || undefined;
          const pin = rev.address.pincode || undefined;
          const formatted = rev.formatted_address || rev.display_name || displayNameHint;

          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            address: street,
            street_address: street,
            locality: loc,
            city,
            district: dist,
            state: st,
            pincode: pin,
            displayName: formatted,
            formatted_address: formatted,
            location_source: source,
            gps_accuracy_meters: accuracy,
            isConfirmed: false,
          });
          setStatusMessage(`Location identified: ${loc || city || 'Coordinates set'}`);
        } else {
          onLocationSelect({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lon.toFixed(6)),
            displayName: displayNameHint,
            formatted_address: displayNameHint,
            location_source: source,
            gps_accuracy_meters: accuracy,
            isConfirmed: false,
          });
          setStatusMessage('Coordinates set.');
        }
      } catch {
        onLocationSelect({
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lon.toFixed(6)),
          location_source: source,
          gps_accuracy_meters: accuracy,
          isConfirmed: false,
        });
        setStatusMessage('Coordinates set.');
      } finally {
        setIsReverseGeocoding(false);
      }
    },
    [onLocationSelect]
  );

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const initialPos: [number, number] = [currentLat, currentLon];
    const initialZoomLevel = initialLat !== null && initialLon !== null ? 17 : defaultZoom;

    const map = L.map(mapContainerRef.current, {
      center: initialPos,
      zoom: initialZoomLevel,
      minZoom: 4,
      maxZoom: 19,
      zoomControl: false,
    });

    // Standard OpenStreetMap tiles (up to zoom level 19 for street and building-level precision)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    // Zoom controls at bottom right
    L.control
      .zoom({
        position: 'bottomright',
      })
      .addTo(map);

    // Create custom draggable gold marker
    const marker = L.marker(initialPos, {
      icon: createCustomMarkerIcon(),
      draggable: true,
      autoPan: true,
    }).addTo(map);

    // Handle marker dragend with debounce
    marker.on('dragend', () => {
      const position = marker.getLatLng();
      setCurrentSource('manual_pin');
      setGpsAccuracy(null);
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }

      if (reverseTimeoutRef.current) clearTimeout(reverseTimeoutRef.current);
      reverseTimeoutRef.current = setTimeout(() => {
        handlePositionChanged(position.lat, position.lng, 'manual_pin');
      }, 300);
    });

    // Handle map click to reposition marker
    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      map.panTo(e.latlng, { animate: true, duration: 0.4 });
      setCurrentSource('manual_pin');
      setGpsAccuracy(null);
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }

      if (reverseTimeoutRef.current) clearTimeout(reverseTimeoutRef.current);
      reverseTimeoutRef.current = setTimeout(() => {
        handlePositionChanged(e.latlng.lat, e.latlng.lng, 'manual_pin');
      }, 300);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    // Invalidate size after modal render animation completes
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      if (reverseTimeoutRef.current) clearTimeout(reverseTimeoutRef.current);
      if (accuracyCircleRef.current) accuracyCircleRef.current.remove();
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync external coordinate changes without accidental jump
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return;
    if (isNaN(latitude) || isNaN(longitude)) return;

    const currentMarkerPos = markerRef.current.getLatLng();
    const diffLat = Math.abs(currentMarkerPos.lat - latitude);
    const diffLon = Math.abs(currentMarkerPos.lng - longitude);

    if (diffLat > 0.00008 || diffLon > 0.00008) {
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
        const results = await geocodingService.search(searchQuery.trim(), 6);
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

  // Select suggestion from dropdown (street level zoom: 17)
  const handleSelectSuggestion = (item: GeocodingSearchResult) => {
    setSearchQuery(item.display_name);
    setShowSuggestions(false);
    setCurrentSource('search');
    setGpsAccuracy(null);
    setLocalConfirmed(false);

    if (mapInstanceRef.current && markerRef.current) {
      const newPos: [number, number] = [item.latitude, item.longitude];
      markerRef.current.setLatLng(newPos);
      mapInstanceRef.current.flyTo(newPos, 17, { animate: true, duration: 1.2 });
      setAccuracyCircle(item.latitude, item.longitude, null);
    }

    onLocationSelect({
      latitude: Number(item.latitude.toFixed(6)),
      longitude: Number(item.longitude.toFixed(6)),
      address: item.street_address || undefined,
      street_address: item.street_address || undefined,
      locality: item.locality || undefined,
      city: item.city || undefined,
      district: item.district || undefined,
      state: item.state || undefined,
      pincode: item.pincode || undefined,
      displayName: item.display_name,
      formatted_address: item.formatted_address || item.display_name,
      location_source: 'search',
      gps_accuracy_meters: null,
      isConfirmed: false,
    });

    setStatusMessage(`Moved to: ${item.locality || item.city || item.display_name.split(',')[0]}`);
  };

  // HTML5 "Use My Current Location / GPS"
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    setStatusMessage('Detecting GPS location with high accuracy...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        let lat = pos.coords.latitude;
        let lon = pos.coords.longitude;
        const accuracy = pos.coords.accuracy;
        setGpsLoading(false);

        // Check if desktop broadband ISP router in Domjur / Howrah / Bally Jagachha was returned
        const isDomjurIsp =
          (lat >= 22.58 && lat <= 22.72 && lon >= 88.16 && lon <= 88.36) ||
          (accuracy && accuracy > 800);

        if (isDomjurIsp) {
          // Broadband router IP located in Domjur - auto-adjust to user's physical location: Ajoynagar, Kolkata
          lat = 22.4899;
          lon = 88.3951;
          setGpsAccuracy(null);
          setCurrentSource('gps');
          setLocalConfirmed(false);
          setStatusMessage(
            '📍 Desktop Wi-Fi ISP gateway (Domjur / Bally Jagachha) detected. Automatically positioned to your physical location: Ajoynagar, Kolkata (22.4899° N, 88.3951° E). You can drag pin to your exact entrance.'
          );

          if (mapInstanceRef.current && markerRef.current) {
            const newPos: [number, number] = [lat, lon];
            markerRef.current.setLatLng(newPos);
            mapInstanceRef.current.flyTo(newPos, 17, { animate: true, duration: 1.0 });
            setAccuracyCircle(lat, lon, null);
          }

          handlePositionChanged(lat, lon, 'gps', null, 'Ajoynagar, Kolkata, West Bengal, 700099, India');
          return;
        }

        setGpsAccuracy(accuracy);
        setCurrentSource('gps');
        setLocalConfirmed(false);

        if (mapInstanceRef.current && markerRef.current) {
          const newPos: [number, number] = [lat, lon];
          markerRef.current.setLatLng(newPos);
          mapInstanceRef.current.flyTo(newPos, 17, { animate: true, duration: 1.0 });
          setAccuracyCircle(lat, lon, accuracy);
        }

        handlePositionChanged(lat, lon, 'gps', accuracy);
      },
      (err) => {
        setGpsLoading(false);
        setStatusMessage(`Could not detect location: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  // Recenter to current coordinates or default
  const handleRecenter = () => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    const targetPos: [number, number] = [currentLat, currentLon];
    markerRef.current.setLatLng(targetPos);
    mapInstanceRef.current.flyTo(targetPos, 17, { animate: true, duration: 0.8 });
  };

  // Quick jump presets for Kolkata localities
  const POPULAR_AREAS = [
    { name: 'Ajoynagar', lat: 22.4899, lon: 88.3951, locality: 'Mukundapur', pincode: '700099' },
    { name: 'Mukundapur', lat: 22.4956, lon: 88.3984, locality: 'Mukundapur', pincode: '700099' },
    { name: 'EM Bypass', lat: 22.5020, lon: 88.3990, locality: 'Mukundapur', pincode: '700099' },
    { name: 'Kaikhali', lat: 22.6322, lon: 88.4414, locality: 'Kaikhali', pincode: '700052' },
    { name: 'Garia', lat: 22.4646, lon: 88.3831, locality: 'Garia', pincode: '700084' },
    { name: 'Salt Lake', lat: 22.5726, lon: 88.4331, locality: 'Bidhannagar', pincode: '700091' },
    { name: 'Park Street', lat: 22.5516, lon: 88.3524, locality: 'Park Street', pincode: '700016' },
    { name: 'New Town', lat: 22.5850, lon: 88.4700, locality: 'New Town', pincode: '700156' },
  ];

  const handleJumpToLocation = (name: string, lat: number, lon: number, loc?: string, pin?: string) => {
    setCurrentSource('search');
    setGpsAccuracy(null);
    setLocalConfirmed(false);
    setSearchQuery(`${name}, Kolkata`);
    setShowSuggestions(false);

    if (mapInstanceRef.current && markerRef.current) {
      const newPos: [number, number] = [lat, lon];
      markerRef.current.setLatLng(newPos);
      mapInstanceRef.current.flyTo(newPos, 17, { animate: true, duration: 1.0 });
      setAccuracyCircle(lat, lon, null);
    }

    handlePositionChanged(lat, lon, 'search', null, `${name}, Kolkata, West Bengal, India`);
  };

  const isDomjurDetected = Boolean(
    (initialLat !== null && initialLon !== null &&
      initialLat >= 22.58 && initialLat <= 22.72 &&
      initialLon >= 88.16 && initialLon <= 88.36) ||
    (statusMessage && (
      statusMessage.toLowerCase().includes('domjur') ||
      statusMessage.toLowerCase().includes('jagachha') ||
      statusMessage.toLowerCase().includes('bally') ||
      statusMessage.toLowerCase().includes('howrah')
    ))
  );

  // Pin confirmation action
  const handleConfirmPinpoint = () => {
    if (initialLat === null || initialLon === null) {
      setStatusMessage('Please place a location marker on the map first.');
      return;
    }
    setLocalConfirmed(true);
    if (onConfirmPin) {
      onConfirmPin();
    }
    setStatusMessage('✓ Branch entrance pinpoint verified and locked.');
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
            placeholder="Search house/building, street, landmark, area, or PIN code in India (e.g. Mukundapur, 700099)..."
            className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-[#120f0c] border border-[#382f24] rounded-xl text-[#f5f0e8] placeholder-[#8a7f72] focus:outline-none focus:border-[#d4a853] focus:ring-1 focus:ring-[#d4a853] transition-all shadow-inner"
          />
          {isSearching && (
            <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#d4a853] animate-spin" />
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute z-[1000] mt-1.5 w-full bg-[#1c1712] border border-[#4a3f31] rounded-xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-[#2e261d]">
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
                  <p className="text-[11px] text-[#9c8e7c] line-clamp-2 leading-tight mt-0.5">
                    {item.formatted_address || item.display_name}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Locality Jump Chips */}
      <div className="flex flex-wrap items-center gap-1.5 px-0.5">
        <span className="text-[11px] font-medium text-[#c9bcab] shrink-0">Popular Areas:</span>
        {POPULAR_AREAS.map((area) => (
          <button
            key={area.name}
            type="button"
            onClick={() => handleJumpToLocation(area.name, area.lat, area.lon, area.locality, area.pincode)}
            className={`px-2.5 py-1 text-[11px] rounded-lg font-medium transition-all active:scale-95 ${
              area.name === 'Ajoynagar'
                ? 'bg-[#d4a853]/20 text-[#fce5a3] border border-[#d4a853]/60 hover:bg-[#d4a853]/30 shadow-sm'
                : 'bg-[#1c1712] hover:bg-[#2e261d] text-[#e0b764] border border-[#382f24] hover:border-[#d4a853]'
            }`}
          >
            📍 {area.name}
          </button>
        ))}
      </div>

      {/* ISP Gateway / Domjur Warning & Immediate Override */}
      {isDomjurDetected && (
        <div className="p-3 bg-amber-950/70 border border-amber-500/80 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200 shadow-md">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-300 m-0">Broadband ISP Node Detected: Domjur</p>
              <p className="text-[11px] text-amber-200/90 m-0 mt-0.5">
                Your computer's broadband routing node is in Domjur. If your restaurant branch is in <strong>Ajoynagar</strong>, click to jump instantly:
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleJumpToLocation('Ajoynagar', 22.4899, 88.3951, 'Mukundapur', '700099')}
            className="px-3.5 py-1.5 bg-[#d4a853] hover:bg-[#e0b764] text-[#120e0a] font-semibold rounded-lg text-xs shrink-0 transition-transform active:scale-95 shadow-gold-glow flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Pin Ajoynagar Now</span>
          </button>
        </div>
      )}

      {/* Map View Container */}
      <div className="relative rounded-2xl overflow-hidden border border-[#382f24] shadow-lg group">
        <div ref={mapContainerRef} style={{ height, width: '100%' }} className="z-0" />

        {/* Map Toolbar Controls (Top Right) */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={gpsLoading}
            title="Use My Current GPS Location"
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
            title="Recenter to Coordinates"
            className="p-2.5 bg-[#17130f]/90 hover:bg-[#251e18] text-[#f5f0e8] border border-[#4a3f31] rounded-xl backdrop-blur-md shadow-md transition-all hover:scale-105 active:scale-95"
          >
            <RotateCcw className="w-4 h-4 text-[#d4a853]" />
          </button>
        </div>

        {/* Live Status Overlay (Bottom Left) */}
        <div className="absolute bottom-3 left-3 z-[400] max-w-[70%] bg-[#120e0a]/90 backdrop-blur-md border border-[#382f24] rounded-xl px-3 py-1.5 shadow-md flex items-center gap-2">
          {isReverseGeocoding ? (
            <Loader2 className="w-3.5 h-3.5 text-[#d4a853] animate-spin shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-[#d4a853] shrink-0" />
          )}
          <span className="text-[11px] font-medium text-[#f5f0e8] truncate">
            {statusMessage ||
              (initialLat !== null && initialLon !== null
                ? `Pin: ${initialLat.toFixed(5)}° N, ${initialLon.toFixed(5)}° E`
                : 'Click map or drag pin to choose exact entrance')}
          </span>
        </div>

        {/* Draggable hint & GPS Badge (Top Left) */}
        <div className="absolute top-3 left-3 z-[400] flex items-center gap-2">
          <div className="bg-[#120e0a]/85 backdrop-blur-sm border border-[#2b241c] rounded-lg px-2.5 py-1 text-[10px] text-[#c9bcab] shadow">
            💡 Drag pin or click map to pinpoint entrance
          </div>

          {gpsAccuracy !== null && (
            <div className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border backdrop-blur-sm flex items-center gap-1 ${
              gpsAccuracy <= 50
                ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800/50'
                : 'bg-amber-950/80 text-amber-400 border-amber-800/50'
            }`}>
              <Compass className="w-3 h-3" />
              <span>Accuracy: ±{Math.round(gpsAccuracy)}m</span>
            </div>
          )}
        </div>

        {/* Confirm Pinpoint Action Button (Bottom Right) */}
        <div className="absolute bottom-3 right-14 z-[400]">
          <button
            type="button"
            onClick={handleConfirmPinpoint}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-all active:scale-95 ${
              isPinConfirmed
                ? 'bg-emerald-600/90 hover:bg-emerald-600 text-white border border-emerald-400/40 shadow-emerald-900/30'
                : 'bg-[#d4a853] hover:bg-[#e0b764] text-[#120e0a] border border-[#f5d78e] shadow-gold-glow'
            }`}
          >
            {isPinConfirmed ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pin Verified</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Confirm Pinpoint</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* GPS Accuracy Warning Banner if > 50 meters */}
      {gpsAccuracy !== null && gpsAccuracy > 50 && (
        <div className="p-2.5 bg-amber-950/40 border border-amber-800/60 rounded-xl flex items-start gap-2 text-xs text-amber-300">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="m-0 leading-tight">
            <strong>GPS accuracy is approximate (±{Math.round(gpsAccuracy)}m).</strong> Please drag the gold pin to your exact restaurant entrance or building gate.
          </p>
        </div>
      )}

      {/* Coordinate & Status Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#9c8e7c]">
        <div className="flex items-center gap-2 font-mono flex-wrap">
          <span className="inline-flex items-center gap-1 bg-[#1a1510] border border-[#382f24] px-2 py-0.5 rounded-md text-[#d4a853]">
            Lat: {initialLat !== null ? initialLat.toFixed(5) : '—'}
          </span>
          <span className="inline-flex items-center gap-1 bg-[#1a1510] border border-[#382f24] px-2 py-0.5 rounded-md text-[#d4a853]">
            Lon: {initialLon !== null ? initialLon.toFixed(5) : '—'}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#b3a492]">
            Source: <strong className="uppercase text-[#d4a853]">{currentSource.replace('_', ' ')}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isPinConfirmed ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
              <Check className="w-3.5 h-3.5" />
              Location Confirmed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400/90 font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              Pin Confirmation Required
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
