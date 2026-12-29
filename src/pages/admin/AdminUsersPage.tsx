import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserPlus,
  ShieldCheck,
  UserCheck,
  Utensils,
  Clock,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  Search,
  Filter,
  Eye,
  Send,
  Building2,
  Store,
  Calendar,
  Mail,
  UserX,
  History,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Shield,
} from 'lucide-react';
import { AdminTopbar } from '@/components/layout/AdminTopbar';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Input } from '@/components/common/Input';
import { Badge } from '@/components/common/Badge';
import { CustomSelect } from '@/components/common/CustomSelect';
import { userService } from '@/services/user.service';
import { roleService } from '@/services/role.service';
import { tenantService } from '@/services/tenant.service';
import { apiClient } from '@/services/api';
import { TokenStorage } from '@/lib/token-storage';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { formatDate } from '@/lib/utils';
import { buildPermissionLookup, getPermissionDisplayText } from '@/lib/rolePermissions';
import { useAppDispatch } from '@/store/hooks';
import { fetchBranches } from '@/store/slices/branchSlice';
import { fetchRestaurants } from '@/store/slices/restaurantSlice';
import { ManagedUserItem, UserSummaryStats } from '@/types/user';
import { FeatureGroup, Role } from '@/types/role';
import { RestaurantItem } from '@/types/restaurant';
import { BranchItem } from '@/types/branch';

export const AdminUsersPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { user } = useAuth();
  const { tenant } = useTenant();
  const { success, error: toastError } = useToast();

  // Data states
  const [users, setUsers] = useState<ManagedUserItem[]>([]);
  const [summary, setSummary] = useState<UserSummaryStats>({
    total_users: 0,
    managers: 0,
    staff: 0,
    customers: 0,
    pending_invitations: 0,
    accepted_invitations: 0,
    failed_invitations: 0,
    expired_invitations: 0,
  });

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
  const [inviteRestaurantId, setInviteRestaurantId] = useState('');
  const [inviteBranchId, setInviteBranchId] = useState('');
  const [isInviting, setIsInviting] = useState(false);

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

    try {
      const res = await tenantService.getTenants({ page: 1, limit: 10 });
      if (res.data && res.data.length > 0) {
        tid = res.data[0].tenant_id;
        TokenStorage.setCurrentTenantId(tid);
        return tid;
      }
    } catch {
      // ignore
    }

    try {
      const meRes = await apiClient.get<any>('/auth/me');
      if (meRes.data?.tenant_id) {
        tid = meRes.data.tenant_id;
        TokenStorage.setCurrentTenantId(tid);
        return tid || '';
      }
    } catch {
      // ignore
    }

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
      } catch (err: any) {
        if (!silent) {
          toastError('Error Loading Users', err.message || 'Unable to retrieve user management records.');
        }
      } finally {
        if (!silent) setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [getActiveTenantId, page, limit, selectedRole, selectedInvitationStatus, selectedAccountStatus, searchQuery, selectedUser, toastError]
  );

  // Load restaurants and branches for invite dropdowns
  const loadLocations = useCallback(async () => {
    try {
      const [rRes, bRes] = await Promise.all([
        dispatch(fetchRestaurants({ page: 1, limit: 100 })).unwrap().catch(() => ({ data: [] })),
        dispatch(fetchBranches({ limit: 100 })).unwrap().catch(() => ({ data: [] })),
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
    }
  }, [dispatch]);

  useEffect(() => {
    loadData();
  }, [tenant?.tenant_id, page, selectedRole, selectedInvitationStatus, selectedAccountStatus]);

  useEffect(() => {
    loadLocations();
  }, [tenant?.tenant_id]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      roleService.getAllTenantRoles().catch(() => []),
      roleService.getAllFeatures().catch(() => []),
    ]).then(([fetchedRoles, fetchedFeatures]) => {
      if (!isMounted) return;
      setCustomRoles(fetchedRoles);
      setRoleFeatures(fetchedFeatures);
    });
    return () => {
      isMounted = false;
    };
  }, [tenant?.tenant_id]);

  const permissionLookup = useMemo(() => {
    const roleMeta = customRoles.flatMap((r) => r.permissionDetails || []);
    return buildPermissionLookup(roleFeatures, roleMeta);
  }, [roleFeatures, customRoles]);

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
      }
    });
    return base;
  }, [customRoles]);

  // Handle Search on enter or debounced
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadData();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedRole('');
    setSelectedInvitationStatus('');
    setSelectedAccountStatus('');
    setPage(1);
  };

  // Send Invitation Handler
  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteFullName.trim()) {
      toastError('Missing Information', 'Please provide the user full name.');
      return;
    }
    if (!inviteEmail.trim()) {
      toastError('Missing Information', 'Please provide the user email address.');
      return;
    }

    setIsInviting(true);
    try {
      const tenantId = await getActiveTenantId();
      await userService.inviteUser(tenantId, {
        full_name: inviteFullName.trim(),
        email: inviteEmail.trim(),
        role: inviteRole,
        restaurant_id: inviteRestaurantId || undefined,
        branch_id: inviteBranchId || undefined,
      });

      success(
        'Invitation Email Sent',
        `Invitation email successfully delivered to ${inviteEmail.trim()} for ${inviteFullName.trim()} (${inviteRole}).`
      );
      setInviteModalOpen(false);
      setInviteFullName('');
      setInviteEmail('');
      setInviteRole('STAFF');
      loadData(true);
    } catch (err: any) {
      toastError('Unable to Send Invitation', err.message || 'Invitation email transmission failed.');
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
    try {
      const tenantId = await getActiveTenantId();
      const res = await userService.resendInvitation(tenantId, invitationId);
      success('Invitation Resent', `Invitation email resent successfully to ${email} (Attempt #${res.resend_count || 1}).`);
      loadData(true);
    } catch (err: any) {
      toastError('Resend Failed', err.message || 'Could not resend invitation email.');
    } finally {
      setResendingId(null);
    }
  };

  // Toggle Account Status (ACTIVE <-> INACTIVE)
  const handleToggleUserStatus = async (userItem: ManagedUserItem) => {
    const nextStatus = userItem.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingUserId(userItem.user_id);
    try {
      const tenantId = await getActiveTenantId();
      await userService.updateUserStatus(tenantId, userItem.user_id, nextStatus);
      success('Account Status Updated', `Account status for ${userItem.name} changed to ${nextStatus}.`);
      loadData(true);
    } catch (err: any) {
      toastError('Status Update Failed', err.message || 'Could not update account status.');
    } finally {
      setTogglingUserId(null);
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
        actions={
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData(true)}
              disabled={isRefreshing}
              className="gap-1.5"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setInviteModalOpen(true)}
              className="gap-1.5 shadow-gold-glow"
            >
              <UserPlus className="w-4 h-4" />
              <span>INVITE USER</span>
            </Button>
          </div>
        }
      />

      <div className="px-4 sm:px-6 lg:px-8 space-y-6">
        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Total Users</span>
              <Users className="w-4 h-4 text-primary" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
              {isLoading ? '—' : summary.total_users}
            </div>
            <p className="text-[10px] text-muted">Tenant user roster</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Managers</span>
              <ShieldCheck className="w-4 h-4 text-warning" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-warning">
              {isLoading ? '—' : summary.managers}
            </div>
            <p className="text-[10px] text-muted">Operational heads</p>
          </Card>

          <Card elevation="glass" className="p-4 space-y-2">
            <div className="flex items-center justify-between text-muted">
              <span className="text-[11px] uppercase tracking-wider font-medium">Staff</span>
              <UserCheck className="w-4 h-4 text-primary" />
            </div>
            <div className="font-serif text-2xl sm:text-3xl font-medium text-foreground">
              {isLoading ? '—' : summary.staff}
            </div>
            <p className="text-[10px] text-muted">Floor & dining staff</p>
          </Card>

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

              {(searchQuery || selectedRole || selectedInvitationStatus || selectedAccountStatus) && (
                <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters} className="text-xs text-muted">
                  Clear
                </Button>
              )}

              <Button type="submit" variant="primary" size="sm" className="gap-1 text-xs">
                <Filter className="w-3 h-3" />
                <span>Filter</span>
              </Button>
            </div>
          </form>
        </Card>

        {/* User Management Table */}
        <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
          <div className="w-full overflow-x-auto lg:overflow-x-hidden">
            <table className="w-full table-auto text-left text-xs">
              <thead>
                <tr className="border-b border-border/80 bg-surface-secondary/70 text-[10.5px] uppercase tracking-wider text-muted">
                  <th className="px-3 py-3 font-medium">User Name</th>
                  <th className="px-3 py-3 font-medium">Email Address</th>
                  <th className="px-2.5 py-3 font-medium">Role</th>
                  <th className="px-2.5 py-3 font-medium">Invitation</th>
                  <th className="px-2.5 py-3 font-medium">Status</th>
                  <th className="px-2.5 py-3 font-medium hidden md:table-cell">Invited On</th>
                  <th className="px-2.5 py-3 font-medium hidden xl:table-cell">Accepted On</th>
                  <th className="px-3 py-3 font-medium text-right">Actions</th>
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

                    return (
                      <tr key={item.user_id || item.email} className="hover:bg-surface-secondary/40 transition-colors">
                        {/* User Name */}
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-medium text-xs shrink-0">
                              {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div className="min-w-0">
                              <span className="font-medium text-foreground text-xs block truncate max-w-[140px]" title={item.name}>
                                {item.name}
                              </span>
                              {item.branch_name && (
                                <span className="text-[10px] text-muted flex items-center gap-1 truncate max-w-[140px]" title={item.branch_name}>
                                  <Store className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">{item.branch_name}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Email Address */}
                        <td className="px-3 py-3 font-mono text-[11.5px] text-foreground/80">
                          <span className="block truncate max-w-[175px] xl:max-w-[210px]" title={item.email}>
                            {item.email}
                          </span>
                        </td>

                        {/* Assigned Role */}
                        <td className="px-2.5 py-3 whitespace-nowrap">{renderRoleBadge(item.role)}</td>

                        {/* Invitation Status */}
                        <td className="px-2.5 py-3 whitespace-nowrap">
                          {renderInvitationStatusBadge(item.invitation_status)}
                          {item.resend_count > 0 && (
                            <span className="text-[10px] text-muted block mt-0.5">
                              Resent {item.resend_count}x
                            </span>
                          )}
                        </td>

                        {/* Account Status */}
                        <td className="px-2.5 py-3 whitespace-nowrap">
                          {renderAccountStatusBadge(item.account_status)}
                        </td>

                        {/* Invited On */}
                        <td className="px-2.5 py-3 text-muted text-[11px] leading-tight hidden md:table-cell">
                          {item.invited_on ? formatDate(item.invited_on) : '—'}
                        </td>

                        {/* Accepted On */}
                        <td className="px-2.5 py-3 text-muted text-[11px] leading-tight hidden xl:table-cell">
                          {item.accepted_on ? formatDate(item.accepted_on) : '—'}
                        </td>

                        {/* Actions */}
                        <td className="px-3 py-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            {/* View Details */}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-muted hover:text-foreground"
                              title="View User Details & Activity"
                              aria-label="View User Details"
                              onClick={() => {
                                setSelectedUser(item);
                                setDetailsModalOpen(true);
                              }}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="ml-1 hidden 2xl:inline">Details</span>
                            </Button>

                            {/* Resend Invitation */}
                            {canResend && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-primary border-primary/30 hover:bg-primary/10"
                                title="Resend Invitation Email"
                                aria-label="Resend Invitation"
                                disabled={resendingId === item.invitation_id}
                                onClick={() => handleResendInvitation(item.invitation_id!, item.email)}
                              >
                                <Send className={`w-3 h-3 ${resendingId === item.invitation_id ? 'animate-spin' : ''}`} />
                                <span className="ml-1 hidden 2xl:inline">Resend</span>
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
                                aria-label={item.account_status === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account'}
                                disabled={togglingUserId === item.user_id}
                                onClick={() => handleToggleUserStatus(item)}
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span className="ml-1 hidden 2xl:inline">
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
      </div>

      {/* -------------------- USER DETAILS MODAL / DRAWER -------------------- */}
      <Modal
        isOpen={detailsModalOpen}
        onClose={() => setDetailsModalOpen(false)}
        title="User & Invitation Details"
        subtitle="Comprehensive user profile, role permissions, and traceable activity logs."
        maxWidth="lg"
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
              </div>
              <div className="text-right space-y-1">
                {renderRoleBadge(selectedUser.role)}
                <div>{renderAccountStatusBadge(selectedUser.account_status)}</div>
              </div>
            </div>

            {/* User & Invitation Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2">
                <span className="text-[10px] uppercase tracking-wider text-muted font-medium block">
                  User Information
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
              </div>
            )}

            {/* Traceable Audit Activity Timeline */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-foreground font-medium text-xs uppercase tracking-wider">
                <History className="w-4 h-4 text-primary" />
                <span>Traceable Activity & Audit Logs</span>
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
      <Modal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Invite User"
        subtitle="Invite a new Manager, Staff, or Customer to your restaurant tenant organization."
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

          {/* Role Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Assigned Role <span className="text-primary">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['MANAGER', 'STAFF', 'CUSTOMER'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setInviteRole(r)}
                  className={`p-2.5 rounded-xl border text-xs font-medium transition-all text-center ${inviteRole === r
                    ? 'border-primary bg-primary/10 text-primary shadow-sm'
                    : 'border-border bg-surface-secondary text-muted hover:text-foreground'
                    }`}
                >
                  {r === 'MANAGER' && 'Manager'}
                  {r === 'STAFF' && 'Staff'}
                  {r === 'CUSTOMER' && 'Customer'}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-muted">
              {inviteRole === 'MANAGER' && 'Full branch management, orders, billing, and staff operations.'}
              {inviteRole === 'STAFF' && 'Order placement, billing fulfillment, and kitchen status updates.'}
              {inviteRole === 'CUSTOMER' && 'Guest dining portal, digital ordering, and bill reviews.'}
            </p>
            {customRoles.length > 0 && (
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
            )}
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
                  })),
                ]}
              />
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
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
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
