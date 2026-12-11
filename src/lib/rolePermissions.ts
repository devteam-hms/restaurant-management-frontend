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
  return found?.description || permissionId;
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
