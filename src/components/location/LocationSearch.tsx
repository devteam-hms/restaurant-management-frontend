import React, { useState, useRef, useEffect } from 'react';
import { Search, MapPin, Loader2, X, AlertCircle, RefreshCw } from 'lucide-react';
import { LocationSuggestion } from '@/types/location';

interface LocationSearchProps {
  query: string;
  onQueryChange: (val: string) => void;
  suggestions: LocationSuggestion[];
  isLoading: boolean;
  error: string | null;
  minLength?: number;
  placeholder?: string;
  onSelect: (item: LocationSuggestion) => void;
  onRetry?: () => void;
  onClear?: () => void;
  onSubmitSearch?: () => void;
}

export const LocationSearch: React.FC<LocationSearchProps> = ({
  query,
  onQueryChange,
  suggestions,
  isLoading,
  error,
  minLength = 3,
  placeholder = 'Search street, locality, landmark, building, or 6-digit PIN code...',
  onSelect,
  onRetry,
  onClear,
  onSubmitSearch,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (suggestions.length > 0 && query.trim().length >= minLength) {
      setIsOpen(true);
    }
  }, [suggestions, query, minLength]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (onSubmitSearch) {
        e.preventDefault();
        setIsOpen(false);
        onSubmitSearch();
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const trimmed = query.trim();

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-primary absolute left-3.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            if (e.target.value.trim().length >= minLength) {
              setIsOpen(true);
            } else {
              setIsOpen(false);
            }
          }}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Search location address"
          className="w-full h-11 pl-10 pr-16 text-xs sm:text-sm rounded-xl border border-border bg-surface-secondary/70 text-foreground placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
        />
        <div className="absolute right-3 flex items-center gap-1.5">
          {isLoading && <Loader2 className="w-4 h-4 text-primary animate-spin" />}
          {query && !isLoading && (
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onClear ? onClear() : onQueryChange('');
              }}
              aria-label="Clear search"
              className="p-1 rounded-md text-muted hover:text-foreground hover:bg-surface transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {trimmed.length > 0 && trimmed.length < minLength && (
        <p className="mt-1 text-[11px] text-muted">
          Enter at least {minLength} characters to search addresses.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-2 p-2.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-danger/15 hover:bg-danger/25 text-danger font-medium text-[11px] shrink-0 transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label="Address suggestions"
          className="absolute z-[1100] mt-1.5 w-full rounded-xl bg-surface border border-border shadow-luxury max-h-64 overflow-y-auto divide-y divide-border/60"
        >
          {suggestions.map((item, index) => {
            const title =
              item.address.building_name ||
              item.address.locality ||
              item.address.city ||
              item.display_name.split(',')[0];
            return (
              <li key={`${item.latitude}-${item.longitude}-${index}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    setIsOpen(false);
                    onSelect(item);
                  }}
                  className="w-full px-4 py-2.5 text-left flex items-start gap-3 hover:bg-surface-secondary transition-colors"
                >
                  <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-medium text-foreground truncate">
                        {title}
                      </p>
                      {item.address.pincode && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                          {item.address.pincode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted line-clamp-2 mt-0.5">
                      {item.formatted_address || item.display_name}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
