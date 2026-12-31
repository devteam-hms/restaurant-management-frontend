import React from 'react';
import { Building2, FileText, CreditCard, ArrowRight } from 'lucide-react';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { TenantBillingMode } from '@/types/tenant';

export interface OrganizationDetailsValues {
  name: string;
  taxId: string;
  billingMode: TenantBillingMode;
}

interface OrganizationDetailsFormProps {
  values: OrganizationDetailsValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<OrganizationDetailsValues>) => void;
  onNext: () => void;
}

const BILLING_PLAN_OPTIONS: Array<{
  value: TenantBillingMode;
  label: string;
  description: string;
}> = [
  {
    value: 'SAAS',
    label: 'Cloud Workspace (Standard SaaS)',
    description: 'Recommended for restaurant groups managing branches, menus, and staff online.',
  },
  {
    value: 'ENTERPRISE',
    label: 'Enterprise Multi-Brand',
    description: 'Tailored for larger hospitality networks with custom operational requirements.',
  },
  {
    value: 'PREPAID',
    label: 'Prepaid Subscription',
    description: 'Scheduled cycle billing settled ahead of each service period.',
  },
];

export const OrganizationDetailsForm: React.FC<OrganizationDetailsFormProps> = ({
  values,
  errors,
  onChange,
  onNext,
}) => {
  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleContinue} className="space-y-5">
      <div className="space-y-1">
        <span className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold">
          Step 1 of 4
        </span>
        <h2 className="font-serif text-2xl text-foreground">Organization Details</h2>
        <p className="text-xs text-muted">
          Tell us about your hospitality business. You will configure individual restaurants and branches next.
        </p>
      </div>

      <Input
        label="Organization Name *"
        placeholder="e.g., The Hindustan Sweets or Royal Bengal Hospitality"
        value={values.name}
        onChange={(e) => onChange({ name: e.target.value })}
        error={errors.name}
        leftIcon={<Building2 className="w-4 h-4" />}
        required
      />

      <Input
        label="Tax / GST Registration ID"
        placeholder="Optional (e.g., GSTIN or TAX-INC-887766)"
        value={values.taxId}
        onChange={(e) => onChange({ taxId: e.target.value })}
        error={errors.taxId}
        leftIcon={<FileText className="w-4 h-4" />}
        helperText="Optional business tax registration number used for official organization records."
      />

      <div className="space-y-2">
        <label className="block text-[11px] uppercase tracking-wider text-muted font-medium flex items-center gap-1.5">
          <CreditCard className="w-3.5 h-3.5 text-primary" />
          <span>Billing Mode *</span>
        </label>

        <div className="grid grid-cols-1 gap-2.5">
          {BILLING_PLAN_OPTIONS.map((plan) => {
            const active = values.billingMode === plan.value;
            return (
              <button
                key={plan.value}
                type="button"
                onClick={() => onChange({ billingMode: plan.value })}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'bg-primary/10 border-primary text-foreground shadow-sm'
                    : 'bg-surface-secondary/50 border-border hover:border-border-hover text-foreground'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{plan.label}</span>
                  <span
                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      active ? 'border-primary bg-primary' : 'border-border-hover'
                    }`}
                  >
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-primary-foreground" />}
                  </span>
                </div>
                <p className="text-[11px] text-muted mt-1 leading-relaxed">{plan.description}</p>
              </button>
            );
          })}
        </div>
        {errors.billingMode && (
          <p className="text-xs text-danger mt-1">{errors.billingMode}</p>
        )}
      </div>

      <div className="pt-3 border-t border-border flex justify-end">
        <Button type="submit" variant="primary" className="gap-2 shadow-gold-glow">
          <span>Continue to Office Address</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </form>
  );
};
