import React from 'react';
import { TableOccupancyStatus, TableShape } from '@/types/table';
import { cn } from '@/lib/utils';

interface ChairPos {
  x: number;
  y: number;
  angle: number;
}

export function getChairPositions(shape: TableShape, chairs: number, w: number, h: number): ChairPos[] {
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
  occupiedSeats?: number;
  occupiedSeatNumbers?: number[];
  selectedSeatNumbers?: number[];
  occupancyStatus?: TableOccupancyStatus;
  allowSharedSeating?: boolean;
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
  occupiedSeats,
  occupiedSeatNumbers,
  selectedSeatNumbers,
  occupancyStatus,
  allowSharedSeating = false,
  isSelected = false,
  bookingLabel,
  bookingTime,
  highlightAvailable = false,
}) => {
  const { w, h } = getTableDimensions(shape, chairs);
  const chairList = getChairPositions(shape, chairs, w, h);

  const effectiveOccupiedList =
    occupiedSeatNumbers && occupiedSeatNumbers.length > 0
      ? occupiedSeatNumbers
      : null;
  const effectiveOccupied =
    effectiveOccupiedList !== null
      ? effectiveOccupiedList.length
      : typeof occupiedSeats === 'number'
        ? Math.max(0, Math.min(chairs, occupiedSeats))
        : isBooked
          ? chairs
          : 0;
  const effectiveStatus: TableOccupancyStatus =
    occupancyStatus ||
    (isBooked || effectiveOccupied >= chairs
      ? 'FULL'
      : effectiveOccupied > 0
        ? 'PARTIAL'
        : 'AVAILABLE');
  const freeSeats = Math.max(0, chairs - effectiveOccupied);

  const tabletopClasses = cn(
    'relative flex flex-col items-center justify-center border-2 transition-all select-none text-center px-1.5',
    shape === 'round' ? 'rounded-full' : 'rounded-xl',
    effectiveStatus === 'FULL'
      ? highlightAvailable
        ? 'bg-rose-500/65 border-rose-400 text-white'
        : 'bg-rose-500/85 border-rose-400 text-white shadow-md'
      : effectiveStatus === 'PARTIAL'
        ? 'bg-amber-500/90 border-amber-300 text-white shadow-md'
        : 'bg-emerald-500/85 border-emerald-400 text-white shadow-md',
    isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
  );

  const getChairClass = (idx: number) => {
    const seatNo = idx + 1;
    const chairOccupied =
      effectiveStatus === 'FULL' ||
      (effectiveOccupiedList !== null
        ? effectiveOccupiedList.includes(seatNo)
        : effectiveStatus === 'PARTIAL' && idx < effectiveOccupied);
    const chairSelected = !chairOccupied && Boolean(selectedSeatNumbers?.includes(seatNo));

    return cn(
      'absolute w-5 h-3.5 rounded-t-md border transition-colors',
      chairOccupied
        ? 'bg-rose-500/85 border-rose-400'
        : chairSelected
          ? 'bg-primary border-amber-200 ring-1 ring-primary'
          : 'bg-emerald-500/80 border-emerald-400'
    );
  };

  return (
    <div
      className={cn(
        'relative flex items-center justify-center transition-opacity duration-200',
        highlightAvailable && effectiveStatus === 'FULL'
          ? 'opacity-40 grayscale-[40%]'
          : 'opacity-100'
      )}
      style={{
        width: w + 34,
        height: h + 34,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      {/* Surrounding Chairs (Red = Occupied, Green = Free) */}
      {chairList.map((ch, idx) => (
        <div
          key={idx}
          className={getChairClass(idx)}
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
          {effectiveStatus === 'PARTIAL' ? (
            <span className="text-[9px] font-semibold opacity-95">
              {effectiveOccupied}/{chairs} • {freeSeats} free
            </span>
          ) : bookingLabel ? (
            <span className="text-[9px] font-medium truncate max-w-[78px] opacity-95">
              {bookingLabel}
            </span>
          ) : (
            <span className="text-[9px] opacity-85">
              {chairs} seats{allowSharedSeating ? ' • Shared' : ''}
            </span>
          )}
          {bookingTime && effectiveStatus !== 'PARTIAL' && (
            <span className="text-[8px] font-mono opacity-90">{bookingTime}</span>
          )}
        </div>
      </div>
    </div>
  );
};

interface TableChairPickerProps {
  tableNumber: string;
  shape: TableShape;
  chairs: number;
  occupiedSeatNumbers: number[];
  selectedSeatNumbers: number[];
  requiredSeats: number;
  onToggleSeat: (seatNo: number) => void;
}

export const TableChairPicker: React.FC<TableChairPickerProps> = ({
  tableNumber,
  shape,
  chairs,
  occupiedSeatNumbers,
  selectedSeatNumbers,
  requiredSeats,
  onToggleSeat,
}) => {
  const base = getTableDimensions(shape, chairs);
  const w = Math.round(base.w * 1.15);
  const h = Math.round(base.h * 1.15);
  const chairList = getChairPositions(shape, chairs, w + 16, h + 16);

  return (
    <div className="rounded-xl border border-border bg-surface-secondary/80 p-3 space-y-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-foreground">
          Select {requiredSeats} Chair(s)
        </span>
        <span className="font-mono text-primary font-semibold">
          {selectedSeatNumbers.length > 0
            ? selectedSeatNumbers.map((s) => `#${s}`).join(', ')
            : 'None'}
        </span>
      </div>

      <div className="flex items-center justify-center py-4 overflow-x-auto">
        <div
          className="relative flex items-center justify-center shrink-0"
          style={{ width: w + 76, height: h + 76 }}
        >
          {chairList.map((ch, idx) => {
            const seatNo = idx + 1;
            const isTaken = occupiedSeatNumbers.includes(seatNo);
            const isPicked = selectedSeatNumbers.includes(seatNo);
            return (
              <button
                key={seatNo}
                type="button"
                disabled={isTaken}
                onClick={() => onToggleSeat(seatNo)}
                title={isTaken ? `Chair #${seatNo} occupied` : `Select Chair #${seatNo}`}
                className={cn(
                  'absolute w-6 h-6 rounded-md border text-[10px] font-mono font-bold flex items-center justify-center transition-all',
                  isTaken
                    ? 'bg-rose-500/80 border-rose-400 text-white opacity-60 cursor-not-allowed'
                    : isPicked
                      ? 'bg-primary border-amber-200 text-primary-foreground scale-110 shadow-md ring-2 ring-primary/50'
                      : 'bg-emerald-500/85 border-emerald-400 text-white hover:scale-105 cursor-pointer'
                )}
                style={{
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${ch.x}px), calc(-50% + ${ch.y}px))`,
                }}
              >
                {seatNo}
              </button>
            );
          })}

          <div
            className={cn(
              'flex flex-col items-center justify-center border-2 border-border-gold bg-surface text-foreground text-center px-2',
              shape === 'round' ? 'rounded-full' : 'rounded-xl'
            )}
            style={{ width: w, height: h }}
          >
            <span className="text-[11px] font-bold truncate max-w-[90px]">{tableNumber}</span>
            <span className="text-[9px] text-muted">
              {chairs - occupiedSeatNumbers.length} free
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 text-[10px] text-muted pt-1 border-t border-border/60">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Free
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-primary inline-block" /> Your Choice
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Taken
        </span>
      </div>
    </div>
  );
};
