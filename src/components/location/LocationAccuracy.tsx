import React from 'react';
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { AccuracyAssessment } from '@/types/location';

interface LocationAccuracyProps {
  assessment: AccuracyAssessment | null;
  providerPrecision?: string | null;
  providerName?: string | null;
}

export const LocationAccuracy: React.FC<LocationAccuracyProps> = ({
  assessment,
  providerPrecision,
  providerName,
}) => {
  if (!assessment && !providerPrecision) {
    return null;
  }

  const tierStyles = {
    good: 'bg-success/10 border-success/30 text-success',
    refinement: 'bg-primary/10 border-primary/30 text-primary',
    adjust: 'bg-warning/10 border-warning/30 text-warning',
    manual_recommended: 'bg-warning/15 border-warning/40 text-warning',
  };

  return (
    <div className="space-y-1.5">
      {assessment && (
        <div
          role="status"
          className={`px-3 py-2 rounded-xl border text-xs flex items-start gap-2 ${
            tierStyles[assessment.tier]
          }`}
        >
          {assessment.tier === 'good' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="font-medium leading-tight">{assessment.label}</p>
            <p className="text-[11px] opacity-90 leading-tight">{assessment.guidance}</p>
          </div>
        </div>
      )}

      {providerPrecision && (
        <div className="px-3 py-1.5 rounded-lg bg-surface-secondary border border-border text-[11px] text-muted flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>
            Geocoder match level ({providerName || 'provider'}):{' '}
            <strong className="text-foreground font-medium">{providerPrecision}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
