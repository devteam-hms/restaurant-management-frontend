import React, { useMemo, useRef } from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

interface DraggableMarkerProps {
  position: [number, number];
  locked?: boolean;
  label?: string;
  onDragEnd: (latitude: number, longitude: number) => void;
}

const createPinIcon = (locked: boolean) => {
  const ringColor = locked ? 'rgba(110,155,120,0.45)' : 'rgba(212,168,83,0.45)';
  const gradient = locked
    ? 'linear-gradient(135deg, #8bc498 0%, #5c8e67 100%)'
    : 'linear-gradient(135deg, #fce5a3 0%, #d4a853 50%, #9e7529 100%)';
  return L.divIcon({
    className: 'rms-location-marker',
    html: `
      <div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:-4px;border-radius:50%;background:radial-gradient(circle,${ringColor} 0%,transparent 70%);"></div>
        <div style="width:26px;height:26px;background:${gradient};border:2px solid #ffffff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 4px 14px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
          <div style="width:7px;height:7px;background:#120e0a;border-radius:50%;transform:rotate(45deg);"></div>
        </div>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 35],
    popupAnchor: [0, -35],
  });
};

export const DraggableMarker: React.FC<DraggableMarkerProps> = ({
  position,
  locked = false,
  label,
  onDragEnd,
}) => {
  const markerRef = useRef<L.Marker>(null);
  const icon = useMemo(() => createPinIcon(locked), [locked]);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker && !locked) {
          const pos = marker.getLatLng();
          onDragEnd(pos.lat, pos.lng);
        }
      },
    }),
    [locked, onDragEnd]
  );

  return (
    <Marker
      ref={markerRef}
      position={position}
      draggable={!locked}
      icon={icon}
      eventHandlers={eventHandlers}
    >
      {label && <Popup>{label}</Popup>}
    </Marker>
  );
};
