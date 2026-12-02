import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { Mail, Lock, User, Eye, EyeOff, Loader2 } from 'lucide-react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { toast } from 'sonner';
import { useAuthConfig, oauthErrorMessage } from './useAuthConfig';

export function SignUpPage() {
  const navigate = useNavigate();
  const { signup, loginWithGoogle, loading, googleLoading } = useAuth();
  const { googleEnabled } = useAuthConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !name) {
      toast.error('Please fill in all fields');
      return;
    }
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    setSubmitting(true);
    try {
      await signup(email, password, name);
      toast.success('Account created!');
    } catch (err: any) {
      toast.error(err.message || 'Signup failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (googleLoading) return; // Prevent double tap
    try {
      await loginWithGoogle();
    } catch (err: any) {
      toast.error(err.message || 'Google sign-in failed');
    }
  };

  const isAnyLoading = submitting || loading || googleLoading;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EDF0E7] via-[#E5EBD8] to-[#DCE4CB] dark:from-[#171D1D] dark:via-[#171D1D] dark:to-[#1A2222] p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        {/* Card — brand header sits inside, above the form title */}
        <div className="bg-card rounded-2xl shadow-xl dark:shadow-black/30 p-6 sm:p-8 border border-border">
          <div className="text-center mb-6 pb-6 border-b border-border">
            <img src={trolleyBeeLogo} alt="" className="w-16 h-16 object-contain mx-auto mb-3" />
            <h1 className="text-2xl font-bold text-foreground">TrolleyBee</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('app.tagline')}</p>
          </div>
          <h2 className="text-xl font-semibold text-center text-foreground mb-6">{t('auth.signup')}</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="signup-name" className="block text-sm font-medium text-foreground/80 mb-1">{t('auth.name')}</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                  placeholder="John Doe"
                  autoComplete="name"
                  disabled={isAnyLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-foreground/80 mb-1">{t('auth.email')}</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={isAnyLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm font-medium text-foreground/80 mb-1">{t('auth.password')}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full pl-10 pr-12 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                  disabled={isAnyLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isAnyLoading}
              className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? t('auth.signing_up') : t('auth.signup')}
            </button>
          </form>

          {googleEnabled && (
            <>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-card text-muted-foreground">or</span>
            </div>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={isAnyLoading}
            className="w-full py-3 px-4 bg-white dark:bg-[#202124] border border-border text-foreground font-medium rounded-xl hover:bg-gray-50 dark:hover:bg-[#303134] transition-all flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {googleLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            {googleLoading ? 'Signing in...' : t('auth.google')}
          </button>
            </>
          )}

          <p className="text-center mt-6 text-sm text-muted-foreground">
            {t('auth.has_account')}{' '}
            <button onClick={() => navigate('/login')} className="text-primary font-semibold hover:text-primary-hover" disabled={isAnyLoading}>
              {t('auth.login')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}