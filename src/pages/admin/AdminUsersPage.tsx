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
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { hasAnyPermission } from '@/lib/permissions';
import { PermissionEnum } from '@/types/permissions';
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

function deriveBaseAccessRole(roleObj?: Role): 'MANAGER' | 'STAFF' | 'END_USER' {
  if (!roleObj) return 'STAFF';
  const nameLower = (roleObj.name || '').trim().toLowerCase();
  if (nameLower === 'end_user' || nameLower === 'end user' || nameLower === 'customer') {
    return 'END_USER';
  }
  if (
    nameLower.includes('manager') ||
    nameLower.includes('admin') ||
    nameLower.includes('supervisor') ||
    nameLower.includes('owner')
  ) {
    return 'MANAGER';
  }
  if (nameLower === 'staff' || nameLower.includes('staff')) {
    return 'STAFF';
  }
  const perms = roleObj.permissions || [];
  if (
    perms.some((p) =>
      /MANAGE_|DELETE_|INVITE_|UPDATE_BILL|GENERATE_BILL|BRANCH_UPDATE/i.test(p)
    )
  ) {
    return 'MANAGER';
  }
  return 'STAFF';
}

export const AdminUsersPage: React.FC = () => {
  const { user } = useAuth();
  const { tenant, tenantId: contextTenantId, isLoading: tenantLoading } = useTenant();
  const { success, error: toastError } = useToast();
  const canManageUsers =
    (user?.custom_role_name || '').toUpperCase() !== 'STAFF' &&
    hasAnyPermission(user?.roles, [PermissionEnum.MANAGE_USERS, PermissionEnum.INVITE_USERS]);
  const { items: restaurants } = useAppSelector((state) => state.restaurants);
  const { items: branches } = useAppSelector((state) => state.branches);
  const resolvedTenantId =
    tenant?.tenant_id ||
    contextTenantId ||
    TokenStorage.getCurrentTenantId() ||
    TokenStorage.getUser()?.tenant_id ||
    '';

  const [activeTab, setActiveTab] = useState<TeamTab>('employees');
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocationContext | null>(null);

  const [roles, setRoles] = useState<Role[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [features, setFeatures] = useState<FeatureGroup[]>([]);
  const [myProfile, setMyProfile] = useState<TenantUser | null>(null);

  // TAB 1: TEAM EMPLOYEES (userApiClient: /users/tenant)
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

  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [employeeModalMode, setEmployeeModalMode] = useState<'create' | 'edit'>('create');
  const [editingEmployee, setEditingEmployee] = useState<TenantUser | null>(null);
  const [isLoadingEditEmployee, setIsLoadingEditEmployee] = useState(false);
  const [isSubmittingEmployee, setIsSubmittingEmployee] = useState(false);
  const [employeeFormError, setEmployeeFormError] = useState<string | null>(null);

  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [viewedEmployee, setViewedEmployee] = useState<TenantUser | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [employeeToDelete, setEmployeeToDelete] = useState<TenantUser | null>(null);
  const [isDeletingEmployee, setIsDeletingEmployee] = useState(false);

  // TAB 2: INVITATIONS & ACCOUNT ACCESS (RMS invitationService)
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

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCustomRoleId, setInviteCustomRoleId] = useState('');
  const [inviteRestaurantId, setInviteRestaurantId] = useState('');
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [selectedInviteDetails, setSelectedInviteDetails] = useState<ManagedUserItem | null>(null);

  const loadRoleCatalog = useCallback(async () => {
    if (!resolvedTenantId) {
      return [] as Role[];
    }
    setRolesLoading(true);
    try {
      const [fetchedRoles, fetchedFeatures] = await Promise.all([
        roleService.getAllTenantRoles(resolvedTenantId || undefined),
        roleService.getAllFeatures().catch(() => [] as FeatureGroup[]),
      ]);
      setRoles(fetchedRoles);
      setFeatures(fetchedFeatures);
      return fetchedRoles;
    } catch {
      setRoles([]);
      return [] as Role[];
    } finally {
      setRolesLoading(false);
    }
  }, [resolvedTenantId]);

  const loadMyProfile = useCallback(async () => {
    const profile = await userService.getMyProfile();
    if (profile) setMyProfile(profile);
  }, []);

  const loadEmployees = useCallback(
    async (targetPage = empPage, silent = false) => {
      if (silent) {
        setEmployeesRefreshing(true);
      } else {
        setEmployeesLoading(true);
      }
      setEmployeesError(null);

      try {
        const [primaryOutcome, localOutcome] = await Promise.allSettled([
          userService.getAllTenantUsers(targetPage, empLimit),
          resolvedTenantId
            ? invitationService.getTenantUsers(resolvedTenantId, { page: 1, limit: 100 })
            : Promise.resolve(null),
        ]);

        const primarySucceeded = primaryOutcome.status === 'fulfilled';
        const localUsersRes =
          localOutcome.status === 'fulfilled' ? localOutcome.value : null;

        if (!primarySucceeded && !localUsersRes) {
          throw primaryOutcome.reason;
        }

        const res = primarySucceeded
          ? primaryOutcome.value
          : { items: [] as TenantUser[], page: targetPage, limit: empLimit, total: 0, totalPages: 1 };

        const localByEmail = new Map<string, ManagedUserItem>();
        (localUsersRes?.data || []).forEach((m) => {
          const emailKey = (m.email || '').trim().toLowerCase();
          if (emailKey && !localByEmail.has(emailKey)) {
            localByEmail.set(emailKey, m);
          }
        });

        const primaryItems = (res.items || []).map((u) => {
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
        const existingEmails = new Set(
          primaryItems.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
        );

        const localAcceptedEmployees: TenantUser[] = (localUsersRes?.data || [])
          .filter((m) => {
            const emailKey = (m.email || '').trim().toLowerCase();
            if (!emailKey || existingEmails.has(emailKey)) return false;
            if (primarySucceeded && m.role === 'OWNER') return false;
            if (m.invitation_status !== 'ACCEPTED') return false;
            existingEmails.add(emailKey);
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
              createdAt: m.invited_on || null,
            };
          });

        const mergedItems =
          targetPage === 1 && localAcceptedEmployees.length > 0
            ? [...localAcceptedEmployees, ...primaryItems]
            : primaryItems;

        setEmployees(mergedItems);
        setEmpTotal(
          Math.max(
            res.total + (targetPage === 1 ? localAcceptedEmployees.length : 0),
            mergedItems.length
          )
        );
        setEmpTotalPages(res.totalPages);
      } catch (err: any) {
        const msg = err?.message || 'Unable to load your team employees right now.';
        setEmployeesError(msg);
        if (silent) toastError('Refresh Failed', msg);
      } finally {
        setEmployeesLoading(false);
        setEmployeesRefreshing(false);
      }
    },
    [empPage, resolvedTenantId, toastError]
  );

  const loadInvitations = useCallback(async () => {
    setInvitationsLoading(true);
    setInvitationsError(null);
    try {
      const [listRes, summaryRes] = await Promise.all([
        invitationService.getTenantUsers(resolvedTenantId, {
          search: invSearch || undefined,
          status: invStatusFilter === 'ALL' ? undefined : invStatusFilter,
          page: invPage,
          limit: 10,
        }),
        invitationService.getTenantUsersSummary(resolvedTenantId).catch(() => null),
      ]);
      setInvitations(listRes.data || []);
      const resolvedTotal =
        listRes.total ??
        listRes.pagination?.total_records ??
        (listRes.data || []).length;
      setInvTotal(resolvedTotal);
      setInvTotalPages(
        listRes.total_pages ??
        listRes.pagination?.total_pages ??
        Math.max(1, Math.ceil(resolvedTotal / 10))
      );
      if (summaryRes) setInvitationSummary(summaryRes);
    } catch (err: any) {
      setInvitationsError(err?.message || 'Unable to load email invitations right now.');
    } finally {
      setInvitationsLoading(false);
    }
  }, [resolvedTenantId, invSearch, invStatusFilter, invPage]);

  useEffect(() => {
    if (tenantLoading || !resolvedTenantId) return;
    void loadRoleCatalog();
    void loadMyProfile();
  }, [tenantLoading, resolvedTenantId, loadRoleCatalog, loadMyProfile]);

  useEffect(() => {
    if (tenantLoading || !resolvedTenantId) return;
    void loadEmployees(empPage, false);
  }, [tenantLoading, resolvedTenantId, empPage, loadEmployees]);

  useEffect(() => {
    if (tenantLoading || !resolvedTenantId) return;
    if (activeTab === 'invitations') {
      void loadInvitations();
    }
  }, [tenantLoading, resolvedTenantId, activeTab, loadInvitations]);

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
    if (loc.restaurantId) setInviteRestaurantId((cur) => cur || loc.restaurantId);
    if (loc.branchId) setInviteBranchId((cur) => cur || loc.branchId);
  }, []);

  const roleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    roles.forEach((role) => {
      map.set(role.id, role.name);
    });
    return map;
  }, [roles]);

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
  }, [employees, empSearch, empRoleFilter, empStatusFilter, resolveEmployeeRoleName]);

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

  const handleOpenAddEmployee = async () => {
    setEmployeeModalMode('create');
    setEditingEmployee(null);
    setEmployeeFormError(null);
    setEmployeeModalOpen(true);
    await loadRoleCatalog();
  };

  const handleOpenEditEmployee = async (emp: TenantUser) => {
    setEmployeeModalMode('edit');
    setEditingEmployee(emp);
    setEmployeeFormError(null);
    setIsLoadingEditEmployee(true);
    setEmployeeModalOpen(true);

    if (emp.id.startsWith('user_')) {
      setIsLoadingEditEmployee(false);
      return;
    }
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

  const handleOpenDetailsModal = async (emp: TenantUser) => {
    setViewedEmployee(emp);
    setDetailsError(null);
    setIsLoadingDetails(true);
    setDetailsModalOpen(true);

    if (emp.id.startsWith('user_')) {
      setIsLoadingDetails(false);
      return;
    }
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
    const selectedRoleObj = roles.find((r) => r.id === payload.customRoleId);
    const roleLabel = selectedRoleObj?.name || roleNameMap.get(payload.customRoleId) || 'selected role';
    const baseAccessRole = deriveBaseAccessRole(selectedRoleObj);

    try {
      let createdViaPrimary = false;
      let primaryError: any = null;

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
        createdViaPrimary = true;
      } catch (extErr: any) {
        primaryError = extErr;
      }

      let localEmployeeRes: any = null;
      let localSyncError: string | null = null;
      if (resolvedTenantId && import.meta.env.MODE !== 'test') {
        if (createdViaPrimary) {
          try {
            localEmployeeRes = await invitationService.createEmployee(resolvedTenantId, {
              first_name: payload.firstName,
              last_name: payload.lastName,
              email: payload.email,
              password: payload.password,
              role: baseAccessRole,
              custom_role_id: payload.customRoleId,
              custom_role_name: selectedRoleObj?.name || roleLabel,
              restaurant_id: selectedLocation?.restaurantId || undefined,
              branch_id: selectedLocation?.branchId || undefined,
              sync_only: true,
            });
          } catch (syncErr: any) {
            localSyncError = syncErr?.message || 'Local backend sync failed.';
          }
        } else {
          localEmployeeRes = await invitationService.createEmployee(resolvedTenantId, {
            first_name: payload.firstName,
            last_name: payload.lastName,
            email: payload.email,
            password: payload.password,
            role: baseAccessRole,
            custom_role_id: payload.customRoleId,
            custom_role_name: selectedRoleObj?.name || roleLabel,
            restaurant_id: selectedLocation?.restaurantId || undefined,
            branch_id: selectedLocation?.branchId || undefined,
          });
        }
      } else if (!createdViaPrimary && primaryError) {
        throw primaryError;
      }

      if (localSyncError) {
        toastError('Welcome Email Not Sent', localSyncError);
      } else if (localEmployeeRes && localEmployeeRes.email_sent === false) {
        toastError(
          'Welcome Email Not Sent',
          `Account created for ${payload.email}, but welcome email could not be delivered.`
        );
      }

      success(
        'Employee Added',
        `${payload.firstName} ${payload.lastName} was added and assigned as ${roleLabel}.${localEmployeeRes?.email_sent ? ' A welcome email has been sent.' : ''
        }`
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
      if (employeeToDelete.id.startsWith('user_')) {
        await invitationService.deleteUser(employeeToDelete.id);
      } else {
        await userService.deleteTenantUser(employeeToDelete.id);
      }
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

  const handleOpenInviteModal = async () => {
    setInviteModalOpen(true);
    if (roles[0]) {
      setInviteCustomRoleId((cur) => cur || roles[0].id);
    }
    const fetchedRoles = await loadRoleCatalog();
    if (fetchedRoles && fetchedRoles.length > 0) {
      setInviteCustomRoleId((cur) => cur || fetchedRoles[0].id);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteFullName.trim()) {
      toastError('Name Required', 'Please enter the team member’s full name.');
      return;
    }
    if (!inviteEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail)) {
      toastError('Valid Email Required', 'Please enter a valid employee email address.');
      return;
    }

    const selectedCustomRole = roles.find((r) => r.id === inviteCustomRoleId);
    if (roles.length > 0 && !selectedCustomRole) {
      toastError('Job Role Required', 'Please select a job role for this team member.');
      return;
    }
    const resolvedAccessRole = deriveBaseAccessRole(selectedCustomRole);
    setIsInviting(true);
    try {
      await invitationService.inviteUser(resolvedTenantId, {
        full_name: inviteFullName.trim(),
        email: inviteEmail.trim(),
        role: resolvedAccessRole,
        custom_role_id: selectedCustomRole?.id || undefined,
        custom_role_name: selectedCustomRole?.name || undefined,
        restaurant_id: inviteRestaurantId || undefined,
        branch_id: inviteBranchId || undefined,
      });
      success(
        'Invitation Sent',
        `An invitation email was sent to ${inviteEmail.trim()}${selectedCustomRole ? ` as ${selectedCustomRole.name}` : ''
        }.`
      );
      setInviteModalOpen(false);
      setInviteFullName('');
      setInviteEmail('');
      loadInvitations();
    } catch (err: any) {
      toastError('Invitation Failed', err?.message || 'Could not send invitation.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleResendInvitation = async (invitee: ManagedUserItem) => {
    setActionLoadingId(invitee.user_id);
    try {
      await invitationService.resendInvitation(
        resolvedTenantId,
        invitee.invitation_id || invitee.user_id
      );
      success('Invitation Resent', `Reminder email sent to ${invitee.email}.`);
      loadInvitations();
    } catch (err: any) {
      toastError('Resend Failed', err?.message || 'Could not resend invitation.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleInvitationAccountStatus = async (invitee: ManagedUserItem) => {
    setActionLoadingId(invitee.user_id);
    const nextStatus: 'ACTIVE' | 'INACTIVE' =
      invitee.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await invitationService.updateUserStatus(resolvedTenantId, invitee.user_id, nextStatus);
      success(
        nextStatus === 'INACTIVE' ? 'Account Disabled' : 'Account Enabled',
        `${invitee.name || invitee.email}'s account is now ${nextStatus === 'INACTIVE' ? 'disabled' : 'enabled'}.`
      );
      loadInvitations();
    } catch (err: any) {
      toastError('Status Change Failed', err?.message || 'Could not update account status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRefreshActiveView = () => {
    loadRoleCatalog();
    if (activeTab === 'employees') {
      loadEmployees(empPage, true);
    } else {
      loadInvitations();
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <AdminTopbar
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
              onClick={handleRefreshActiveView}
              disabled={employeesLoading || employeesRefreshing}
              className="gap-1.5"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${employeesRefreshing ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </Button>
            {canManageUsers && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenAddEmployee}
                className="gap-1.5 shadow-gold-glow"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Employee</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="px-4 sm:px-6 lg:px-8 space-y-6">
        <LocationHierarchyBar
          subtitle="Choose your restaurant and branch location when onboarding employees"
          onChange={handleLocationChange}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">
                Team Employees
              </span>
              <Users className="w-4 h-4 text-primary" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
              {employeesLoading ? '—' : empTotal}
            </div>
            <p className="text-[10px] text-muted">{activeCountOnPage} active on current view</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">
                Custom Job Roles
              </span>
              <ShieldCheck className="w-4 h-4 text-warning" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
              {rolesLoading ? '—' : roles.length}
            </div>
            <p className="text-[10px] text-muted">
              <Link to="/admin/roles" className="text-primary hover:underline">
                Create or edit job roles
              </Link>
            </p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">
                Active Location
              </span>
              <MapPin className="w-4 h-4 text-success" />
            </div>
            <div className="font-serif text-lg sm:text-xl font-medium text-foreground truncate">
              {selectedLocation?.restaurant?.restaurant_name ||
                tenant?.tenant_name ||
                'Organization'}
            </div>
            <p className="text-[10px] text-muted truncate">
              {selectedLocation?.branch?.branch_name || 'All Branches'}
            </p>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('employees')}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${activeTab === 'employees'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-surface border border-border text-muted hover:text-foreground'
                }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Team Employees</span>
              <span className="px-1.5 py-0.2 rounded-full bg-background/20 text-[10px]">
                {empTotal}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('invitations')}
              className={`px-4 py-2 rounded-xl text-xs font-medium transition-colors flex items-center gap-2 ${activeTab === 'invitations'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-surface border border-border text-muted hover:text-foreground'
                }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Invitations &amp; Account Status</span>
            </button>
          </div>

          {activeTab === 'invitations' && canManageUsers && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenInviteModal}
              className="gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Invite via Email</span>
            </Button>
          )}
        </div>

        {activeTab === 'employees' && (
          <div className="space-y-4">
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

                              <td className="py-3.5 px-4 text-muted truncate max-w-[200px]">
                                {emp.email}
                              </td>

                              <td className="py-3.5 px-4">
                                <Badge variant="gold" size="sm">
                                  {assignedRoleName}
                                </Badge>
                              </td>

                              <td className="py-3.5 px-4 hidden md:table-cell text-muted truncate max-w-[180px]">
                                {workplaceLabel}
                              </td>

                              <td className="py-3.5 px-4">
                                <Badge variant={isDisabled ? 'danger' : 'success'} size="sm">
                                  {emp.status || (isDisabled ? 'Inactive' : 'Active')}
                                </Badge>
                              </td>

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
                                  {canManageUsers && (
                                    <>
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
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-surface-secondary/30">
                    <span>
                      Showing{' '}
                      <strong className="text-foreground">{filteredEmployees.length}</strong> of{' '}
                      <strong className="text-foreground">{empTotal}</strong> employees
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
                                <p className="font-medium text-foreground">
                                  {item.name || 'Invited User'}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <Badge variant="gold" size="sm">
                                    {item.custom_role_name ||
                                      (item.custom_role_id
                                        ? roleNameMap.get(item.custom_role_id)
                                        : null) ||
                                      item.role}
                                  </Badge>
                                  {(item.branch_name || item.restaurant_name) && (
                                    <span className="text-[10px] text-muted">
                                      {item.branch_name || item.restaurant_name}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-muted">{item.email}</td>
                              <td className="py-3.5 px-4">
                                <Badge
                                  variant={
                                    item.invitation_status === 'ACCEPTED' ? 'success' : 'warning'
                                  }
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
                                  {canManageUsers && item.invitation_status !== 'ACCEPTED' && (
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
                                  {canManageUsers && item.role !== 'OWNER' && (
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
        )}
      </div>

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

      <Modal
        isOpen={Boolean(selectedInviteDetails)}
        onClose={() => setSelectedInviteDetails(null)}
        title="Invitation Details"
        subtitle="Track email invitation delivery and account activation status."
        maxWidth="md"
      >
        {selectedInviteDetails && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
              <div>
                <p className="font-medium text-foreground text-sm">
                  {selectedInviteDetails.name || 'Invited Employee'}
                </p>
                <p className="text-muted">{selectedInviteDetails.email}</p>
              </div>
              <Badge
                variant={selectedInviteDetails.account_status === 'ACTIVE' ? 'success' : 'danger'}
                size="sm"
              >
                {selectedInviteDetails.account_status === 'ACTIVE' ? 'Enabled' : 'Disabled'}
              </Badge>
            </div>
            <div className="space-y-2 p-3.5 rounded-xl bg-surface-secondary/40 border border-border">
              <div className="flex justify-between">
                <span className="text-muted">Invitation Status:</span>
                <span className="font-medium text-foreground">
                  {selectedInviteDetails.invitation_status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Email Delivery:</span>
                <span className="font-medium text-foreground">
                  {selectedInviteDetails.delivery_status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Invited On:</span>
                <span>
                  {selectedInviteDetails.invited_on
                    ? formatDate(selectedInviteDetails.invited_on)
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Accepted On:</span>
                <span>
                  {selectedInviteDetails.accepted_on
                    ? formatDate(selectedInviteDetails.accepted_on)
                    : 'Waiting for acceptance'}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Invite Team Member via Email"
        subtitle="Send an onboarding invitation link so a team member can activate their login."
        maxWidth="md"
      >
        <form onSubmit={handleSendInvite} className="space-y-4">
          <Input
            label="Full Name *"
            placeholder="e.g., Rimi Banerjee"
            value={inviteFullName}
            onChange={(e) => setInviteFullName(e.target.value)}
            required
          />

          <Input
            label="Employee Email *"
            type="email"
            placeholder="staff@restaurant.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
          />

          <div>
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <label
                htmlFor="invite-custom-role-select"
                className="text-[11px] uppercase tracking-wider text-muted font-medium"
              >
                Select Job Role *
              </label>
              <Link
                to="/admin/roles"
                className="text-[11px] text-primary hover:underline font-medium shrink-0"
              >
                Manage Job Roles →
              </Link>
            </div>
            {rolesLoading ? (
              <LoadingSkeleton className="h-10 w-full rounded-xl" />
            ) : roles.length > 0 ? (
              <select
                id="invite-custom-role-select"
                value={inviteCustomRoleId}
                onChange={(e) => setInviteCustomRoleId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-surface-secondary border border-border rounded-xl text-xs text-foreground focus:outline-none focus:border-primary/60 transition-colors"
                required
              >
                <option value="">Choose a job role...</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-[11px] text-muted">
                No custom job roles created yet —{' '}
                <Link to="/admin/roles" className="text-primary hover:underline">
                  create one in Roles &amp; Permissions
                </Link>
                .
              </p>
            )}
          </div>

          {restaurants.length > 0 && (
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

          {branches.length > 0 && (
            <CustomSelect
              compact
              label="Branch Location (Optional)"
              value={inviteBranchId}
              onChange={(val) => setInviteBranchId(val)}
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
          )}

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
