import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { OrganizationDetailsValues } from './OrganizationDetailsForm';
import { OrganizationLocationValues } from './OrganizationLocationForm';
import { AdminAccountValues } from './AdminAccountForm';

interface TenantRegistrationReviewProps {
  details: OrganizationDetailsValues;
  location: OrganizationLocationValues;
  adminAccount: AdminAccountValues;
  isSubmitting: boolean;
  submitError: string | null;
  onEditStep: (step: 1 | 2 | 3) => void;
  onBack: () => void;
  onSubmit: () => void;
}

export const TenantRegistrationReview: React.FC<TenantRegistrationReviewProps> = ({
  details,
  location,
  adminAccount,
  isSubmitting,
  submitError,
  onEditStep,
  onBack,
  onSubmit,
}) => {
  const assembledAddress = [
    location.addressLine1,
    location.addressLine2,
    location.landmark,
    location.city,
    location.state,
    location.postalCode,
    location.country,
  ]
    .filter((part) => Boolean(part && part.trim()))
    .join(', ');

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <span className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold">
          Step 4 of 4
        </span>
        <h2 className="font-serif text-2xl text-foreground">Review &amp; Confirm</h2>
        <p className="text-xs text-muted">
          Confirm your organization profile, main office address, and owner administrator credentials before completing setup.
        </p>
      </div>

      {submitError && (
        <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">Unable to Complete Organization Registration</p>
            <p className="leading-relaxed">{submitError}</p>
          </div>
        </div>
      )}

      {/* Organization Summary */}
      <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" />
            Organization Profile
          </span>
          <button
            type="button"
            onClick={() => onEditStep(1)}
            disabled={isSubmitting}
            className="text-xs text-primary hover:underline font-medium"
          >
            Edit
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">Name</span>
            <span className="font-medium text-foreground">{details.name}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">Tax ID</span>
            <span className="text-foreground">{details.taxId.trim() || 'Not provided'}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">
              Billing Plan
            </span>
            <span className="text-foreground">{details.billingMode}</span>
          </div>
        </div>
      </div>

      {/* Office Location Summary */}
      <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary" />
            Main Office Address
          </span>
          <button
            type="button"
            onClick={() => onEditStep(2)}
            disabled={isSubmitting}
            className="text-xs text-primary hover:underline font-medium"
          >
            Edit
          </button>
        </div>

        <div className="text-xs space-y-1">
          <p className="font-medium text-foreground">{location.label}</p>
          <p className="text-muted leading-relaxed">
            {location.formattedAddress || assembledAddress}
          </p>
          <p className="text-[11px] text-success flex items-center gap-1 pt-0.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              Pinned location verified ({Number(location.latitude).toFixed(4)},{' '}
              {Number(location.longitude).toFixed(4)})
            </span>
          </p>
        </div>
      </div>

      {/* Initial Administrator Summary (password intentionally hidden) */}
      <div className="p-4 rounded-xl bg-surface-secondary/50 border border-border space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-primary" />
            Initial Administrator Account
          </span>
          <button
            type="button"
            onClick={() => onEditStep(3)}
            disabled={isSubmitting}
            className="text-xs text-primary hover:underline font-medium"
          >
            Edit
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">Full Name</span>
            <span className="font-medium text-foreground">
              {adminAccount.firstName} {adminAccount.lastName}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">Email</span>
            <span className="text-foreground break-all">{adminAccount.email}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted block">Password</span>
            <span className="text-muted tracking-widest">••••••••</span>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={onBack} disabled={isSubmitting} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Button>

        <Button
          type="button"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          disabled={isSubmitting}
          onClick={onSubmit}
          className="gap-2 shadow-gold-glow"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{isSubmitting ? 'Registering Organization...' : 'Complete Registration'}</span>
        </Button>
      </div>
    </div>
  );
};
