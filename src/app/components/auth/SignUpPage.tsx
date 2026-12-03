import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { Mail, Lock, User, Eye, EyeOff, Loader2, ArrowRight } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassBasket } from '../glass/GlassBasket';
import { GlassField } from '../glass/GlassField';
import { toast } from 'sonner';
import { useAuthConfig, oauthErrorMessage } from './useAuthConfig';

/* Orchard Glass styling shared by the fields and buttons on this page. */
const FIELD =
  'w-full h-12 pl-11 pr-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 outline-none transition-all disabled:opacity-60';
const CTA =
  'w-full h-14 pl-6 pr-2 rounded-full bg-primary text-primary-foreground font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-8 h-8 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';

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
    <div className="relative overflow-hidden min-h-dvh">
      {/* Animated colour field behind the page */}
      <GlassField />

      <div className="relative z-10 min-h-dvh flex flex-col xl:flex-row items-center justify-center gap-2 sm:gap-4 xl:gap-20 px-4 py-8">
        {/* Hero basket — above the card on phones/tablets, left of it on wide screens */}
        <div className="shrink-0 flex justify-center">
          <GlassBasket scale={0.7} className="sm:hidden" />
          <GlassBasket scale={0.85} className="hidden sm:block xl:hidden" />
          <GlassBasket scale={1.15} className="hidden xl:block" />
        </div>

      <div className="w-full max-w-md glass-rise">
        {/* Card — brand header sits inside, above the form title */}
        <div className="glass rounded-[28px] p-6 sm:p-8">
          <div className="text-center mb-6 pb-6 border-b border-[var(--glass-border)]">
            <div className="flex items-center justify-center gap-2">
              <GlassArt art="trolley" size={36} />
              <h1 className="wordmark text-[32px] leading-none text-foreground">trolleybee</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-2">{t('app.tagline')}</p>
          </div>
          <h2 className="font-display text-[28px] leading-tight text-center text-foreground mb-6">{t('auth.signup')}</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="signup-name" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">{t('auth.name')}</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                <input
                  id="signup-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className={FIELD}
                  placeholder="John Doe"
                  autoComplete="name"
                  disabled={isAnyLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">{t('auth.email')}</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                <input
                  id="signup-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={FIELD}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={isAnyLoading}
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">{t('auth.password')}</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={`${FIELD} pr-12`}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                  disabled={isAnyLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isAnyLoading}
              className={CTA}
            >
              <span>{submitting ? t('auth.signing_up') : t('auth.signup')}</span>
              <span className={CTA_ARROW}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              </span>
            </button>
          </form>

          {googleEnabled && (
            <>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--glass-border)]" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-3 py-0.5 rounded-full bg-[var(--glass-strong)] text-muted-foreground">or</span>
            </div>
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={isAnyLoading}
            className="w-full h-12 px-4 bg-[var(--glass-strong)] border border-[var(--glass-border)] text-foreground font-medium rounded-full hover:bg-[var(--glass-tile)] transition-all flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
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
            <button onClick={() => navigate('/login')} className="text-foreground font-semibold underline underline-offset-4 decoration-[#DCF24A] decoration-2 hover:decoration-foreground" disabled={isAnyLoading}>
              {t('auth.login')}
            </button>
          </p>
        </div>
      </div>
      </div>
    </div>
  );
}