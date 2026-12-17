import { FeatureGroup, FeaturePermission, RolePermission } from '@/types/role';

export interface ResolvedPermissionMeta extends FeaturePermission {
  featureKey?: string;
  featureDisplayName?: string;
  serviceName?: string;
}

/**
 * Build a fast lookup map of permission ID -> backend metadata from live `/features`
 * data (and optional permission metadata attached directly to fetched role records).
 * Contains zero hardcoded feature names, permission IDs, or descriptions.
 */
export function buildPermissionLookup(
  features: FeatureGroup[],
  rolePermissionDetails: RolePermission[] = []
): Map<string, ResolvedPermissionMeta> {
  const map = new Map<string, ResolvedPermissionMeta>();

  features.forEach((feature) => {
    (feature.permissions || []).forEach((perm) => {
      if (!perm.id) return;
      map.set(perm.id, {
        id: perm.id,
        description: perm.description || perm.id,
        featureKey: feature.featureKey,
        featureDisplayName: feature.featureDisplayName,
        serviceName: feature.serviceName,
      });
    });
  });

  rolePermissionDetails.forEach((detail) => {
    if (!detail.id || map.has(detail.id)) return;
    map.set(detail.id, {
      id: detail.id,
      description: detail.description || detail.id,
      featureKey: detail.featureKey,
      featureDisplayName: detail.featureDisplayName,
      serviceName: detail.serviceName,
    });
  });

  return map;
}

/**
 * Resolve a permission identifier to its backend description when available,
 * or return the raw permission ID without inventing static descriptions.
 */
export function getPermissionDisplayText(
  permissionId: string,
  lookup: Map<string, ResolvedPermissionMeta>
): string {
  const found = lookup.get(permissionId);
  return toFriendlyPermissionText(found?.description, permissionId);
}

/**
 * Convert a technical snake_case identifier into Title Case words as a safe fallback
 * when a friendly display name is not supplied by the backend.
 */
function humanizeIdentifier(raw: string): string {
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Translate backend feature names to owner-friendly Work Area titles without
 * hardcoding catalog entries or dropping backend metadata.
 */
export function toFriendlyWorkAreaTitle(
  featureDisplayName?: string,
  featureKey?: string
): string {
  const display = (featureDisplayName || '').trim();
  if (display && !/^[A-Z0-9_]+$/.test(display)) {
    return display;
  }
  const source = display || (featureKey || '').trim();
  if (!source) return 'General Access';
  return humanizeIdentifier(source);
}

/**
 * Translate technical CRUD verbs in permission descriptions/identifiers into
 * simple restaurant-business wording ("Add", "View", "Edit", "Delete") without
 * modifying the actual permission ID sent to the backend API.
 */
export function toFriendlyPermissionText(description?: string, permissionId?: string): string {
  const rawDesc = (description || '').trim();
  const fallbackId = (permissionId || '').trim();

  if (rawDesc && !/^[A-Z0-9_:-]+$/.test(rawDesc)) {
    return rawDesc
      .replace(/^create\b/i, 'Add')
      .replace(/^read\b/i, 'View')
      .replace(/^update\b/i, 'Edit')
      .replace(/^manage\b/i, 'Manage')
      .replace(/^approve\b/i, 'Approve');
  }

  const rawToken = rawDesc || fallbackId;
  if (!rawToken) return 'Access Option';

  const words = humanizeIdentifier(rawToken).split(' ');
  const first = (words[0] || '').toLowerCase();
  if (first === 'create') words[0] = 'Add';
  else if (first === 'read' || first === 'get' || first === 'list' || first === 'fetch') words[0] = 'View';
  else if (first === 'update' || first === 'patch' || first === 'edit') words[0] = 'Edit';

  return words.join(' ');
}

const RMS_DOMAIN_KEYWORDS = [
  'order',
  'menu',
  'dish',
  'kitchen',
  'bill',
  'payment',
  'tax',
  'branch',
  'restaurant',
  'table',
  'qr',
  'customer',
  'guest',
  'staff',
  'employee',
  'team',
  'user',
  'role',
  'inventory',
  'stock',
  'shipment',
  'discount',
  'report',
  'analytics',
  'reservation',
  'rms',
];

export function isRestaurantManagementFeature(feature: FeatureGroup): boolean {
  const key = (feature.featureKey || '').trim().toLowerCase();
  const display = (feature.featureDisplayName || '').trim().toLowerCase();
  return (
    /restaurant\s*manage(m|n)ent/i.test(key) ||
    /restaurant\s*manage(m|n)ent/i.test(display)
  );
}

/**
 * Partition live backend features into Restaurant Work Areas vs Additional Platform Access.
 * When the backend catalog includes a Restaurant Management feature group, only that work
 * area is exposed in the Role Wizard so non-restaurant modules stay hidden.
 */
export function partitionRmsWorkAreas(features: FeatureGroup[]): {
  primaryFeatures: FeatureGroup[];
  otherFeatures: FeatureGroup[];
} {
  const restaurantManagementFeatures = features.filter(isRestaurantManagementFeature);
  if (restaurantManagementFeatures.length > 0) {
    return { primaryFeatures: restaurantManagementFeatures, otherFeatures: [] };
  }

  const allowlist = import.meta.env.VITE_RMS_FEATURE_SERVICES;
  const allowSet =
    typeof allowlist === 'string' && allowlist.trim()
      ? new Set(
          allowlist
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        )
      : null;

  const primaryFeatures: FeatureGroup[] = [];
  const otherFeatures: FeatureGroup[] = [];

  features.forEach((feature) => {
    const svc = (feature.serviceName || '').toLowerCase();
    const featureHaystack = `${feature.featureKey} ${feature.featureDisplayName}`.toLowerCase();

    if (allowSet && allowSet.size > 0) {
      if (allowSet.has(svc)) primaryFeatures.push(feature);
      else otherFeatures.push(feature);
      return;
    }

    const isRmsService = svc.includes('rms') || svc.includes('restaurant');
    const matchesRmsDomain =
      isRmsService || RMS_DOMAIN_KEYWORDS.some((kw) => featureHaystack.includes(kw));
    if (matchesRmsDomain) {
      primaryFeatures.push(feature);
    } else {
      otherFeatures.push(feature);
    }
  });

  // If no feature matched RMS keywords (e.g. a brand new catalog naming scheme),
  // keep everything in primaryFeatures rather than hiding the whole catalog.
  if (primaryFeatures.length === 0 && otherFeatures.length > 0) {
    return { primaryFeatures: features, otherFeatures: [] };
  }

  return { primaryFeatures, otherFeatures };
}

/**
 * Extract unique non-empty serviceName values discovered dynamically from `/features`.
 */
export function extractFeatureServices(features: FeatureGroup[]): string[] {
  const services = new Set<string>();
  features.forEach((feature) => {
    const svc = (feature.serviceName || '').trim();
    if (svc) services.add(svc);
  });
  return Array.from(services).sort((a, b) => a.localeCompare(b));
}

/**
 * Optional allowlist of RMS-applicable `serviceName` values via VITE_RMS_FEATURE_SERVICES.
 * When unset, all backend-returned features are returned untouched without assuming service names.
 */
export function applyConfiguredServiceScope(features: FeatureGroup[]): FeatureGroup[] {
  const rawAllowlist = import.meta.env.VITE_RMS_FEATURE_SERVICES;
  if (!rawAllowlist || typeof rawAllowlist !== 'string' || !rawAllowlist.trim()) {
    return features;
  }

  const allowed = new Set(
    rawAllowlist
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (allowed.size === 0) return features;

  return features.filter((feature) => allowed.has((feature.serviceName || '').trim().toLowerCase()));
}
