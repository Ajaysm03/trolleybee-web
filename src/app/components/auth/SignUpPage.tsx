import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { Mail, Lock, User, Eye, EyeOff, Loader2, ArrowRight } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';
import { toast } from 'sonner';
import { useAuthConfig } from './useAuthConfig';

/* Orchard Glass styling (GlassSignUp design): 56px fields, icon on the left, label inside top-left. */
const FIELD =
  'w-full h-14 pt-[22px] pb-1.5 pl-12 pr-4 rounded-[18px] border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 transition-all disabled:opacity-60';
const FIELD_LABEL = 'absolute left-12 top-2 text-[11px] font-medium text-muted-foreground pointer-events-none';
const FIELD_ICON = 'absolute left-4 top-[18px] w-5 h-5 text-muted-foreground pointer-events-none';
const CTA =
  'w-full h-14 pl-6 pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';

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
      <GlassBlobs />

      <main className="relative z-10 min-h-dvh w-full max-w-md mx-auto px-4 pt-[52px] pb-8 sm:justify-center flex flex-col gap-[18px]">
        {/* Brand header */}
        <header className="flex flex-col items-center gap-0.5 glass-rise">
          <div className="flex items-center gap-2">
            <GlassArt art="trolley" size={34} />
            <span className="wordmark text-[30px] leading-none text-foreground">trolleybee</span>
          </div>
          <p className="text-[13px] text-muted-foreground">{t('app.tagline')}</p>
        </header>

        {/* Glass form card */}
        <section className="glass rounded-[32px] px-5 py-6 glass-rise" style={{ animationDelay: '120ms' }}>
          <h1 className="mb-[18px] text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground">{t('auth.signup')}</h1>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="relative h-14">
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
              <label htmlFor="signup-name" className={FIELD_LABEL}>{t('auth.name')}</label>
              <User className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
            </div>

            <div className="relative h-14">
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
              <label htmlFor="signup-email" className={FIELD_LABEL}>{t('auth.email')}</label>
              <Mail className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="relative h-14">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={`${FIELD} pr-[60px]`}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                  aria-describedby="signup-password-hint"
                  disabled={isAnyLoading}
                />
                <label htmlFor="signup-password" className={FIELD_LABEL}>{t('auth.password')}</label>
                <Lock className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1.5 w-11 h-11 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" strokeWidth={1.8} /> : <Eye className="w-5 h-5" strokeWidth={1.8} />}
                </button>
              </div>
              <p id="signup-password-hint" className="ml-4 text-xs text-muted-foreground">At least 8 characters</p>
            </div>

            <button type="submit" disabled={isAnyLoading} className={`${CTA} mt-1`}>
              <span>{submitting ? t('auth.signing_up') : t('auth.signup')}</span>
              <span className={CTA_ARROW}>
                {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
              </span>
            </button>

            {googleEnabled && (
              <>
                <div aria-hidden="true" className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex-1 h-px bg-foreground/15" />
                  {t('common.or')}
                  <span className="flex-1 h-px bg-foreground/15" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isAnyLoading}
                  className="h-12 px-4 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-all flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {googleLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  ) : (
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" aria-hidden="true">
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
          </form>
        </section>

        <p className="text-center text-sm text-muted-foreground">
          {t('auth.has_account')}{' '}
          <button
            onClick={() => navigate('/login')}
            className="inline-flex items-center min-h-11 px-1 font-semibold text-foreground underline underline-offset-[3px]"
            disabled={isAnyLoading}
          >
            {t('auth.login')}
          </button>
        </p>
      </main>
    </div>
  );
}
