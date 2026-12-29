import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  GitBranch,
  LayoutDashboard,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { BackgroundVideo } from '@/components/common/BackgroundVideo';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Button } from '@/components/common/Button';
import {
  OrganizationDetailsForm,
  OrganizationDetailsValues,
} from '@/components/tenant/OrganizationDetailsForm';
import {
  OrganizationLocationForm,
  OrganizationLocationValues,
} from '@/components/tenant/OrganizationLocationForm';
import { AdminAccountForm, AdminAccountValues } from '@/components/tenant/AdminAccountForm';
import { TenantRegistrationReview } from '@/components/tenant/TenantRegistrationReview';
import { tenantService } from '@/services/tenant.service';
import { TokenStorage } from '@/lib/token-storage';
import { normalizeRoles } from '@/lib/permissions';
import { useToast } from '@/context/ToastContext';
import { AuthUser } from '@/types/auth';
import { RegisterOrganizationResult } from '@/types/tenant';

const STEP_LABELS = [
  { step: 1 as const, label: 'Business Info' },
  { step: 2 as const, label: 'Office Address' },
  { step: 3 as const, label: 'Admin Account' },
  { step: 4 as const, label: 'Review' },
];

export const TenantRegistrationPage: React.FC = () => {
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [details, setDetails] = useState<OrganizationDetailsValues>({
    name: '',
    taxId: '',
    billingMode: 'SAAS',
  });

  const [location, setLocation] = useState<OrganizationLocationValues>({
    label: 'Main Office',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    formattedAddress: '',
    placeId: '',
    latitude: '',
    longitude: '',
  });

  const [adminAccount, setAdminAccount] = useState<AdminAccountValues>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] =
    useState<RegisterOrganizationResult | null>(null);

  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmedName = details.name.trim();
    if (!trimmedName) {
      errors.name = 'Please enter your restaurant or organization name.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Organization name must be at least 2 characters.';
    } else if (trimmedName.length > 120) {
      errors.name = 'Organization name cannot exceed 120 characters.';
    }

    if (!details.billingMode) {
      errors.billingMode = 'Please choose a billing mode.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateStep2 = (): boolean => {
    const errors: Record<string, string> = {};
    if (!location.label.trim()) errors.label = 'Location name is required.';
    if (!location.addressLine1.trim()) errors.addressLine1 = 'Street address is required.';
    if (!location.city.trim()) errors.city = 'City is required.';
    if (!location.state.trim()) errors.state = 'State is required.';
    if (!location.postalCode.trim()) errors.postalCode = 'Postal code is required.';
    if (!location.country.trim()) errors.country = 'Country is required.';

    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    if (
      !location.latitude.trim() ||
      Number.isNaN(lat) ||
      lat < -90 ||
      lat > 90
    ) {
      errors.latitude = 'Enter a valid latitude (-90 to 90).';
    }
    if (
      !location.longitude.trim() ||
      Number.isNaN(lng) ||
      lng < -180 ||
      lng > 180
    ) {
      errors.longitude = 'Enter a valid longitude (-180 to 180).';
    }
    if (errors.latitude || errors.longitude) {
      errors.coordinates =
        'Search your office address or use GPS detection to verify exact coordinates.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateStep3 = (): boolean => {
    const errors: Record<string, string> = {};
    if (!adminAccount.firstName.trim()) errors.firstName = 'First name is required.';
    if (!adminAccount.lastName.trim()) errors.lastName = 'Last name is required.';

    const email = adminAccount.email.trim();
    if (!email) {
      errors.email = 'Administrator email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!adminAccount.password) {
      errors.password = 'Password is required.';
    } else if (adminAccount.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    if (!adminAccount.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (adminAccount.password !== adminAccount.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitRegistration = async () => {
    if (isSubmitting) return;
    if (!validateStep1() || !validateStep2() || !validateStep3()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const formatted =
      location.formattedAddress.trim() ||
      [
        location.addressLine1.trim(),
        location.addressLine2.trim(),
        location.city.trim(),
        location.state.trim(),
        location.postalCode.trim(),
        location.country.trim(),
      ]
        .filter(Boolean)
        .join(', ');

    try {
      const result = await tenantService.registerOrganization({
        name: details.name.trim(),
        taxId: details.taxId.trim() || undefined,
        status: 'ACTIVE',
        billingMode: details.billingMode,
        location: {
          label: location.label.trim(),
          type: 'Point',
          coordinates: [Number(location.longitude), Number(location.latitude)],
          addressLine1: location.addressLine1.trim(),
          addressLine2: location.addressLine2.trim() || undefined,
          landmark: location.landmark.trim() || undefined,
          city: location.city.trim(),
          state: location.state.trim(),
          postalCode: location.postalCode.trim(),
          country: location.country.trim(),
          formattedAddress: formatted,
          placeId: location.placeId.trim() || undefined,
        },
        adminUser: {
          firstName: adminAccount.firstName.trim(),
          lastName: adminAccount.lastName.trim(),
          email: adminAccount.email.trim().toLowerCase(),
          password: adminAccount.password,
        },
      });

      // Security: clear password immediately from client memory after submission
      setAdminAccount((prev) => ({
        ...prev,
        password: '',
        confirmPassword: '',
      }));

      // If backend issued a valid session token during onboarding, establish authenticated admin context
      if (result.accessToken) {
        TokenStorage.setAccessToken(result.accessToken);
        if (result.refreshToken) {
          TokenStorage.setRefreshToken(result.refreshToken);
        }
        TokenStorage.setSelectedRoleType('admin');
        if (result.organization.id) {
          TokenStorage.setCurrentTenantId(result.organization.id);
        }

        const rawRoles = result.adminUser?.roles || (result.adminUser?.role ? [result.adminUser.role] : []);
        const authUser: AuthUser = {
          id: result.adminUser?.id || result.adminUser?.userId || null,
          keycloak_id: result.adminUser?.id || '',
          email: result.adminUser?.email || adminAccount.email.trim().toLowerCase(),
          username: result.adminUser?.email || adminAccount.email.trim().toLowerCase(),
          name: `${adminAccount.firstName.trim()} ${adminAccount.lastName.trim()}`.trim(),
          roles: rawRoles.length ? normalizeRoles(rawRoles, 'admin') : [],
          tenant_id: result.organization.id || null,
          tenant_name: result.organization.name,
        };
        TokenStorage.setUser(authUser);
      }

      setRegistrationResult(result);
      success(
        'Organization Registered',
        `"${result.organization.name}" and your administrator account are set up.`
      );
    } catch (err: any) {
      const msg = err?.message || 'Unable to register your organization right now.';
      setSubmitError(msg);
      toastError('Registration Failed', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasIssuedSessionToken = Boolean(registrationResult?.accessToken);
  const isVerificationRequired = Boolean(registrationResult?.emailVerificationRequired);

  return (
    <div className="min-h-screen text-foreground flex flex-col justify-center py-10 px-6 relative overflow-hidden transition-colors duration-300">
      <BackgroundVideo
        videoSrc="/videos/restaurant-ambience.mp4"
        posterSrc="/videos/restaurant-poster.jpg"
      />

      <div className="absolute top-6 right-6 z-20">
        <ThemeToggle size="sm" showLabel />
      </div>

      <div className="max-w-2xl mx-auto w-full relative z-10 space-y-6">
        {/* Header / Brand */}
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2 group">
            <span className="text-sm font-bold text-primary font-serif tracking-wider flex items-center justify-center w-8 h-8 rounded-full border border-primary/40 group-hover:border-primary transition-all">
              RMS
            </span>
            <span className="font-serif text-2xl tracking-[0.2em] uppercase font-medium text-foreground group-hover:text-primary transition-colors">
              RMS
            </span>
          </Link>

          <div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-foreground">
              Set Up Your Restaurant Business
            </h1>
            <p className="text-xs text-muted font-light mt-1">
              Register your organization to get started with your restaurant management workspace.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-surface/90 backdrop-blur-md border border-border p-6 sm:p-8 shadow-luxury"
        >
          {registrationResult ? (
            /* Steps 5-8: Post-Registration Authentication & Workspace Onboarding */
            <div className="space-y-6 py-2">
              <div className="text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-success/15 border border-success/40 flex items-center justify-center text-success mx-auto">
                  {isVerificationRequired ? (
                    <MailCheck className="w-8 h-8" />
                  ) : (
                    <CheckCircle2 className="w-8 h-8" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="font-serif text-2xl text-foreground">
                    {registrationResult.organization.name} is Registered
                  </h2>
                  <p className="text-xs text-muted max-w-md mx-auto leading-relaxed">
                    {isVerificationRequired
                      ? `Please verify ${registrationResult.adminUser?.email || adminAccount.email} via the verification email before signing in.`
                      : hasIssuedSessionToken
                        ? 'Your administrator session is active. Configure your first restaurant and branch to start serving guests.'
                        : 'Your organization and administrator login have been created. Sign in with your new credentials to configure restaurants, branches, and your team.'}
                  </p>
                </div>
              </div>

              {/* Account & Role Status Card (Honest backend feedback) */}
              <div className="p-4 rounded-xl bg-surface-secondary/60 border border-border text-xs space-y-2.5">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Organization Status</span>
                  <span className="font-medium text-success">
                    {registrationResult.organization.status || 'ACTIVE'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Administrator Account</span>
                  <span className="font-medium text-foreground">
                    {registrationResult.adminUser?.email || adminAccount.email}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Assigned Role Status</span>
                  <span className="font-medium text-foreground">
                    {registrationResult.assignedRole
                      ? registrationResult.assignedRole
                      : 'Confirmed after sign-in'}
                  </span>
                </div>
              </div>

              {/* Next Onboarding Steps Preview */}
              <div className="p-4 rounded-xl bg-primary/5 border border-primary/25 space-y-2.5 text-xs">
                <span className="text-[11px] uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Next Setup Steps
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-muted">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary shrink-0" />
                    <span>1. Add Restaurant</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-primary shrink-0" />
                    <span>2. Configure Branches</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <LayoutDashboard className="w-4 h-4 text-primary shrink-0" />
                    <span>3. Roles &amp; Team Setup</span>
                  </div>
                </div>
              </div>

              {hasIssuedSessionToken && !registrationResult.assignedRole && (
                <div className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    The registration response did not specify an administrator role claim. If admin pages deny access, verify role provisioning with your identity service before retrying.
                  </span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {hasIssuedSessionToken ? (
                  <>
                    <Button
                      variant="primary"
                      size="lg"
                      className="flex-1 gap-2 shadow-gold-glow"
                      onClick={() => navigate('/admin/restaurants')}
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Configure Restaurant &amp; Branches</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => navigate('/admin')}
                    >
                      Open Dashboard
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full gap-2 shadow-gold-glow"
                    onClick={() =>
                      navigate('/login', {
                        state: {
                          role: 'admin',
                          prefillEmail:
                            registrationResult.adminUser?.email ||
                            adminAccount.email.trim().toLowerCase(),
                          postLoginRedirect: '/admin/restaurants',
                        },
                      })
                    }
                  >
                    <span>Sign In to Configure Your Restaurant</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Step Progress Bar */}
              <div className="grid grid-cols-4 gap-2 p-1.5 rounded-xl bg-surface-secondary border border-border">
                {STEP_LABELS.map((item) => {
                  const isCurrent = step === item.step;
                  const isDone = step > item.step;
                  return (
                    <div
                      key={item.step}
                      className={`py-2 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 text-center transition-colors ${
                        isCurrent
                          ? 'bg-primary text-background shadow-sm'
                          : isDone
                            ? 'bg-success/15 text-success'
                            : 'text-muted'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <span className="font-bold">{item.step}.</span>
                      )}
                      <span className="truncate hidden sm:inline">{item.label}</span>
                    </div>
                  );
                })}
              </div>

              {step === 1 && (
                <OrganizationDetailsForm
                  values={details}
                  errors={fieldErrors}
                  onChange={(patch) => {
                    setDetails((prev) => ({ ...prev, ...patch }));
                    setFieldErrors({});
                  }}
                  onNext={() => {
                    if (validateStep1()) setStep(2);
                  }}
                />
              )}

              {step === 2 && (
                <OrganizationLocationForm
                  values={location}
                  errors={fieldErrors}
                  onChange={(patch) => {
                    setLocation((prev) => ({ ...prev, ...patch }));
                    setFieldErrors({});
                  }}
                  onBack={() => {
                    setFieldErrors({});
                    setStep(1);
                  }}
                  onNext={() => {
                    if (validateStep2()) setStep(3);
                  }}
                />
              )}

              {step === 3 && (
                <AdminAccountForm
                  values={adminAccount}
                  errors={fieldErrors}
                  onChange={(patch) => {
                    setAdminAccount((prev) => ({ ...prev, ...patch }));
                    setFieldErrors({});
                  }}
                  onBack={() => {
                    setFieldErrors({});
                    setStep(2);
                  }}
                  onNext={() => {
                    if (validateStep3()) setStep(4);
                  }}
                />
              )}

              {step === 4 && (
                <TenantRegistrationReview
                  details={details}
                  location={location}
                  adminAccount={adminAccount}
                  isSubmitting={isSubmitting}
                  submitError={submitError}
                  onEditStep={(target) => setStep(target)}
                  onBack={() => setStep(3)}
                  onSubmit={handleSubmitRegistration}
                />
              )}

              <div className="pt-3 border-t border-border/60 text-center">
                <p className="text-xs text-muted">
                  Already registered your business?{' '}
                  <Link
                    to="/login"
                    state={{ role: 'admin' }}
                    className="text-primary hover:underline font-medium"
                  >
                    Sign in as Organization Administrator
                  </Link>
                </p>
              </div>
            </div>
          )}
        </motion.div>

        <div className="text-center">
          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Account Selection
          </Link>
        </div>
      </div>
    </div>
  );
};
