import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  UtensilsCrossed,
  ShieldCheck,
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  Sparkles,
  Info,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { BackgroundVideo } from '@/components/common/BackgroundVideo';
import { invitationService } from '@/services/invitation.service';
import { toast } from '@/utils/toast';

interface VerifiedInvitation {
  invitation_id: string;
  token: string;
  email: string;
  recipient_name?: string | null;
  role: string;
  tenant_id: string;
  tenant_name: string;
  restaurant_id?: string | null;
  restaurant_name?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
  status: string;
  is_expired: boolean;
  expires_at: string;
}

function getEndUserFrontendUrl(): string {
  const configured = import.meta.env.VITE_ENDUSER_FRONTEND_URL as string | undefined;
  if (configured && configured.trim()) return configured.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined' && window.location.port === '3001') {
    return `${window.location.protocol}//${window.location.hostname}:3000`;
  }
  return 'http://localhost:3001';
}

export const CustomerRegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const invitationCodeParam =
    searchParams.get('invitation') || searchParams.get('token') || '';

  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [invitationCode, setInvitationCode] = useState(invitationCodeParam);

  // Verification & UI State
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);
  const [verifiedInvite, setVerifiedInvite] = useState<VerifiedInvitation | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showInvitationHelp, setShowInvitationHelp] = useState(false);

  // Verify invitation token automatically when opened via email link
  useEffect(() => {
    const token = invitationCodeParam.trim();
    if (!token) return;

    let cancelled = false;
    setInvitationCode(token);
    setIsVerifyingToken(true);
    setVerifyError(null);

    invitationService
      .verifyInvitation(token)
      .then((data) => {
        if (cancelled) return;
        if ((data.role || '').toUpperCase() === 'END_USER') {
          window.location.replace(
            `${getEndUserFrontendUrl()}/register?invitation=${encodeURIComponent(token)}`
          );
          return;
        }
        setVerifiedInvite(data);
        setEmail(data.email || '');
        if (data.recipient_name) {
          setFullName(data.recipient_name);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setVerifiedInvite(null);
        setVerifyError(
          err?.message || 'This invitation link is invalid or could not be verified.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsVerifyingToken(false);
      });

    return () => {
      cancelled = true;
    };
  }, [invitationCodeParam]);

  const handleManualVerifyToken = async () => {
    const token = invitationCode.trim();
    if (!token) {
      setVerifyError('Please enter an invitation token from your invitation email.');
      return;
    }
    setIsVerifyingToken(true);
    setVerifyError(null);
    try {
      const data = await invitationService.verifyInvitation(token);
      setVerifiedInvite(data);
      setEmail(data.email || '');
      if (data.recipient_name && !fullName.trim()) {
        setFullName(data.recipient_name);
      }
    } catch (err: any) {
      setVerifiedInvite(null);
      setVerifyError(err?.message || 'Invalid or expired invitation token.');
    } finally {
      setIsVerifyingToken(false);
    }
  };

  // Form Validation
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!verifiedInvite && !fullName.trim()) {
      errors.fullName = 'Full name is required.';
    } else if (fullName.trim() && fullName.trim().length < 2) {
      errors.fullName = 'Name must be at least 2 characters.';
    } else if (fullName.trim().length > 100) {
      errors.fullName = 'Name cannot exceed 100 characters.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!emailRegex.test(email.trim())) {
      errors.email = 'Please provide a valid email address.';
    }

    if (phone.trim()) {
      const phoneRegex = /^[+]?[(]?[0-9]{3}[)]?[-\s.]?[0-9]{3}[-\s.]?[0-9]{4,6}$/;
      if (!phoneRegex.test(phone.trim())) {
        errors.phone = 'Please provide a valid telephone number (e.g. +91 98765 43210).';
      }
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;

    const activeToken = (verifiedInvite?.token || invitationCode).trim();
    if (!activeToken) {
      toast.info(
        'Tenant-Managed Customer Identity',
        'Customer and team accounts are provisioned via restaurant invitations or QR dining sessions.'
      );
      setShowInvitationHelp(true);
      return;
    }

    if (verifiedInvite?.is_expired || verifiedInvite?.status === 'EXPIRED') {
      toast.error(
        'Invitation Expired',
        'Please ask your restaurant administrator to resend your invitation.'
      );
      return;
    }

    if (verifiedInvite?.status === 'ACCEPTED') {
      toast.info('Already Activated', 'This invitation was already accepted. Please sign in.');
      if (verifiedInvite.role.toUpperCase() === 'END_USER') {
        window.location.replace(
          `${getEndUserFrontendUrl()}/login?email=${encodeURIComponent(verifiedInvite.email)}`
        );
        return;
      }
      navigate('/login', {
        state: {
          prefillEmail: verifiedInvite.email,
          role: 'admin',
        },
      });
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});

    try {
        const result = await invitationService.acceptInvitation(activeToken, {
          password,
          full_name: fullName.trim() || undefined,
          phone: phone.trim() || undefined,
        });

        toast.success(
          'Account Activated',
          result.message || 'Your password is set and your RMS account is ready. Please sign in.'
        );

        const prefillEmail = result.email || email.trim().toLowerCase();
        if ((result.role || '').toUpperCase() === 'END_USER') {
          window.location.replace(
            `${getEndUserFrontendUrl()}/login?email=${encodeURIComponent(prefillEmail)}`
          );
          return;
        }

        navigate('/login', {
          state: {
            prefillEmail,
            role: 'admin',
          },
        });
  } catch (err: any) {
    toast.error(
      'Activation Failed',
      err?.message || 'Unable to accept the invitation. Please check your token or contact support.'
    );
  } finally {
    setIsSubmitting(false);
  }
};

const isStaffOrManager =
  verifiedInvite && verifiedInvite.role.toUpperCase() !== 'END_USER';
const inviteUnavailable =
  Boolean(verifiedInvite) &&
  (verifiedInvite!.is_expired ||
    verifiedInvite!.status === 'EXPIRED' ||
    verifiedInvite!.status === 'ACCEPTED');

return (
  <div className="min-h-screen text-foreground flex flex-col justify-center py-12 px-6 relative overflow-hidden transition-colors duration-300">
    {/* Cinematic Background Video */}
    <BackgroundVideo
      videoSrc="/videos/restaurant-ambience.mp4"
      posterSrc="/videos/restaurant-poster.jpg"
    />

    {/* Theme Toggle Top Right */}
    <div className="absolute top-6 right-6 z-20">
      <ThemeToggle size="sm" showLabel />
    </div>

    <div className="max-w-xl mx-auto w-full relative z-10 space-y-6">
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
            {verifiedInvite ? 'Activate Your Account' : 'Customer Registration'}
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            {verifiedInvite
              ? `Complete onboarding for ${verifiedInvite.restaurant_name || verifiedInvite.tenant_name} (${verifiedInvite.role}).`
              : 'Join RMS and enjoy a seamless restaurant ordering and fine-dining experience.'}
          </p>
        </div>
      </div>

      {/* Form Container */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="bg-surface/90 backdrop-blur-md border border-border rounded-2xl p-7 shadow-luxury space-y-5"
      >
        {/* Navigation Back */}
        <div className="flex items-center justify-between border-b border-border/80 pb-3">
          <Link
            to="/register"
            className="flex items-center gap-1.5 text-xs text-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Role Selection</span>
          </Link>

          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-primary/10 border border-primary/30 text-[10px] text-primary uppercase tracking-wider font-medium">
            {isStaffOrManager ? (
              <ShieldCheck className="w-3 h-3" />
            ) : (
              <UtensilsCrossed className="w-3 h-3" />
            )}
            <span>
              {verifiedInvite ? `${verifiedInvite.role} Invitation` : 'Dining Member'}
            </span>
          </div>
        </div>

        {/* Live Invitation Verification Card */}
        {isVerifyingToken && (
          <div className="p-4 rounded-xl bg-surface-secondary/70 border border-border flex items-center gap-3 text-xs text-muted">
            <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />
            <span>Verifying your invitation token with RMS...</span>
          </div>
        )}

        {verifyError && (
          <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Invitation Verification Issue</p>
              <p className="text-foreground/85 mt-0.5">{verifyError}</p>
            </div>
          </div>
        )}

        {verifiedInvite && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${inviteUnavailable
              ? 'bg-warning/10 border-warning/30'
              : 'bg-success/10 border-success/30'
              }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                {inviteUnavailable ? (
                  <AlertCircle className="w-4 h-4 text-warning shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                )}
                {verifiedInvite.status === 'ACCEPTED'
                  ? 'Invitation Already Accepted'
                  : verifiedInvite.is_expired || verifiedInvite.status === 'EXPIRED'
                    ? 'Invitation Expired'
                    : 'Verified Invitation'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary font-mono text-[10px] uppercase">
                {verifiedInvite.role}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-foreground/85">
              <div>
                <span className="text-muted">Organization:</span>{' '}
                <span className="font-medium">{verifiedInvite.tenant_name}</span>
              </div>
              {verifiedInvite.restaurant_name && (
                <div>
                  <span className="text-muted">Restaurant:</span>{' '}
                  <span className="font-medium">{verifiedInvite.restaurant_name}</span>
                </div>
              )}
              {verifiedInvite.branch_name && (
                <div>
                  <span className="text-muted">Branch:</span>{' '}
                  <span className="font-medium">{verifiedInvite.branch_name}</span>
                </div>
              )}
              <div>
                <span className="text-muted">Account Email:</span>{' '}
                <span className="font-mono font-medium">{verifiedInvite.email}</span>
              </div>
            </div>
            {inviteUnavailable && (
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    navigate('/login', {
                      state: {
                        prefillEmail: verifiedInvite.email,
                        role: verifiedInvite.role.toUpperCase() === 'END_USER' ? 'customer' : 'admin',
                      },
                    })
                  }
                >
                  Proceed to Sign In →
                </Button>
              </div>
            )}
          </div>
        )}

        {!verifiedInvite && !isVerifyingToken && (
          <div className="p-3.5 rounded-xl bg-surface-secondary/70 border border-border/80 flex items-start gap-3 text-xs leading-relaxed">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="text-muted">
              <span className="font-semibold text-foreground">Multi-Tenant Onboarding:</span>{' '}
              Paste your invitation token from email to activate your account and set your password.
            </div>
          </div>
        )}

        {showInvitationHelp && (
          <div className="p-3.5 rounded-xl bg-warning/15 border border-warning/30 text-warning text-xs space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Invitation Token Required
            </p>
            <p className="text-foreground/90 leading-relaxed">
              Enter your invitation token from your RMS invitation email, or scan a restaurant branch QR menu to register directly as a guest customer.
            </p>
            <div className="pt-1 flex items-center gap-3">
              <Link to="/explore" className="text-xs text-primary underline">
                Explore Menus as Guest
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Invitation Code / Token */}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Invitation Token"
                type="text"
                placeholder="e.g., invtok_..."
                value={invitationCode}
                disabled={Boolean(verifiedInvite)}
                onChange={(e) => {
                  setInvitationCode(e.target.value);
                  setVerifiedInvite(null);
                  setVerifyError(null);
                }}
              />
            </div>
            {!verifiedInvite && (
              <Button
                type="button"
                variant="outline"
                size="md"
                className="mb-0.5 shrink-0"
                disabled={isVerifyingToken || !invitationCode.trim()}
                onClick={handleManualVerifyToken}
              >
                Verify
              </Button>
            )}
          </div>

          {/* Full Name */}
          <Input
            label="Full Name"
            type="text"
            placeholder="e.g., Aarav Sharma"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: '' }));
            }}
            leftIcon={<User className="w-4 h-4" />}
            error={fieldErrors.fullName}
            required={!verifiedInvite}
          />

          {/* Email & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email Address"
              type="email"
              placeholder="aarav@gmail.com"
              value={email}
              disabled={Boolean(verifiedInvite)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
              }}
              leftIcon={<Mail className="w-4 h-4" />}
              error={fieldErrors.email}
              required
            />

            <Input
              label="Phone Number (Optional)"
              type="tel"
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
              }}
              leftIcon={<Phone className="w-4 h-4" />}
              error={fieldErrors.phone}
            />
          </div>

          {/* Password & Confirm Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Set Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
              leftIcon={<Lock className="w-4 h-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-muted hover:text-foreground transition-colors"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
              error={fieldErrors.password}
              required
            />

            <Input
              label="Confirm Password"
              type={showConfirmPassword ? 'text' : 'password'}
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword)
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }}
              leftIcon={<Lock className="w-4 h-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-muted hover:text-foreground transition-colors"
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
              error={fieldErrors.confirmPassword}
              required
            />
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full mt-2 font-medium tracking-wide"
            isLoading={isSubmitting}
            disabled={isSubmitting || isVerifyingToken || inviteUnavailable}
          >
            {isSubmitting
              ? 'Activating Account...'
              : verifiedInvite
                ? 'Set Password & Activate Account'
                : 'Continue with Invitation'}
          </Button>
        </form>

        {/* Direct Sign In Link */}
        <div className="p-3.5 rounded-xl bg-surface-secondary/60 border border-border/80 text-[11px] text-muted space-y-1">
          <div className="flex items-center gap-1.5 text-primary font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Already Activated?</span>
          </div>
          <p className="text-foreground/80">
            Already completed your invitation setup?{' '}
            <Link
              to="/login"
              className="text-primary hover:underline font-semibold"
            >
              Sign in to your RMS Account →
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  </div>
);
};

