import React, { useState, useEffect } from 'react';
import {
  Building2,
  UserCheck,
  AlertCircle,
  RefreshCw,
  Award,
  Save,
  Palette,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { BRAND_PRESETS, useTheme } from '@/context/ThemeContext';
import { loyaltyService } from '@/services/loyalty.service';
import { restaurantService } from '@/services/restaurant.service';
import { RestaurantItem } from '@/types/restaurant';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { OrganizationProfileSection } from '@/components/tenant/OrganizationProfileSection';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { toast } from '@/utils/toast';
import { extractErrorMessage } from '@/utils/apiError';

export const AdminSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const { tenant, tenantId, isLoading, error, refreshTenant, updateTenant } = useTenant();
  const { brandPreset, customAccentHex, setBrandPreset, setCustomAccentHex } = useTheme();

  const [tenantName, setTenantName] = useState('');
  const [tenantDescription, setTenantDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Loyalty Policy Configuration state
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [selectedLoyaltyRestaurantId, setSelectedLoyaltyRestaurantId] = useState<string>('');
  const [policySourceLabel, setPolicySourceLabel] = useState<string>('');
  const [regBonus, setRegBonus] = useState<number>(100);
  const [pointValueInr, setPointValueInr] = useState<number>(1.0);
  const [minRedeemPts, setMinRedeemPts] = useState<number>(10);
  const [maxRedeemPts, setMaxRedeemPts] = useState<string>('500');
  const [allowCombineDiscounts, setAllowCombineDiscounts] = useState<boolean>(true);
  const [isSavingLoyalty, setIsSavingLoyalty] = useState<boolean>(false);

  // Sync form inputs when authenticated tenant record is loaded or updated
  useEffect(() => {
    if (tenant) {
      setTenantName(tenant.tenant_name || '');
      setTenantDescription(tenant.description || '');
    }
  }, [tenant]);

  useEffect(() => {
    const activeTid = tenant?.tenant_id || tenantId;
    if (!activeTid) return;
    restaurantService
      .getRestaurants({ tenant_id: activeTid, limit: 100 })
      .then((res) => {
        setRestaurants(res.data || []);
      })
      .catch(() => {});
  }, [tenant?.tenant_id, tenantId]);

  useEffect(() => {
    const activeTid = tenant?.tenant_id || tenantId;
    if (!activeTid) return;
    loyaltyService
      .getPolicy({
        tenant_id: activeTid,
        restaurant_id: selectedLoyaltyRestaurantId || undefined,
      })
      .then((pol) => {
        setRegBonus(pol.registration_bonus_points);
        setPointValueInr(pol.point_value_inr);
        setMinRedeemPts(pol.min_redemption_points);
        setMaxRedeemPts(
          pol.max_redemption_points_per_bill !== null &&
            pol.max_redemption_points_per_bill !== undefined
            ? String(pol.max_redemption_points_per_bill)
            : ''
        );
        setAllowCombineDiscounts(pol.allow_combine_with_other_discounts);
        if (selectedLoyaltyRestaurantId) {
          setPolicySourceLabel(
            pol.restaurant_id === selectedLoyaltyRestaurantId && !pol.is_default
              ? 'Custom restaurant policy active'
              : 'Inheriting tenant/default policy until saved for this restaurant'
          );
        } else {
          setPolicySourceLabel(pol.is_default ? 'System default policy' : 'Tenant-wide default policy');
        }
      })
      .catch(() => {});
  }, [tenant?.tenant_id, tenantId, selectedLoyaltyRestaurantId]);

  const handleSaveLoyaltyPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingLoyalty(true);
    try {
      const parsedMax = maxRedeemPts.trim() ? Number(maxRedeemPts) : null;
      const saved = await loyaltyService.upsertPolicy(
        {
          restaurant_id: selectedLoyaltyRestaurantId || null,
          registration_bonus_points: Number(regBonus),
          point_value_inr: Number(pointValueInr),
          min_redemption_points: Number(minRedeemPts),
          max_redemption_points_per_bill: parsedMax,
          allow_combine_with_other_discounts: allowCombineDiscounts,
        },
        tenant?.tenant_id || tenantId || undefined
      );
      const targetRest = restaurants.find((r) => r.restaurant_id === selectedLoyaltyRestaurantId);
      setPolicySourceLabel(
        selectedLoyaltyRestaurantId ? 'Custom restaurant policy active' : 'Tenant-wide default policy'
      );
      toast.success(
        'Loyalty Policy Saved',
        targetRest
          ? `Loyalty policy updated for ${targetRest.restaurant_name} (${saved.registration_bonus_points} registration bonus pts).`
          : `Tenant-wide loyalty policy updated (${saved.registration_bonus_points} registration bonus pts).`
      );
    } catch (err: any) {
      toast.error('Policy Save Failed', err?.message || 'Unable to save loyalty policy');
    } finally {
      setIsSavingLoyalty(false);
    }
  };

  const handleSaveTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantName.trim()) {
      toast.warning('Validation Warning', 'Restaurant or business name cannot be empty.');
      return;
    }

    setIsSaving(true);
    try {
      await updateTenant({
        tenant_name: tenantName.trim(),
        description: tenantDescription.trim() ? tenantDescription.trim() : null,
      });
      toast.success(
        'Organization Settings Saved',
        `Tenant details for "${tenantName.trim()}" have been updated successfully.`
      );
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Failed to save organization changes');
      toast.error('Update Failed', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const hasChanges =
    tenant &&
    (tenantName.trim() !== (tenant.tenant_name || '').trim() ||
      tenantDescription.trim() !== (tenant.description || '').trim());

  return (
    <div className="space-y-8">
      <AdminTopbar
        title="Settings & Organization Profile"
        subtitle="Manage enterprise tenant parameters, Keycloak RBAC identity, and multi-tenant scoping"
      />

      <div className="px-4 sm:px-6 lg:px-8">
        <div className="space-y-6 sm:space-y-8 max-w-5xl mx-auto w-full">
        {/* 0. ENTERPRISE ORGANIZATION PROFILE (GET / PUT / PATCH / Nearby via tenantApiClient) */}
        <OrganizationProfileSection
          organizationId={tenant?.tenant_id || tenantId || null}
          fallbackOrganizationName={tenant?.tenant_name || user?.tenant_name || null}
          isSuperAdmin={Boolean(
            user?.roles?.some((r) => r.toUpperCase() === 'SUPER_ADMIN')
          )}
          onOrganizationUpdated={() => {
            refreshTenant();
          }}
        />

        {/* 1. WORKSPACE BUSINESS DETAILS */}
        {isLoading && !tenant ? (
          /* Loading Skeleton - avoids showing any misleading default tenant name */
          <div className="rounded-2xl border border-border bg-surface p-8 shadow-luxury space-y-6 animate-pulse">
            <div className="flex items-center gap-3 pb-4 border-b border-border/80">
              <div className="w-10 h-10 rounded-full bg-surface-secondary" />
              <div className="space-y-2">
                <div className="w-48 h-5 bg-surface-secondary rounded" />
                <div className="w-64 h-3 bg-surface-secondary rounded" />
              </div>
            </div>
            <div className="space-y-4">
              <div className="w-full h-10 bg-surface-secondary rounded-lg" />
              <div className="w-full h-24 bg-surface-secondary rounded-lg" />
            </div>
          </div>
        ) : error && !tenant ? (
          /* Error State */
          <div className="rounded-2xl border border-danger/30 bg-danger/10 p-8 shadow-luxury text-danger space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-serif text-xl font-medium">Unable to Load Tenant Organization</h3>
                <p className="text-xs opacity-90 mt-1 leading-relaxed">{error}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => refreshTenant()} className="gap-2">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Loading Profile</span>
            </Button>
          </div>
        ) : (
          /* Actual Authenticated Tenant Form */
          <form
            onSubmit={handleSaveTenant}
            className="rounded-2xl border border-border bg-surface p-8 shadow-luxury space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-primary font-serif tracking-wider flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 shrink-0">
                  <Building2 className="w-4 h-4 text-primary" />
                </span>
                <div>
                  <h3 className="font-serif text-2xl font-normal text-foreground">
                    Organization & Tenant Profile
                  </h3>
                  <p className="text-xs text-muted">
                    Multi-tenant business identity reflected on menus, customer invoices, and bills
                  </p>
                </div>
              </div>

              {/* Verified Tenant Scope Badge */}
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-secondary border border-border text-xs">
                  <span className="text-muted text-[11px]">Workspace:</span>
                  <span className="text-primary font-medium">
                    {tenant?.tenant_name || user?.tenant_name || 'Organization Active'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <Input
                label="Tenant Business Name"
                placeholder="e.g., Royal Thali House"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                required
              />

              <div className="space-y-1.5">
                <label className="block text-xs uppercase tracking-wider font-medium text-muted">
                  Executive Overview & Description
                </label>
                <textarea
                  className="w-full bg-surface-secondary text-foreground text-sm rounded-lg p-3 border border-border focus:border-primary focus:outline-none transition-colors"
                  rows={3}
                  placeholder="Describe your restaurant enterprise, culinary specialty, and heritage..."
                  value={tenantDescription}
                  onChange={(e) => setTenantDescription(e.target.value)}
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-border/80">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (tenant) {
                    setTenantName(tenant.tenant_name || '');
                    setTenantDescription(tenant.description || '');
                  }
                }}
                disabled={!hasChanges || isSaving}
              >
                Discard Changes
              </Button>

              <Button
                type="submit"
                variant="primary"
                isLoading={isSaving}
                disabled={!hasChanges || isSaving}
              >
                Save Organization Changes
              </Button>
            </div>
          </form>
        )}

        {/* 2. AUTHENTICATED USER PROFILE (Separated from Tenant Profile) */}
        <div className="rounded-2xl border border-border bg-surface p-8 shadow-luxury space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-border/80">
            <span className="text-xs font-bold text-primary font-serif tracking-wider flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 shrink-0">
              <UserCheck className="w-4 h-4 text-primary" />
            </span>
            <div>
              <h3 className="font-serif text-2xl font-normal text-foreground">
                Logged-In User Profile
              </h3>
              <p className="text-xs text-muted">
                Personal credentials and permissions for the active session operator
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-surface-secondary border border-border space-y-1.5">
              <span className="text-muted block text-[11px] uppercase tracking-wider">Operator Name</span>
              <p className="font-semibold text-foreground text-sm">
                {user?.name || user?.username || 'Executive Operator'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-secondary border border-border space-y-1.5">
              <span className="text-muted block text-[11px] uppercase tracking-wider">Account Email</span>
              <p className="font-mono text-foreground text-sm truncate">
                {user?.email || 'N/A'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-secondary border border-border space-y-1.5">
              <span className="text-muted block text-[11px] uppercase tracking-wider">Assigned Keycloak Roles</span>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {user?.roles && user.roles.length > 0 ? (
                  user.roles.map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-mono text-[11px]"
                    >
                      {r}
                    </span>
                  ))
                ) : (
                  <span className="text-muted font-mono">CUSTOMER, OWNER</span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-secondary border border-border space-y-1.5">
              <span className="text-muted block text-[11px] uppercase tracking-wider">User Subject Identifier</span>
              <p className="font-mono text-muted text-[11px] truncate">
                {user?.id || user?.keycloak_id || 'Verified Keycloak Principal'}
              </p>
            </div>
          </div>
        </div>

        {/* 3.5 BRAND APPEARANCE & PERSONALIZATION */}
        <div className="rounded-2xl border border-border bg-surface p-8 shadow-luxury space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-border/80">
            <span className="text-xs font-bold text-primary font-serif tracking-wider flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 shrink-0">
              <Palette className="w-4 h-4 text-primary" />
            </span>
            <div>
              <h3 className="font-serif text-2xl font-normal text-foreground">
                Brand Color & Theme Style
              </h3>
              <p className="text-xs text-muted">
                Choose a curated hospitality accent or set your own restaurant brand color
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {BRAND_PRESETS.map((preset) => {
              const active = brandPreset === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => setBrandPreset(preset.key)}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'border-primary bg-primary/10 ring-1 ring-primary'
                      : 'border-border bg-surface-secondary hover:border-primary/40'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: preset.hex }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{preset.label}</p>
                    <p className="text-[10px] font-mono text-muted">{preset.hex}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border/60">
            <label className="flex items-center gap-3 text-xs text-foreground cursor-pointer">
              <input
                type="color"
                value={customAccentHex}
                onChange={(e) => setCustomAccentHex(e.target.value)}
                className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent p-0.5"
              />
              <span>
                <strong className="block">Custom Brand Color</strong>
                <span className="text-[11px] text-muted font-mono">
                  {brandPreset === 'custom' ? `Active: ${customAccentHex}` : 'Pick any custom accent hex'}
                </span>
              </span>
            </label>

            {brandPreset !== 'sage' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBrandPreset('sage')}
              >
                Reset to Default
              </Button>
            )}
          </div>
        </div>

        {/* 4. CONFIGURABLE LOYALTY POINTS & REDEMPTION POLICY */}
        <form
          onSubmit={handleSaveLoyaltyPolicy}
          className="rounded-2xl border border-border bg-surface p-8 shadow-luxury space-y-6"
        >
          <div className="flex items-center gap-3 pb-4 border-b border-border/80">
            <span className="text-xs font-bold text-primary font-serif tracking-wider flex items-center justify-center w-9 h-9 rounded-full border border-primary/40 bg-primary/10 shrink-0">
              <Award className="w-4 h-4 text-primary" />
            </span>
            <div>
              <h3 className="font-serif text-2xl font-normal text-foreground">
                Loyalty Points & Redemption Policy
              </h3>
              <p className="text-xs text-muted">
                Configure per-restaurant welcome bonus, point-to-rupee conversion rate, and bill redemption guardrails
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <label className="block text-xs uppercase tracking-wider font-medium text-muted">
                Restaurant Policy Scope
              </label>
              <select
                value={selectedLoyaltyRestaurantId}
                onChange={(e) => setSelectedLoyaltyRestaurantId(e.target.value)}
                className="w-full bg-surface-secondary text-foreground text-sm rounded-xl px-3.5 py-2.5 border border-border focus:border-primary focus:outline-none"
              >
                <option value="">All Restaurants (Tenant Default)</option>
                {restaurants.map((r) => (
                  <option key={r.restaurant_id} value={r.restaurant_id}>
                    {r.restaurant_name}
                  </option>
                ))}
              </select>
            </div>
            {policySourceLabel && (
              <div className="text-xs text-muted pb-2">
                Status:{' '}
                <span className="font-medium text-primary">{policySourceLabel}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Registration Bonus (pts)"
              type="number"
              min={0}
              value={regBonus}
              onChange={(e) => setRegBonus(Number(e.target.value))}
              required
            />
            <Input
              label="1 Point Value (₹ INR)"
              type="number"
              min={0.01}
              step={0.01}
              value={pointValueInr}
              onChange={(e) => setPointValueInr(Number(e.target.value))}
              required
            />
            <Input
              label="Min Redemption (pts)"
              type="number"
              min={1}
              value={minRedeemPts}
              onChange={(e) => setMinRedeemPts(Number(e.target.value))}
              required
            />
            <Input
              label="Max Points / Bill"
              type="number"
              min={1}
              value={maxRedeemPts}
              onChange={(e) => setMaxRedeemPts(e.target.value)}
              placeholder="Unlimited"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowCombineDiscounts}
              onChange={(e) => setAllowCombineDiscounts(e.target.checked)}
              className="rounded border-border text-primary focus:ring-primary"
            />
            <span>Allow combining loyalty points with manual bill discounts</span>
          </label>

          <div className="pt-4 border-t border-border flex justify-end">
            <Button type="submit" variant="primary" size="md" isLoading={isSavingLoyalty} className="gap-2">
              <Save className="w-4 h-4" />
              <span>Save Loyalty Policy</span>
            </Button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
};
