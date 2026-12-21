import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Eye,
  KeyRound,
  Layers,
  Lock,
  Pencil,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import {
  LocationHierarchyBar,
  SelectedLocationContext,
} from '@/components/admin/LocationHierarchyBar';
import { RoleWizardModal } from '@/components/roles/RoleWizardModal';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { TokenStorage } from '@/lib/token-storage';
import { roleService } from '@/services/role.service';
import { userService } from '@/services/user.service';
import { invitationService } from '@/services/invitation.service';
import {
  applyConfiguredServiceScope,
  buildPermissionLookup,
  getPermissionDisplayText,
  toFriendlyPermissionText,
  toFriendlyWorkAreaTitle,
} from '@/lib/rolePermissions';
import { formatDate } from '@/lib/utils';
import { FeatureGroup, Role } from '@/types/role';
import { ManagedUserItem, TenantUser } from '@/types/user';

export const AdminRolesPage: React.FC = () => {
  const { tenant, tenantId: contextTenantId, isLoading: tenantLoading } = useTenant();
  const { success, error: toastError } = useToast();
  const resolvedTenantId =
    tenant?.tenant_id ||
    contextTenantId ||
    TokenStorage.getCurrentTenantId() ||
    TokenStorage.getUser()?.tenant_id ||
    '';

  // Location context
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocationContext | null>(null);

  // Roles & Employees State
  const [roles, setRoles] = useState<Role[]>([]);
  const [employees, setEmployees] = useState<TenantUser[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isReadOnlyRoleView, setIsReadOnlyRoleView] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Dynamic Work Areas / Access Catalog from GET /features
  const [features, setFeatures] = useState<FeatureGroup[]>([]);
  const [featuresLoading, setFeaturesLoading] = useState(true);
  const [featuresError, setFeaturesError] = useState<string | null>(null);

  // View Role Details Modal State
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewingRole, setViewingRole] = useState<Role | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Inline Employee Role Assignment inside Details Modal
  const [assignEmployeeId, setAssignEmployeeId] = useState('');
  const [isAssigningEmployee, setIsAssigningEmployee] = useState(false);

  // Guided Create / Edit Wizard Modal State
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardMode, setWizardMode] = useState<'create' | 'edit'>('create');
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editingRoleUserType, setEditingRoleUserType] = useState<string>('TENANT_USER');
  const [editingRolePermissionDetails, setEditingRolePermissionDetails] = useState<
    Role['permissionDetails']
  >([]);
  const [wizardInitialName, setWizardInitialName] = useState('');
  const [wizardInitialDescription, setWizardInitialDescription] = useState('');
  const [wizardInitialPermissions, setWizardInitialPermissions] = useState<string[]>([]);
  const [isLoadingEditRole, setIsLoadingEditRole] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  // Delete Confirmation State
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFeatures = useCallback(async (forceRefresh = false) => {
    setFeaturesLoading(true);
    setFeaturesError(null);
    try {
      const fetched = await roleService.getAllFeatures({ forceRefresh });
      setFeatures(applyConfiguredServiceScope(fetched));
    } catch (err: any) {
      setFeaturesError(
        err?.message || 'Unable to load available restaurant access options right now.'
      );
    } finally {
      setFeaturesLoading(false);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    setEmployeesLoading(true);
    try {
      const fetchAllPrimaryUsers = async (): Promise<TenantUser[]> => {
        const firstPage = await userService.getAllTenantUsers(1, 50);
        const collected = [...(firstPage.items || [])];
        const maxPages = Math.min(firstPage.totalPages || 1, 5);
        for (let pageNum = 2; pageNum <= maxPages; pageNum += 1) {
          const nextPage = await userService.getAllTenantUsers(pageNum, 50);
          if (!nextPage.items || nextPage.items.length === 0) break;
          collected.push(...nextPage.items);
        }
        return collected;
      };

      const [primaryOutcome, localOutcome] = await Promise.allSettled([
        fetchAllPrimaryUsers(),
        resolvedTenantId
          ? invitationService.getTenantUsers(resolvedTenantId, { page: 1, limit: 100 })
          : Promise.resolve(null),
      ]);

      const primarySucceeded = primaryOutcome.status === 'fulfilled';
      const primaryRawItems = primarySucceeded ? primaryOutcome.value : [];
      const localUsersRes =
        localOutcome.status === 'fulfilled' ? localOutcome.value : null;

      if (!primarySucceeded && !localUsersRes) {
        setEmployees([]);
        return;
      }

      const localByEmail = new Map<string, ManagedUserItem>();
      (localUsersRes?.data || []).forEach((m) => {
        const emailKey = (m.email || '').trim().toLowerCase();
        if (emailKey && !localByEmail.has(emailKey)) {
          localByEmail.set(emailKey, m);
        }
      });

      const primaryItems = primaryRawItems
        .filter((u) => String(u.userType || '').toUpperCase() !== 'END_USER')
        .map((u) => {
          const emailKey = (u.email || '').trim().toLowerCase();
          const localMatch = emailKey ? localByEmail.get(emailKey) : undefined;
          if (!localMatch) return u;
          const localRole = localMatch.custom_role_name || localMatch.role;
          return {
            ...u,
            customRoleId: u.customRoleId || localMatch.custom_role_id || null,
            customRoleName: localMatch.custom_role_name || u.customRoleName || localRole || null,
            roleName: localMatch.custom_role_name || u.roleName || localRole || null,
            restaurantName: u.restaurantName || localMatch.restaurant_name || null,
            branchName: u.branchName || localMatch.branch_name || null,
          };
        });

      const seenEmails = new Set(
        primaryItems.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
      );

      const localAcceptedEmployees: TenantUser[] = (localUsersRes?.data || [])
        .filter((m) => {
          const emailKey = (m.email || '').trim().toLowerCase();
          if (!emailKey || seenEmails.has(emailKey)) return false;
          const roleUpper = (m.role || '').trim().toUpperCase();
          if (roleUpper === 'END_USER' || roleUpper === 'CUSTOMER') return false;
          if (primarySucceeded && roleUpper === 'OWNER') return false;
          if (m.invitation_status !== 'ACCEPTED') return false;
          seenEmails.add(emailKey);
          return true;
        })
        .map((m) => {
          const parts = (m.name || m.email || 'Employee').trim().split(/\s+/);
          return {
            id: m.user_id,
            email: m.email,
            firstName: parts[0] || '',
            lastName: parts.slice(1).join(' '),
            fullName: m.name || m.email,
            userType: 'TENANT_USER',
            customRoleId: m.custom_role_id || null,
            customRoleName: m.custom_role_name || m.role || null,
            roleName: m.custom_role_name || m.role || null,
            status: m.account_status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
            isActive: m.account_status === 'ACTIVE',
            restaurantName: m.restaurant_name || null,
            branchName: m.branch_name || null,
            tenantId: m.tenant_id,
          };
        });

      setEmployees([...primaryItems, ...localAcceptedEmployees]);
    } catch {
      setEmployees([]);
    } finally {
      setEmployeesLoading(false);
    }
  }, [resolvedTenantId]);

  const loadRoles = useCallback(
    async (silent = false) => {
      if (!resolvedTenantId) {
        return;
      }

      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setLoadError(null);
      setIsReadOnlyRoleView(false);

      try {
        const fetchedRoles = await roleService.getAllTenantRoles(resolvedTenantId || undefined);
        setRoles(fetchedRoles);
      } catch (err: any) {
        const message = err?.message || 'Unable to fetch your job roles right now.';
        const isAccessDenied = /access\s*denied|permission|403/i.test(message);
        if (isAccessDenied && resolvedTenantId) {
          try {
            const localRes = await invitationService.getTenantUsers(resolvedTenantId, {
              page: 1,
              limit: 100,
            });
            const derivedRoles = new Map<string, Role>();
            (localRes.data || []).forEach((m) => {
              const roleName = (m.custom_role_name || m.role || '').trim();
              if (!roleName) return;
              const roleId = m.custom_role_id || roleName;
              if (!derivedRoles.has(roleId)) {
                derivedRoles.set(roleId, {
                  id: roleId,
                  name: roleName,
                  description: `Assigned team role (${roleName})`,
                  userType: 'TENANT_USER',
                  permissions: [],
                  tenantId: resolvedTenantId,
                });
              }
            });
            setRoles(Array.from(derivedRoles.values()));
            setIsReadOnlyRoleView(true);
            setLoadError(null);
            return;
          } catch {
            // Fall through to standard error display if local fallback also fails
          }
        }
        setLoadError(message);
        if (silent) {
          toastError('Refresh Failed', message);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [resolvedTenantId, toastError]
  );

  useEffect(() => {
    if (tenantLoading || !resolvedTenantId) return;
    void loadRoles(false);
  }, [tenantLoading, resolvedTenantId, loadRoles]);

  useEffect(() => {
    if (tenantLoading || !resolvedTenantId) return;
    void loadFeatures(false);
    void loadEmployees();
  }, [tenantLoading, resolvedTenantId, loadFeatures, loadEmployees]);

  const handleRefreshAll = () => {
    loadRoles(true);
    loadFeatures(true);
    loadEmployees();
  };

  // Refresh role & employee lists cleanly when restaurant or branch selection changes
  const handleLocationChange = useCallback((loc: SelectedLocationContext) => {
    setSelectedLocation((prev) => {
      if (
        prev &&
        prev.restaurantId === loc.restaurantId &&
        prev.branchId === loc.branchId &&
        prev.restaurant?.restaurant_name === loc.restaurant?.restaurant_name &&
        prev.branch?.branch_name === loc.branch?.branch_name
      ) {
        return prev;
      }
      return loc;
    });
  }, []);

  const selectedLocationLabel = useMemo(() => {
    if (!selectedLocation?.restaurant) return undefined;
    const branchPart = selectedLocation.branch ? ` - ${selectedLocation.branch.branch_name}` : '';
    return `${selectedLocation.restaurant.restaurant_name}${branchPart}`;
  }, [selectedLocation]);

  const permissionLookup = useMemo(() => {
    const roleMeta = [
      ...(viewingRole?.permissionDetails || []),
      ...roles.flatMap((r) => r.permissionDetails || []),
    ];
    return buildPermissionLookup(features, roleMeta);
  }, [features, roles, viewingRole]);

  // Map roleId -> employees assigned to that role
  const employeesByRoleId = useMemo(() => {
    const map = new Map<string, TenantUser[]>();
    const roleIdSet = new Set(roles.map((r) => r.id));
    const roleIdByName = new Map<string, string>();
    roles.forEach((r) => {
      const normalized = r.name.trim().toLowerCase();
      if (normalized && !roleIdByName.has(normalized)) {
        roleIdByName.set(normalized, r.id);
      }
    });

    employees.forEach((emp) => {
      const directRoleId = emp.customRoleId?.trim();
      const roleNameKey = (emp.customRoleName || emp.roleName || '').trim().toLowerCase();
      const resolvedRoleId =
        (directRoleId && roleIdSet.has(directRoleId) ? directRoleId : null) ||
        (roleNameKey ? roleIdByName.get(roleNameKey) ?? null : null) ||
        directRoleId ||
        null;
      if (!resolvedRoleId) return;
      const list = map.get(resolvedRoleId) || [];
      list.push(emp);
      map.set(resolvedRoleId, list);
    });
    return map;
  }, [employees, roles]);

  const totalAssignedEmployees = useMemo(() => {
    const assignedEmployeeIds = new Set<string>();
    employeesByRoleId.forEach((list) => {
      list.forEach((emp) => assignedEmployeeIds.add(emp.id));
    });
    employees.forEach((emp) => {
      if (assignedEmployeeIds.has(emp.id)) return;
      const roleLabel = (emp.customRoleName || emp.roleName || '').trim().toUpperCase();
      if (
        emp.customRoleId ||
        (roleLabel && !['OWNER', 'END_USER', 'CUSTOMER'].includes(roleLabel))
      ) {
        assignedEmployeeIds.add(emp.id);
      }
    });
    return assignedEmployeeIds.size;
  }, [employeesByRoleId, employees]);

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        role.description.toLowerCase().includes(q) ||
        role.permissions.some((permId) =>
          getPermissionDisplayText(permId, permissionLookup).toLowerCase().includes(q)
        ) ||
        (employeesByRoleId.get(role.id) || []).some((emp) =>
          emp.fullName.toLowerCase().includes(q)
        )
    );
  }, [roles, searchQuery, permissionLookup, employeesByRoleId]);

  const handleOpenCreateWizard = () => {
    setWizardMode('create');
    setEditingRoleId(null);
    setEditingRoleUserType('TENANT_USER');
    setEditingRolePermissionDetails([]);
    setWizardInitialName('');
    setWizardInitialDescription('');
    setWizardInitialPermissions([]);
    setWizardError(null);
    setWizardOpen(true);
    if (features.length === 0 && !featuresLoading) {
      loadFeatures(false);
    }
  };

  const handleOpenEditWizard = async (role: Role) => {
    setWizardMode('edit');
    setEditingRoleId(role.id);
    setEditingRoleUserType(role.userType || 'TENANT_USER');
    setEditingRolePermissionDetails(role.permissionDetails || []);
    setWizardInitialName(role.name);
    setWizardInitialDescription(role.description);
    setWizardInitialPermissions(role.permissions || []);
    setWizardError(null);
    setIsLoadingEditRole(true);
    setWizardOpen(true);

    try {
      const freshRole = await roleService.getRoleById(role.id, resolvedTenantId || undefined);
      setEditingRoleUserType(freshRole.userType || 'TENANT_USER');
      setEditingRolePermissionDetails(freshRole.permissionDetails || []);
      setWizardInitialName(freshRole.name);
      setWizardInitialDescription(freshRole.description || '');
      setWizardInitialPermissions(freshRole.permissions || []);
    } catch (err: any) {
      const msg = err?.message || 'Unable to load role details for editing.';
      setWizardError(msg);
      toastError('Role Load Failed', msg);
    } finally {
      setIsLoadingEditRole(false);
    }
  };

  const handleOpenDetailsModal = async (role: Role) => {
    setViewModalOpen(true);
    setViewingRole(role);
    setDetailsError(null);
    setAssignEmployeeId('');
    setIsLoadingDetails(true);

    try {
      const freshRole = await roleService.getRoleById(role.id, resolvedTenantId || undefined);
      setViewingRole(freshRole);
    } catch (err: any) {
      setDetailsError(err?.message || 'Could not load complete job role details.');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleWizardSubmit = async (values: {
    name: string;
    description: string;
    permissions: string[];
  }) => {
    setWizardError(null);
    setIsSubmitting(true);

    try {
      if (wizardMode === 'create') {
        await roleService.createRole({
          name: values.name,
          description: values.description,
          userType: 'TENANT_USER',
          permissions: values.permissions,
        });
        success(
          'Job Role Saved',
          `"${values.name}" is ready with ${values.permissions.length} access option(s) and can now be assigned to employees.`
        );
      } else if (editingRoleId) {
        await roleService.updateRole(editingRoleId, {
          name: values.name,
          description: values.description,
          userType: editingRoleUserType || 'TENANT_USER',
          permissions: values.permissions,
        });
        success('Job Role Updated', `"${values.name}" has been updated.`);
      }

      setWizardOpen(false);
      await loadRoles(true);
    } catch (err: any) {
      const msg = err?.message || 'Unable to save job role.';
      setWizardError(msg);
      toastError(wizardMode === 'create' ? 'Could Not Create Role' : 'Could Not Update Role', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!roleToDelete) return;
    setIsDeleting(true);

    try {
      await roleService.deleteRole(roleToDelete.id);
      success('Job Role Deleted', `"${roleToDelete.name}" has been removed.`);
      if (viewingRole?.id === roleToDelete.id) {
        setViewModalOpen(false);
        setViewingRole(null);
      }
      setRoleToDelete(null);
      await loadRoles(true);
    } catch (err: any) {
      toastError('Delete Failed', err?.message || 'Could not delete the selected job role.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAssignEmployeeToViewedRole = async () => {
    if (!viewingRole || !assignEmployeeId) return;
    setIsAssigningEmployee(true);
    try {
      await userService.updateTenantUser(assignEmployeeId, {
        customRoleId: viewingRole.id,
      });
      const assignedEmp = employees.find((e) => e.id === assignEmployeeId);
      success(
        'Employee Assigned',
        `${assignedEmp?.fullName || 'Employee'} now has the "${viewingRole.name}" job role.`
      );
      setAssignEmployeeId('');
      await loadEmployees();
    } catch (err: any) {
      toastError('Assignment Failed', err?.message || 'Could not assign employee to this role.');
    } finally {
      setIsAssigningEmployee(false);
    }
  };

  const groupedViewingAccess = useMemo(() => {
    if (!viewingRole) return [];
    const groups = new Map<string, string[]>();
    viewingRole.permissions.forEach((permId) => {
      const meta = permissionLookup.get(permId);
      const areaTitle = toFriendlyWorkAreaTitle(meta?.featureDisplayName, meta?.featureKey);
      const label = toFriendlyPermissionText(meta?.description, permId);
      const list = groups.get(areaTitle) || [];
      list.push(label);
      groups.set(areaTitle, list);
    });
    return Array.from(groups.entries());
  }, [viewingRole, permissionLookup]);

  const unassignedToViewedRoleEmployees = useMemo(() => {
    if (!viewingRole) return [];
    return employees.filter((e) => e.customRoleId !== viewingRole.id);
  }, [employees, viewingRole]);

  return (
    <div className="space-y-8 pb-12">
      <AdminTopbar
        title="Roles & Permissions"
        subtitle="Create custom job roles for your restaurant team and choose exactly what employees can access."
        actions={
          <div className="flex items-center gap-3">
            {!isReadOnlyRoleView && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenCreateWizard}
                className="gap-1.5 shadow-gold-glow"
              >
                <Plus className="w-4 h-4" />
                <span>Create Role</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Restaurant & Branch Location Context */}
        <LocationHierarchyBar
          subtitle="Choose restaurant and branch context while organizing your team job roles"
          onChange={handleLocationChange}
        />

        {isReadOnlyRoleView && (
          <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-foreground flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-warning shrink-0" />
            <span>
              Read-only view: your assigned job role does not have full role management permissions, so assigned team roles are shown here.
            </span>
          </div>
        )}

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Job Roles</span>
              <ShieldCheck className="w-4 h-4 text-primary" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
              {isLoading ? '—' : roles.length}
            </div>
            <p className="text-[10px] text-muted">Custom roles configured for your organization</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">
                Assigned Team Members
              </span>
              <Users className="w-4 h-4 text-warning" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
              {isLoading || employeesLoading ? '—' : totalAssignedEmployees}
            </div>
            <p className="text-[10px] text-muted">Employees linked to custom job roles</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Work Areas</span>
              <Layers className="w-4 h-4 text-success" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-success">
              {featuresLoading ? '—' : features.length}
            </div>
            <p className="text-[10px] text-muted">
              {featuresLoading
                ? 'Loading restaurant work areas...'
                : 'Restaurant operations ready for role customization'}
            </p>
          </Card>
        </div>

        {/* Search & Toolbar */}
        <Card elevation="glass" className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search job roles by name, employee, or access..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-2xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span>
                Showing <strong className="text-foreground">{filteredRoles.length}</strong> of{' '}
                <strong className="text-foreground">{roles.length}</strong> job roles
              </span>
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchQuery('')}
                  className="text-xs"
                >
                  Clear
                </Button>
              )}
              <Link
                to="/admin/users"
                className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Team Management</span>
              </Link>
            </div>
          </div>
        </Card>

        {/* Loading State */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((item) => (
              <Card key={item} elevation="glass" className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 flex-1">
                    <LoadingSkeleton className="h-5 w-40" />
                    <LoadingSkeleton className="h-3.5 w-24" />
                  </div>
                  <LoadingSkeleton className="h-6 w-20 rounded-full" />
                </div>
                <LoadingSkeleton className="h-10 w-full" />
                <div className="flex flex-wrap gap-1.5">
                  <LoadingSkeleton className="h-5 w-20 rounded-full" />
                  <LoadingSkeleton className="h-5 w-24 rounded-full" />
                </div>
              </Card>
            ))}
          </div>
        ) : loadError ? (
          <Card elevation="glass" className="p-8 text-center space-y-4 border-danger/30 bg-danger/5">
            <div className="w-12 h-12 rounded-2xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-lg mx-auto">
              <h3 className="font-serif text-xl text-foreground">Unable to Load Job Roles</h3>
              <p className="text-xs text-muted leading-relaxed">{loadError}</p>
            </div>
            <Button variant="primary" size="sm" onClick={() => loadRoles(false)} className="gap-1.5">
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          </Card>
        ) : filteredRoles.length === 0 ? (
          <Card elevation="glass" className="p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/25 text-primary flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="font-serif text-2xl text-foreground font-normal">
                {roles.length === 0 ? 'No Custom Job Roles Yet' : 'No Matching Job Roles'}
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                {roles.length === 0
                  ? 'Create clear job roles for your restaurant team such as Kitchen Supervisor, Billing Manager, or Cashier.'
                  : 'Try adjusting your search keywords to view all available job roles.'}
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-1">
              {roles.length === 0 ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenCreateWizard}
                  className="gap-1.5 shadow-gold-glow"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Job Role</span>
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              )}
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredRoles.map((role) => {
              const assignedEmployees = employeesByRoleId.get(role.id) || [];
              const displayedAccess = role.permissions.slice(0, 5);
              const overflowCount = Math.max(0, role.permissions.length - displayedAccess.length);

              return (
                <Card
                  key={role.id}
                  elevation="glass"
                  className="p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-serif text-xl text-foreground font-medium truncate">
                            {role.name}
                          </h3>
                          {role.isSystem && (
                            <Badge variant="outline" size="sm" className="gap-1">
                              <Lock className="w-3 h-3" /> Default
                            </Badge>
                          )}
                        </div>
                      </div>

                      <Badge variant="gold" size="sm" className="shrink-0">
                        {assignedEmployees.length}{' '}
                        {assignedEmployees.length === 1 ? 'Employee' : 'Employees'}
                      </Badge>
                    </div>

                    <p className="text-xs text-muted leading-relaxed min-h-[2.25rem] line-clamp-2">
                      {role.description || 'Custom job role configured for your restaurant team.'}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="uppercase tracking-wider text-muted font-medium">
                          Allowed Access
                        </span>
                        <span className="text-primary font-semibold flex items-center gap-1">
                          <KeyRound className="w-3 h-3" />
                          {role.permissions.length} options
                        </span>
                      </div>

                      {role.permissions.length === 0 ? (
                        <p className="text-[11px] italic text-muted">No access options chosen.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {displayedAccess.map((permId) => (
                            <span
                              key={permId}
                              className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-surface-secondary border border-border text-foreground/90"
                            >
                              {getPermissionDisplayText(permId, permissionLookup)}
                            </span>
                          ))}
                          {overflowCount > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-primary/10 border border-primary/25 text-primary font-medium">
                              +{overflowCount} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {assignedEmployees.length > 0 && (
                      <div className="pt-2 border-t border-border/60">
                        <span className="text-[10px] uppercase tracking-wider text-muted font-medium block mb-1">
                          Assigned Team
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {assignedEmployees.slice(0, 3).map((emp) => (
                            <span
                              key={emp.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-surface-secondary text-foreground"
                            >
                              {emp.fullName}
                            </span>
                          ))}
                          {assignedEmployees.length > 3 && (
                            <span className="text-[11px] text-muted self-center">
                              +{assignedEmployees.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted">
                      {role.updatedAt
                        ? `Updated ${formatDate(role.updatedAt)}`
                        : role.createdAt
                          ? `Created ${formatDate(role.createdAt)}`
                          : 'Ready to assign'}
                    </span>

                    {!isReadOnlyRoleView && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenDetailsModal(role)}
                          className="px-2.5 text-xs gap-1"
                          title="View job role details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEditWizard(role)}
                          className="px-2.5 text-xs gap-1"
                          title="Edit job role"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>

                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => setRoleToDelete(role)}
                          className="px-2.5 text-xs gap-1"
                          title="Delete job role"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Role Details & Quick Employee Assignment Modal */}
      <Modal
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewingRole(null);
          setDetailsError(null);
        }}
        title={viewingRole ? viewingRole.name : 'Job Role Details'}
        subtitle="See what employees in this role can access and who is assigned to it."
        maxWidth="lg"
      >
        {isLoadingDetails ? (
          <div className="space-y-4 py-4">
            <LoadingSkeleton className="h-6 w-48" />
            <LoadingSkeleton className="h-16 w-full" />
            <LoadingSkeleton className="h-32 w-full" />
          </div>
        ) : viewingRole ? (
          <div className="space-y-5">
            {detailsError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{detailsError}</span>
              </div>
            )}

            <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-serif text-xl text-foreground">{viewingRole.name}</h4>
                  <p className="text-xs text-muted mt-1 leading-relaxed">
                    {viewingRole.description || 'No description provided for this job role.'}
                  </p>
                </div>
                <Badge variant="gold" size="sm">
                  {viewingRole.permissions.length} access option
                  {viewingRole.permissions.length === 1 ? '' : 's'}
                </Badge>
              </div>
            </div>

            {/* Assigned Employees & Quick Assign */}
            <div className="p-4 rounded-xl bg-surface-secondary/30 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider font-medium text-foreground">
                  Assigned Employees ({(employeesByRoleId.get(viewingRole.id) || []).length})
                </span>
                <Link to="/admin/users" className="text-xs text-primary hover:underline">
                  Manage in Team Management
                </Link>
              </div>

              {(employeesByRoleId.get(viewingRole.id) || []).length === 0 ? (
                <p className="text-xs text-muted">
                  No employees are currently assigned to this job role.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(employeesByRoleId.get(viewingRole.id) || []).map((emp) => (
                    <span
                      key={emp.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-surface border border-border text-foreground"
                    >
                      <span>{emp.fullName}</span>
                      <span className="text-muted text-[11px]">({emp.email})</span>
                    </span>
                  ))}
                </div>
              )}

              {unassignedToViewedRoleEmployees.length > 0 && (
                <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={assignEmployeeId}
                    onChange={(e) => setAssignEmployeeId(e.target.value)}
                    aria-label="Select employee to assign role"
                    className="flex-1 px-3 py-2 bg-surface border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-primary/60"
                  >
                    <option value="">Assign another employee to this role...</option>
                    {unassignedToViewedRoleEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.email})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAssignEmployeeToViewedRole}
                    disabled={!assignEmployeeId || isAssigningEmployee}
                    className="gap-1.5 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isAssigningEmployee ? 'Assigning...' : 'Assign Role'}</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Grouped Allowed Access */}
            <div className="space-y-2.5">
              <h4 className="text-xs uppercase tracking-wider font-medium text-muted">
                Included Access by Work Area
              </h4>

              {groupedViewingAccess.length === 0 ? (
                <div className="p-4 rounded-xl bg-surface-secondary/30 border border-border text-xs text-muted">
                  This job role has no access options selected yet.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {groupedViewingAccess.map(([areaTitle, items]) => (
                    <div
                      key={areaTitle}
                      className="p-3 rounded-xl bg-surface-secondary/30 border border-border space-y-1.5"
                    >
                      <p className="text-xs font-medium text-foreground">{areaTitle}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((text, idx) => (
                          <span
                            key={`${areaTitle}-${idx}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs text-foreground"
                          >
                            <Check className="w-3 h-3 text-success shrink-0" />
                            <span>{text}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = viewingRole;
                  setViewModalOpen(false);
                  handleOpenEditWizard(target);
                }}
                className="gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Job Role</span>
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={() => setViewModalOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Guided 3-Step Role Creation & Editing Wizard */}
      <RoleWizardModal
        isOpen={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setWizardError(null);
        }}
        mode={wizardMode}
        isLoadingRole={isLoadingEditRole}
        isSubmitting={isSubmitting}
        error={wizardError}
        features={features}
        featuresLoading={featuresLoading}
        featuresError={featuresError}
        onRetryFeatures={() => loadFeatures(true)}
        initialName={wizardInitialName}
        initialDescription={wizardInitialDescription}
        initialPermissions={wizardInitialPermissions}
        rolePermissionDetails={editingRolePermissionDetails}
        selectedLocationLabel={selectedLocationLabel}
        onSubmit={handleWizardSubmit}
      />

      {/* Delete Role Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(roleToDelete)}
        onClose={() => setRoleToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Job Role"
        description={
          roleToDelete
            ? `Are you sure you want to delete "${roleToDelete.name}"? Employees using this role may lose their associated access.`
            : ''
        }
        confirmText="Delete Role"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
