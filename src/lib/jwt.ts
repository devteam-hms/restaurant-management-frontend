export function parseJwtPayload(token: string | null | undefined): Record<string, any> | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function extractTenantClaimsFromToken(token: string | null | undefined): {
  tenantId: string | null;
  tenantName: string | null;
} {
  const payload = parseJwtPayload(token);
  if (!payload) {
    return { tenantId: null, tenantName: null };
  }

  const rawId =
    payload.tenantId ??
    payload.tenant_id ??
    payload.organizationId ??
    payload.organization_id ??
    payload.org_id ??
    payload.tenant?.id ??
    null;

  const rawName =
    payload.tenantName ??
    payload.tenant_name ??
    payload.organizationName ??
    payload.tenant?.name ??
    null;

  return {
    tenantId: typeof rawId === 'string' && rawId.trim() ? rawId.trim() : null,
    tenantName: typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null,
  };
}
