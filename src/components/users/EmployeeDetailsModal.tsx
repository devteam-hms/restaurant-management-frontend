import React, { useMemo } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Mail,
  MapPin,
  Pencil,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import {
  buildPermissionLookup,
  toFriendlyPermissionText,
  toFriendlyWorkAreaTitle,
} from '@/lib/rolePermissions';
import { formatDate } from '@/lib/utils';
import { FeatureGroup, Role } from '@/types/role';
import { TenantUser } from '@/types/user';

interface EmployeeDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: TenantUser | null;
  isLoading: boolean;
  error: string | null;
  roles: Role[];
  features: FeatureGroup[];
  onEditClick: (employee: TenantUser) => void;
}

export const EmployeeDetailsModal: React.FC<EmployeeDetailsModalProps> = ({
  isOpen,
  onClose,
  employee,
  isLoading,
  error,
  roles,
  features,
  onEditClick,
}) => {
  const matchedRole = useMemo(() => {
    if (!employee) return null;
    if (employee.customRoleId) {
      return roles.find((r) => r.id === employee.customRoleId) || null;
    }
    return null;
  }, [employee, roles]);

  const permissionLookup = useMemo(() => {
    const details = matchedRole?.permissionDetails || [];
    return buildPermissionLookup(features, details);
  }, [features, matchedRole]);

  const groupedAccess = useMemo(() => {
    if (!matchedRole) return [];
    const groups = new Map<string, string[]>();
    matchedRole.permissions.forEach((permId) => {
      const meta = permissionLookup.get(permId);
      const area = toFriendlyWorkAreaTitle(meta?.featureDisplayName, meta?.featureKey);
      const text = toFriendlyPermissionText(meta?.description, permId);
      const list = groups.get(area) || [];
      list.push(text);
      groups.set(area, list);
    });
    return Array.from(groups.entries());
  }, [matchedRole, permissionLookup]);

  const roleLabel =
    matchedRole?.name ||
    employee?.customRoleName ||
    employee?.roleName ||
    'No Job Role Assigned';

  const accountStatusLabel = useMemo(() => {
    if (!employee) return 'Active';
    if (employee.status) return employee.status;
    if (employee.isActive === false) return 'Disabled';
    return 'Active';
  }, [employee]);

  const isDisabled = accountStatusLabel.toLowerCase().includes('inactive') ||
    accountStatusLabel.toLowerCase().includes('disabled') ||
    employee?.isActive === false;

  const locationDisplay =
    employee?.location?.formattedAddress ||
    [employee?.location?.label, employee?.location?.city, employee?.location?.state]
      .filter(Boolean)
      .join(', ') ||
    [employee?.restaurantName, employee?.branchName].filter(Boolean).join(' - ') ||
    'All assigned locations';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={employee ? employee.fullName : 'Employee Details'}
      subtitle="View employee profile, assigned job role, and work areas they can access."
      maxWidth="lg"
    >
      {isLoading ? (
        <div className="space-y-4 py-4">
          <LoadingSkeleton className="h-16 w-full" />
          <LoadingSkeleton className="h-24 w-full" />
          <LoadingSkeleton className="h-32 w-full" />
        </div>
      ) : employee ? (
        <div className="space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Profile Banner */}
          <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-primary/15 border border-primary/30 text-primary flex items-center justify-center font-serif text-lg shrink-0">
                {(employee.fullName || employee.email || 'E').charAt(0).toUpperCase()}
              </div>
              <div>
                <h4 className="font-serif text-xl text-foreground">{employee.fullName}</h4>
                <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{employee.email}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <Badge variant="gold" size="sm" className="gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{roleLabel}</span>
              </Badge>
              <Badge variant={isDisabled ? 'danger' : 'success'} size="sm" className="gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>{accountStatusLabel}</span>
              </Badge>
            </div>
          </div>

          {/* Workplace & Account Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-surface-secondary/30 border border-border space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-muted font-medium flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-primary" />
                Workplace Address
              </span>
              <p className="text-xs text-foreground leading-relaxed">{locationDisplay}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-secondary/30 border border-border space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-muted font-medium flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Account Added
              </span>
              <p className="text-xs text-foreground">
                {employee.createdAt ? formatDate(employee.createdAt) : 'Active record'}
              </p>
            </div>
          </div>

          {/* Resolved Role Access */}
          <div className="space-y-2.5">
            <h5 className="text-xs uppercase tracking-wider font-medium text-muted">
              What {employee.firstName || 'this employee'} can access ({roleLabel})
            </h5>

            {!matchedRole ? (
              <div className="p-4 rounded-xl bg-surface-secondary/30 border border-border text-xs text-muted">
                {employee.customRoleId
                  ? 'Detailed access options for this job role are not loaded right now.'
                  : 'Assign a custom job role to grant structured access to your team.'}
              </div>
            ) : groupedAccess.length === 0 ? (
              <div className="p-4 rounded-xl bg-surface-secondary/30 border border-border text-xs text-muted">
                No access options configured for "{matchedRole.name}".
              </div>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {groupedAccess.map(([area, items]) => (
                  <div
                    key={area}
                    className="p-3 rounded-xl bg-surface-secondary/30 border border-border space-y-1.5"
                  >
                    <p className="text-xs font-medium text-foreground">{area}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((text, idx) => (
                        <span
                          key={`${area}-${idx}`}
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
              onClick={() => onEditClick(employee)}
              className="gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Change Role / Edit Employee</span>
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
};
