import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  RotateCw,
  Eye,
  Pencil,
  Trash2,
  Check,
  AlertCircle,
  Layers,
  KeyRound,
  X,
  Lock,
  Store,
  Building2,
  GitBranch,
} from 'lucide-react';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Input } from '@/components/common/Input';
import { CustomSelect } from '@/components/common/CustomSelect';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { useToast } from '@/context/ToastContext';
import { TokenStorage } from '@/lib/token-storage';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchRestaurants, setSelectedRestaurant } from '@/store/slices/restaurantSlice';
import {
  fetchBranches,
  setSelectedBranch,
  setSelectedBranchId as setReduxSelectedBranchId,
} from '@/store/slices/branchSlice';
import { roleService } from '@/services/role.service';
import {
  applyConfiguredServiceScope,
  buildPermissionLookup,
  extractFeatureServices,
  getPermissionDisplayText,
} from '@/lib/rolePermissions';
import { formatDate } from '@/lib/utils';
import { FeatureGroup, Role } from '@/types/role';

export const AdminRolesPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { success, error: toastError } = useToast();

  // Shared Location Hierarchy Context (Restaurants & Branches)
  const {
    items: restaurants,
    selectedRestaurant: reduxSelectedRestaurant,
    isLoading: loadingRestaurants,
    error: restaurantsError,
  } = useAppSelector((state) => state.restaurants);
  const {
    items: allReduxBranches,
    selectedBranch: reduxSelectedBranch,
    selectedBranchId: reduxSelectedBranchId,
    isLoading: loadingBranches,
    error: branchesError,
  } = useAppSelector((state) => state.branches);

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    () => reduxSelectedRestaurant?.restaurant_id || TokenStorage.getCurrentRestaurantId() || ''
  );
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    () => reduxSelectedBranchId || reduxSelectedBranch?.branch_id || ''
  );
  const fetchedBranchesForRestaurantRef = useRef<string | null>(null);
  const hasAttemptedRestaurantFetchRef = useRef(false);

  // Tenant Roles State
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Dynamic Features Catalog State (from GET /features)
  const [features, setFeatures] = useState<FeatureGroup[]>([]);
  const [featuresLoading, setFeaturesLoading] = useState(true);
  const [featuresError, setFeaturesError] = useState<string | null>(null);
  const [selectedServiceFilter, setSelectedServiceFilter] = useState<string>('ALL');
  const [activeFeatureKey, setActiveFeatureKey] = useState<string>('ALL');

  // View Details Modal State
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewingRole, setViewingRole] = useState<Role | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Create / Edit Modal State
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [isLoadingEditRole, setIsLoadingEditRole] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form Fields
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleUserType, setRoleUserType] = useState<string>('TENANT_USER');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [permissionSearch, setPermissionSearch] = useState('');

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
      setFeaturesError(err?.message || 'Unable to load feature permissions catalog.');
    } finally {
      setFeaturesLoading(false);
    }
  }, []);

  const loadRoles = useCallback(
    async (silent = false) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setLoadError(null);

      try {
        const fetchedRoles = await roleService.getAllTenantRoles();
        setRoles(fetchedRoles);
      } catch (err: any) {
        const message = err?.message || 'Unable to fetch tenant roles.';
        setLoadError(message);
        if (silent) {
          toastError('Refresh Failed', message);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toastError]
  );

  useEffect(() => {
    loadRoles();
    loadFeatures(false);
  }, [loadRoles, loadFeatures]);

  // 1. Load accessible restaurants if not already present in Redux store
  useEffect(() => {
    if (restaurants.length > 0 || loadingRestaurants || hasAttemptedRestaurantFetchRef.current) {
      return;
    }
    hasAttemptedRestaurantFetchRef.current = true;
    dispatch(fetchRestaurants({ page: 1, limit: 100 }))
      .unwrap()
      .catch((err: any) => {
        toastError('Failed to load restaurants', typeof err === 'string' ? err : err?.message || 'Error');
      });
  }, [dispatch, restaurants.length, loadingRestaurants, toastError]);

  // 2. Sync initial or valid selectedRestaurantId against accessible restaurants
  useEffect(() => {
    if (restaurants.length === 0) return;

    const preferredId =
      selectedRestaurantId ||
      reduxSelectedRestaurant?.restaurant_id ||
      TokenStorage.getCurrentRestaurantId() ||
      '';
    const matched =
      restaurants.find((r) => r.restaurant_id === preferredId) || restaurants[0];

    if (matched) {
      if (selectedRestaurantId !== matched.restaurant_id) {
        setSelectedRestaurantId(matched.restaurant_id);
      }
      if (reduxSelectedRestaurant?.restaurant_id !== matched.restaurant_id) {
        dispatch(setSelectedRestaurant(matched));
      }
      if (TokenStorage.getCurrentRestaurantId() !== matched.restaurant_id) {
        TokenStorage.setCurrentRestaurantId(matched.restaurant_id);
      }
    }
  }, [restaurants, selectedRestaurantId, reduxSelectedRestaurant?.restaurant_id, dispatch]);

  // 3. Fetch branches strictly belonging to the selected restaurant
  useEffect(() => {
    if (!selectedRestaurantId) return;
    if (fetchedBranchesForRestaurantRef.current === selectedRestaurantId) return;

    fetchedBranchesForRestaurantRef.current = selectedRestaurantId;
    dispatch(fetchBranches({ restaurant_id: selectedRestaurantId, limit: 100 }))
      .unwrap()
      .catch((err: any) => {
        toastError('Failed to load branches', typeof err === 'string' ? err : err?.message || 'Error');
      });
  }, [dispatch, selectedRestaurantId, toastError]);

  const restaurantBranches = useMemo(() => {
    if (!selectedRestaurantId) return [];
    return allReduxBranches.filter((b) => b.restaurant_id === selectedRestaurantId);
  }, [allReduxBranches, selectedRestaurantId]);

  // 4. Keep selectedBranchId valid for the active restaurant's branches
  useEffect(() => {
    if (!selectedRestaurantId) {
      if (selectedBranchId) setSelectedBranchId('');
      return;
    }

    if (restaurantBranches.length === 0) {
      if (selectedBranchId) {
        setSelectedBranchId('');
        dispatch(setSelectedBranch(null));
        dispatch(setReduxSelectedBranchId(null));
      }
      return;
    }

    const preferredBranchId = selectedBranchId || reduxSelectedBranchId || '';
    const matchedBranch =
      restaurantBranches.find((b) => b.branch_id === preferredBranchId) || restaurantBranches[0];

    if (matchedBranch) {
      if (selectedBranchId !== matchedBranch.branch_id) {
        setSelectedBranchId(matchedBranch.branch_id);
      }
      if (reduxSelectedBranch?.branch_id !== matchedBranch.branch_id) {
        dispatch(setSelectedBranch(matchedBranch));
      }
      if (reduxSelectedBranchId !== matchedBranch.branch_id) {
        dispatch(setReduxSelectedBranchId(matchedBranch.branch_id));
      }
    }
  }, [
    selectedRestaurantId,
    restaurantBranches,
    selectedBranchId,
    reduxSelectedBranch?.branch_id,
    reduxSelectedBranchId,
    dispatch,
  ]);

  const currentRestaurant = useMemo(
    () => restaurants.find((r) => r.restaurant_id === selectedRestaurantId) || null,
    [restaurants, selectedRestaurantId]
  );

  const currentBranch = useMemo(
    () => restaurantBranches.find((b) => b.branch_id === selectedBranchId) || null,
    [restaurantBranches, selectedBranchId]
  );

  const clearTransientRoleDialogs = () => {
    setViewModalOpen(false);
    setViewingRole(null);
    setDetailsError(null);
    setFormModalOpen(false);
    setEditingRoleId(null);
    setFormError(null);
    setRoleToDelete(null);
  };

  const handleRestaurantChange = (newRestaurantId: string) => {
    if (!newRestaurantId || newRestaurantId === selectedRestaurantId) return;

    clearTransientRoleDialogs();
    const matchedRest = restaurants.find((r) => r.restaurant_id === newRestaurantId) || null;
    setSelectedRestaurantId(newRestaurantId);
    dispatch(setSelectedRestaurant(matchedRest));
    TokenStorage.setCurrentRestaurantId(newRestaurantId);

    // Reset branch selection immediately before loading new restaurant's branches
    setSelectedBranchId('');
    dispatch(setSelectedBranch(null));
    dispatch(setReduxSelectedBranchId(null));
    fetchedBranchesForRestaurantRef.current = null;

    loadRoles(true);
  };

  const handleBranchChange = (newBranchId: string) => {
    if (!newBranchId || newBranchId === selectedBranchId) return;

    clearTransientRoleDialogs();
    const matchedBranch = restaurantBranches.find((b) => b.branch_id === newBranchId) || null;
    setSelectedBranchId(newBranchId);
    dispatch(setSelectedBranch(matchedBranch));
    dispatch(setReduxSelectedBranchId(newBranchId));

    loadRoles(true);
  };

  const handleRetryLocations = () => {
    hasAttemptedRestaurantFetchRef.current = true;
    fetchedBranchesForRestaurantRef.current = null;
    dispatch(fetchRestaurants({ page: 1, limit: 100 })).catch(() => {});
    if (selectedRestaurantId) {
      fetchedBranchesForRestaurantRef.current = selectedRestaurantId;
      dispatch(fetchBranches({ restaurant_id: selectedRestaurantId, limit: 100 })).catch(() => {});
    }
  };

  const handleRefreshAll = () => {
    loadRoles(true);
    loadFeatures(true);
    if (selectedRestaurantId) {
      fetchedBranchesForRestaurantRef.current = selectedRestaurantId;
      dispatch(fetchBranches({ restaurant_id: selectedRestaurantId, limit: 100 })).catch(() => {});
    }
  };

  // Lookup map from live /features response + any details attached on roles
  const permissionLookup = useMemo(() => {
    const roleMeta = [
      ...(viewingRole?.permissionDetails || []),
      ...roles.flatMap((r) => r.permissionDetails || []),
    ];
    return buildPermissionLookup(features, roleMeta);
  }, [features, roles, viewingRole]);

  const availableServices = useMemo(() => extractFeatureServices(features), [features]);

  const totalCatalogPermissions = useMemo(() => {
    const ids = new Set<string>();
    features.forEach((f) => f.permissions.forEach((p) => ids.add(p.id)));
    return ids.size;
  }, [features]);

  const uniqueUsedPermissionsCount = useMemo(() => {
    const used = new Set<string>();
    roles.forEach((r) => r.permissions.forEach((p) => used.add(p)));
    return used.size;
  }, [roles]);

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        role.description.toLowerCase().includes(q) ||
        role.userType.toLowerCase().includes(q) ||
        role.permissions.some((permId) => {
          const desc = getPermissionDisplayText(permId, permissionLookup);
          return permId.toLowerCase().includes(q) || desc.toLowerCase().includes(q);
        })
    );
  }, [roles, searchQuery, permissionLookup]);

  // Features matching selected service filter inside the Create/Edit modal
  const serviceFilteredFeatures = useMemo(() => {
    if (selectedServiceFilter === 'ALL') return features;
    return features.filter((f) => f.serviceName === selectedServiceFilter);
  }, [features, selectedServiceFilter]);

  // Features matching selected feature tab + permission search query
  const visibleFeaturesInForm = useMemo(() => {
    const q = permissionSearch.trim().toLowerCase();
    const byFeatureTab =
      activeFeatureKey === 'ALL'
        ? serviceFilteredFeatures
        : serviceFilteredFeatures.filter((f) => f.featureKey === activeFeatureKey);

    if (!q) return byFeatureTab;

    return byFeatureTab
      .map((feature) => {
        const featureMatches =
          feature.featureDisplayName.toLowerCase().includes(q) ||
          feature.featureKey.toLowerCase().includes(q) ||
          feature.serviceName.toLowerCase().includes(q);

        return {
          ...feature,
          permissions: featureMatches
            ? feature.permissions
            : feature.permissions.filter(
                (p) =>
                  p.id.toLowerCase().includes(q) ||
                  p.description.toLowerCase().includes(q)
              ),
        };
      })
      .filter((feature) => feature.permissions.length > 0);
  }, [serviceFilteredFeatures, activeFeatureKey, permissionSearch]);

  // View Role via GET /roles/?id={roleId}
  const handleOpenViewModal = async (role: Role) => {
    setViewingRole(role);
    setDetailsError(null);
    setViewModalOpen(true);
    setIsLoadingDetails(true);

    try {
      const freshRole = await roleService.getRoleById(role.id);
      setViewingRole(freshRole);
    } catch (err: any) {
      setDetailsError(err?.message || 'Unable to load role details.');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  // Open Create Role Modal (reuses cached /features catalog unless failed)
  const handleOpenCreateModal = () => {
    setFormMode('create');
    setEditingRoleId(null);
    setRoleName('');
    setRoleDescription('');
    setRoleUserType('TENANT_USER');
    setSelectedPermissions([]);
    setPermissionSearch('');
    setActiveFeatureKey('ALL');
    setFormError(null);
    setIsLoadingEditRole(false);
    setFormModalOpen(true);

    if (features.length === 0 && !featuresLoading) {
      loadFeatures(false);
    }
  };

  // Open Edit Role Modal via GET /roles/?id={roleId}
  const handleOpenEditModal = async (role: Role) => {
    setFormMode('edit');
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleDescription(role.description);
    setRoleUserType(role.userType || 'TENANT_USER');
    setSelectedPermissions(role.permissions || []);
    setPermissionSearch('');
    setActiveFeatureKey('ALL');
    setFormError(null);
    setFormModalOpen(true);
    setIsLoadingEditRole(true);

    if (features.length === 0 && !featuresLoading) {
      loadFeatures(false);
    }

    try {
      const freshRole = await roleService.getRoleById(role.id);
      setRoleName(freshRole.name);
      setRoleDescription(freshRole.description);
      setRoleUserType(freshRole.userType || 'TENANT_USER');
      setSelectedPermissions(freshRole.permissions || []);
    } catch (err: any) {
      const message = err?.message || 'Failed to load latest role details for editing.';
      setFormError(message);
      toastError('Unable to Load Role', message);
    } finally {
      setIsLoadingEditRole(false);
    }
  };

  const togglePermission = (permissionId: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(permissionId)
        ? prev.filter((item) => item !== permissionId)
        : [...prev, permissionId]
    );
  };

  const toggleFeaturePermissions = (permissionIds: string[]) => {
    if (permissionIds.length === 0) return;
    const allSelected = permissionIds.every((id) => selectedPermissions.includes(id));
    if (allSelected) {
      setSelectedPermissions((prev) => prev.filter((id) => !permissionIds.includes(id)));
    } else {
      setSelectedPermissions((prev) => Array.from(new Set([...prev, ...permissionIds])));
    }
  };

  const handleSelectAllVisiblePermissions = () => {
    const visibleIds = visibleFeaturesInForm.flatMap((f) => f.permissions.map((p) => p.id));
    if (visibleIds.length === 0) return;
    setSelectedPermissions((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const handleClearVisibleOrAllPermissions = () => {
    if (activeFeatureKey === 'ALL' && !permissionSearch.trim() && selectedServiceFilter === 'ALL') {
      setSelectedPermissions([]);
      return;
    }
    const visibleSet = new Set(
      visibleFeaturesInForm.flatMap((f) => f.permissions.map((p) => p.id))
    );
    setSelectedPermissions((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  // Submit Create or Edit Role
  const handleSubmitRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = roleName.trim();
    const trimmedDescription = roleDescription.trim();

    if (!trimmedName) {
      const msg = 'Role name is required.';
      setFormError(msg);
      toastError('Validation Error', msg);
      return;
    }

    if (trimmedName.length < 2) {
      const msg = 'Role name must be at least 2 characters long.';
      setFormError(msg);
      toastError('Validation Error', msg);
      return;
    }

    const duplicate = roles.find(
      (r) =>
        r.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        (formMode === 'create' || r.id !== editingRoleId)
    );
    if (duplicate) {
      const msg = `A role named "${trimmedName}" already exists in your tenant.`;
      setFormError(msg);
      toastError('Duplicate Role Name', msg);
      return;
    }

    if (selectedPermissions.length === 0) {
      const msg = 'Please select at least one permission for this role.';
      setFormError(msg);
      toastError('Permissions Required', msg);
      return;
    }

    setIsSubmitting(true);
    try {
      if (formMode === 'create') {
        await roleService.createRole({
          name: trimmedName,
          description: trimmedDescription,
          userType: 'TENANT_USER',
          permissions: selectedPermissions,
        });
        success(
          'Custom Role Created',
          `Role "${trimmedName}" was created with ${selectedPermissions.length} permission(s).`
        );
      } else if (editingRoleId) {
        await roleService.updateRole(editingRoleId, {
          name: trimmedName,
          description: trimmedDescription,
          userType: roleUserType || 'TENANT_USER',
          permissions: selectedPermissions,
        });
        success('Custom Role Updated', `Role "${trimmedName}" has been updated successfully.`);
      }

      setFormModalOpen(false);
      await loadRoles(true);
    } catch (err: any) {
      const msg = err?.message || 'Unable to save custom role.';
      setFormError(msg);
      toastError(formMode === 'create' ? 'Role Creation Failed' : 'Role Update Failed', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Role via DELETE /roles/tenant/{roleId}
  const handleConfirmDelete = async () => {
    if (!roleToDelete) return;
    setIsDeleting(true);

    try {
      await roleService.deleteRole(roleToDelete.id);
      success('Role Deleted', `Role "${roleToDelete.name}" has been deleted.`);
      if (viewingRole?.id === roleToDelete.id) {
        setViewModalOpen(false);
        setViewingRole(null);
      }
      setRoleToDelete(null);
      await loadRoles(true);
    } catch (err: any) {
      toastError('Delete Failed', err?.message || 'Could not delete the selected role.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <AdminTopbar
        title="Roles & Permissions"
        subtitle="Define custom tenant roles and dynamically assign fine-grained permissions from the backend feature catalog."
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={isLoading || isRefreshing}
              className="gap-1.5"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreateModal}
              className="gap-1.5 shadow-gold-glow"
            >
              <Plus className="w-4 h-4" />
              <span>Create Role</span>
            </Button>
          </div>
        }
      />

      <div className="px-4 sm:px-6 lg:px-8 space-y-6">
        {/* SECTION: Location Hierarchy Selection Navbar */}
        <div className="p-5 rounded-2xl bg-surface border border-border shadow-luxury">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                <Store className="w-5 h-5 text-primary" />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">
                  LOCATION HIERARCHY
                </span>
                <h3 className="font-serif text-lg font-normal text-foreground">
                  Select Restaurant & Branch
                </h3>
                <p className="text-xs text-muted">
                  Choose destination and branch to load or publish dishes
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
              {/* Restaurant Select Dropdown */}
              <div className="w-full sm:w-64">
                <CustomSelect
                  label="RESTAURANT"
                  icon={<Building2 className="w-5 h-5" />}
                  value={selectedRestaurantId}
                  onChange={handleRestaurantChange}
                  disabled={loadingRestaurants || restaurants.length === 0}
                  placeholder={
                    loadingRestaurants
                      ? 'Loading restaurants...'
                      : restaurants.length === 0
                        ? 'No restaurants found'
                        : 'Select Restaurant'
                  }
                  options={restaurants.map((r) => ({
                    value: r.restaurant_id,
                    label: r.restaurant_name,
                  }))}
                />
              </div>

              {/* Branch Select Dropdown */}
              <div className="w-full sm:w-64">
                <CustomSelect
                  label="BRANCH LOCATION"
                  icon={<GitBranch className="w-5 h-5" />}
                  value={selectedBranchId}
                  onChange={handleBranchChange}
                  disabled={!selectedRestaurantId || loadingBranches || restaurantBranches.length === 0}
                  placeholder={
                    loadingBranches
                      ? 'Loading branches...'
                      : !selectedRestaurantId
                        ? 'Select a restaurant first'
                        : restaurantBranches.length === 0
                          ? 'No branches under this restaurant'
                          : 'Select Branch'
                  }
                  options={restaurantBranches.map((b) => ({
                    value: b.branch_id,
                    label: b.branch_name,
                    sublabel: b.city ? `${b.city} (Capacity: ${b.capacity})` : undefined,
                  }))}
                />
              </div>
            </div>
          </div>

          {(restaurantsError || branchesError) && (
            <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs text-danger">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{restaurantsError || branchesError}</span>
              </span>
              <Button type="button" variant="outline" size="sm" onClick={handleRetryLocations} className="h-7 px-2.5 text-[11px]">
                Retry Locations
              </Button>
            </div>
          )}

          {currentRestaurant && (
            <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <span className="uppercase tracking-wider font-medium text-foreground/80">
                  Active Location Context:
                </span>
                <Badge variant="gold" size="sm">
                  {currentRestaurant.restaurant_name}
                </Badge>
                {currentBranch ? (
                  <Badge variant="outline" size="sm">
                    {currentBranch.branch_name}
                    {currentBranch.city ? ` • ${currentBranch.city}` : ''}
                  </Badge>
                ) : (
                  <span className="italic">No branch selected</span>
                )}
              </div>
              <span>Roles apply at tenant scope across authorized locations</span>
            </div>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Tenant Roles</span>
              <ShieldCheck className="w-4 h-4 text-primary" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
              {isLoading ? '—' : roles.length}
            </div>
            <p className="text-[10px] text-muted">Active custom roles in this tenant</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Assigned Permissions</span>
              <KeyRound className="w-4 h-4 text-warning" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
              {isLoading ? '—' : uniqueUsedPermissionsCount}
            </div>
            <p className="text-[10px] text-muted">Distinct permission IDs granted across roles</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Available Features</span>
              <Layers className="w-4 h-4 text-success" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-success">
              {featuresLoading ? '—' : features.length}
            </div>
            <p className="text-[10px] text-muted">
              {featuresLoading
                ? 'Loading feature catalog...'
                : `${totalCatalogPermissions} backend permissions across ${availableServices.length || 0} service(s)`}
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
                placeholder="Search roles by name, description, or permission..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-2xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-muted">
              <span>
                Showing <strong className="text-foreground">{filteredRoles.length}</strong> of{' '}
                <strong className="text-foreground">{roles.length}</strong> roles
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
                  <LoadingSkeleton className="h-5 w-16 rounded-full" />
                </div>
                <div className="pt-2 flex justify-end gap-2">
                  <LoadingSkeleton className="h-8 w-16" />
                  <LoadingSkeleton className="h-8 w-16" />
                  <LoadingSkeleton className="h-8 w-16" />
                </div>
              </Card>
            ))}
          </div>
        ) : loadError ? (
          /* Error State */
          <Card elevation="glass" className="p-8 text-center space-y-4 border-danger/30 bg-danger/5">
            <div className="w-12 h-12 rounded-2xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-lg mx-auto">
              <h3 className="font-serif text-xl text-foreground">Unable to Load Custom Roles</h3>
              <p className="text-xs text-muted leading-relaxed">{loadError}</p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <Button variant="primary" size="sm" onClick={() => loadRoles()} className="gap-1.5">
                <RotateCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          </Card>
        ) : filteredRoles.length === 0 ? (
          /* Empty State */
          <Card elevation="glass" className="p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/25 text-primary flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="font-serif text-2xl text-foreground font-normal">
                {roles.length === 0 ? 'No Custom Roles Yet' : 'No Matching Roles Found'}
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                {roles.length === 0
                  ? 'Create tailored tenant roles with dynamic backend permissions for your team.'
                  : 'Try adjusting your search keywords or clear the filter to view all tenant roles.'}
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-1">
              {roles.length === 0 ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenCreateModal}
                  className="gap-1.5 shadow-gold-glow"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Custom Role</span>
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              )}
            </div>
          </Card>
        ) : (
          /* Role Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredRoles.map((role) => {
              const displayedPerms = role.permissions.slice(0, 6);
              const overflowCount = Math.max(0, role.permissions.length - displayedPerms.length);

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
                              <Lock className="w-3 h-3" /> System
                            </Badge>
                          )}
                        </div>
                        <p className="font-mono text-[10px] text-muted mt-0.5 truncate" title={role.id}>
                          ID: {role.id}
                        </p>
                      </div>

                      <Badge variant="gold" size="sm" className="shrink-0">
                        {role.userType || 'TENANT_USER'}
                      </Badge>
                    </div>

                    <p className="text-xs text-muted leading-relaxed min-h-[2.25rem] line-clamp-2">
                      {role.description || 'No description provided for this role.'}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="uppercase tracking-wider text-muted font-medium">
                          Permissions
                        </span>
                        <span className="font-mono text-primary font-semibold">
                          {role.permissions.length}
                        </span>
                      </div>

                      {role.permissions.length === 0 ? (
                        <p className="text-[11px] italic text-muted">No permissions assigned.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {displayedPerms.map((permId) => (
                            <span
                              key={permId}
                              title={permId}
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
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-3 border-t border-border/60 flex items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenViewModal(role)}
                      className="h-8 px-2.5 text-xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEditModal(role)}
                      className="h-8 px-2.5 text-xs"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setRoleToDelete(role)}
                      className="h-8 px-2.5 text-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* -------------------- VIEW ROLE DETAILS MODAL -------------------- */}
      <Modal
        isOpen={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title={viewingRole?.name || 'Role Details'}
        subtitle="Full permission breakdown and role metadata fetched dynamically from the server."
        maxWidth="lg"
      >
        {isLoadingDetails && !viewingRole ? (
          <div className="space-y-4">
            <LoadingSkeleton className="h-16 w-full" />
            <LoadingSkeleton className="h-32 w-full" />
          </div>
        ) : viewingRole ? (
          <div className="space-y-5 pt-1">
            {isLoadingDetails && (
              <div className="text-[11px] text-primary flex items-center gap-2">
                <RotateCw className="w-3.5 h-3.5 animate-spin" />
                <span>Refreshing role details...</span>
              </div>
            )}

            {detailsError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{detailsError}</span>
              </div>
            )}

            <div className="p-4 rounded-xl bg-surface-secondary border border-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-serif text-xl text-foreground">{viewingRole.name}</h4>
                  <p className="font-mono text-[11px] text-muted mt-0.5">{viewingRole.id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="gold">{viewingRole.userType || 'TENANT_USER'}</Badge>
                  {viewingRole.isSystem && <Badge variant="outline">System</Badge>}
                </div>
              </div>
              <p className="text-xs text-foreground/90 leading-relaxed">
                {viewingRole.description || 'No description provided.'}
              </p>
              {(currentRestaurant || currentBranch) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span>Location Context:</span>
                  {currentRestaurant && (
                    <span className="font-medium text-foreground">{currentRestaurant.restaurant_name}</span>
                  )}
                  {currentBranch && (
                    <span>• {currentBranch.branch_name}</span>
                  )}
                </div>
              )}
              {(viewingRole.createdAt || viewingRole.updatedAt) && (
                <div className="flex flex-wrap gap-4 pt-2 border-t border-border/60 text-[11px] text-muted">
                  {viewingRole.createdAt && (
                    <span>Created: {formatDate(viewingRole.createdAt)}</span>
                  )}
                  {viewingRole.updatedAt && (
                    <span>Updated: {formatDate(viewingRole.updatedAt)}</span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h5 className="text-xs uppercase tracking-wider font-semibold text-foreground">
                  Assigned Permissions ({viewingRole.permissions.length})
                </h5>
              </div>

              {viewingRole.permissions.length === 0 ? (
                <p className="text-xs text-muted italic p-4 rounded-xl border border-border bg-surface-secondary/40 text-center">
                  This role does not currently have any assigned permissions.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                  {viewingRole.permissions.map((permId) => {
                    const meta = permissionLookup.get(permId);
                    return (
                      <div
                        key={permId}
                        className="flex flex-col gap-0.5 px-3 py-2 rounded-xl border border-border bg-surface-secondary/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-foreground truncate">
                            {meta?.description || permId}
                          </span>
                          <span className="font-mono text-[10px] text-primary shrink-0">{permId}</span>
                        </div>
                        {meta?.featureDisplayName && (
                          <span className="text-[10px] text-muted truncate">
                            {meta.featureDisplayName}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = viewingRole;
                  setViewModalOpen(false);
                  handleOpenEditModal(target);
                }}
                className="gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Role</span>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setViewModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* -------------------- CREATE / EDIT ROLE MODAL -------------------- */}
      <Modal
        isOpen={formModalOpen}
        onClose={() => !isSubmitting && setFormModalOpen(false)}
        title={formMode === 'create' ? 'Create Custom Role' : 'Edit Custom Role'}
        subtitle={
          formMode === 'create'
            ? 'Configure role details and select permissions dynamically from backend features.'
            : 'Update role metadata and adjust assigned feature permissions.'
        }
        maxWidth="2xl"
      >
        {isLoadingEditRole ? (
          <div className="space-y-4 py-4">
            <LoadingSkeleton className="h-10 w-full" />
            <LoadingSkeleton className="h-20 w-full" />
            <LoadingSkeleton className="h-48 w-full" />
          </div>
        ) : (
          <form onSubmit={handleSubmitRole} className="space-y-6 pt-1">
            {formError && (
              <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* Section 1: Basic Information */}
            <div className="space-y-4 p-4 rounded-xl bg-surface-secondary/50 border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs uppercase tracking-wider font-semibold text-foreground">
                  Basic Information
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  {currentRestaurant && (
                    <Badge variant="outline" size="sm">
                      {currentRestaurant.restaurant_name}
                      {currentBranch ? ` • ${currentBranch.branch_name}` : ''}
                    </Badge>
                  )}
                  <Badge variant="gold" size="sm">
                    User Type: {roleUserType || 'TENANT_USER'}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <Input
                  label="Role Name *"
                  type="text"
                  placeholder="e.g. Kitchen Shift Lead, Floor Supervisor, Billing Clerk"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  required
                  disabled={isSubmitting}
                />

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium uppercase tracking-wider text-muted">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Describe the responsibilities and operational scope for this role..."
                    value={roleDescription}
                    onChange={(e) => setRoleDescription(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-surface border border-border px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Dynamic Features & Permissions Selection */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-foreground">
                    Feature Permissions <span className="text-primary">*</span>
                  </h4>
                  <p className="text-[11px] text-muted mt-0.5">
                    Select permissions across features. Selections remain preserved as you switch features.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    data-testid="selected-permissions-counter"
                    className="text-xs font-mono text-primary font-semibold"
                  >
                    {selectedPermissions.length} selected
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSelectAllVisiblePermissions}
                    disabled={isSubmitting || visibleFeaturesInForm.length === 0}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearVisibleOrAllPermissions}
                    disabled={isSubmitting || selectedPermissions.length === 0}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    Clear
                  </Button>
                </div>
              </div>

              {/* Selected Permissions Preview Pills */}
              {selectedPermissions.length > 0 && (
                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {selectedPermissions.map((permId) => (
                    <span
                      key={permId}
                      title={permId}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-primary/15 text-primary border border-primary/30"
                    >
                      <span>{getPermissionDisplayText(permId, permissionLookup)}</span>
                      <button
                        type="button"
                        onClick={() => togglePermission(permId)}
                        aria-label={`Remove ${permId}`}
                        className="hover:text-foreground transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Service Scope Tabs (when backend returns multiple services) */}
              {availableServices.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-muted font-medium mr-1">
                    Service:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedServiceFilter('ALL');
                      setActiveFeatureKey('ALL');
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer ${
                      selectedServiceFilter === 'ALL'
                        ? 'bg-primary/15 text-primary border-primary/40 font-semibold'
                        : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                    }`}
                  >
                    All Services ({features.length})
                  </button>
                  {availableServices.map((svc) => (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => {
                        setSelectedServiceFilter(svc);
                        setActiveFeatureKey('ALL');
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer ${
                        selectedServiceFilter === svc
                          ? 'bg-primary/15 text-primary border-primary/40 font-semibold'
                          : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                      }`}
                    >
                      {svc}
                    </button>
                  ))}
                </div>
              )}

              {/* Feature Filter Tabs + Search Input */}
              {!featuresLoading && !featuresError && serviceFilteredFeatures.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveFeatureKey('ALL')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                        activeFeatureKey === 'ALL'
                          ? 'bg-primary/15 text-primary border-primary/40 font-semibold'
                          : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                      }`}
                    >
                      All Features ({serviceFilteredFeatures.length})
                    </button>
                    {serviceFilteredFeatures.map((feat) => {
                      const selectedCount = feat.permissions.filter((p) =>
                        selectedPermissions.includes(p.id)
                      ).length;
                      return (
                        <button
                          key={feat.featureKey}
                          type="button"
                          onClick={() => setActiveFeatureKey(feat.featureKey)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                            activeFeatureKey === feat.featureKey
                              ? 'bg-primary/15 text-primary border-primary/40 font-semibold'
                              : 'bg-surface-secondary text-muted border-border hover:text-foreground'
                          }`}
                        >
                          {feat.featureDisplayName}
                          {selectedCount > 0 ? ` (${selectedCount})` : ''}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter permissions by ID, description, or feature..."
                      value={permissionSearch}
                      onChange={(e) => setPermissionSearch(e.target.value)}
                      className="w-full pl-8 pr-4 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Features & Permissions List States */}
              {featuresLoading ? (
                <div className="space-y-3 py-2">
                  <LoadingSkeleton className="h-24 w-full" />
                  <LoadingSkeleton className="h-24 w-full" />
                </div>
              ) : featuresError ? (
                <div className="p-4 rounded-xl border border-danger/30 bg-danger/5 text-center space-y-3">
                  <p className="text-xs text-danger">{featuresError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => loadFeatures(true)}
                    className="gap-1.5"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Retry Loading Features</span>
                  </Button>
                </div>
              ) : features.length === 0 ? (
                <div className="p-6 rounded-xl border border-border bg-surface-secondary/30 text-center space-y-2">
                  <p className="text-xs text-foreground font-medium">
                    No features returned by the permission catalog API.
                  </p>
                  <p className="text-[11px] text-muted">
                    Verify that `/features` returns applicable tenant features for your account.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {visibleFeaturesInForm.length === 0 ? (
                    <p className="text-xs text-muted text-center py-6 border border-border rounded-xl">
                      No permissions match "{permissionSearch}".
                    </p>
                  ) : (
                    visibleFeaturesInForm.map((feature) => {
                      const featurePermIds = feature.permissions.map((p) => p.id);
                      const selectedInFeature = featurePermIds.filter((id) =>
                        selectedPermissions.includes(id)
                      ).length;
                      const allFeatureSelected =
                        featurePermIds.length > 0 && selectedInFeature === featurePermIds.length;

                      return (
                        <div
                          key={feature.featureKey}
                          className="rounded-xl border border-border bg-surface-secondary/35 overflow-hidden"
                        >
                          <div className="px-3.5 py-2.5 bg-surface-secondary/80 border-b border-border/60 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-foreground">
                                {feature.featureDisplayName}
                              </span>
                              <span className="text-[10px] font-mono text-muted">
                                ({selectedInFeature}/{featurePermIds.length})
                              </span>
                              {feature.serviceName && (
                                <Badge variant="outline" size="sm">
                                  {feature.serviceName}
                                </Badge>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleFeaturePermissions(featurePermIds)}
                              disabled={featurePermIds.length === 0}
                              className="text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {allFeatureSelected ? 'Deselect All' : 'Select All'}
                            </button>
                          </div>

                          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {feature.permissions.map((perm) => {
                              const checked = selectedPermissions.includes(perm.id);
                              return (
                                <button
                                  key={perm.id}
                                  type="button"
                                  onClick={() => togglePermission(perm.id)}
                                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                    checked
                                      ? 'bg-primary/10 border-primary/40 text-foreground'
                                      : 'bg-surface border-border/70 text-muted hover:text-foreground hover:border-border'
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                      checked
                                        ? 'bg-primary border-primary text-[#0c0b0a]'
                                        : 'border-border bg-surface-secondary'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-xs font-medium text-foreground block">
                                      {perm.description}
                                    </span>
                                    <span className="font-mono text-[10px] text-primary/85 block truncate mt-0.5">
                                      {perm.id}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFormModalOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                className="shadow-gold-glow"
              >
                {formMode === 'create' ? 'Create Custom Role' : 'Save Role Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* -------------------- DELETE ROLE CONFIRMATION -------------------- */}
      <ConfirmDialog
        isOpen={Boolean(roleToDelete)}
        onClose={() => !isDeleting && setRoleToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Custom Role"
        description={`Are you sure you want to permanently delete the role "${roleToDelete?.name || ''}"? Users relying on this custom role definition may lose associated permissions. This action cannot be undone.`}
        confirmText="Delete Role"
        cancelText="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
