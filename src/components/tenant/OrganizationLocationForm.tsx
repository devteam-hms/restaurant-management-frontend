import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, Navigation } from 'lucide-react';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { LocationSearch } from '@/components/location/LocationSearch';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { locationService } from '@/services/locationService';
import { LocationSuggestion } from '@/types/location';

export interface OrganizationLocationValues {
  label: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  formattedAddress: string;
  placeId: string;
  latitude: string;
  longitude: string;
}

interface OrganizationLocationFormProps {
  values: OrganizationLocationValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<OrganizationLocationValues>) => void;
  onBack: () => void;
  onNext: () => void;
}

export const OrganizationLocationForm: React.FC<OrganizationLocationFormProps> = ({
  values,
  errors,
  onChange,
  onBack,
  onNext,
}) => {
  const [reverseBusy, setReverseBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const {
    query,
    setQuery,
    suggestions,
    isLoading: isSearching,
    error: searchError,
    retry: retrySearch,
    clear: clearSearch,
  } = useLocationSearch({ minLength: 3, debounceMs: 400, limit: 6, autocomplete: true });

  const { isLoading: gpsLoading, error: gpsError, detectLocation } = useCurrentLocation();

  const handleSelectSuggestion = (item: LocationSuggestion) => {
    const addr = item.address;
    const line1 =
      addr?.street ||
      addr?.locality ||
      item.display_name.split(',')[0]?.trim() ||
      '';
    const formatted = item.formatted_address || item.display_name || '';

    onChange({
      addressLine1: line1 || values.addressLine1,
      addressLine2: addr?.locality && addr.locality !== line1 ? addr.locality : values.addressLine2,
      city: addr?.city || values.city,
      state: addr?.state || values.state,
      postalCode: addr?.pincode || values.postalCode,
      country: addr?.country || values.country || 'India',
      formattedAddress: formatted,
      placeId: item.provider_place_id || '',
      latitude: Number(item.latitude).toFixed(6),
      longitude: Number(item.longitude).toFixed(6),
    });
    setQuery(formatted || item.display_name);
    setGeoMessage('Location coordinates verified from address lookup.');
  };

  const handleDetectCurrentLocation = async () => {
    setGeoMessage(null);
    const coords = await detectLocation();
    if (!coords) return;

    onChange({
      latitude: coords.latitude.toFixed(6),
      longitude: coords.longitude.toFixed(6),
    });

    setReverseBusy(true);
    try {
      const rev = await locationService.reverseGeocode(coords.latitude, coords.longitude);
      const addr = rev.address;
      onChange({
        addressLine1: addr?.street || addr?.locality || values.addressLine1,
        addressLine2: addr?.locality || values.addressLine2,
        city: addr?.city || values.city,
        state: addr?.state || values.state,
        postalCode: addr?.pincode || values.postalCode,
        country: addr?.country || values.country || 'India',
        formattedAddress:
          rev.formatted_address ||
          rev.address?.formatted_address ||
          values.formattedAddress,
        placeId: rev.provider_place_id || values.placeId,
        latitude: coords.latitude.toFixed(6),
        longitude: coords.longitude.toFixed(6),
      });
      setGeoMessage('GPS coordinates and street address populated.');
    } catch {
      setGeoMessage('GPS coordinates captured. Please complete any missing street address fields.');
    } finally {
      setReverseBusy(false);
    }
  };

  const hasValidCoordinates =
    values.latitude.trim() !== '' &&
    values.longitude.trim() !== '' &&
    !Number.isNaN(Number(values.latitude)) &&
    !Number.isNaN(Number(values.longitude));

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleContinue} className="space-y-4">
      <div className="space-y-1">
        <span className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold">
          Step 2 of 4
        </span>
        <h2 className="font-serif text-2xl text-foreground">Organization Location</h2>
        <p className="text-xs text-muted">
          Add your main office or registered business headquarters address (separate from individual restaurant branches).
        </p>
      </div>

      {/* Address Search & GPS Lookup */}
      <div className="p-3.5 rounded-xl bg-surface-secondary/50 border border-border space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-wider text-muted font-medium flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            <span>Search Address to Auto-Fill &amp; Pin Coordinates</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDetectCurrentLocation}
            disabled={gpsLoading || reverseBusy}
            className="gap-1.5 h-8 text-xs shrink-0"
          >
            <Navigation className="w-3.5 h-3.5 text-primary" />
            <span>{gpsLoading || reverseBusy ? 'Detecting...' : 'Use Current Location'}</span>
          </Button>
        </div>

        <LocationSearch
          query={query}
          onQueryChange={setQuery}
          suggestions={suggestions}
          isLoading={isSearching}
          error={searchError}
          placeholder="Search street, area, landmark, or postal code..."
          onSelect={handleSelectSuggestion}
          onRetry={retrySearch}
          onClear={() => {
            clearSearch();
            setGeoMessage(null);
          }}
        />

        {(geoMessage || gpsError?.message) && (
          <p className={`text-[11px] flex items-center gap-1.5 ${gpsError ? 'text-danger' : 'text-success'}`}>
            {!gpsError && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
            <span>{gpsError?.message || geoMessage}</span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Location Name *"
          placeholder="e.g., Main Office or Corporate HQ"
          value={values.label}
          onChange={(e) => onChange({ label: e.target.value })}
          error={errors.label}
          required
        />
        <Input
          label="Landmark"
          placeholder="e.g., Near Central Market"
          value={values.landmark}
          onChange={(e) => onChange({ landmark: e.target.value })}
          error={errors.landmark}
        />
      </div>

      <Input
        label="Address Line 1 *"
        placeholder="Building, street name, or block"
        value={values.addressLine1}
        onChange={(e) => onChange({ addressLine1: e.target.value })}
        error={errors.addressLine1}
        required
      />

      <Input
        label="Address Line 2"
        placeholder="Floor, suite, or locality (optional)"
        value={values.addressLine2}
        onChange={(e) => onChange({ addressLine2: e.target.value })}
        error={errors.addressLine2}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="City *"
          placeholder="e.g., Kolkata"
          value={values.city}
          onChange={(e) => onChange({ city: e.target.value })}
          error={errors.city}
          required
        />
        <Input
          label="State *"
          placeholder="e.g., West Bengal"
          value={values.state}
          onChange={(e) => onChange({ state: e.target.value })}
          error={errors.state}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Postal Code *"
          placeholder="e.g., 700001"
          value={values.postalCode}
          onChange={(e) => onChange({ postalCode: e.target.value })}
          error={errors.postalCode}
          required
        />
        <Input
          label="Country *"
          placeholder="e.g., India"
          value={values.country}
          onChange={(e) => onChange({ country: e.target.value })}
          error={errors.country}
          required
        />
      </div>

      {/* Exact Coordinates from Search / GPS / Entry (Never Hardcoded) */}
      <div className="p-3 rounded-xl bg-surface-secondary/40 border border-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
            Map Coordinates *
          </span>
          {hasValidCoordinates && (
            <span className="text-[11px] text-success font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Coordinates Verified
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Latitude *"
            type="number"
            step="any"
            placeholder="e.g., 22.5726"
            value={values.latitude}
            onChange={(e) => onChange({ latitude: e.target.value })}
            error={errors.latitude}
            required
          />
          <Input
            label="Longitude *"
            type="number"
            step="any"
            placeholder="e.g., 88.3639"
            value={values.longitude}
            onChange={(e) => onChange({ longitude: e.target.value })}
            error={errors.longitude}
            required
          />
        </div>
        {errors.coordinates && (
          <p className="text-xs text-danger">{errors.coordinates}</p>
        )}
      </div>

      <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={onBack} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Button>

        <Button type="submit" variant="primary" className="gap-2 shadow-gold-glow">
          <span>Continue to Admin Account</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </form>
  );
};
