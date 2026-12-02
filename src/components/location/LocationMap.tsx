import React, { useEffect } from 'react';
import {
  MapContainer,
  TileLayer,
  Circle,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DraggableMarker } from './DraggableMarker';

interface MapViewportUpdaterProps {
  center: [number, number];
  zoom: number;
}

const MapViewportUpdater: React.FC<MapViewportUpdaterProps> = ({ center, zoom }) => {
  const map = useMap();

  useEffect(() => {
    const current = map.getCenter();
    const diffLat = Math.abs(current.lat - center[0]);
    const diffLon = Math.abs(current.lng - center[1]);
    if (diffLat > 0.00005 || diffLon > 0.00005) {
      map.flyTo(center, zoom, { animate: true, duration: 0.8 });
    }
  }, [center, zoom, map]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);
    return () => clearTimeout(timer);
  }, [map]);

  return null;
};

interface MapClickHandlerProps {
  locked: boolean;
  onMapClick: (lat: number, lon: number) => void;
}

const MapClickHandler: React.FC<MapClickHandlerProps> = ({ locked, onMapClick }) => {
  useMapEvents({
    click(e) {
      if (!locked) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
};

interface LocationMapProps {
  latitude: number | null;
  longitude: number | null;
  defaultCenter?: [number, number];
  zoom?: number;
  height?: string;
  tileUrl?: string;
  accuracyMeters?: number | null;
  locked?: boolean;
  markerLabel?: string;
  onCoordinateChange: (latitude: number, longitude: number) => void;
}

export const LocationMap: React.FC<LocationMapProps> = ({
  latitude,
  longitude,
  defaultCenter = [22.5726, 88.3639],
  zoom = 17,
  height = '320px',
  tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  accuracyMeters = null,
  locked = false,
  markerLabel,
  onCoordinateChange,
}) => {
  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const center: [number, number] = hasCoords
    ? [latitude as number, longitude as number]
    : defaultCenter;
  const effectiveZoom = hasCoords ? zoom : 13;

  const resolvedTileUrl =
    tileUrl && !tileUrl.includes('cartocdn.com')
      ? tileUrl
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  return (
    <div className="relative rounded-2xl overflow-hidden border border-border shadow-luxury">
      <MapContainer
        center={center}
        zoom={effectiveZoom}
        minZoom={4}
        maxZoom={19}
        zoomControl={false}
        style={{ height, width: '100%' }}
        className="z-0"
      >
        <TileLayer
          url={resolvedTileUrl}
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ZoomControl position="bottomright" />
        <MapViewportUpdater center={center} zoom={effectiveZoom} />
        <MapClickHandler locked={locked} onMapClick={onCoordinateChange} />

        {hasCoords && accuracyMeters && accuracyMeters > 0 && (
          <Circle
            center={center}
            radius={accuracyMeters}
            pathOptions={{
              color: '#d4a853',
              fillColor: '#d4a853',
              fillOpacity: 0.14,
              weight: 1.5,
              dashArray: '4 4',
            }}
          />
        )}

        {hasCoords && (
          <DraggableMarker
            position={center}
            locked={locked}
            label={markerLabel}
            onDragEnd={onCoordinateChange}
          />
        )}
      </MapContainer>

      <div className="absolute top-3 left-3 z-[400] pointer-events-none px-2.5 py-1 rounded-lg bg-surface/90 backdrop-blur-sm border border-border text-[11px] text-foreground">
        {locked
          ? 'Pin locked. Click Adjust Location to reposition.'
          : 'Click map or drag the marker to set the exact branch entrance.'}
      </div>
    </div>
  );
};
