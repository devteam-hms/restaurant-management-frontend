import React from 'react';
import { TableShape } from '@/types/table';
import { cn } from '@/lib/utils';

interface ChairPos {
  x: number;
  y: number;
  angle: number;
}

function getChairPositions(shape: TableShape, chairs: number, w: number, h: number): ChairPos[] {
  const count = Math.max(1, Math.min(24, chairs));
  const positions: ChairPos[] = [];

  if (shape === 'round') {
    const r = Math.max(w, h) / 2 + 11;
    for (let i = 0; i < count; i++) {
      const rad = (2 * Math.PI * i) / count - Math.PI / 2;
      positions.push({
        x: Math.cos(rad) * r,
        y: Math.sin(rad) * r,
        angle: (rad * 180) / Math.PI + 90,
      });
    }
    return positions;
  }

  // Distribute chairs around sides for square / rectangle
  const sides = { top: 0, bottom: 0, left: 0, right: 0 };
  if (shape === 'rectangle') {
    if (count === 1) {
      sides.top = 1;
    } else if (count === 2) {
      sides.top = 1;
      sides.bottom = 1;
    } else if (count <= 4) {
      sides.top = Math.ceil(count / 2);
      sides.bottom = Math.floor(count / 2);
    } else {
      sides.left = 1;
      sides.right = 1;
      const rem = count - 2;
      sides.top = Math.ceil(rem / 2);
      sides.bottom = Math.floor(rem / 2);
    }
  } else {
    const order: Array<keyof typeof sides> = ['top', 'bottom', 'left', 'right'];
    for (let i = 0; i < count; i++) {
      sides[order[i % 4]] += 1;
    }
  }

  const offset = 10;
  for (let i = 0; i < sides.top; i++) {
    const x = ((i + 1) / (sides.top + 1) - 0.5) * w;
    positions.push({ x, y: -(h / 2 + offset), angle: 0 });
  }
  for (let i = 0; i < sides.bottom; i++) {
    const x = ((i + 1) / (sides.bottom + 1) - 0.5) * w;
    positions.push({ x, y: h / 2 + offset, angle: 180 });
  }
  for (let i = 0; i < sides.left; i++) {
    const y = ((i + 1) / (sides.left + 1) - 0.5) * h;
    positions.push({ x: -(w / 2 + offset), y, angle: -90 });
  }
  for (let i = 0; i < sides.right; i++) {
    const y = ((i + 1) / (sides.right + 1) - 0.5) * h;
    positions.push({ x: w / 2 + offset, y, angle: 90 });
  }

  return positions;
}

export function getTableDimensions(shape: TableShape, chairs: number): { w: number; h: number } {
  if (shape === 'round') {
    const size = chairs >= 8 ? 84 : chairs >= 6 ? 76 : 66;
    return { w: size, h: size };
  }
  if (shape === 'rectangle') {
    const longPairs = Math.max(2, Math.ceil(Math.max(0, chairs - 2) / 2));
    const w = Math.min(170, Math.max(104, longPairs * 32));
    return { w, h: 68 };
  }
  const sideMax = Math.ceil(chairs / 4);
  const size = Math.min(104, Math.max(70, sideMax * 30 + 26));
  return { w: size, h: size };
}

interface TableFloorShapeProps {
  tableNumber: string;
  shape: TableShape;
  chairs: number;
  rotation: number;
  isBooked: boolean;
  isSelected?: boolean;
  bookingLabel?: string | null;
  bookingTime?: string | null;
  highlightAvailable?: boolean;
}

export const TableFloorShape: React.FC<TableFloorShapeProps> = ({
  tableNumber,
  shape,
  chairs,
  rotation,
  isBooked,
  isSelected = false,
  bookingLabel,
  bookingTime,
  highlightAvailable = false,
}) => {
  const { w, h } = getTableDimensions(shape, chairs);
  const chairList = getChairPositions(shape, chairs, w, h);

  const tabletopClasses = cn(
    'relative flex flex-col items-center justify-center border-2 transition-all select-none text-center px-1.5',
    shape === 'round' ? 'rounded-full' : 'rounded-xl',
    isBooked
      ? highlightAvailable
        ? 'bg-rose-500/65 border-rose-400 text-white'
        : 'bg-rose-500/85 border-rose-400 text-white shadow-md'
      : highlightAvailable
        ? 'bg-emerald-500/90 border-emerald-400 text-white shadow-md'
        : 'bg-emerald-500/85 border-emerald-400 text-white shadow-md',
    isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
  );

  const chairClasses = cn(
    'absolute w-5 h-3.5 rounded-t-md border transition-colors',
    isBooked
      ? 'bg-rose-500/65 border-rose-400'
      : 'bg-emerald-500/65 border-emerald-400'
  );

  return (
    <div
      className={cn(
        'relative flex items-center justify-center transition-opacity duration-200',
        highlightAvailable && isBooked ? 'opacity-40 grayscale-[40%]' : 'opacity-100'
      )}
      style={{
        width: w + 34,
        height: h + 34,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      {/* Surrounding Chairs */}
      {chairList.map((ch, idx) => (
        <div
          key={idx}
          className={chairClasses}
          style={{
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${ch.x}px), calc(-50% + ${ch.y}px)) rotate(${ch.angle}deg)`,
          }}
        />
      ))}

      {/* Tabletop */}
      <div className={tabletopClasses} style={{ width: w, height: h }}>
        <div
          className="flex flex-col items-center justify-center leading-tight"
          style={{ transform: `rotate(${-rotation}deg)` }}
        >
          <span className="text-xs font-bold tracking-tight truncate max-w-[82px]">
            {tableNumber}
          </span>
          {bookingLabel ? (
            <span className="text-[9px] font-medium truncate max-w-[78px] opacity-95">
              {bookingLabel}
            </span>
          ) : (
            <span className="text-[9px] opacity-80">{chairs} seats</span>
          )}
          {bookingTime && (
            <span className="text-[8px] font-mono opacity-90">{bookingTime}</span>
          )}
        </div>
      </div>
    </div>
  );
};
