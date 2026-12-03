import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { Eye, EyeOff, Loader2, ArrowRight } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassBasket } from '../glass/GlassBasket';
import { GlassField } from '../glass/GlassField';
import { toast } from 'sonner';
import { useAuthConfig, oauthErrorMessage } from './useAuthConfig';

/* Orchard Glass styling (GlassLogin design): 56px fields with the label inside, top-left. */
const FIELD_BOX = 'relative h-14 rounded-[18px] border border-[var(--glass-border)] bg-[var(--glass-tile)] focus-within:border-foreground/25 focus-within:ring-[3px] focus-within:ring-ring/30 transition-all';
const FIELD_LABEL = 'absolute left-4 top-2 text-[11px] font-medium tracking-[0.02em] text-muted-foreground pointer-events-none';
const FIELD_INPUT = 'absolute left-4 bottom-[7px] h-[26px] p-0 border-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground/60 outline-none disabled:opacity-60';
const CTA =
  'w-full h-14 pl-[22px] pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, loginWithGoogle, loading, googleLoading } = useAuth();
  const { googleEnabled } = useAuthConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  // Coming back from a failed Google sign-in: show why, then tidy the URL.
  useEffect(() => {
    const msg = oauthErrorMessage(searchParams.get('error'));
    if (msg) {
      toast.error(msg);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please fill in all fields');
      return;
    }
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err: any) {
      toast.error(err.message || 'Login failed');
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

      <div className="relative z-10 min-h-dvh flex flex-col xl:flex-row items-center xl:justify-center xl:gap-20 px-4 pt-[46px] pb-7 xl:py-10">
        {/* Wordmark — top centre on phones; on wide screens it sits above the card */}
        <div className="flex items-center justify-center gap-1.5 h-[30px] xl:hidden">
          <GlassArt art="trolley" size={30} />
          <span className="wordmark text-[26px] leading-none text-foreground">trolleybee</span>
        </div>

        {/* Hero basket — full width on phones (smaller on short screens), left column on wide screens */}
        <div className="shrink-0 flex justify-center -mx-4 mt-[10px] xl:m-0">
          <GlassBasket scale={1} className="sm:hidden [@media(max-height:760px)]:hidden" />
          <GlassBasket scale={0.72} className="hidden [@media(max-height:760px)]:block sm:!hidden" />
          <GlassBasket scale={0.9} className="hidden sm:block xl:hidden" />
          <GlassBasket scale={1.15} className="hidden xl:block" />
        </div>

        <div className="w-full max-w-md flex flex-col flex-1 xl:flex-none">
          <div className="hidden xl:flex items-center justify-center gap-1.5 mb-6">
            <GlassArt art="trolley" size={34} />
            <span className="wordmark text-[30px] leading-none text-foreground">trolleybee</span>
          </div>

          <h1 className="mt-[10px] xl:mt-0 px-2 text-center text-[30px] leading-[1.12] font-light tracking-[-0.02em] text-foreground glass-rise">
            Your family’s lists, <span className="font-medium">kept together.</span>
          </h1>

          {/* Glass form card */}
          <form
            onSubmit={handleSubmit}
            className="glass mt-[18px] p-4 rounded-[32px] flex flex-col gap-2 glass-rise"
            style={{ animationDelay: '120ms' }}
          >
            <div className={FIELD_BOX}>
              <label htmlFor="login-email" className={FIELD_LABEL}>{t('auth.email')}</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className={`${FIELD_INPUT} right-4`}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={isAnyLoading}
              />
            </div>

            <div className={FIELD_BOX}>
              <label htmlFor="login-password" className={FIELD_LABEL}>{t('auth.password')}</label>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className={`${FIELD_INPUT} right-[176px]`}
                placeholder="Enter password"
                autoComplete="current-password"
                disabled={isAnyLoading}
              />
              <div className="absolute right-1.5 top-1.5 flex items-center">
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="w-11 h-11 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" strokeWidth={1.8} /> : <Eye className="w-5 h-5" strokeWidth={1.8} />}
                </button>
                {/* Forgot password link — inside the field, as in the design */}
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="h-11 px-2.5 flex items-center text-[13px] font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
                  disabled={isAnyLoading}
                >
                  {t('auth.forgot_password')}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isAnyLoading} className={`${CTA} mt-1`}>
              <span>{submitting ? t('auth.logging_in') : t('auth.login')}</span>
              <span className={CTA_ARROW}>
                {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
              </span>
            </button>

            {googleEnabled && (
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isAnyLoading}
                className="h-12 px-4 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-all flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {googleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                ) : (
                  <span aria-hidden="true" className="w-[22px] h-[22px] rounded-full bg-white flex items-center justify-center">
                    <svg className="w-[15px] h-[15px]" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                  </span>
                )}
                {googleLoading ? 'Signing in...' : t('auth.google')}
              </button>
            )}
          </form>

          <p className="mt-auto xl:mt-8 pt-6 text-center text-sm text-muted-foreground">
            {t('auth.no_account')}{' '}
            <button
              onClick={() => navigate('/signup')}
              className="font-semibold text-foreground underline underline-offset-[3px]"
              disabled={isAnyLoading}
            >
              {t('auth.signup')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
