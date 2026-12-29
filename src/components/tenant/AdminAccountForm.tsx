import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';

export interface AdminAccountValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface AdminAccountFormProps {
  values: AdminAccountValues;
  errors: Record<string, string>;
  onChange: (patch: Partial<AdminAccountValues>) => void;
  onBack: () => void;
  onNext: () => void;
}

export const AdminAccountForm: React.FC<AdminAccountFormProps> = ({
  values,
  errors,
  onChange,
  onBack,
  onNext,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    onNext();
  };

  return (
    <form onSubmit={handleContinue} className="space-y-4">
      <div className="space-y-1">
        <span className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold">
          Step 3 of 4
        </span>
        <h2 className="font-serif text-2xl text-foreground">Owner / Administrator Account</h2>
        <p className="text-xs text-muted">
          Create the primary administrator login that will manage your organization, restaurants, team, and job roles.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="First Name *"
          placeholder="First name"
          value={values.firstName}
          onChange={(e) => onChange({ firstName: e.target.value })}
          error={errors.firstName}
          leftIcon={<User className="w-4 h-4" />}
          required
        />
        <Input
          label="Last Name *"
          placeholder="Last name"
          value={values.lastName}
          onChange={(e) => onChange({ lastName: e.target.value })}
          error={errors.lastName}
          leftIcon={<User className="w-4 h-4" />}
          required
        />
      </div>

      <Input
        label="Administrator Email Address *"
        type="email"
        placeholder="owner@yourrestaurant.com"
        value={values.email}
        onChange={(e) => onChange({ email: e.target.value })}
        error={errors.email}
        leftIcon={<Mail className="w-4 h-4" />}
        helperText="Used to sign in as your organization administrator."
        required
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative">
          <Input
            label="Password *"
            type={showPassword ? 'text' : 'password'}
            placeholder="Create a strong password"
            value={values.password}
            onChange={(e) => onChange({ password: e.target.value })}
            error={errors.password}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((p) => !p)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-[33px] text-muted hover:text-foreground transition-colors"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <div className="relative">
          <Input
            label="Confirm Password *"
            type={showConfirmPassword ? 'text' : 'password'}
            placeholder="Re-enter password"
            value={values.confirmPassword}
            onChange={(e) => onChange({ confirmPassword: e.target.value })}
            error={errors.confirmPassword}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((p) => !p)}
            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
            className="absolute right-3 top-[33px] text-muted hover:text-foreground transition-colors"
          >
            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-muted">
        Use at least 8 characters combining uppercase letters, lowercase letters, and a number or symbol.
      </p>

      <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={onBack} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Button>

        <Button type="submit" variant="primary" className="gap-2 shadow-gold-glow">
          <span>Review &amp; Confirm</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </form>
  );
};
