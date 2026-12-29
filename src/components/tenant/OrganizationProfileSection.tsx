import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  MapPin,
  Navigation,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Input } from '@/components/common/Input';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { LocationSearch } from '@/components/location/LocationSearch';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { locationService } from '@/services/locationService';
import { tenantService } from '@/services/tenant.service';
import { useToast } from '@/context/ToastContext';
import {
  OrganizationLocation,
  OrganizationTenant,
} from '@/types/tenant';

interface OrganizationProfileSectionProps {
  organizationId: string | null;
  fallbackOrganizationName?: string | null;
  isSuperAdmin?: boolean;
  onOrganizationUpdated?: (org: OrganizationTenant) => void;
}

export const OrganizationProfileSection: React.FC<OrganizationProfileSectionProps> = ({
  organizationId,
  fallbackOrganizationName,
  isSuperAdmin = false,
  onOrganizationUpdated,
}) => {
  const { success, error: toastError } = useToast();

  // Primary Organization Profile (GET /tenants/{id})
  const [organization, setOrganization] = useState<OrganizationTenant | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [label, setLabel] = useState('Main Office');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('India');
  const [formattedAddress, setFormattedAddress] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Nearby Organizations Lookup (GET /tenants/nearby)
  const [showNearby, setShowNearby] = useState(false);
  const [nearbyRadiusMeters, setNearbyRadiusMeters] = useState<number>(5000);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyOrganizations, setNearbyOrganizations] = useState<OrganizationTenant[] | null>(null);

  // Super-Admin Directory & Soft Delete (GET /tenants?page=1&limit=10, DELETE /tenants/{id})
  const [adminDirectory, setAdminDirectory] = useState<OrganizationTenant[]>([]);
  const [dirPage, setDirPage] = useState(1);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirTotalPages, setDirTotalPages] = useState(1);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const [orgToDelete, setOrgToDelete] = useState<OrganizationTenant | null>(null);
  const [isDeletingOrg, setIsDeletingOrg] = useState(false);

  const {
    query: geoQuery,
    setQuery: setGeoQuery,
    suggestions,
    isLoading: isSearchingGeo,
    error: geoSearchError,
    retry: retryGeoSearch,
    clear: clearGeoSearch,
  } = useLocationSearch({ minLength: 3, debounceMs: 400, limit: 6, autocomplete: true });

  const { isLoading: gpsLoading, error: gpsError, detectLocation } = useCurrentLocation();

  const populateForm = useCallback((org: OrganizationTenant) => {
    setName(org.name || '');
    setTaxId(org.taxId || '');
    const loc = org.location;
    setLabel(loc?.label || 'Main Office');
    setAddressLine1(loc?.addressLine1 || '');
    setAddressLine2(loc?.addressLine2 || '');
    setLandmark(loc?.landmark || '');
    setCity(loc?.city || '');
    setStateName(loc?.state || '');
    setPostalCode(loc?.postalCode || '');
    setCountry(loc?.country || 'India');
    setFormattedAddress(loc?.formattedAddress || '');
    setPlaceId(loc?.placeId || '');
    if (loc?.coordinates && loc.coordinates.length >= 2) {
      setLongitude(String(loc.coordinates[0]));
      setLatitude(String(loc.coordinates[1]));
    } else {
      setLongitude('');
      setLatitude('');
    }
  }, []);

  const loadOrganizationProfile = useCallback(async () => {
    if (!organizationId) {
      setOrganization(null);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const fetched = await tenantService.getOrganizationById(organizationId);
      setOrganization(fetched);
      populateForm(fetched);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load organization details.');
    } finally {
      setIsLoading(false);
    }
  }, [organizationId, populateForm]);

  useEffect(() => {
    loadOrganizationProfile();
  }, [loadOrganizationProfile]);

  const loadAdminDirectory = useCallback(
    async (page = dirPage) => {
      if (!isSuperAdmin) return;
      setDirLoading(true);
      setDirError(null);
      try {
        const res = await tenantService.getAllOrganizations(page, 10);
        setAdminDirectory(res.items);
        setDirTotal(res.total);
        setDirTotalPages(res.totalPages);
      } catch (err: any) {
        setDirError(err?.message || 'Unable to load organizations list.');
      } finally {
        setDirLoading(false);
      }
    },
    [isSuperAdmin, dirPage]
  );

  useEffect(() => {
    if (isSuperAdmin) {
      loadAdminDirectory(dirPage);
    }
  }, [isSuperAdmin, dirPage, loadAdminDirectory]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId || !organization) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      toastError('Validation Error', 'Organization name cannot be empty.');
      return;
    }

    const basicFieldsChanged =
      trimmedName !== (organization.name || '') ||
      taxId.trim() !== (organization.taxId || '');

    const prevLoc = organization.location;
    const locationChanged =
      label.trim() !== (prevLoc?.label || 'Main Office') ||
      addressLine1.trim() !== (prevLoc?.addressLine1 || '') ||
      addressLine2.trim() !== (prevLoc?.addressLine2 || '') ||
      landmark.trim() !== (prevLoc?.landmark || '') ||
      city.trim() !== (prevLoc?.city || '') ||
      stateName.trim() !== (prevLoc?.state || '') ||
      postalCode.trim() !== (prevLoc?.postalCode || '') ||
      country.trim() !== (prevLoc?.country || 'India') ||
      longitude.trim() !== (prevLoc?.coordinates ? String(prevLoc.coordinates[0]) : '') ||
      latitude.trim() !== (prevLoc?.coordinates ? String(prevLoc.coordinates[1]) : '');

    if (!basicFieldsChanged && !locationChanged) return;

    setIsSaving(true);
    try {
      let updated: OrganizationTenant;

      // Partial update (PATCH /tenants/{id}) when only scalar profile fields changed
      if (!locationChanged) {
        updated = await tenantService.patchOrganization(organizationId, {
          name: trimmedName,
          taxId: taxId.trim() ? taxId.trim() : null,
        });
      } else {
        // Full update (PUT /tenants/{id}) when address / coordinates changed
        const latNum = Number(latitude);
        const lngNum = Number(longitude);
        if (
          latitude.trim() === '' ||
          longitude.trim() === '' ||
          Number.isNaN(latNum) ||
          Number.isNaN(lngNum) ||
          latNum < -90 ||
          latNum > 90 ||
          lngNum < -180 ||
          lngNum > 180
        ) {
          toastError(
            'Coordinates Required',
            'Please search an address or enter valid latitude/longitude before saving address changes.'
          );
          setIsSaving(false);
          return;
        }

        const nextLocation: OrganizationLocation = {
          label: label.trim() || 'Main Office',
          type: 'Point',
          coordinates: [lngNum, latNum],
          addressLine1: addressLine1.trim(),
          addressLine2: addressLine2.trim() || undefined,
          landmark: landmark.trim() || undefined,
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          country: country.trim(),
          formattedAddress:
            formattedAddress.trim() ||
            [addressLine1.trim(), addressLine2.trim(), city.trim(), stateName.trim(), postalCode.trim(), country.trim()]
              .filter(Boolean)
              .join(', '),
          placeId: placeId.trim() || undefined,
        };

        updated = await tenantService.updateOrganization(organizationId, {
          name: trimmedName,
          taxId: taxId.trim() ? taxId.trim() : null,
          location: nextLocation,
        });
      }

      setOrganization(updated);
      populateForm(updated);
      onOrganizationUpdated?.(updated);
      success('Organization Updated', `"${updated.name}" profile has been saved.`);
    } catch (err: any) {
      toastError('Update Failed', err?.message || 'Unable to update organization profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFindNearby = async () => {
    setNearbyError(null);
    setNearbyLoading(true);
    try {
      let lng = Number(longitude);
      let lat = Number(latitude);

      if (!longitude.trim() || !latitude.trim() || Number.isNaN(lng) || Number.isNaN(lat)) {
        const gps = await detectLocation();
        if (!gps) {
          setNearbyError(
            gpsError?.message ||
              'Location permission was denied or unavailable. Enter office coordinates or search your address first.'
          );
          setNearbyLoading(false);
          return;
        }
        lng = gps.longitude;
        lat = gps.latitude;
      }

      const found = await tenantService.findNearbyOrganizations({
        longitude: lng,
        latitude: lat,
        radiusInMeters: nearbyRadiusMeters,
      });
      setNearbyOrganizations(found);
    } catch (err: any) {
      setNearbyError(err?.message || 'Could not search nearby organizations.');
    } finally {
      setNearbyLoading(false);
    }
  };

  const handleConfirmDeleteOrganization = async () => {
    if (!orgToDelete || !isSuperAdmin) return;
    setIsDeletingOrg(true);
    try {
      await tenantService.deleteOrganization(orgToDelete.id);
      success('Organization Soft-Deleted', `"${orgToDelete.name}" has been deactivated.`);
      setOrgToDelete(null);
      await loadAdminDirectory(dirPage);
    } catch (err: any) {
      toastError('Delete Failed', err?.message || 'Could not remove this organization.');
    } finally {
      setIsDeletingOrg(false);
    }
  };

  const handleUseGpsForOffice = async () => {
    const gps = await detectLocation();
    if (!gps) {
      toastError(
        'Location Unavailable',
        gpsError?.message || 'Could not access your current GPS location.'
      );
      return;
    }
    setLatitude(gps.latitude.toFixed(6));
    setLongitude(gps.longitude.toFixed(6));
    try {
      const rev = await locationService.reverseGeocode(gps.latitude, gps.longitude);
      if (rev.address?.street) setAddressLine1(rev.address.street);
      if (rev.address?.city) setCity(rev.address.city);
      if (rev.address?.state) setStateName(rev.address.state);
      if (rev.address?.pincode) setPostalCode(rev.address.pincode);
      if (rev.address?.country) setCountry(rev.address.country);
      if (rev.formatted_address || rev.address?.formatted_address) {
        setFormattedAddress(rev.formatted_address || rev.address.formatted_address);
      }
      if (rev.provider_place_id) setPlaceId(rev.provider_place_id);
    } catch {
      // coordinates alone still valid
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-luxury space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-primary font-serif tracking-wider flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 shrink-0">
              <Building2 className="w-4 h-4 text-primary" />
            </span>
            <div>
              <h3 className="font-serif text-2xl font-normal text-foreground">
                Organization Profile
              </h3>
              <p className="text-xs text-muted">
                Manage your registered hospitality business name, tax details, and main office address
              </p>
            </div>
          </div>

          {organization && (
            <div className="flex items-center gap-2">
              <Badge
                variant={organization.status === 'ACTIVE' ? 'success' : 'warning'}
                size="sm"
              >
                {organization.status || 'ACTIVE'}
              </Badge>
              <Badge variant="gold" size="sm" className="gap-1">
                <CreditCard className="w-3 h-3" />
                <span>{organization.billingMode || 'SAAS'}</span>
              </Badge>
            </div>
          )}
        </div>

        {!organizationId ? (
          <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border text-xs text-muted">
            {fallbackOrganizationName ? (
              <span>
                Active workspace: <strong className="text-foreground">{fallbackOrganizationName}</strong>. Extended organization address management becomes available once your organization profile is linked.
              </span>
            ) : (
              <span>No organization profile is currently attached to this session.</span>
            )}
          </div>
        ) : isLoading ? (
          <div className="space-y-4">
            <LoadingSkeleton className="h-10 w-full rounded-xl" />
            <LoadingSkeleton className="h-10 w-full rounded-xl" />
            <LoadingSkeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : loadError ? (
          <div className="p-5 rounded-xl bg-surface-secondary/60 border border-border space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-muted">
              <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-foreground">
                  Organization Profile Service Not Linked for This Session
                </p>
                <p className="leading-relaxed">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadOrganizationProfile}
              className="gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Organization Lookup</span>
            </Button>
          </div>
        ) : organization ? (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Organization Name *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Tax / GST Registration ID"
                placeholder="Optional tax registration number"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
              />
            </div>

            {/* Read-only Billing Mode & Status for Owners */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-surface-secondary/50 border border-border space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                  Billing Mode
                </span>
                <p className="font-medium text-foreground">{organization.billingMode || 'SAAS'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-surface-secondary/50 border border-border space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                  Organization Status
                </span>
                <p className="font-medium text-foreground">{organization.status || 'ACTIVE'}</p>
              </div>
            </div>

            {/* Address Section */}
            <div className="pt-2 border-t border-border/70 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-primary" />
                  Main Office Address
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseGpsForOffice}
                  disabled={gpsLoading}
                  className="gap-1.5 h-7 text-xs"
                >
                  <Navigation className="w-3.5 h-3.5 text-primary" />
                  <span>{gpsLoading ? 'Locating...' : 'Detect GPS Address'}</span>
                </Button>
              </div>

              <LocationSearch
                query={geoQuery}
                onQueryChange={setGeoQuery}
                suggestions={suggestions}
                isLoading={isSearchingGeo}
                error={geoSearchError}
                placeholder="Search to update main office address..."
                onSelect={(item) => {
                  const addr = item.address;
                  setAddressLine1(addr?.street || addr?.locality || item.display_name.split(',')[0] || '');
                  setCity(addr?.city || '');
                  setStateName(addr?.state || '');
                  setPostalCode(addr?.pincode || '');
                  setCountry(addr?.country || 'India');
                  setFormattedAddress(item.formatted_address || item.display_name || '');
                  setPlaceId(item.provider_place_id || '');
                  setLatitude(Number(item.latitude).toFixed(6));
                  setLongitude(Number(item.longitude).toFixed(6));
                  setGeoQuery(item.formatted_address || item.display_name || '');
                }}
                onRetry={retryGeoSearch}
                onClear={clearGeoSearch}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Location Name"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
                <Input
                  label="Landmark"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Address Line 1"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                />
                <Input
                  label="Address Line 2"
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                <Input
                  label="State"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                />
                <Input
                  label="Postal Code"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
                <Input
                  label="Country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-border/80 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowNearby((p) => !p)}
                className="gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-primary" />
                <span>{showNearby ? 'Hide Nearby Lookup' : 'Nearby Organizations'}</span>
              </Button>

              <Button
                type="submit"
                variant="primary"
                isLoading={isSaving}
                disabled={isSaving}
                className="gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>Save Organization Profile</span>
              </Button>
            </div>
          </form>
        ) : null}

        {/* Optional Nearby Organizations Utility */}
        {showNearby && (
          <div className="pt-4 border-t border-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-medium text-foreground">
                  Discover Nearby Organizations
                </h4>
                <p className="text-[11px] text-muted">
                  Searches business offices near your coordinates (separate from restaurant dining branches).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Radius in meters"
                  value={nearbyRadiusMeters}
                  onChange={(e) => setNearbyRadiusMeters(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-lg bg-surface-secondary border border-border text-xs text-foreground"
                >
                  <option value={1000}>1 km</option>
                  <option value={5000}>5 km</option>
                  <option value={10000}>10 km</option>
                  <option value={25000}>25 km</option>
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleFindNearby}
                  isLoading={nearbyLoading}
                >
                  Search Nearby
                </Button>
              </div>
            </div>

            {nearbyError && (
              <p className="text-xs text-danger">{nearbyError}</p>
            )}

            {nearbyOrganizations && (
              <div className="space-y-2">
                {nearbyOrganizations.length === 0 ? (
                  <p className="text-xs text-muted">
                    No nearby organizations found within {nearbyRadiusMeters} meters.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {nearbyOrganizations.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-surface-secondary/50 border border-border text-xs space-y-0.5"
                      >
                        <p className="font-medium text-foreground">{item.name}</p>
                        <p className="text-muted">
                          {item.location?.city || item.location?.formattedAddress || item.status}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Platform Admin Organizations Directory & Soft Delete (Strictly Super-Admin Only) */}
      {isSuperAdmin && (
        <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-luxury space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <div>
                <h3 className="font-serif text-xl text-foreground">
                  Platform Organizations Directory
                </h3>
                <p className="text-xs text-muted">
                  Platform-administrator view across registered organizations ({dirTotal} total)
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadAdminDirectory(dirPage)}
              disabled={dirLoading}
              className="gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dirLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>

          {dirError ? (
            <p className="text-xs text-danger">{dirError}</p>
          ) : dirLoading ? (
            <LoadingSkeleton className="h-24 w-full rounded-xl" />
          ) : adminDirectory.length === 0 ? (
            <p className="text-xs text-muted">No organizations returned.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-3">Organization</th>
                      <th className="py-2.5 px-3">City</th>
                      <th className="py-2.5 px-3">Billing</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {adminDirectory.map((org) => (
                      <tr key={org.id}>
                        <td className="py-2.5 px-3 font-medium text-foreground">{org.name}</td>
                        <td className="py-2.5 px-3 text-muted">{org.location?.city || '—'}</td>
                        <td className="py-2.5 px-3">{org.billingMode}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={org.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                            {org.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => setOrgToDelete(org)}
                            className="h-7 px-2 gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Soft Delete</span>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-2 text-xs text-muted">
                <span>
                  Page {dirPage} of {dirTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={dirPage <= 1}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={dirPage >= dirTotalPages}
                    onClick={() => setDirPage((p) => Math.min(dirTotalPages, p + 1))}
                    className="h-7 px-2"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}

          <ConfirmDialog
            isOpen={Boolean(orgToDelete)}
            onClose={() => setOrgToDelete(null)}
            onConfirm={handleConfirmDeleteOrganization}
            title="Soft-Delete Organization"
            description={
              orgToDelete
                ? `Are you sure you want to deactivate "${orgToDelete.name}"? This soft-deletes the organization and restricts all workspace access under it.`
                : ''
            }
            confirmText="Confirm Soft Delete"
            variant="danger"
            isLoading={isDeletingOrg}
          />
        </div>
      )}
    </div>
  );
};
