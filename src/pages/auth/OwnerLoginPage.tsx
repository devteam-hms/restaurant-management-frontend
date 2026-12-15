import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  Store,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { BackgroundVideo } from '@/components/common/BackgroundVideo';
import { toast } from '@/utils/toast';

export const OwnerLoginPage: React.FC = () => {
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    const state = location.state as any;
    if (state?.prefillEmail) {
      setEmailOrUsername(state.prefillEmail);
      setPassword('');
    }
  }, [location.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrUsername || !password) {
      setAuthError('Please provide your username/email and password.');
      toast.warning('Missing Credentials', 'Please enter both your identifier and password.');
      return;
    }

    setIsSubmitting(true);
    setAuthError(null);

    try {
      await login(
        {
          email: emailOrUsername.includes('@') ? emailOrUsername : undefined,
          username: !emailOrUsername.includes('@') ? emailOrUsername : undefined,
          password,
        },
        'admin'
      );

      const state = location.state as any;
      const from = state?.from?.pathname || state?.postLoginRedirect;
      if (from && from !== '/login') {
        navigate(from, { replace: true });
      } else {
        navigate('/admin', { replace: true });
      }
    } catch (err: any) {
      const msg = err.message || 'Authentication failed. Please verify your credentials.';
      setAuthError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen text-foreground flex flex-col justify-center py-16 px-6 relative overflow-hidden transition-colors duration-300">
      <BackgroundVideo
        videoSrc="/videos/restaurant-ambience.mp4"
        posterSrc="/videos/restaurant-poster.jpg"
      />

      <div className="absolute top-6 right-6 z-20">
        <ThemeToggle size="sm" showLabel />
      </div>

      <div className="max-w-5xl mx-auto w-full relative z-10 space-y-10">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 group">
            <span className="text-sm font-bold text-primary font-serif tracking-wider flex items-center justify-center w-8 h-8 rounded-full border border-primary/40">
              RMS
            </span>
            <span className="font-serif text-3xl tracking-[0.2em] uppercase font-medium text-foreground">
              RMS
            </span>
          </div>

          <div>
            <h1 className="font-serif text-4xl sm:text-5xl font-normal text-foreground">
              Restaurant Owner &amp; Admin Portal
            </h1>
            <p className="text-sm text-muted font-light mt-2 max-w-lg mx-auto">
              Sign in to manage your restaurants, branches, menus, orders, billing, and staff.
            </p>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="max-w-md mx-auto w-full bg-surface/90 backdrop-blur-md border border-border rounded-2xl p-8 shadow-luxury space-y-6"
        >
          <div className="flex items-center justify-between border-b border-border/80 pb-4">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Store className="w-4 h-4 text-primary" />
              <span>Executive Portal</span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-[11px] text-primary uppercase tracking-wider font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Tenant Admin Sign In</span>
            </div>
          </div>

          {authError && (
            <div className="p-4 rounded-xl bg-danger/15 border border-danger/30 text-danger flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">Authorization / Security Error</p>
                <p className="mt-0.5 opacity-90">{authError}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email or Username"
              type="text"
              placeholder="owner@rms.com"
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              required
            />

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 text-muted cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary/40 bg-surface-secondary"
                />
                <span>Remember this session</span>
              </label>

              <a
                href="#forgot-password"
                onClick={(e) => {
                  e.preventDefault();
                  alert('Password recovery is integrated with Keycloak Identity Provider.');
                }}
                className="text-primary hover:underline"
              >
                Forgot password?
              </a>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full mt-4"
              isLoading={isSubmitting}
            >
              {isSubmitting ? 'Authenticating with Keycloak...' : 'Sign In with Keycloak'}
            </Button>
          </form>

          <div className="p-3.5 rounded-xl bg-surface-secondary/60 border border-border/80 text-[11px] text-muted space-y-1">
            <div className="flex items-center gap-1.5 text-primary font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Keycloak RBAC Demo Accounts:</span>
            </div>
            <div className="flex flex-col gap-1 text-[11px] font-mono pt-1 text-foreground/80">
              <div>
                Owner:{' '}
                <span
                  className="text-primary cursor-pointer hover:underline"
                  onClick={() => {
                    setEmailOrUsername('owner@rms.com');
                    setPassword('admin123');
                  }}
                >
                  owner@rms.com
                </span>{' '}
                / admin123
              </div>
              <div>
                Manager:{' '}
                <span
                  className="text-primary cursor-pointer hover:underline"
                  onClick={() => {
                    setEmailOrUsername('manager@rms.com');
                    setPassword('admin123');
                  }}
                >
                  manager@rms.com
                </span>{' '}
                / admin123
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-muted pt-2 border-t border-border/60">
            Need to onboard a new restaurant?{' '}
            <Link to="/register" className="text-primary hover:underline font-medium">
              Register Your Restaurant →
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
