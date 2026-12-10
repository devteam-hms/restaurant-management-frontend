import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  GitBranch,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { CustomSelect } from '@/components/common/CustomSelect';
import { Input } from '@/components/common/Input';
import { Modal } from '@/components/common/Modal';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { branchService } from '@/services/branch.service';
import { restaurantService } from '@/services/restaurant.service';
import { roleService } from '@/services/role.service';
import { BranchItem } from '@/types/branch';
import { RestaurantItem } from '@/types/restaurant';
import { TenantRole } from '@/types/role';

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : 'An unexpected error occurred.';
}

export const AdminRolesPage: React.FC = () => {
  const { tenantId } = useTenant();
  const { success, error: toastError } = useToast();
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [roles, setRoles] = useState<TenantRole[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [rolesError, setRolesError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<TenantRole | null>(null);
  const [loadingRoleDetails, setLoadingRoleDetails] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [permissionsText, setPermissionsText] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingRole, setDeletingRole] = useState<TenantRole | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingRestaurants(true);
    restaurantService.getRestaurants({ page: 1, limit: 100 })
      .then((response) => {
        if (!active) return;
        setRestaurants(response.data);
        setSelectedRestaurantId(response.data[0]?.restaurant_id || '');
      })
      .catch((error: unknown) => {
        if (active) toastError('Failed to load restaurants', getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoadingRestaurants(false);
      });

    return () => {
      active = false;
    };
  }, [toastError]);

  useEffect(() => {
    let active = true;
    if (!selectedRestaurantId) {
      setBranches([]);
      setSelectedBranchId('');
      setLoadingBranches(false);
      return () => {
        active = false;
      };
    }

    setBranches([]);
    setSelectedBranchId('');
    setLoadingBranches(true);
    branchService.getBranches({ restaurant_id: selectedRestaurantId, page: 1, limit: 100 })
      .then((response) => {
        if (!active) return;
        setBranches(response.data);
        setSelectedBranchId(response.data[0]?.branch_id || '');
      })
      .catch((error: unknown) => {
        if (active) toastError('Failed to load branches', getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoadingBranches(false);
      });

    return () => {
      active = false;
    };
  }, [selectedRestaurantId, toastError]);

  const loadRoles = useCallback(async () => {
    setLoadingRoles(true);
    setRolesError('');
    try {
      const result = await roleService.getTenantRoles();
      setRoles(result.filter((role) => !role.deleted));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load roles.';
      setRolesError(message);
      toastError('Failed to load roles', message);
    } finally {
      setLoadingRoles(false);
    }
  }, [toastError]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const currentRestaurant = restaurants.find(
    (restaurant) => restaurant.restaurant_id === selectedRestaurantId
  );
  const currentBranch = branches.find((branch) => branch.branch_id === selectedBranchId);
  const filteredRoles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return roles;
    return roles.filter((role) =>
      role.name.toLowerCase().includes(query) ||
      role.description.toLowerCase().includes(query) ||
      role.permissions.some((permission) => permission.toLowerCase().includes(query))
    );
  }, [roles, searchQuery]);

  const resetForm = () => {
    setEditingRole(null);
    setRoleName('');
    setDescription('');
    setPermissionsText('');
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = async (role: TenantRole) => {
    setLoadingRoleDetails(true);
    try {
      const details = await roleService.getRoleById(role.id);
      setEditingRole(details);
      setRoleName(details.name);
      setDescription(details.description);
      setPermissionsText(details.permissions.join('\n'));
      setModalOpen(true);
    } catch (error) {
      toastError('Failed to load role', getErrorMessage(error));
    } finally {
      setLoadingRoleDetails(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingRole && (!selectedRestaurantId || !selectedBranchId)) {
      toastError('Branch Required', 'Select a restaurant and branch before creating a role.');
      return;
    }

    const permissions = Array.from(new Set(
      permissionsText.split(/[,\n]/).map((permission) => permission.trim()).filter(Boolean)
    ));

    setIsSaving(true);
    try {
      const commonPayload = {
        name: roleName.trim(),
        description: description.trim(),
        userType: 'TENANT_USER' as const,
        permissions,
      };

      if (editingRole) {
        const roleTenantId = editingRole.tenantId || tenantId;
        if (!roleTenantId) {
          throw new Error('Tenant identity is required to update this role.');
        }
        await roleService.updateTenantRole(editingRole.id, {
          ...commonPayload,
          tenantId: roleTenantId,
          deleted: false,
        });
        success('Role Updated', `${roleName.trim()} was updated successfully.`);
      } else {
        await roleService.createTenantRole(commonPayload);
        success('Role Created', `${roleName.trim()} was created successfully.`);
      }

      setModalOpen(false);
      resetForm();
      await loadRoles();
    } catch (error) {
      toastError('Save Failed', getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingRole) return;
    setIsDeleting(true);
    try {
      await roleService.deleteTenantRole(deletingRole.id);
      success('Role Deleted', `${deletingRole.name} was deleted.`);
      setDeleteConfirmOpen(false);
      setDeletingRole(null);
      await loadRoles();
    } catch (error) {
      toastError('Delete Failed', getErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  const noRestaurants = !loadingRestaurants && restaurants.length === 0;
  const noBranches = !loadingBranches && Boolean(selectedRestaurantId) && branches.length === 0;
  const locationUnavailable = noRestaurants || noBranches;

  return (
    <div className="space-y-8">
      <AdminTopbar
        title="Role Management"
        subtitle="Create and manage tenant user roles and their permissions"
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            disabled={!selectedBranchId || loadingRestaurants || loadingBranches}
            className="gap-1.5 shadow-gold-glow"
          >
            <Plus className="w-4 h-4" />
            <span>Add Role</span>
          </Button>
        }
      />

      <div className="px-4 sm:px-6 lg:px-8 space-y-6">
        <section className="p-5 rounded-2xl bg-surface border border-border shadow-luxury">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[0.2em] text-primary font-bold">
                  Location Hierarchy
                </span>
                <h2 className="font-serif text-lg font-normal text-foreground">
                  Select Restaurant & Branch
                </h2>
                <p className="text-xs text-muted">
                  Choose a location before creating a tenant role
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
              <div className="w-full sm:w-64">
                <CustomSelect
                  label="Restaurant"
                  icon={<Building2 className="w-5 h-5" />}
                  value={selectedRestaurantId}
                  onChange={setSelectedRestaurantId}
                  disabled={loadingRestaurants || restaurants.length === 0}
                  placeholder={restaurants.length === 0 ? 'No restaurants found' : 'Select Restaurant'}
                  options={restaurants.map((restaurant) => ({
                    value: restaurant.restaurant_id,
                    label: restaurant.restaurant_name,
                  }))}
                />
              </div>
              <div className="w-full sm:w-64">
                <CustomSelect
                  label="Branch Location"
                  icon={<GitBranch className="w-5 h-5" />}
                  value={selectedBranchId}
                  onChange={setSelectedBranchId}
                  disabled={loadingBranches || branches.length === 0}
                  placeholder={branches.length === 0 ? 'No branches under this restaurant' : 'Select Branch'}
                  options={branches.map((branch) => ({
                    value: branch.branch_id,
                    label: branch.branch_name,
                    sublabel: branch.city,
                  }))}
                />
              </div>
            </div>
          </div>
          {locationUnavailable && (
            <p className="mt-4 text-xs text-muted border-t border-border/70 pt-3">
              {noRestaurants
                ? 'Create a restaurant before adding roles.'
                : 'Create a branch under this restaurant before adding roles.'}
            </p>
          )}
        </section>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl bg-surface border border-border">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Search roles or permissions..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              leftIcon={<Search className="w-4 h-4 text-muted" />}
            />
          </div>
          <span className="text-xs text-muted font-medium pr-1">
            Showing {filteredRoles.length} {filteredRoles.length === 1 ? 'role' : 'roles'}
          </span>
        </div>

        <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-luxury">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/80 bg-surface-secondary/60 text-[11px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3.5 font-medium">Role</th>
                  <th className="px-4 py-3.5 font-medium">Permissions</th>
                  <th className="px-4 py-3.5 font-medium text-right pr-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {loadingRoles ? (
                  <tr><td colSpan={3} className="px-4 py-12 text-center text-muted">Loading roles...</td></tr>
                ) : rolesError ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-12 text-center">
                      <p className="text-danger mb-3">{rolesError}</p>
                      <Button variant="outline" size="sm" onClick={() => void loadRoles()}>Try Again</Button>
                    </td>
                  </tr>
                ) : filteredRoles.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-16 text-center text-muted font-serif italic">
                      {searchQuery ? 'No roles match your search.' : 'No roles found. Add a role to define tenant permissions.'}
                    </td>
                  </tr>
                ) : (
                  filteredRoles.map((role) => (
                    <tr key={role.id} className="hover:bg-surface-secondary/40 transition-colors">
                      <td className="px-4 py-4 min-w-[220px]">
                        <div className="flex items-start gap-3">
                          <span className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-serif text-base text-foreground">{role.name}</h3>
                            <p className="text-[11px] text-muted mt-1 max-w-md">{role.description || 'No description'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-1.5 max-w-2xl">
                          {role.permissions.length > 0 ? role.permissions.map((permission) => (
                            <span
                              key={permission}
                              className="px-2 py-1 rounded-md bg-surface-secondary border border-border text-[10px] text-muted"
                            >
                              {permission}
                            </span>
                          )) : <span className="text-muted italic">No permissions</span>}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-right whitespace-nowrap pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 h-8 w-8"
                            onClick={() => void openEditModal(role)}
                            disabled={loadingRoleDetails}
                            aria-label={`Edit ${role.name}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            className="p-1.5 h-8 w-8"
                            onClick={() => {
                              setDeletingRole(role);
                              setDeleteConfirmOpen(true);
                            }}
                            aria-label={`Delete ${role.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => {
          if (!isSaving) {
            setModalOpen(false);
            resetForm();
          }
        }}
        title={editingRole ? 'Edit Role' : 'Create Role'}
        subtitle="Set the role identity and the permissions it grants"
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-surface-secondary border border-border text-xs text-muted flex items-center gap-2">
            <Store className="w-4 h-4 text-primary shrink-0" />
            <span className="truncate">
              {currentRestaurant?.restaurant_name || 'Restaurant'} → {currentBranch?.branch_name || 'Branch'}
            </span>
          </div>
          <Input
            label="Role Name"
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            placeholder="e.g. Warehouse Supervisor"
            required
            maxLength={100}
          />
          <div className="space-y-1.5">
            <label htmlFor="role-description" className="block text-xs uppercase tracking-wider font-medium text-muted">
              Description
            </label>
            <textarea
              id="role-description"
              className="w-full bg-surface-secondary text-foreground text-sm rounded-lg p-3 border border-border focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe this role's responsibilities"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="role-permissions" className="block text-xs uppercase tracking-wider font-medium text-muted">
              Permissions
            </label>
            <textarea
              id="role-permissions"
              className="w-full bg-surface-secondary text-foreground text-sm rounded-lg p-3 border border-border focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40 font-mono"
              rows={5}
              value={permissionsText}
              onChange={(event) => setPermissionsText(event.target.value)}
              placeholder={'STOCK_VIEW\nSTOCK_EDIT\nSHIPMENT_APPROVE'}
              aria-describedby="role-permissions-help"
            />
            <p id="role-permissions-help" className="text-xs text-muted">
              Enter permission codes separated by commas or new lines.
            </p>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setModalOpen(false);
                resetForm();
              }}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving} className="shadow-gold-glow">
              {editingRole ? 'Save Changes' : 'Create Role'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => {
          if (!isDeleting) {
            setDeleteConfirmOpen(false);
            setDeletingRole(null);
          }
        }}
        onConfirm={handleDelete}
        title="Delete Role"
        description={`Delete ${deletingRole?.name || 'this role'}? Users assigned this role may be affected.`}
        confirmText="Confirm Delete"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};