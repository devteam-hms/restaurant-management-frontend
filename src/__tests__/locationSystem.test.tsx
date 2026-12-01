import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { useCurrentLocation, assessAccuracy } from '@/hooks/useCurrentLocation';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { LocationSearch } from '@/components/location/LocationSearch';
import { LocationAccuracy } from '@/components/location/LocationAccuracy';
import { LocationConfirmation } from '@/components/location/LocationConfirmation';
import { LocationPickerMap } from '@/components/common/LocationPickerMap';
import { NearbyRestaurantsSection } from '@/components/customer/NearbyRestaurantsSection';
import { locationService } from '@/services/locationService';

// Mock react-leaflet cleanly so jsdom tests can verify map centering, markers, dragging, and view switching
vi.mock('react-leaflet', () => {
  const ReactActual = require('react');
  return {
    MapContainer: ({ children, center }: any) => (
      <div data-testid="leaflet-map" data-center={JSON.stringify(center)}>
        {children}
      </div>
    ),
    TileLayer: () => <div data-testid="leaflet-tile-layer" />,
    ZoomControl: () => <div data-testid="leaflet-zoom-control" />,
    Circle: ({ radius }: any) => <div data-testid="leaflet-circle" data-radius={radius} />,
    Popup: ({ children }: any) => <div data-testid="leaflet-popup">{children}</div>,
    Marker: ReactActual.forwardRef(({ position, draggable, eventHandlers, children }: any, ref: any) => {
      ReactActual.useImperativeHandle(ref, () => ({
        getLatLng: () => ({ lat: 22.5731, lng: 88.4342 }),
      }));
      return (
        <div
          data-testid="leaflet-marker"
          data-draggable={String(Boolean(draggable))}
          data-position={JSON.stringify(position)}
          onClick={() => {
            if (draggable && eventHandlers?.dragend) {
              eventHandlers.dragend();
            }
          }}
        >
          {children}
        </div>
      );
    }),
    useMap: () => ({
      getCenter: () => ({ lat: 22.5726, lng: 88.3639 }),
      flyTo: vi.fn(),
      invalidateSize: vi.fn(),
    }),
    useMapEvents: (handlers: any) => {
      (globalThis as any).__mockMapHandlers = handlers;
      return null;
    },
  };
});

describe('RMS Geolocation System Frontend Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(locationService, 'getConfig').mockResolvedValue({
      active_provider: 'mappls',
      search_min_length: 3,
      search_debounce_ms: 50,
      default_search_radius_km: 3,
      max_search_radius_km: 20,
      supported_radii_km: [2, 3, 5, 10],
      carto_tiles_url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      default_center: [22.5726, 88.3639],
      max_zoom: 19,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 1. GPS permission granted
  it('1. handles GPS permission granted cleanly and captures coordinates + accuracy', async () => {
    const getCurrentPosition = vi.fn((success) => {
      success({
        coords: { latitude: 22.5726, longitude: 88.4331, accuracy: 25 },
        timestamp: 1700000000000,
      });
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const Harness = () => {
      const { location, accuracyAssessment, detectLocation } = useCurrentLocation();
      return (
        <div>
          <button onClick={() => detectLocation()}>Detect</button>
          {location && (
            <div data-testid="gps-result">
              {location.latitude},{location.longitude},{accuracyAssessment?.tier}
            </div>
          )}
        </div>
      );
    };

    render(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByText('Detect'));
    });

    expect(screen.getByTestId('gps-result')).toHaveTextContent('22.5726,88.4331,good');
  });

  // 2. GPS permission denied
  it('2. handles GPS permission denied with explicit fallback notice', async () => {
    const getCurrentPosition = vi.fn((_success, error) => {
      error({ code: 1, message: 'User denied Geolocation' });
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const Harness = () => {
      const { error, detectLocation } = useCurrentLocation();
      return (
        <div>
          <button onClick={() => detectLocation()}>Detect</button>
          {error && <div role="alert">{error.message}</div>}
        </div>
      );
    };

    render(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByText('Detect'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/permission was denied/i);
  });

  // 3. GPS timeout
  it('3. handles GPS timeout cleanly and allows retry', async () => {
    const getCurrentPosition = vi.fn((_success, error) => {
      error({ code: 3, message: 'Timeout expired' });
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    const Harness = () => {
      const { error, detectLocation } = useCurrentLocation();
      return (
        <div>
          <button onClick={() => detectLocation()}>Detect</button>
          {error && <div role="alert">{error.message}</div>}
        </div>
      );
    };

    render(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByText('Detect'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/timed out/i);
  });

  // 4. GPS accuracy warning thresholds
  it('4. renders exact accuracy threshold tiers without claiming hardware precision', () => {
    expect(assessAccuracy(30)?.tier).toBe('good');
    expect(assessAccuracy(80)?.tier).toBe('refinement');
    expect(assessAccuracy(180)?.tier).toBe('adjust');
    expect(assessAccuracy(650)?.tier).toBe('manual_recommended');

    render(<LocationAccuracy assessment={assessAccuracy(420)} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Recommend manual location selection/i);
  });

  // 5 & 6. Manual address search and search result selection
  it('5 & 6. debounces manual address search, lists suggestions, and invokes onSelect', async () => {
    const mockSuggestions = [
      {
        display_name: 'Sector V, Salt Lake, Kolkata, West Bengal, 700091',
        formatted_address: 'Sector V, Salt Lake, Kolkata, West Bengal, 700091',
        latitude: 22.5726,
        longitude: 88.4331,
        provider: 'mappls',
        provider_matched: true,
        address: {
          street: 'Street 18',
          locality: 'Sector V',
          city: 'Kolkata',
          state: 'West Bengal',
          pincode: '700091',
          country: 'India',
          formatted_address: 'Sector V, Salt Lake, Kolkata, West Bengal, 700091',
        },
      },
    ];
    const geocodeSpy = vi
      .spyOn(locationService, 'geocode')
      .mockResolvedValue({ provider: 'mappls', results: mockSuggestions });

    const onSelect = vi.fn();

    const SearchHarness = () => {
      const search = useLocationSearch({ minLength: 3, debounceMs: 20 });
      return (
        <LocationSearch
          query={search.query}
          onQueryChange={search.setQuery}
          suggestions={search.suggestions}
          isLoading={search.isLoading}
          error={search.error}
          onSelect={onSelect}
        />
      );
    };

    render(<SearchHarness />);
    const input = screen.getByLabelText('Search location address');
    fireEvent.change(input, { target: { value: 'Sector V' } });

    await waitFor(() => {
      expect(geocodeSpy).toHaveBeenCalledWith('Sector V', expect.any(Object));
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('option'));
    expect(onSelect).toHaveBeenCalledWith(mockSuggestions[0]);
  });

  // 7, 8, 9. Draggable marker, reverse-geocoded address update, and location confirmation
  it('7, 8 & 9. drags marker, updates reverse-geocoded address, and locks pin upon confirmation', async () => {
    const revSpy = vi.spyOn(locationService, 'reverseGeocode').mockResolvedValue({
      success: true,
      provider: 'mappls',
      latitude: 22.5731,
      longitude: 88.4342,
      formatted_address: 'BP Block, Sector V, Kolkata, 700091',
      locality: 'Sector V',
      provider_place_id: 'ELOC_BP',
      provider_precision: 'street',
      provider_matched: true,
      address: {
        street: 'BP Block',
        locality: 'Sector V',
        city: 'Kolkata',
        state: 'West Bengal',
        pincode: '700091',
        country: 'India',
        formatted_address: 'BP Block, Sector V, Kolkata, 700091',
      },
    });

    const onSelect = vi.fn();
    const onConfirm = vi.fn();
    const onUnlock = vi.fn();

    const { rerender } = render(
      <LocationPickerMap
        latitude={22.5726}
        longitude={88.4331}
        onLocationSelect={onSelect}
        isConfirmed={false}
        onConfirmPin={onConfirm}
        onUnlockPin={onUnlock}
      />
    );

    const marker = screen.getByTestId('leaflet-marker');
    expect(marker).toHaveAttribute('data-draggable', 'true');

    // Simulate dragend on marker
    fireEvent.click(marker);

    await waitFor(() => {
      expect(revSpy).toHaveBeenCalledWith(22.5731, 88.4342, expect.any(AbortSignal));
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({
          latitude: 22.5731,
          longitude: 88.4342,
          locality: 'Sector V',
          pincode: '700091',
        })
      );
    });

    // Click Confirm Location
    fireEvent.click(screen.getByRole('button', { name: /Confirm Location/i }));
    expect(onConfirm).toHaveBeenCalled();

    // Locked state prevents unintended dragging
    rerender(
      <LocationPickerMap
        latitude={22.5731}
        longitude={88.4342}
        onLocationSelect={onSelect}
        isConfirmed={true}
        onConfirmPin={onConfirm}
        onUnlockPin={onUnlock}
      />
    );
    expect(screen.getByTestId('leaflet-marker')).toHaveAttribute('data-draggable', 'false');
    expect(screen.getByText(/Branch Entrance Location Confirmed/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Adjust Location/i }));
    expect(onUnlock).toHaveBeenCalled();
  });

  // 10, 11, 12, 13. Nearby restaurant display, Map/List switching, Empty state, API failure and retry
  it('10, 11, 12 & 13. renders nearby restaurants, toggles Map/List, displays empty state, and retries failed API requests', async () => {
    const nearbySpy = vi.spyOn(locationService, 'getNearbyRestaurants');

    // First call rejects (simulate API failure for test 13)
    nearbySpy.mockRejectedValueOnce(new Error('Network error'));

    render(
      <MemoryRouter>
        <NearbyRestaurantsSection />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Unable to load nearby restaurants/i)).toBeInTheDocument();
    });

    // Retry succeeds with 2 branches sorted nearest-first (test 10 & 13)
    nearbySpy.mockResolvedValueOnce({
      success: true,
      message: 'Nearby restaurants retrieved successfully',
      search_location: 'Salt Lake, Kolkata',
      search_radius_km: 3,
      distance_type: 'straight_line',
      total_results: 2,
      restaurants: [
        {
          restaurant_id: 'rest_1',
          restaurant_name: 'Spice Garden',
          branch_id: 'b_1',
          branch_name: 'Sector V',
          branch_address: 'EN Block, Sector V, Kolkata',
          latitude: 22.573,
          longitude: 88.434,
          distance_km: 0.4,
          distance_meters: 400,
        },
        {
          restaurant_id: 'rest_2',
          restaurant_name: 'Howrah Heritage',
          branch_id: 'b_2',
          branch_name: 'Shibpur',
          branch_address: 'GT Road, Shibpur, Howrah',
          latitude: 22.56,
          longitude: 88.32,
          distance_km: 2.6,
          distance_meters: 2600,
        },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Spice Garden')).toBeInTheDocument();
      expect(screen.getByText('Howrah Heritage')).toBeInTheDocument();
      expect(screen.getByText('0.4 km away')).toBeInTheDocument();
    });

    // Switch to Map View (test 11)
    fireEvent.click(screen.getByRole('button', { name: /Map View/i }));
    expect(screen.getByTestId('leaflet-map')).toBeInTheDocument();

    // Switch back to List View
    fireEvent.click(screen.getByRole('button', { name: /List View/i }));
    expect(screen.getByText('Spice Garden')).toBeInTheDocument();

    // Empty state on radius change (test 12)
    nearbySpy.mockResolvedValueOnce({
      success: true,
      message: 'No restaurants found within the selected radius',
      search_location: 'Domjur, Howrah',
      search_radius_km: 2,
      distance_type: 'straight_line',
      total_results: 0,
      restaurants: [],
    });

    fireEvent.click(screen.getByRole('button', { name: '2 km' }));

    await waitFor(() => {
      expect(screen.getByText(/No Restaurants Found Within 2 km/i)).toBeInTheDocument();
    });
  });
});
