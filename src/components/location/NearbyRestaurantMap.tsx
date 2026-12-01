import React, { useEffect, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { NearbyRestaurantItem } from '@/types/restaurant';

interface NearbyRestaurantMapProps {
  center: [number, number];
  radiusKm: number;
  branches: NearbyRestaurantItem[];
  onSelectBranch?: (branch: NearbyRestaurantItem) => void;
  height?: string;
}

const createCustomerPin = () =>
  L.divIcon({
    className: 'rms-customer-pin',
    html: `<div style="width:16px;height:16px;border-radius:50%;background:#3b82f6;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,0.45);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });

const createBranchPin = () =>
  L.divIcon({
    className: 'rms-branch-pin',
    html: `<div style="width:24px;height:24px;background:linear-gradient(135deg,#fce5a3 0%,#d4a853 100%);border:2px solid #ffffff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;background:#120e0a;border-radius:50%;transform:rotate(45deg);"></div></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    popupAnchor: [0, -24],
  });

const RecenterControl: React.FC<{ center: [number, number]; radiusKm: number }> = ({
  center,
  radiusKm,
}) => {
  const map = useMap();
  useEffect(() => {
    const zoom = radiusKm <= 2 ? 14 : radiusKm <= 5 ? 13 : radiusKm <= 10 ? 12 : 11;
    map.flyTo(center, zoom, { animate: true, duration: 0.7 });
  }, [center, radiusKm, map]);
  return null;
};

export const NearbyRestaurantMap: React.FC<NearbyRestaurantMapProps> = ({
  center,
  radiusKm,
  branches,
  onSelectBranch,
  height = '380px',
}) => {
  const customerIcon = useMemo(() => createCustomerPin(), []);
  const branchIcon = useMemo(() => createBranchPin(), []);

  return (
    <div className="rounded-2xl overflow-hidden border border-border shadow-luxury">
      <MapContainer
        center={center}
        zoom={13}
        minZoom={4}
        maxZoom={19}
        zoomControl={false}
        style={{ height, width: '100%' }}
        className="z-0"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ZoomControl position="bottomright" />
        <RecenterControl center={center} radiusKm={radiusKm} />

        <Circle
          center={center}
          radius={radiusKm * 1000}
          pathOptions={{
            color: '#d4a853',
            fillColor: '#d4a853',
            fillOpacity: 0.08,
            weight: 1.5,
            dashArray: '4 4',
          }}
        />

        <Marker position={center} icon={customerIcon}>
          <Popup>Selected Search Location</Popup>
        </Marker>

        {branches.map((branch) => {
          if (
            typeof branch.latitude !== 'number' ||
            typeof branch.longitude !== 'number'
          ) {
            return null;
          }
          return (
            <Marker
              key={branch.branch_id}
              position={[branch.latitude, branch.longitude]}
              icon={branchIcon}
            >
              <Popup>
                <div className="space-y-1 text-xs min-w-[160px]">
                  <p className="font-semibold text-gray-900 m-0">
                    {branch.restaurant_name}
                  </p>
                  {branch.branch_name && (
                    <p className="text-gray-600 m-0">{branch.branch_name}</p>
                  )}
                  <p className="text-gray-500 m-0">{branch.branch_address}</p>
                  <p className="font-mono text-amber-700 font-medium m-0">
                    {branch.distance_km} km (straight-line)
                  </p>
                  {onSelectBranch && (
                    <button
                      type="button"
                      onClick={() => onSelectBranch(branch)}
                      className="mt-1 px-2.5 py-1 rounded bg-amber-600 text-white text-[11px] font-medium hover:bg-amber-700"
                    >
                      View Menu
                    </button>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
};
