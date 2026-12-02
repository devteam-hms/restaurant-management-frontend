import React from 'react';
import { Navigation, Loader2 } from 'lucide-react';
import { Button } from '@/components/common/Button';

interface CurrentLocationButtonProps {
  isLoading: boolean;
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export const CurrentLocationButton: React.FC<CurrentLocationButtonProps> = ({
  isLoading,
  onClick,
  label = 'Use My Current Location',
  disabled = false,
  className = '',
}) => {
  return (
    <Button
      type="button"
      variant="outline"
      size="md"
      onClick={onClick}
      disabled={disabled || isLoading}
      className={`gap-2 h-11 text-xs shrink-0 ${className}`}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 text-primary animate-spin" />
      ) : (
        <Navigation className="w-4 h-4 text-primary" />
      )}
      <span>{isLoading ? 'Detecting...' : label}</span>
    </Button>
  );
};
