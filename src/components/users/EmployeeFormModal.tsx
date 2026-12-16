import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Briefcase, Eye, EyeOff, MapPin, UserPlus, UserCog } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Role } from '@/types/role';
import { TenantUser, TenantUserLocation } from '@/types/user';

interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  roles: Role[];
  rolesLoading: boolean;
  initialEmployee?: TenantUser | null;
  isLoadingEmployee?: boolean;
  isSubmitting: boolean;
  error: string | null;
  selectedLocationLabel?: string;
  branchLocationPayload?: TenantUserLocation;
  onSubmitCreate: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    customRoleId: string;
    location?: TenantUserLocation;
  }) => Promise<void>;
  onSubmitEdit: (
    userId: string,
    payload: {
      firstName: string;
      lastName: string;
      customRoleId: string;
    }
  ) => Promise<void>;
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  isOpen,
  onClose,
  mode,
  roles,
  rolesLoading,
  initialEmployee,
  isLoadingEmployee = false,
  isSubmitting,
  error,
  selectedLocationLabel,
  branchLocationPayload,
  onSubmitCreate,
  onSubmitEdit,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [customRoleId, setCustomRoleId] = useState('');
  const [attachBranchLocation, setAttachBranchLocation] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const prevIsOpenRef = React.useRef(false);
  const prevInitKeyRef = React.useRef('');
  const hadBranchPayloadRef = React.useRef(false);

  useEffect(() => {
    if (!isOpen) {
      prevIsOpenRef.current = false;
      hadBranchPayloadRef.current = false;
      return;
    }

    const initKey = `${mode}:${initialEmployee?.id ?? 'new'}`;
    const justOpened = !prevIsOpenRef.current || prevInitKeyRef.current !== initKey;

    if (justOpened) {
      prevIsOpenRef.current = true;
      prevInitKeyRef.current = initKey;
      hadBranchPayloadRef.current = Boolean(branchLocationPayload);
      setValidationError(null);
      setShowPassword(false);

      if (mode === 'edit' && initialEmployee) {
        setFirstName(initialEmployee.firstName || '');
        setLastName(initialEmployee.lastName || '');
        setEmail(initialEmployee.email || '');
        setPassword('');
        setCustomRoleId(initialEmployee.customRoleId || roles[0]?.id || '');
      } else if (mode === 'create') {
        setFirstName('');
        setLastName('');
        setEmail('');
        setPassword('');
        setCustomRoleId(roles[0]?.id || '');
        setAttachBranchLocation(Boolean(branchLocationPayload));
      }
    } else {
      if (!customRoleId && roles.length > 0) {
        setCustomRoleId(roles[0].id);
      }
      if (mode === 'create' && !hadBranchPayloadRef.current && branchLocationPayload) {
        hadBranchPayloadRef.current = true;
        setAttachBranchLocation(true);
      }
    }
  }, [isOpen, mode, initialEmployee, roles, branchLocationPayload, customRoleId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!firstName.trim() || !lastName.trim()) {
      setValidationError('Please enter both first name and last name for this employee.');
      return;
    }

    if (!customRoleId) {
      setValidationError('Please choose a job role for this employee.');
      return;
    }

    if (mode === 'create') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setValidationError('Please enter a valid email address.');
        return;
      }
      if (!password || password.length < 8) {
        setValidationError('Please set a temporary password of at least 8 characters.');
        return;
      }

      await onSubmitCreate({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: trimmedEmail,
        password,
        customRoleId,
        location: attachBranchLocation ? branchLocationPayload : undefined,
      });
    } else if (initialEmployee) {
      await onSubmitEdit(initialEmployee.id, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        customRoleId,
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'Add Team Employee' : 'Update Employee & Job Role'}
      subtitle={
        mode === 'create'
          ? 'Create an employee account and assign their custom restaurant job role.'
          : 'Update employee details or switch their assigned job role.'
      }
      maxWidth="md"
    >
      {isLoadingEmployee ? (
        <div className="space-y-4 py-4">
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-10 w-full" />
          <LoadingSkeleton className="h-12 w-full" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {(error || validationError) && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError || error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name *"
              placeholder="e.g., John"
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                setValidationError(null);
              }}
              required
            />
            <Input
              label="Last Name *"
              placeholder="e.g., Doe"
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                setValidationError(null);
              }}
              required
            />
          </div>

          {mode === 'create' ? (
            <>
              <Input
                label="Email Address *"
                type="email"
                name="employee-email-input"
                autoComplete="off"
                placeholder="employee@restaurant.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setValidationError(null);
                }}
                required
              />

              <div>
                <label className="text-[11px] uppercase tracking-wider text-muted font-medium block mb-1.5">
                  Initial Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="employee-initial-password"
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters (letters, numbers & symbol)"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setValidationError(null);
                    }}
                    className="w-full px-3.5 py-2.5 pr-10 bg-surface-secondary border border-border rounded-xl text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary/60 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-3 rounded-xl bg-surface-secondary/50 border border-border">
              <span className="text-[10px] uppercase tracking-wider text-muted block">
                Employee Email
              </span>
              <p className="text-xs font-medium text-foreground mt-0.5">{email}</p>
            </div>
          )}

          {/* Friendly Job Role Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="employee-job-role-select"
                className="text-[11px] uppercase tracking-wider text-muted font-medium flex items-center gap-1.5"
              >
                <Briefcase className="w-3.5 h-3.5 text-primary" />
                <span>Select Employee Job Role *</span>
              </label>
              <Link
                to="/admin/roles"
                className="text-[11px] text-primary hover:underline font-medium"
              >
                Manage Job Roles
              </Link>
            </div>

            {rolesLoading ? (
              <LoadingSkeleton className="h-10 w-full rounded-xl" />
            ) : roles.length === 0 ? (
              <div className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning space-y-1">
                <p>No custom job roles have been created yet.</p>
                <Link to="/admin/roles" className="underline font-medium inline-block">
                  Create a custom job role first
                </Link>
              </div>
            ) : (
              <select
                id="employee-job-role-select"
                value={customRoleId}
                onChange={(e) => {
                  setCustomRoleId(e.target.value);
                  setValidationError(null);
                }}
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
            )}
          </div>

          {/* Branch Location attachment summary for Create mode */}
          {mode === 'create' && branchLocationPayload && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-secondary/40 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={attachBranchLocation}
                onChange={(e) => setAttachBranchLocation(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <div className="text-xs space-y-0.5">
                <span className="font-medium text-foreground flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>Attach selected branch address</span>
                </span>
                <p className="text-[11px] text-muted leading-snug">
                  {selectedLocationLabel || branchLocationPayload.label}
                  {branchLocationPayload.formattedAddress
                    ? ` — ${branchLocationPayload.formattedAddress}`
                    : ''}
                </p>
              </div>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting || (roles.length === 0 && !customRoleId)}
              className="gap-1.5 shadow-gold-glow"
            >
              {mode === 'create' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <UserCog className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : mode === 'create'
                    ? 'Add Employee'
                    : 'Save Employee Changes'}
              </span>
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
