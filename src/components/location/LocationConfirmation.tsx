import React from 'react';
import { CheckCircle2, Lock, Unlock, Loader2, MapPin } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { NormalizedAddress } from '@/types/location';

interface LocationConfirmationProps {
  latitude: number | null;
  longitude: number | null;
  address: NormalizedAddress;
  isConfirmed: boolean;
  isReverseGeocoding?: boolean;
  source?: string;
  onConfirm: () => void;
  onUnlock: () => void;
}

export const LocationConfirmation: React.FC<LocationConfirmationProps> = ({
  latitude,
  longitude,
  address,
  isConfirmed,
  isReverseGeocoding = false,
  source,
  onConfirm,
  onUnlock,
}) => {
  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const previewAddress =
    address.formatted_address ||
    [
      address.street,
      address.locality,
      address.city,
      address.state,
      address.pincode,
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <div
      className={`p-4 rounded-xl border transition-colors space-y-3 ${
        isConfirmed
          ? 'bg-success/10 border-success/40'
          : 'bg-surface-secondary/70 border-border'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium">
            {isReverseGeocoding ? (
              <>
                <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                <span className="text-primary">Resolving address for marker position...</span>
              </>
            ) : isConfirmed ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                <span className="text-success">Branch Entrance Location Confirmed</span>
              </>
            ) : (
              <>
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span className="text-foreground">Location Confirmation Required</span>
              </>
            )}
          </div>

          <p className="text-xs text-muted leading-relaxed break-words">
            {previewAddress || 'Search an address or place the marker on the map to preview the resolved address.'}
          </p>

          {hasCoords && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-muted">
              <span className="px-2 py-0.5 rounded bg-surface border border-border text-primary">
                Lat: {latitude!.toFixed(6)}
              </span>
              <span className="px-2 py-0.5 rounded bg-surface border border-border text-primary">
                Lon: {longitude!.toFixed(6)}
              </span>
              {source && (
                <span className="px-2 py-0.5 rounded bg-surface border border-border uppercase">
                  Source: {source}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0">
          {isConfirmed ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onUnlock}
              className="gap-1.5 text-xs"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Adjust Location</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!hasCoords || isReverseGeocoding}
              onClick={onConfirm}
              className="gap-1.5 text-xs"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Confirm Location</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
