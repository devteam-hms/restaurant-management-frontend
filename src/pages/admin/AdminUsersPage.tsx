import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Mail,
  MapPin,
  Pencil,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import {
  LocationHierarchyBar,
  SelectedLocationContext,
} from '@/components/admin/LocationHierarchyBar';
import { EmployeeFormModal } from '@/components/users/EmployeeFormModal';
import { EmployeeDetailsModal } from '@/components/users/EmployeeDetailsModal';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Input } from '@/components/common/Input';
import { CustomSelect } from '@/components/common/CustomSelect';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { useToast } from '@/context/ToastContext';
import { useTenant } from '@/context/TenantContext';
import { TokenStorage } from '@/lib/token-storage';
import { roleService } from '@/services/role.service';
import { buildUserLocationFromBranch, userService } from '@/services/user.service';
import { invitationService } from '@/services/invitation.service';
import { useAppSelector } from '@/store/hooks';
import { formatDate } from '@/lib/utils';
import { FeatureGroup, Role } from '@/types/role';
import {
  ManagedUserItem,
  TenantUser,
  TenantUserLocation,
  UserSummaryStats,
} from '@/types/user';

type TeamTab = 'employees' | 'invitations';

export const AdminUsersPage: React.FC = () => {
  const { tenant } = useTenant();
  const { success, error: toastError } = useToast();
  const { items: restaurants } = useAppSelector((state) => state.restaurants);
  const { items: branches } = useAppSelector((state) => state.branches);

    // Active Section Tab
    const [activeTab, setActiveTab] = useState<TeamTab>('employees');

    // Location Hierarchy Context
    const [selectedLocation, setSelectedLocation] = useState<SelectedLocationContext | null>(null);

    // Custom Roles & Feature Catalog (from roleService)
    const [roles, setRoles] = useState<Role[]>([]);
    const [rolesLoading, setRolesLoading] = useState(true);
    const [features, setFeatures] = useState<FeatureGroup[]>([]);

    // Authenticated User Profile (from GET /users/my-profile)
    const [myProfile, setMyProfile] = useState<TenantUser | null>(null);

    // ============================================================================
    // TAB 1: TEAM EMPLOYEES (userApiClient: /users/tenant)
    // ============================================================================
    const [employees, setEmployees] = useState<TenantUser[]>([]);
    const [employeesLoading, setEmployeesLoading] = useState(true);
    const [employeesRefreshing, setEmployeesRefreshing] = useState(false);
    const [employeesError, setEmployeesError] = useState<string | null>(null);
    const [empPage, setEmpPage] = useState(1);
    const [empTotal, setEmpTotal] = useState(0);
    const [empTotalPages, setEmpTotalPages] = useState(1);
    const empLimit = 10;

    const [empSearch, setEmpSearch] = useState('');
    const [empRoleFilter, setEmpRoleFilter] = useState<string>('ALL');
    const [empStatusFilter, setEmpStatusFilter] = useState<string>('ALL');

    // Employee Form Modal (Create / Edit)
    const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
    const [employeeModalMode, setEmployeeModalMode] = useState<'create' | 'edit'>('create');
    const [editingEmployee, setEditingEmployee] = useState<TenantUser | null>(null);
    const [isLoadingEditEmployee, setIsLoadingEditEmployee] = useState(false);
    const [isSubmittingEmployee, setIsSubmittingEmployee] = useState(false);
    const [employeeFormError, setEmployeeFormError] = useState<string | null>(null);

    // Employee Details Modal
    const [detailsModalOpen, setDetailsModalOpen] = useState(false);
    const [viewedEmployee, setViewedEmployee] = useState<TenantUser | null>(null);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [detailsError, setDetailsError] = useState<string | null>(null);

    // Delete Employee Confirmation
    const [employeeToDelete, setEmployeeToDelete] = useState<TenantUser | null>(null);
    const [isDeletingEmployee, setIsDeletingEmployee] = useState(false);

    // ============================================================================
    // TAB 2: INVITATIONS & ACCOUNT ACCESS (RMS invitationService)
    // ============================================================================
    const [invitations, setInvitations] = useState<ManagedUserItem[]>([]);
    const [invitationSummary, setInvitationSummary] = useState<UserSummaryStats>({
      total_users: 0,
      managers: 0,
      staff: 0,
      customers: 0,
      pending_invitations: 0,
      accepted_invitations: 0,
      failed_invitations: 0,
      expired_invitations: 0,
    });
    const [invitationsLoading, setInvitationsLoading] = useState(false);
    const [invitationsError, setInvitationsError] = useState<string | null>(null);
    const [invSearch, setInvSearch] = useState('');
    const [invStatusFilter, setInvStatusFilter] = useState<'ALL' | 'PENDING' | 'ACCEPTED'>('ALL');
    const [invPage, setInvPage] = useState(1);
    const [invTotalPages, setInvTotalPages] = useState(1);
    const [invTotal, setInvTotal] = useState(0);

    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [totalRecords, setTotalRecords] = useState(0);
    const [page, setPage] = useState(1);
    const [limit] = useState(15);

    // Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRole, setSelectedRole] = useState<string>('');
    const [selectedInvitationStatus, setSelectedInvitationStatus] = useState<string>('');
    const [selectedAccountStatus, setSelectedAccountStatus] = useState<string>('');

    // Invite Modal
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [inviteFullName, setInviteFullName] = useState('');
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteRole, setInviteRole] = useState<'CUSTOMER' | 'STAFF' | 'MANAGER'>('STAFF');
    const [inviteRole, setInviteRole] = useState<'MANAGER' | 'STAFF'>('STAFF');
    const [inviteRestaurantId, setInviteRestaurantId] = useState('');
    const [inviteBranchId, setInviteBranchId] = useState('');
    const [isInviting, setIsInviting] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
    const [selectedInviteDetails, setSelectedInviteDetails] = useState<ManagedUserItem | null>(null);

    // Details Modal
    const [selectedUser, setSelectedUser] = useState<ManagedUserItem | null>(null);
    const [detailsModalOpen, setDetailsModalOpen] = useState(false);

    // Action states
    const [resendingId, setResendingId] = useState<string | null>(null);
    const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

    // Restaurants & Branches for Invite Modal
    const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);
    const [branches, setBranches] = useState<BranchItem[]>([]);

    // Dynamically fetched custom roles and features for tenant role filters and details
    const [customRoles, setCustomRoles] = useState<Role[]>([]);
    const [roleFeatures, setRoleFeatures] = useState<FeatureGroup[]>([]);

    // Resolve target tenant ID
    const getActiveTenantId = useCallback(async (): Promise<string> => {
      let tid: string | null = tenant?.tenant_id || user?.tenant_id || TokenStorage.getCurrentTenantId() || null;
      if (tid && tid !== 'global' && tid !== 'tenant-rms-001') return tid;

      // Load Roles, Features & My Profile
      const loadRoleCatalog = useCallback(async () => {
        setRolesLoading(true);
        try {
          const res = await tenantService.getTenants({ page: 1, limit: 10 });
          if (res.data && res.data.length > 0) {
            tid = res.data[0].tenant_id;
            TokenStorage.setCurrentTenantId(tid);
            return tid;
          }
          const [fetchedRoles, fetchedFeatures] = await Promise.all([
            roleService.getAllTenantRoles(),
            roleService.getAllFeatures().catch(() => [] as FeatureGroup[]),
          ]);
          setRoles(fetchedRoles);
          setFeatures(fetchedFeatures);
        } catch {
          // ignore
          setRoles([]);
        } finally {
          setRolesLoading(false);
        }
      }, []);

      try {
        const meRes = await apiClient.get<any>('/auth/me');
        if (meRes.data?.tenant_id) {
          tid = meRes.data.tenant_id;
          TokenStorage.setCurrentTenantId(tid);
          return tid || '';
          const loadMyProfile = useCallback(async () => {
            const profile = await userService.getMyProfile();
            if (profile) setMyProfile(profile);
          }, []);

          // Load Paginated Tenant Employees
          const loadEmployees = useCallback(
            async (targetPage = empPage, silent = false) => {
              if (silent) {
                setEmployeesRefreshing(true);
              } else {
                setEmployeesLoading(true);
              }
            } catch {
              // ignore
            }
          setEmployeesError(null);

          return tid && tid !== 'global' && tid !== 'tenant-rms-001' ? tid : '';
        }, [tenant, user]);

    // Load User Management List and Summary Stats
    const loadData = useCallback(
      async (silent = false) => {
        if (!silent) setIsLoading(true);
        else setIsRefreshing(true);

        try {
          const tenantId = await getActiveTenantId();
          if (!tenantId) {
            if (!silent) setIsLoading(false);
            setIsRefreshing(false);
            return;
          }

          const [usersRes, summaryRes] = await Promise.all([
            userService.getTenantUsers(tenantId, {
              page,
              limit,
              role: selectedRole || undefined,
              status: selectedInvitationStatus || selectedAccountStatus || undefined,
              search: searchQuery.trim() || undefined,
            }),
            userService.getTenantUsersSummary(tenantId).catch(() => ({
              total_users: 0,
              managers: 0,
              staff: 0,
              customers: 0,
              pending_invitations: 0,
              accepted_invitations: 0,
              failed_invitations: 0,
              expired_invitations: 0,
            })),
          ]);

          setUsers(usersRes.data || []);
          setTotalRecords(usersRes.pagination?.total_records ?? usersRes.data?.length ?? 0);
          setSummary(summaryRes);

          // Keep selectedUser refreshed if details modal is open
          if (selectedUser) {
            const fresh = (usersRes.data || []).find((u) => u.user_id === selectedUser.user_id);
            if (fresh) setSelectedUser(fresh);
          }
          const res = await userService.getAllTenantUsers(targetPage, empLimit);
          setEmployees(res.items);
          setEmpTotal(res.total);
          setEmpTotalPages(res.totalPages);
        } catch (err: any) {
          if (!silent) {
            toastError('Error Loading Users', err.message || 'Unable to retrieve user management records.');
          }
          const msg = err?.message || 'Unable to load your team employees right now.';
          setEmployeesError(msg);
          if (silent) toastError('Refresh Failed', msg);
        } finally {
          if (!silent) setIsLoading(false);
          setIsRefreshing(false);
          setEmployeesLoading(false);
          setEmployeesRefreshing(false);
        }
      },
      [getActiveTenantId, page, limit, selectedRole, selectedInvitationStatus, selectedAccountStatus, searchQuery, selectedUser, toastError]
      [empPage, toastError]
    );

    // Load restaurants and branches for invite dropdowns
    const loadLocations = useCallback(async () => {
      const resolvedTenantId = tenant?.tenant_id || TokenStorage.getCurrentTenantId() || '';

      // Load RMS Email Invitations
      const loadInvitations = useCallback(async () => {
        setInvitationsLoading(true);
        setInvitationsError(null);
        try {
          const [rRes, bRes] = await Promise.all([
            dispatch(fetchRestaurants({ page: 1, limit: 100 })).unwrap().catch(() => ({ data: [] })),
            dispatch(fetchBranches({ limit: 100 })).unwrap().catch(() => ({ data: [] })),
      const [listRes, summaryRes] = await Promise.all([
              invitationService.getTenantUsers(resolvedTenantId, {
                search: invSearch || undefined,
                status: invStatusFilter === 'ALL' ? undefined : invStatusFilter,
                page: invPage,
                limit: 10,
              }),
              invitationService.getTenantUsersSummary(resolvedTenantId).catch(() => null),
            ]);
          const rList = rRes.data || [];
          const bList = bRes.data || [];
          setRestaurants(rList);
          setBranches(bList);

          if (rList.length > 0) {
            setInviteRestaurantId(rList[0].restaurant_id);
            const relatedBranches = bList.filter((b) => b.restaurant_id === rList[0].restaurant_id);
            if (relatedBranches.length > 0) {
              setInviteBranchId(relatedBranches[0].branch_id);
            }
          }
        } catch {
          // silent
          setInvitations(listRes.data || []);
          setInvTotal(listRes.total || 0);
          setInvTotalPages(listRes.total_pages || Math.max(1, Math.ceil((listRes.total || 0) / 10)));
          if (summaryRes) setInvitationSummary(summaryRes);
        } catch (err: any) {
          setInvitationsError(err?.message || 'Unable to load email invitations right now.');
        } finally {
          setInvitationsLoading(false);
        }
      }, [dispatch]);
    }, [resolvedTenantId, invSearch, invStatusFilter, invPage]);

    useEffect(() => {
  loadData();
}, [tenant?.tenant_id, page, selectedRole, selectedInvitationStatus, selectedAccountStatus]);
loadRoleCatalog();
loadMyProfile();
  }, [loadRoleCatalog, loadMyProfile]);

useEffect(() => {
  loadLocations();
}, [tenant?.tenant_id]);
loadEmployees(empPage, false);
  }, [empPage, loadEmployees]);

useEffect(() => {
  let isMounted = true;
  Promise.all([
    roleService.getAllTenantRoles().catch(() => []),
    roleService.getAllFeatures().catch(() => []),
  ]).then(([fetchedRoles, fetchedFeatures]) => {
    if (!isMounted) return;
    setCustomRoles(fetchedRoles);
    setRoleFeatures(fetchedFeatures);
    if (activeTab === 'invitations') {
      loadInvitations();
    }
  }, [activeTab, loadInvitations]);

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
    return () => {
      isMounted = false;
    };
  }, [tenant?.tenant_id]);
  if (loc.restaurantId) setInviteRestaurantId((cur) => cur || loc.restaurantId);
  if (loc.branchId) setInviteBranchId((cur) => cur || loc.branchId);
}, []);

const permissionLookup = useMemo(() => {
  const roleMeta = customRoles.flatMap((r) => r.permissionDetails || []);
  return buildPermissionLookup(roleFeatures, roleMeta);
}, [roleFeatures, customRoles]);
const roleNameMap = useMemo(() => {
  const map = new Map<string, string>();
  roles.forEach((role) => {
    map.set(role.id, role.name);
  });
  return map;
}, [roles]);

const roleFilterOptions = useMemo(() => {
  const base = [
    { value: '', label: 'All Roles' },
    { value: 'MANAGER', label: 'Manager' },
    { value: 'STAFF', label: 'Staff' },
    { value: 'CUSTOMER', label: 'Customer' },
    { value: 'OWNER', label: 'Owner' },
  ];
  const seen = new Set(base.map((o) => o.value.toUpperCase()));
  customRoles.forEach((role) => {
    const name = role.name.trim();
    if (name && !seen.has(name.toUpperCase())) {
      seen.add(name.toUpperCase());
      base.push({ value: name, label: name });
      const resolveEmployeeRoleName = useCallback(
        (emp: TenantUser): string => {
          if (emp.customRoleId && roleNameMap.has(emp.customRoleId)) {
            return roleNameMap.get(emp.customRoleId)!;
          }
          return emp.customRoleName || emp.roleName || 'Unassigned Role';
        },
        [roleNameMap]
      );

      const selectedBranchLocationPayload = useMemo(() => {
        return buildUserLocationFromBranch(
          selectedLocation?.branch,
          selectedLocation?.restaurant?.restaurant_name
        );
      }, [selectedLocation]);

      const selectedLocationLabel = useMemo(() => {
        if (!selectedLocation?.restaurant) return undefined;
        const branchPart = selectedLocation.branch ? ` - ${selectedLocation.branch.branch_name}` : '';
        return `${selectedLocation.restaurant.restaurant_name}${branchPart}`;
      }, [selectedLocation]);

      const filteredEmployees = useMemo(() => {
        const q = empSearch.trim().toLowerCase();
        return employees.filter((emp) => {
          const roleName = resolveEmployeeRoleName(emp);
          const isInactive =
            emp.isActive === false ||
            (emp.status || '').toLowerCase().includes('inactive') ||
            (emp.status || '').toLowerCase().includes('disabled');

          if (empRoleFilter !== 'ALL' && emp.customRoleId !== empRoleFilter) {
            return false;
          }
          if (empStatusFilter === 'ACTIVE' && isInactive) {
            return false;
          }
          if (empStatusFilter === 'INACTIVE' && !isInactive) {
            return false;
          }
          if (!q) return true;

          return (
            emp.fullName.toLowerCase().includes(q) ||
            emp.email.toLowerCase().includes(q) ||
            roleName.toLowerCase().includes(q) ||
            (emp.location?.city || '').toLowerCase().includes(q) ||
            (emp.location?.label || '').toLowerCase().includes(q)
          );
        });
        return base;
      }, [customRoles]);
    }, [employees, empSearch, empRoleFilter, empStatusFilter, resolveEmployeeRoleName]);

  // Handle Search on enter or debounced
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadData();
    const activeCountOnPage = useMemo(
      () =>
        employees.filter(
          (e) =>
            e.isActive !== false &&
            !(e.status || '').toLowerCase().includes('inactive') &&
            !(e.status || '').toLowerCase().includes('disabled')
        ).length,
      [employees]
    );

    // Handlers: Add / Edit / View / Delete Employee
    const handleOpenAddEmployee = async () => {
      setEmployeeModalMode('create');
      setEditingEmployee(null);
      setEmployeeFormError(null);
      setEmployeeModalOpen(true);
      // Refresh latest custom roles so newly created roles appear immediately
      await loadRoleCatalog();
    };

    const handleResetFilters = () => {
      setSearchQuery('');
      setSelectedRole('');
      setSelectedInvitationStatus('');
      setSelectedAccountStatus('');
      setPage(1);
      const handleOpenEditEmployee = async (emp: TenantUser) => {
        setEmployeeModalMode('edit');
        setEditingEmployee(emp);
        setEmployeeFormError(null);
        setIsLoadingEditEmployee(true);
        setEmployeeModalOpen(true);

        try {
          const [freshEmployee] = await Promise.all([
            userService.getTenantUserById(emp.id),
            loadRoleCatalog(),
          ]);
          setEditingEmployee(freshEmployee);
        } catch (err: any) {
          setEmployeeFormError(err?.message || 'Could not load latest employee profile.');
        } finally {
          setIsLoadingEditEmployee(false);
        }
      };

      // Send Invitation Handler
      const handleSendInvitation = async (e: React.FormEvent) => {
        const handleOpenDetailsModal = async (emp: TenantUser) => {
          setViewedEmployee(emp);
          setDetailsError(null);
          setIsLoadingDetails(true);
          setDetailsModalOpen(true);

          try {
            const freshEmployee = await userService.getTenantUserById(emp.id);
            setViewedEmployee(freshEmployee);
          } catch (err: any) {
            setDetailsError(err?.message || 'Could not refresh employee details.');
          } finally {
            setIsLoadingDetails(false);
          }
        };

        const handleSubmitCreateEmployee = async (payload: {
          firstName: string;
          lastName: string;
          email: string;
          password: string;
          customRoleId: string;
          location?: TenantUserLocation;
        }) => {
          setEmployeeFormError(null);
          setIsSubmittingEmployee(true);
          try {
            await userService.createTenantUser({
              firstName: payload.firstName,
              lastName: payload.lastName,
              email: payload.email,
              password: payload.password,
              userType: 'TENANT_USER',
              customRoleId: payload.customRoleId,
              ...(payload.location ? { location: payload.location } : {}),
            });
            const roleLabel = roleNameMap.get(payload.customRoleId) || 'selected role';
            success(
              'Employee Added',
              `${payload.firstName} ${payload.lastName} was added and assigned as ${roleLabel}.`
            );
            setEmployeeModalOpen(false);
            await loadEmployees(1, true);
            setEmpPage(1);
          } catch (err: any) {
            const msg = err?.message || 'Unable to add employee.';
            setEmployeeFormError(msg);
            toastError('Could Not Add Employee', msg);
          } finally {
            setIsSubmittingEmployee(false);
          }
        };

        const handleSubmitEditEmployee = async (
          userId: string,
          payload: {
            firstName: string;
            lastName: string;
            customRoleId: string;
          }
        ) => {
          setEmployeeFormError(null);
          setIsSubmittingEmployee(true);
          try {
            await userService.updateTenantUser(userId, {
              firstName: payload.firstName,
              lastName: payload.lastName,
              customRoleId: payload.customRoleId,
            });
            const roleLabel = roleNameMap.get(payload.customRoleId) || 'updated role';
            success(
              'Employee Updated',
              `${payload.firstName} ${payload.lastName}'s job role was updated to ${roleLabel}.`
            );
            setEmployeeModalOpen(false);
            await loadEmployees(empPage, true);
          } catch (err: any) {
            const msg = err?.message || 'Unable to update employee.';
            setEmployeeFormError(msg);
            toastError('Update Failed', msg);
          } finally {
            setIsSubmittingEmployee(false);
          }
        };

        const handleConfirmDeleteEmployee = async () => {
          if (!employeeToDelete) return;
          setIsDeletingEmployee(true);
          try {
            await userService.deleteTenantUser(employeeToDelete.id);
            success('Employee Removed', `${employeeToDelete.fullName} has been removed from your team.`);
            if (viewedEmployee?.id === employeeToDelete.id) {
              setDetailsModalOpen(false);
              setViewedEmployee(null);
            }
            setEmployeeToDelete(null);
            await loadEmployees(empPage, true);
          } catch (err: any) {
            toastError('Delete Failed', err?.message || 'Could not remove this employee.');
          } finally {
            setIsDeletingEmployee(false);
          }
        };

        // Handlers: Invitation Workflow
        const handleSendInvite = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!inviteFullName.trim()) {
            toastError('Missing Information', 'Please provide the user full name.');
            toastError('Name Required', 'Please enter the team member’s full name.');
            return;
          }
          if (!inviteEmail.trim()) {
            toastError('Missing Information', 'Please provide the user email address.');
            if (!inviteEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail)) {
              toastError('Valid Email Required', 'Please enter a valid employee email address.');
              return;
            }

            setIsInviting(true);
            try {
              const tenantId = await getActiveTenantId();
              await userService.inviteUser(tenantId, {
                await invitationService.inviteUser(resolvedTenantId, {
                  full_name: inviteFullName.trim(),
                  email: inviteEmail.trim(),
                  role: inviteRole,
                  restaurant_id: inviteRestaurantId || undefined,
                  branch_id: inviteBranchId || undefined,
                });

                success(
        'Invitation Email Sent',
        `Invitation email successfully delivered to ${inviteEmail.trim()
              } for ${ inviteFullName.trim() }(${ inviteRole }).`
      );
      success('Invitation Sent', `An invitation email was sent to ${ inviteEmail.trim() }.`);
      setInviteModalOpen(false);
      setInviteFullName('');
      setInviteEmail('');
      setInviteRole('STAFF');
      loadData(true);
      loadInvitations();
    } catch (err: any) {
      toastError('Unable to Send Invitation', err.message || 'Invitation email transmission failed.');
      toastError('Invitation Failed', err?.message || 'Could not send invitation.');
    } finally {
      setIsInviting(false);
    }
  };

  // Resend Invitation Handler
  const handleResendInvitation = async (invitationId: string, email: string) => {
    if (!invitationId) {
      toastError('Cannot Resend', 'No pending invitation record exists for this user.');
      return;
    }

    setResendingId(invitationId);
  const handleResendInvitation = async (invitee: ManagedUserItem) => {
    setActionLoadingId(invitee.user_id);
    try {
      const tenantId = await getActiveTenantId();
      const res = await userService.resendInvitation(tenantId, invitationId);
      success('Invitation Resent', `Invitation email resent successfully to ${ email } (Attempt #${ res.resend_count || 1 }).`);
      loadData(true);
      await invitationService.resendInvitation(
        resolvedTenantId,
        invitee.invitation_id || invitee.user_id
      );
      success('Invitation Resent', `Reminder email sent to ${ invitee.email }.`);
      loadInvitations();
    } catch (err: any) {
      toastError('Resend Failed', err.message || 'Could not resend invitation email.');
      toastError('Resend Failed', err?.message || 'Could not resend invitation.');
    } finally {
      setResendingId(null);
      setActionLoadingId(null);
    }
  };

  // Toggle Account Status (ACTIVE <-> INACTIVE)
  const handleToggleUserStatus = async (userItem: ManagedUserItem) => {
    const nextStatus = userItem.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingUserId(userItem.user_id);
  const handleToggleInvitationAccountStatus = async (invitee: ManagedUserItem) => {
    setActionLoadingId(invitee.user_id);
    const nextStatus: 'ACTIVE' | 'INACTIVE' =
      invitee.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const tenantId = await getActiveTenantId();
      await userService.updateUserStatus(tenantId, userItem.user_id, nextStatus);
      success('Account Status Updated', `Account status for ${ userItem.name } changed to ${ nextStatus }.`);
      loadData(true);
      await invitationService.updateUserStatus(resolvedTenantId, invitee.user_id, nextStatus);
      success(
        nextStatus === 'INACTIVE' ? 'Account Disabled' : 'Account Enabled',
        `${ invitee.name || invitee.email } 's account is now ${nextStatus === 'INACTIVE' ? 'disabled' : 'enabled'}.`
      );
loadInvitations();
    } catch (err: any) {
  toastError('Status Update Failed', err.message || 'Could not update account status.');
  toastError('Status Change Failed', err?.message || 'Could not update account status.');
} finally {
  setTogglingUserId(null);
  setActionLoadingId(null);
}
  };

// Helpers for badges
const renderRoleBadge = (role: string) => {
  const r = (role || '').toUpperCase();
  switch (r) {
    case 'OWNER':
      return <Badge variant="gold">Owner</Badge>;
    case 'MANAGER':
      return <Badge variant="warning">Manager</Badge>;
    case 'STAFF':
      return <Badge variant="default">Staff</Badge>;
    case 'CUSTOMER':
      return <Badge variant="success">Customer</Badge>;
    default:
      return <Badge variant="outline">{role}</Badge>;
      const handleRefreshActiveView = () => {
        loadRoleCatalog();
        if (activeTab === 'employees') {
          loadEmployees(empPage, true);
        } else {
          loadInvitations();
        }
      };

      const renderInvitationStatusBadge = (status: string) => {
        const s = (status || '').toUpperCase();
        switch (s) {
          case 'ACCEPTED':
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-success/15 text-success border border-success/30">
                <CheckCircle2 className="w-3 h-3" /> Accepted
              </span>
            );
          case 'PENDING':
          case 'INVITED':
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-warning/15 text-warning border border-warning/30">
                <Clock className="w-3 h-3" /> Pending
              </span>
            );
          case 'FAILED':
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-danger/15 text-danger border border-danger/30">
                <AlertCircle className="w-3 h-3" /> Failed
              </span>
            );
          case 'EXPIRED':
            return (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface-secondary text-muted border border-border">
                <XCircle className="w-3 h-3" /> Expired
              </span>
            );
          default:
            return <Badge variant="outline">{status}</Badge>;
        }
      };

      const renderAccountStatusBadge = (status: string) => {
        const s = (status || '').toUpperCase();
        if (s === 'ACTIVE') {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-success/15 text-success border border-success/30">
              <span className="w-1.5 h-1.5 rounded-full bg-success" /> Active
            </span>
          );
        }
        if (s === 'INVITED') {
          return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-warning/15 text-warning border border-warning/30">
              <span className="w-1.5 h-1.5 rounded-full bg-warning" /> Invited
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-surface-secondary text-muted border border-border">
            <span className="w-1.5 h-1.5 rounded-full bg-muted" /> Inactive
          </span>
        );
      };

      const totalPages = Math.ceil(totalRecords / limit) || 1;

      return (
        <div className="space-y-8 pb-12">
          {/* Topbar */}
          <AdminTopbar
            title="Manage Users"
            subtitle="Manage restaurant users, invitations, assigned roles, and account activity."
            title="Team Management"
            subtitle="Manage your restaurant employees, their accounts, and their assigned job roles."
            actions={
              <div className="flex items-center gap-3">
                {myProfile && (
                  <span className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-secondary border border-border text-xs text-muted">
                    <UserCheck className="w-3.5 h-3.5 text-primary" />
                    <span>{myProfile.fullName || myProfile.email}</span>
                  </span>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadData(true)}
                  disabled={isRefreshing}
                  onClick={handleRefreshActiveView}
                  disabled={employeesLoading || employeesRefreshing}
                  className="gap-1.5"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <RotateCw
                    className={`w-3.5 h-3.5 ${employeesRefreshing ? 'animate-spin' : ''}`}
                  />
                  <span>Refresh</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setInviteModalOpen(true)}
                  onClick={handleOpenAddEmployee}
                  className="gap-1.5 shadow-gold-glow"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>INVITE USER</span>
                  <span>Add Employee</span>
                </Button>
              </div>
            }
          />

          <div className="px-4 sm:px-6 lg:px-8 space-y-6">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {/* Location Hierarchy Navbar */}
              <LocationHierarchyBar
                subtitle="Choose your restaurant and branch location when onboarding employees"
                onChange={handleLocationChange}
              />

              {/* KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card elevation="glass" className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-muted">
                    <span className="text-[11px] uppercase tracking-wider font-medium">Total Users</span>
                    <span className="text-[11px] uppercase tracking-wider font-medium">
                      Team Employees
                    </span>
                    <Users className="w-4 h-4 text-primary" />
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
                    {isLoading ? '—' : summary.total_users}
                    {employeesLoading ? '—' : empTotal}
                  </div>
                  <p className="text-[10px] text-muted">Tenant user roster</p>
                  <p className="text-[10px] text-muted">
                    {activeCountOnPage} active on current view
                  </p>
                </Card>

                <Card elevation="glass" className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-muted">
                    <span className="text-[11px] uppercase tracking-wider font-medium">Managers</span>
                    <span className="text-[11px] uppercase tracking-wider font-medium">
                      Custom Job Roles
                    </span>
                    <ShieldCheck className="w-4 h-4 text-warning" />
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
                    {isLoading ? '—' : summary.managers}
                    {rolesLoading ? '—' : roles.length}
                  </div>
                  <p className="text-[10px] text-muted">Operational heads</p>
                  <p className="text-[10px] text-muted">
                    <Link to="/admin/roles" className="text-primary hover:underline">
                      Create or edit job roles
                    </Link>
                  </p>
                </Card>

                <Card elevation="glass" className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-muted">
                    <span className="text-[11px] uppercase tracking-wider font-medium">Staff</span>
                    <UserCheck className="w-4 h-4 text-primary" />
                    <span className="text-[11px] uppercase tracking-wider font-medium">
                      Active Location
                    </span>
                    <MapPin className="w-4 h-4 text-success" />
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
                    {isLoading ? '—' : summary.staff}
                    <div className="font-serif text-lg sm:text-xl font-medium text-foreground truncate">
                      {selectedLocation?.restaurant?.restaurant_name || tenant?.tenant_name || 'Organization'}
                    </div>
                    <p className="text-[10px] text-muted">Floor & dining staff</p>
                    <p className="text-[10px] text-muted truncate">
                      {selectedLocation?.branch?.branch_name || 'All Branches'}
                    </p>
                </Card>
              </div>

              <Card elevation="glass" className="p-4 space-y-2">
                <div className="flex items-center justify-between text-muted">
                  <span className="text-[11px] uppercase tracking-wider font-medium">Customers</span>
                  <Utensils className="w-4 h-4 text-success" />
                </div>
                <div className="font-serif text-2xl sm:text-3xl font-medium text-success">
                  {isLoading ? '—' : summary.customers}
                </div>
                <p className="text-[10px] text-muted">Registered diners</p>
              </Card>
              {/* Section Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('employees')}
                    className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${activeTab === 'employees'
                        ? 'bg-primary text-background shadow-sm'
                        : 'bg-surface border border-border text-muted hover:text-foreground'
                      }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Team Employees</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-background/20 text-[10px]">
                      {empTotal}
                    </span>
                  </button>

                  <Card elevation="glass" className="p-4 space-y-2">
                    <div className="flex items-center justify-between text-muted">
                      <span className="text-[11px] uppercase tracking-wider font-medium">Pending</span>
                      <Clock className="w-4 h-4 text-warning" />
                    </div>
                    <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
                      {isLoading ? '—' : summary.pending_invitations}
                    </div>
                    <p className="text-[10px] text-muted">Awaiting acceptance</p>
                  </Card>
                  <button
                    type="button"
                    onClick={() => setActiveTab('invitations')}
                    className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${activeTab === 'invitations'
                        ? 'bg-primary text-background shadow-sm'
                        : 'bg-surface border border-border text-muted hover:text-foreground'
                      }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Invitations &amp; Account Status</span>
                  </button>
                </div>

                <Card elevation="glass" className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-muted">
                    <span className="text-[11px] uppercase tracking-wider font-medium">Accepted</span>
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-medium text-success">
                    {isLoading ? '—' : summary.accepted_invitations}
                  </div>
                  <p className="text-[10px] text-muted">Confirmed invitations</p>
                </Card>
                {activeTab === 'invitations' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setInviteModalOpen(true)}
                    className="gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Invite via Email</span>
                  </Button>
                )}
              </div>

              {/* Filters and Search Bar */}
              <Card elevation="glass" className="p-4 overflow-visible relative z-20">
                <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                  {/* Search input */}
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search by user name or email address..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-2xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors"
                    />
                  </div>
                  {/* ==================================================================== */}
                  {/* TAB 1: TEAM EMPLOYEES                                                */}
                  {/* ==================================================================== */}
                  {activeTab === 'employees' && (
                    <div className="space-y-4">
                      {/* Search & Filters */}
                      <Card elevation="glass" className="p-4">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                          <div className="relative md:col-span-2">
                            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              placeholder="Search employees by name, email, or job role..."
                              value={empSearch}
                              onChange={(e) => setEmpSearch(e.target.value)}
                              className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60"
                            />
                          </div>

                          {/* Filter Dropdowns */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Role filter */}
                            <CustomSelect
                              compact
                              value={selectedRole}
                              onChange={(val) => {
                                setSelectedRole(val);
                                setPage(1);
                              }}
                              placeholder="All Roles"
                              className="min-w-[140px]"
                              menuClassName="min-w-[190px]"
                              options={roleFilterOptions}
                            />
                            <select
                              aria-label="Filter employees by job role"
                              value={empRoleFilter}
                              onChange={(e) => setEmpRoleFilter(e.target.value)}
                              className="px-3 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-primary/60"
                            >
                              <option value="ALL">All Job Roles</option>
                              {roles.map((role) => (
                                <option key={role.id} value={role.id}>
                                  {role.name}
                                </option>
                              ))}
                            </select>

                            {/* Invitation Status filter */}
                            <CustomSelect
                              compact
                              value={selectedInvitationStatus}
                              onChange={(val) => {
                                setSelectedInvitationStatus(val);
                                setPage(1);
                              }}
                              placeholder="All Invitation Statuses"
                              className="min-w-[185px]"
                              menuClassName="min-w-[215px]"
                              options={[
                                { value: '', label: 'All Invitation Statuses' },
                                { value: 'PENDING', label: 'Pending' },
                                { value: 'ACCEPTED', label: 'Accepted' },
                                { value: 'FAILED', label: 'Failed' },
                                { value: 'EXPIRED', label: 'Expired' },
                              ]}
                            />
                            <select
                              aria-label="Filter employees by status"
                              value={empStatusFilter}
                              onChange={(e) => setEmpStatusFilter(e.target.value)}
                              className="px-3 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-primary/60"
                            >
                              <option value="ALL">All Account Statuses</option>
                              <option value="ACTIVE">Active Accounts</option>
                              <option value="INACTIVE">Disabled / Inactive</option>
                            </select>
                          </div>
                      </Card>

                      {/* Account Status filter */}
                      <CustomSelect
                        compact
                        value={selectedAccountStatus}
                        onChange={(val) => {
                          setSelectedAccountStatus(val);
                          setPage(1);
                        }}
                        placeholder="All Account Statuses"
                        className="min-w-[175px]"
                        menuClassName="min-w-[205px]"
                        options={[
                          { value: '', label: 'All Account Statuses' },
                          { value: 'ACTIVE', label: 'Active' },
                          { value: 'INACTIVE', label: 'Inactive' },
                        ]}
                      />
                      {/* Employee Table */}
                      <div className="rounded-2xl bg-surface border border-border shadow-luxury overflow-hidden">
                        {employeesLoading ? (
                          <div className="p-6 space-y-3">
                            {[1, 2, 3, 4].map((row) => (
                              <LoadingSkeleton key={row} className="h-12 w-full rounded-xl" />
                            ))}
                          </div>
                        ) : employeesError ? (
                          <div className="p-10 text-center space-y-4">
                            <div className="w-12 h-12 rounded-2xl bg-danger/10 border border-danger/30 text-danger flex items-center justify-center mx-auto">
                              <AlertCircle className="w-6 h-6" />
                            </div>
                            <div className="space-y-1 max-w-md mx-auto">
                              <h3 className="font-serif text-xl text-foreground">Unable to Load Employees</h3>
                              <p className="text-xs text-muted">{employeesError}</p>
                            </div>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => loadEmployees(empPage, false)}
                              className="gap-1.5"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Retry</span>
                            </Button>
                          </div>
                        ) : filteredEmployees.length === 0 ? (
                          <div className="p-12 text-center space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/25 text-primary flex items-center justify-center mx-auto">
                              <Users className="w-7 h-7" />
                            </div>
                            <div className="space-y-1 max-w-md mx-auto">
                              <h3 className="font-serif text-2xl text-foreground">
                                {employees.length === 0 ? 'No Employees Added Yet' : 'No Matching Employees'}
                              </h3>
                              <p className="text-xs text-muted leading-relaxed">
                                {employees.length === 0
                                  ? 'Add your first restaurant employee and assign one of your custom job roles.'
                                  : 'Try clearing your search or role filter to view all employees.'}
                              </p>
                            </div>
                            {employees.length === 0 ? (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={handleOpenAddEmployee}
                                className="gap-1.5 shadow-gold-glow"
                              >
                                <UserPlus className="w-4 h-4" />
                                <span>Add First Employee</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEmpSearch('');
                                  setEmpRoleFilter('ALL');
                                  setEmpStatusFilter('ALL');
                                }}
                              >
                                Clear Filters
                              </Button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="overflow-x-auto lg:overflow-x-hidden">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-border bg-surface-secondary/60 text-[11px] uppercase tracking-wider text-muted font-medium">
                                    <th className="py-3.5 px-4">Employee</th>
                                    <th className="py-3.5 px-4">Email</th>
                                    <th className="py-3.5 px-4">Assigned Role</th>
                                    <th className="py-3.5 px-4 hidden md:table-cell">Workplace</th>
                                    <th className="py-3.5 px-4">Status</th>
                                    <th className="py-3.5 px-4 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70 text-xs">
                                  {filteredEmployees.map((emp) => {
                                    const assignedRoleName = resolveEmployeeRoleName(emp);
                                    const isDisabled =
                                      emp.isActive === false ||
                                      (emp.status || '').toLowerCase().includes('inactive') ||
                                      (emp.status || '').toLowerCase().includes('disabled');
                                    const workplaceLabel =
                                      emp.location?.label ||
                                      emp.location?.city ||
                                      [emp.restaurantName, emp.branchName].filter(Boolean).join(' - ') ||
                                      'Organization';

                                    {
                                      (searchQuery || selectedRole || selectedInvitationStatus || selectedAccountStatus) && (
                                        <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters} className="text-xs text-muted">
                                          Clear
                                        </Button>
                                      )
                                    }
                                    return (
                                      <tr
                                        key={emp.id}
                                        className="hover:bg-surface-secondary/40 transition-colors"
                                      >
                                        <td className="py-3.5 px-4">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 rounded-full bg-primary/15 border border-primary/25 text-primary flex items-center justify-center font-serif text-xs font-medium shrink-0">
                                              {(emp.fullName || emp.email || 'E').charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                              <p className="font-medium text-foreground truncate">
                                                {emp.fullName}
                                              </p>
                                              {emp.createdAt && (
                                                <p className="text-[10px] text-muted">
                                                  Added {formatDate(emp.createdAt)}
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                        </td>

                                        <Button type="submit" variant="primary" size="sm" className="gap-1 text-xs">
                                          <Filter className="w-3 h-3" />
                                          <span>Filter</span>
                                        </Button>
                                      </div>
          </form>
                              </Card>
                              <td className="py-3.5 px-4 text-muted truncate max-w-[200px]">
                                {emp.email}
                              </td>

                              {/* User Management Table */}
                              <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead>
                                      <tr className="border-b border-border/80 bg-surface-secondary/70 text-[11px] uppercase tracking-wider text-muted">
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">User Name</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Email Address</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Assigned Role</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Invitation Status</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Account Status</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Invited On</th>
                                        <th className="px-4 py-3.5 font-medium whitespace-nowrap">Accepted On</th>
                                        <th className="px-4 py-3.5 font-medium text-right whitespace-nowrap">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/40">
                                      {isLoading ? (
                                        <tr>
                                          <td colSpan={8} className="px-4 py-16 text-center text-muted text-xs">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                              <span>Loading user directory...</span>
                                            </div>
                                          </td>
                                        </tr>
                                      ) : users.length === 0 ? (
                                        <tr>
                                          <td colSpan={8} className="px-4 py-16 text-center text-muted font-serif italic">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                              <Users className="w-8 h-8 text-muted/40" />
                                              <p className="text-sm">No users found matching your search criteria.</p>
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setInviteModalOpen(true)}
                                                className="mt-2 text-xs"
                                              >
                                                Invite New User
                                              </Button>
                                            </div>
                                          </td>
                                        </tr>
                                      ) : (
                                        users.map((item) => {
                                          const isAccepted = item.invitation_status === 'ACCEPTED';
                                          const canResend = !isAccepted && Boolean(item.invitation_id);
                                          <td className="py-3.5 px-4">
                                            <Badge variant="gold" size="sm">
                                              {assignedRoleName}
                                            </Badge>
                                          </td>

                                          return (
                                            <tr key={item.user_id || item.email} className="hover:bg-surface-secondary/40 transition-colors">
                                              {/* User Name */}
                                              <td className="px-4 py-3.5 whitespace-nowrap">
                                                <div className="flex items-center gap-3">
                                                  <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-medium text-xs shrink-0">
                                                    {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                                  </div>
                                                  <div>
                                                    <span className="font-medium text-foreground text-xs block">{item.name}</span>
                                                    {item.branch_name && (
                                                      <span className="text-[10px] text-muted flex items-center gap-1">
                                                        <Store className="w-2.5 h-2.5" />
                                                        {item.branch_name}
                                                      </span>
                                                    )}
                                                  </div>
                                                </div>
                                              </td>
                                              <td className="py-3.5 px-4 hidden md:table-cell text-muted truncate max-w-[180px]">
                                                {workplaceLabel}
                                              </td>

                                              {/* Email Address */}
                                              <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-foreground/80">
                                                {item.email}
                                              </td>
                                              <td className="py-3.5 px-4">
                                                <Badge
                                                  variant={isDisabled ? 'danger' : 'success'}
                                                  size="sm"
                                                >
                                                  {emp.status || (isDisabled ? 'Inactive' : 'Active')}
                                                </Badge>
                                              </td>

                                              {/* Assigned Role */}
                                              <td className="px-4 py-3.5 whitespace-nowrap">{renderRoleBadge(item.role)}</td>
                                              <td className="py-3.5 px-4">
                                                <div className="flex items-center justify-end gap-1.5">
                                                  <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleOpenDetailsModal(emp)}
                                                    className="px-2 h-8 text-xs gap-1"
                                                    title="View employee details"
                                                  >
                                                    <Eye className="w-3.5 h-3.5" />
                                                    <span className="hidden xl:inline">View</span>
                                                  </Button>
                                                  <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleOpenEditEmployee(emp)}
                                                    className="px-2 h-8 text-xs gap-1"
                                                    title="Edit employee or change role"
                                                  >
                                                    <Pencil className="w-3.5 h-3.5" />
                                                    <span className="hidden xl:inline">Edit</span>
                                                  </Button>
                                                  <Button
                                                    type="button"
                                                    variant="danger"
                                                    size="sm"
                                                    onClick={() => setEmployeeToDelete(emp)}
                                                    className="px-2 h-8 text-xs gap-1"
                                                    title="Remove employee"
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    <span className="hidden xl:inline">Delete</span>
                                                  </Button>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                    </tbody>
                                  </table>
                                </div>

                                {/* Invitation Status */}
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  {renderInvitationStatusBadge(item.invitation_status)}
                                  {item.resend_count > 0 && (
                                    <span className="text-[10px] text-muted block mt-0.5">
                                      Resent {item.resend_count}x
                                    </span>
                                  )}
                                </td>
                                {/* Pagination Footer */}
                                <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-surface-secondary/30">
                                  <span>
                                    Showing <strong className="text-foreground">{filteredEmployees.length}</strong>{' '}
                                    of <strong className="text-foreground">{empTotal}</strong> employees
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={empPage <= 1}
                                      onClick={() => setEmpPage((p) => Math.max(1, p - 1))}
                                      className="h-7 px-2 gap-1"
                                    >
                                      <ChevronLeft className="w-3.5 h-3.5" />
                                      <span>Prev</span>
                                    </Button>
                                    <span className="text-[11px]">
                                      Page {empPage} of {empTotalPages}
                                    </span>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={empPage >= empTotalPages}
                                      onClick={() => setEmpPage((p) => Math.min(empTotalPages, p + 1))}
                                      className="h-7 px-2 gap-1"
                                    >
                                      <span>Next</span>
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              </>
              )}
                            </div>
                          </div>
        )}

                        {/* Account Status */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {renderAccountStatusBadge(item.account_status)}
                        </td>
                        {/* ==================================================================== */}
                        {/* TAB 2: INVITATIONS & ACCOUNT ACCESS (RMS INVITATION SERVICE)         */}
                        {/* ==================================================================== */}
                        {activeTab === 'invitations' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-surface-secondary/50 border border-border text-xs text-muted flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                Email invitations onboard Managers &amp; Staff through secure email links and allow enabling or disabling account access.
              </span>
              <span className="text-[11px] font-medium text-foreground shrink-0">
                {invitationSummary.pending_invitations} Pending Invite(s)
              </span>
            </div>

                        {/* Invited On */}
                        <td className="px-4 py-3.5 whitespace-nowrap text-muted text-[11px]">
                          {item.invited_on ? formatDate(item.invited_on) : '—'}
                        </td>
            <Card elevation="glass" className="p-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search invited team members..."
                    value={invSearch}
                    onChange={(e) => {
                      setInvSearch(e.target.value);
                      setInvPage(1);
                    }}
                    className="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60"
                  />
                </div>

                        {/* Accepted On */}
                        <td className="px-4 py-3.5 whitespace-nowrap text-muted text-[11px]">
                          {item.accepted_on ? formatDate(item.accepted_on) : '—'}
                        </td>
                <select
                  aria-label="Filter invitations by status"
                  value={invStatusFilter}
                  onChange={(e) => {
                    setInvStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'ACCEPTED');
                    setInvPage(1);
                  }}
                  className="px-3 py-2 bg-surface-secondary border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-primary/60"
                >
                  <option value="ALL">All Invitation Statuses</option>
                  <option value="PENDING">Pending Acceptance</option>
                  <option value="ACCEPTED">Accepted</option>
                </select>
              </div>
            </Card>

                        {/* Actions */}
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {/* View Details */}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-muted hover:text-foreground"
                              title="View User Details & Activity"
                              onClick={() => {
                                setSelectedUser(item);
                                setDetailsModalOpen(true);
                              }}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="ml-1 hidden sm:inline">Details</span>
                            </Button>
            <div className="rounded-2xl bg-surface border border-border shadow-luxury overflow-hidden">
              {invitationsLoading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((r) => (
                    <LoadingSkeleton key={r} className="h-12 w-full rounded-xl" />
                  ))}
                </div>
              ) : invitationsError ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-xs text-danger">{invitationsError}</p>
                  <Button type="button" variant="outline" size="sm" onClick={loadInvitations}>
                    Retry
                  </Button>
                </div>
              ) : invitations.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Mail className="w-8 h-8 text-muted mx-auto" />
                  <p className="text-xs text-muted">No invitation records found.</p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto lg:overflow-x-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border bg-surface-secondary/60 text-[11px] uppercase tracking-wider text-muted font-medium">
                          <th className="py-3.5 px-4">Team Member</th>
                          <th className="py-3.5 px-4">Email</th>
                          <th className="py-3.5 px-4">Invitation</th>
                          <th className="py-3.5 px-4">Account Access</th>
                          <th className="py-3.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70 text-xs">
                        {invitations.map((item) => {
                          const isBusy = actionLoadingId === item.user_id;
                          return (
                            <tr key={item.user_id} className="hover:bg-surface-secondary/40">
                              <td className="py-3.5 px-4">
                                <p className="font-medium text-foreground">{item.name || 'Invited User'}</p>
                                <p className="text-[10px] text-muted">
                                  {item.branch_name || item.restaurant_name || item.role}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-muted">{item.email}</td>
                              <td className="py-3.5 px-4">
                                <Badge
                                  variant={item.invitation_status === 'ACCEPTED' ? 'success' : 'warning'}
                                  size="sm"
                                  className="gap-1"
                                >
                                  {item.invitation_status === 'ACCEPTED' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : (
                                    <Clock className="w-3 h-3" />
                                  )}
                                  <span>{item.invitation_status}</span>
                                </Badge>
                              </td>
                              <td className="py-3.5 px-4">
                                <Badge
                                  variant={item.account_status === 'ACTIVE' ? 'success' : 'danger'}
                                  size="sm"
                                  className="gap-1"
                                >
                                  {item.account_status === 'ACTIVE' ? (
                                    <UserCheck className="w-3 h-3" />
                                  ) : (
                                    <XCircle className="w-3 h-3" />
                                  )}
                                  <span>
                                    {item.account_status === 'ACTIVE' ? 'Enabled' : 'Disabled'}
                                  </span>
                                </Badge>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setSelectedInviteDetails(item)}
                                    className="px-2 h-8 text-xs gap-1"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span className="hidden xl:inline">View</span>
                                  </Button>
                                  {item.invitation_status !== 'ACCEPTED' && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={isBusy}
                                      onClick={() => handleResendInvitation(item)}
                                      className="px-2 h-8 text-xs gap-1"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>Resend</span>
                                    </Button>
                                  )}
                                  {item.role !== 'OWNER' && (
                                    <Button
                                      type="button"
                                      variant={item.account_status === 'ACTIVE' ? 'danger' : 'outline'}
                                      size="sm"
                                      disabled={isBusy}
                                      onClick={() => handleToggleInvitationAccountStatus(item)}
                                      className="px-2 h-8 text-xs gap-1"
                                    >
                                      {item.account_status === 'ACTIVE' ? (
                                        <>
                                          <UserX className="w-3.5 h-3.5" />
                                          <span>Disable Account</span>
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck className="w-3.5 h-3.5" />
                                          <span>Enable Account</span>
                                        </>
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                            {/* Resend Invitation */}
                            {canResend && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-primary border-primary/30 hover:bg-primary/10"
                                title="Resend Invitation Email"
                                disabled={resendingId === item.invitation_id}
                                onClick={() => handleResendInvitation(item.invitation_id!, item.email)}
                              >
                                <Send className={`w-3 h-3 ${resendingId === item.invitation_id ? 'animate-spin' : ''}`} />
                                <span className="ml-1 hidden sm:inline">Resend</span>
                              </Button>
                            )}

                            {/* Toggle Account Status */}
                            {item.role !== 'OWNER' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className={`h-7 px-2 text-xs ${item.account_status === 'ACTIVE'
                                  ? 'text-danger/80 hover:text-danger'
                                  : 'text-success/80 hover:text-success'
                                  }`}
                                title={item.account_status === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account'}
                                disabled={togglingUserId === item.user_id}
                                onClick={() => handleToggleUserStatus(item)}
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span className="ml-1 hidden sm:inline">
                                  {item.account_status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                                </span>
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
                  <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted">
                    <span>Total Invitations: {invTotal}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={invPage <= 1}
                        onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                        className="h-7 px-2"
                      >
                        Prev
                      </Button>
                      <span>
                        Page {invPage} of {invTotalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={invPage >= invTotalPages}
                        onClick={() => setInvPage((p) => Math.min(invTotalPages, p + 1))}
                        className="h-7 px-2"
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </>
              )}
                    </div>
          </div>

                {/* Table Pagination Footer */}
                {totalRecords > 0 && (
                  <div className="px-4 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted">
                    <div>
                      Showing <span className="font-medium text-foreground">{users.length > 0 ? (page - 1) * limit + 1 : 0}</span> to{' '}
                      <span className="font-medium text-foreground">{Math.min(page * limit, totalRecords)}</span> of{' '}
                      <span className="font-medium text-foreground">{totalRecords}</span> users
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </Button>
                      <span className="px-2 font-mono text-[11px]">
                        Page {page} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
            </div>
        )}
          </div>

          {/* -------------------- USER DETAILS MODAL / DRAWER -------------------- */}
          {/* Add / Edit Employee Modal */}
          <EmployeeFormModal
            isOpen={employeeModalOpen}
            onClose={() => {
              setEmployeeModalOpen(false);
              setEmployeeFormError(null);
            }}
            mode={employeeModalMode}
            roles={roles}
            rolesLoading={rolesLoading}
            initialEmployee={editingEmployee}
            isLoadingEmployee={isLoadingEditEmployee}
            isSubmitting={isSubmittingEmployee}
            error={employeeFormError}
            selectedLocationLabel={selectedLocationLabel}
            branchLocationPayload={selectedBranchLocationPayload}
            onSubmitCreate={handleSubmitCreateEmployee}
            onSubmitEdit={handleSubmitEditEmployee}
          />

          {/* Employee Details Modal */}
          <EmployeeDetailsModal
            isOpen={detailsModalOpen}
            onClose={() => {
              setDetailsModalOpen(false);
              setViewedEmployee(null);
            }}
            employee={viewedEmployee}
            isLoading={isLoadingDetails}
            error={detailsError}
            roles={roles}
            features={features}
            onEditClick={(emp) => {
              setDetailsModalOpen(false);
              handleOpenEditEmployee(emp);
            }}
          />

          {/* Delete Employee Confirmation */}
          <ConfirmDialog
            isOpen={Boolean(employeeToDelete)}
            onClose={() => setEmployeeToDelete(null)}
            onConfirm={handleConfirmDeleteEmployee}
            title="Remove Employee"
            description={
              employeeToDelete
                ? `Are you sure you want to remove ${employeeToDelete.fullName} (${employeeToDelete.email}) from your team?`
                : ''
            }
            confirmText="Remove Employee"
            variant="danger"
            isLoading={isDeletingEmployee}
          />

          {/* Invitation Details Modal */}
          <Modal
            isOpen={detailsModalOpen}
            onClose={() => setDetailsModalOpen(false)}
            title="User & Invitation Details"
            subtitle="Comprehensive user profile, role permissions, and traceable activity logs."
            maxWidth="lg"
            isOpen={Boolean(selectedInviteDetails)}
            onClose={() => setSelectedInviteDetails(null)}
            title="Invitation Details"
            subtitle="Track email invitation delivery and account activation status."
            maxWidth="md"
          >
            {selectedUser && (
              <div className="space-y-6 pt-2">
                {/* Header Persona card */}
                <div className="p-4 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-serif text-lg font-medium">
                      {selectedUser.name ? selectedUser.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <h3 className="font-medium text-foreground text-sm">{selectedUser.name}</h3>
                      <p className="font-mono text-xs text-muted">{selectedUser.email}</p>
                    </div>
                    {selectedInviteDetails && (
                      <div className="space-y-4 text-xs">
                        <div className="p-3.5 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
                          <div>
                            <p className="font-medium text-foreground text-sm">
                              {selectedInviteDetails.name || 'Invited Employee'}
                            </p>
                            <p className="text-muted">{selectedInviteDetails.email}</p>
                          </div>
                          <div className="text-right space-y-1">
                            {renderRoleBadge(selectedUser.role)}
                            <div>{renderAccountStatusBadge(selectedUser.account_status)}</div>
                          </div>
                          <Badge
                            variant={selectedInviteDetails.account_status === 'ACTIVE' ? 'success' : 'danger'}
                            size="sm"
                          >
                            {selectedInviteDetails.account_status === 'ACTIVE' ? 'Enabled' : 'Disabled'}
                          </Badge>
                        </div>

                        {/* User & Invitation Metadata Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2">
                            <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                              User Information
                              <div className="space-y-2 p-3.5 rounded-xl bg-surface-secondary/40 border border-border">
                                <div className="flex justify-between">
                                  <span className="text-muted">Invitation Status:</span>
                                  <span className="font-medium text-foreground">
                                    {selectedInviteDetails.invitation_status}
                                  </span>
                                  <div className="space-y-1.5 text-foreground">
                                    <div className="flex justify-between">
                                      <span className="text-muted">User ID:</span>
                                      <span className="font-mono text-[11px]">{selectedUser.user_id}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-muted">Tenant Scope:</span>
                                      <span className="font-mono text-[11px]">{selectedUser.tenant_id}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-muted">Assigned Branch:</span>
                                      <span className="font-medium">{selectedUser.branch_name || 'All Branches / Unassigned'}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-muted">Assigned Restaurant:</span>
                                      <span className="font-medium">{selectedUser.restaurant_name || 'Flagship Portfolio'}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2">
                                  <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                                    Invitation Tracking
                                    <div className="flex justify-between">
                                      <span className="text-muted">Email Delivery:</span>
                                      <span className="font-medium text-foreground">
                                        {selectedInviteDetails.delivery_status}
                                      </span>
                                      <div className="space-y-1.5 text-foreground">
                                        <div className="flex justify-between">
                                          <span className="text-muted">Invitation Status:</span>
                                          <span>{renderInvitationStatusBadge(selectedUser.invitation_status)}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Email Delivery:</span>
                                          <span className={selectedUser.delivery_status === 'SENT' ? 'text-success font-medium' : selectedUser.delivery_status === 'FAILED' ? 'text-danger font-medium' : 'text-muted'}>
                                            {selectedUser.delivery_status}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Resend Attempts:</span>
                                          <span className="font-mono">{selectedUser.resend_count}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Invited By:</span>
                                          <span className="font-mono text-[11px]">{selectedUser.invited_by || 'Registration'}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Invited On:</span>
                                          <span>{selectedUser.invited_on ? formatDate(selectedUser.invited_on) : '—'}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Accepted On:</span>
                                          <span>{selectedUser.accepted_on ? formatDate(selectedUser.accepted_on) : 'Not accepted yet'}</span>
                                        </div>
                                      </div>
                                    </div>
                                </div>

                                {/* Matched Custom Role Permissions if any */}
                                {(() => {
                                  const matchedRole = customRoles.find(
                                    (r) => r.name.trim().toLowerCase() === (selectedUser.role || '').trim().toLowerCase()
                                  );
                                  if (!matchedRole) return null;
                                  return (
                                    <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] uppercase tracking-wider text-muted font-medium">
                                          Custom Role Permissions ({matchedRole.permissions.length})
                                        </span>
                                        <Link to="/admin/roles" className="text-[11px] text-primary hover:underline">
                                          Manage Roles
                                        </Link>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {matchedRole.permissions.map((perm) => (
                                          <Badge key={perm} variant="gold" size="sm">
                                            {getPermissionDisplayText(perm, permissionLookup)}
                                          </Badge>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })()}

                                {/* Delivery Error Notice if failed */}
                                {selectedUser.delivery_error && (
                                  <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-start gap-2.5">
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                    <div>
                                      <strong className="block font-medium">Email Transmission Error:</strong>
                                      <span>{selectedUser.delivery_error}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-muted">Invited On:</span>
                                      <span>
                                        {selectedInviteDetails.invited_on
                                          ? formatDate(selectedInviteDetails.invited_on)
                                          : '—'}
                                      </span>
                                    </div>
            )}

                                    {/* Traceable Audit Activity Timeline */}
                                    <div className="space-y-3">
                                      <div className="flex items-center gap-1.5 text-foreground font-medium text-xs uppercase tracking-wider">
                                        <History className="w-4 h-4 text-primary" />
                                        <span>Traceable Activity & Audit Logs</span>
                                        <div className="flex justify-between">
                                          <span className="text-muted">Accepted On:</span>
                                          <span>
                                            {selectedInviteDetails.accepted_on
                                              ? formatDate(selectedInviteDetails.accepted_on)
                                              : 'Waiting for acceptance'}
                                          </span>
                                        </div>

                                        <div className="p-4 rounded-xl border border-border bg-surface-secondary/40 space-y-3 max-h-56 overflow-y-auto">
                                          {!selectedUser.events || selectedUser.events.length === 0 ? (
                                            <p className="text-xs text-muted font-serif italic text-center py-4">
                                              No historical events recorded yet.
                                            </p>
                                          ) : (
                                            <div className="relative border-l border-border/80 ml-3 space-y-4 py-1">
                                              {selectedUser.events.map((evt, idx) => (
                                                <div key={idx} className="relative pl-5 text-xs">
                                                  {/* Timeline dot */}
                                                  <div className="absolute -left-1.5 top-1 w-3 h-3 rounded-full bg-primary border-2 border-surface" />
                                                  <div className="flex items-center justify-between text-[11px] text-muted">
                                                    <span className="font-mono font-medium text-primary">
                                                      {evt.event_type.replace(/_/g, ' ')}
                                                    </span>
                                                    <span>{formatDate(evt.timestamp)}</span>
                                                  </div>
                                                  <p className="text-xs text-foreground mt-0.5">{evt.description}</p>
                                                  {evt.actor && (
                                                    <span className="text-[10px] text-muted block mt-0.5 font-mono">
                                                      Actor: {evt.actor}
                                                    </span>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {/* Action Buttons in Modal */}
                                      <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                                        {selectedUser.invitation_status !== 'ACCEPTED' && selectedUser.invitation_id && (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5 text-primary border-primary/30"
                                            disabled={resendingId === selectedUser.invitation_id}
                                            onClick={() => handleResendInvitation(selectedUser.invitation_id!, selectedUser.email)}
                                          >
                                            <Send className={`w-3.5 h-3.5 ${resendingId === selectedUser.invitation_id ? 'animate-spin' : ''}`} />
                                            <span>Resend Invitation Email</span>
                                          </Button>
                                        )}

                                        {selectedUser.role !== 'OWNER' && (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5"
                                            disabled={togglingUserId === selectedUser.user_id}
                                            onClick={() => handleToggleUserStatus(selectedUser)}
                                          >
                                            <UserX className="w-3.5 h-3.5" />
                                            <span>
                                              {selectedUser.account_status === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account'}
                                            </span>
                                          </Button>
                                        )}

                                        <Button variant="ghost" size="sm" onClick={() => setDetailsModalOpen(false)}>
                                          Close
                                        </Button>
                                      </div>
                                    </div>
        )}
                                  </Modal>

      {/* -------------------- INVITE USER MODAL -------------------- */}
                                {/* Invite Employee via Email Modal */}
                                <Modal
                                  isOpen={inviteModalOpen}
                                  onClose={() => setInviteModalOpen(false)}
                                  title="Invite User"
                                  subtitle="Invite a new Manager, Staff, or Customer to your restaurant tenant organization."
                                  title="Invite Team Member via Email"
                                  subtitle="Send an onboarding invitation link so a team member can activate their login."
                                  maxWidth="md"
                                >
                                  <form onSubmit={handleSendInvitation} className="space-y-4 pt-2">
                                    {/* Full Name */}
                                    <div className="space-y-1.5">
                                      <label className="text-xs font-medium text-foreground">
                                        Full Name <span className="text-primary">*</span>
                                      </label>
                                      <Input
                                        type="text"
                                        placeholder="e.g. Eleanor Vance"
                                        value={inviteFullName}
                                        onChange={(e) => setInviteFullName(e.target.value)}
                                        required
                                      />
                                    </div>
                                    <form onSubmit={handleSendInvite} className="space-y-4">
                                      <Input
                                        label="Full Name *"
                                        placeholder="e.g., Rimi Banerjee"
                                        value={inviteFullName}
                                        onChange={(e) => setInviteFullName(e.target.value)}
                                        required
                                      />

                                      {/* Email Address */}
                                      <div className="space-y-1.5">
                                        <label className="text-xs font-medium text-foreground">
                                          Email Address <span className="text-primary">*</span>
                                        </label>
                                        <Input
                                          type="email"
                                          placeholder="e.g. eleanor.vance@luxuryhospitality.com"
                                          value={inviteEmail}
                                          onChange={(e) => setInviteEmail(e.target.value)}
                                          required
                                        />
                                      </div>
                                      <Input
                                        label="Employee Email *"
                                        type="email"
                                        placeholder="staff@restaurant.com"
                                        value={inviteEmail}
                                        onChange={(e) => setInviteEmail(e.target.value)}
                                        required
                                      />

                                      {/* Role Selection */}
                                      <div className="space-y-1.5">
                                        <label className="text-xs font-medium text-foreground">
                                          Assigned Role <span className="text-primary">*</span>
                                          <div>
                                            <label className="text-[11px] uppercase tracking-wider text-muted font-medium block mb-1.5">
                                              Invitation Access Level
                                            </label>
                                            <div className="grid grid-cols-3 gap-2">
                                              {(['MANAGER', 'STAFF', 'CUSTOMER'] as const).map((r) => (
            <div className="grid grid-cols-2 gap-2">
              {(['STAFF', 'MANAGER'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setInviteRole(r)}
                  className={`p-2.5 rounded-xl border text-xs font-medium transition-all text-center ${inviteRole === r
                    ? 'border-primary bg-primary/10 text-primary shadow-sm'
                    : 'border-border bg-surface-secondary text-muted hover:text-foreground'
                    }`}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    inviteRole === r
                      ? 'bg-primary/15 border-primary text-primary'
                      : 'bg-surface-secondary border-border text-muted hover:text-foreground'
                  }`}
                >
                  {r === 'MANAGER' && 'Manager'}
                  {r === 'STAFF' && 'Staff'}
                  {r === 'CUSTOMER' && 'Customer'}
                  {r === 'MANAGER' ? 'Manager' : 'Staff'}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-muted">
              {inviteRole === 'MANAGER' && 'Full branch management, orders, billing, and staff operations.'}
              {inviteRole === 'STAFF' && 'Order placement, billing fulfillment, and kitchen status updates.'}
              {inviteRole === 'CUSTOMER' && 'Guest dining portal, digital ordering, and bill reviews.'}
            </p>
            {
                                                  customRoles.length > 0 && (
                                                    <div className="p-2.5 rounded-xl bg-surface-secondary/60 border border-border space-y-1.5">
                                                      <div className="flex items-center justify-between gap-2 text-[10px]">
                                                        <span className="uppercase tracking-wider text-muted font-medium">
                                                          Tenant Custom Roles ({customRoles.length})
                                                        </span>
                                                        <Link
                                                          to="/admin/roles"
                                                          onClick={() => setInviteModalOpen(false)}
                                                          className="text-primary hover:underline font-medium"
                                                        >
                                                          Manage in Roles
                                                        </Link>
                                                      </div>
                                                      <div className="flex flex-wrap gap-1">
                                                        {customRoles.slice(0, 6).map((cr) => (
                                                          <span
                                                            key={cr.id}
                                                            className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] bg-surface border border-border text-foreground/85"
                                                          >
                                                            {cr.name}
                                                          </span>
                                                        ))}
                                                        {customRoles.length > 6 && (
                                                          <span className="text-[10px] text-muted px-1">+{customRoles.length - 6} more</span>
                                                        )}
                                                      </div>
                                                      <p className="text-[10px] text-muted">
                                                        Invitations currently assign Keycloak-mapped roles (Manager, Staff, Customer).
                                                      </p>
                                                    </div>
                                                  )
                                                }
          </div>

                                            {/* Optional Restaurant Selection */}
                                            {restaurants.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Restaurant Portfolio <span className="text-muted">(Optional)</span>
              </label>
              <CustomSelect
                compact
                placement="top"
                value={inviteRestaurantId}
                onChange={(val) => {
                  setInviteRestaurantId(val);
                  const rel = branches.filter((b) => b.restaurant_id === val);
                  if (rel.length > 0) setInviteBranchId(rel[0].branch_id);
                  else setInviteBranchId('');
                }}
                placeholder="All Restaurants / Default"
                menuClassName="z-[110]"
                options={[
                  { value: '', label: 'All Restaurants / Default' },
                  ...restaurants.map((rest) => ({
                    value: rest.restaurant_id,
                    label: rest.restaurant_name,
                  })),
                ]}
              />
            </div>
            <CustomSelect
              compact
              label="Restaurant (Optional)"
              value={inviteRestaurantId}
              onChange={(val) => setInviteRestaurantId(val)}
              placeholder="All Restaurants"
              options={[
                { value: '', label: 'All Restaurants' },
                ...restaurants.map((r) => ({
                  value: r.restaurant_id,
                  label: r.restaurant_name,
                })),
              ]}
            />
                                            )}

                                            {/* Optional Branch Assignment */}
                                            {branches.length > 0 && (
                                              <div className="space-y-1.5">
                                                <label className="text-xs font-medium text-foreground">
                                                  Branch Location <span className="text-muted">(Optional)</span>
                                                </label>
                                                <CustomSelect
                                                  compact
                                                  placement="top"
                                                  value={inviteBranchId}
                                                  onChange={(val) => setInviteBranchId(val)}
                                                  placeholder="All Branches"
                                                  menuClassName="z-[110]"
                                                  options={[
                                                    { value: '', label: 'All Branches' },
                                                    ...(inviteRestaurantId
                                                      ? branches.filter((b) => b.restaurant_id === inviteRestaurantId)
                                                      : branches
                                                    ).map((branch) => ({
                                                      value: branch.branch_id,
                                                      label: branch.branch_name,
                                                      sublabel: branch.city,
            < CustomSelect
              compact
              label = "Branch Location (Optional)"
              value = { inviteBranchId }
              onChange = {(val) => setInviteBranchId(val)}
                                                placeholder="All Branches"
                                                options={[
                                                  { value: '', label: 'All Branches' },
                                                  ...branches
                                                    .filter((b) => !inviteRestaurantId || b.restaurant_id === inviteRestaurantId)
                                                    .map((b) => ({
                                                      value: b.branch_id,
                                                      label: b.branch_name,
                                                      sublabel: b.city,
                                                    })),
                                                ]}
              />
                                              </div>
              ]}
            />
          )}

                                            {/* Action buttons */}
                                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                                              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="sm"
                                                  onClick={() => setInviteModalOpen(false)}
                                                  disabled={isInviting}
                                                >
                                                  Cancel
                                                </Button>
                                                <Button
                                                  type="submit"
                                                  variant="primary"
                                                  size="sm"
                                                  disabled={isInviting}
                                                  className="gap-1.5 shadow-gold-glow"
                                                >
                                                  {isInviting ? (
                                                    <>
                                                      <div className="w-3.5 h-3.5 border-2 border-surface border-t-transparent rounded-full animate-spin" />
                                                      <span>Transmitting Invitation...</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <Send className="w-3.5 h-3.5" />
                                                      <span>Send Invitation</span>
                                                    </>
                                                  )}
                                                  <Button type="submit" variant="primary" size="sm" disabled={isInviting} className="gap-1.5">
                                                    <Send className="w-3.5 h-3.5" />
                                                    <span>{isInviting ? 'Sending...' : 'Send Invitation'}</span>
                                                  </Button>
                                              </div>
                                            </form>
                                          </Modal>
                                      </div>
                                      );
};
