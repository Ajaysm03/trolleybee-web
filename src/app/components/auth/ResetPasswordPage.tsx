import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Lock, LockKeyhole, Eye, EyeOff, Loader2, Check, ArrowRight, ChevronLeft, Clock } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';
import { toast } from 'sonner';

/**
 * Opened from the "Reset my password" email. Better Auth checks the link and
 * sends the user here with ?token=… (or ?error=INVALID_TOKEN if it expired).
 */
/* Orchard Glass styling (GlassReset design). */
const FIELD =
  'w-full h-14 pt-[22px] pb-1.5 pl-12 pr-4 rounded-[18px] border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 transition-all disabled:opacity-60';
const FIELD_LABEL = 'absolute left-12 top-2 text-[11px] font-medium text-muted-foreground pointer-events-none';
const FIELD_ICON = 'absolute left-4 top-[18px] w-5 h-5 text-muted-foreground pointer-events-none';
const CTA =
  'w-full h-14 pl-6 pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';
const CARD = 'glass mt-4 rounded-[32px] px-5 pt-[26px] pb-[22px] flex flex-col gap-3.5 glass-rise';
const TITLE = 'text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground';
const BODY = 'text-[15px] leading-[1.45] text-muted-foreground';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token');
  const linkError = params.get('error');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    if (password !== confirm) {
      toast.error('The two passwords do not match');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
      if (error) {
        throw new Error(error.code === 'INVALID_TOKEN'
          ? 'This reset link has expired or was already used. Please request a new one.'
          : error.message || 'Could not reset password');
      }
      setDone(true);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const invalid = !token || !!linkError;

  return (
    <div className="relative overflow-hidden min-h-dvh">
      <GlassBlobs />

      <main className="relative z-10 w-full max-w-md mx-auto px-4 pt-12 pb-8 flex flex-col gap-4">
        {/* Top bar: round back button + small wordmark */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/forgot-password')}
            aria-label={t('common.back')}
            className="w-11 h-11 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center justify-center text-foreground hover:bg-[var(--glass-strong)] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1.5">
            <GlassArt art="trolley" size={26} />
            <span className="wordmark text-xl leading-none text-foreground">trolleybee</span>
          </div>
        </div>

        {done ? (
          <section role="status" className={CARD}>
            <div aria-hidden="true" className="w-16 h-16 rounded-[22px] bg-highlight text-highlight-foreground flex items-center justify-center">
              <Check className="w-[30px] h-[30px]" strokeWidth={2} />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className={TITLE}>Password changed</h1>
              <p className={BODY}>
                You can now log in with your new password. For safety, you were signed out on your other devices.
              </p>
            </div>
            <button onClick={() => navigate('/login', { replace: true })} className={`${CTA} mt-1`}>
              <span>{t('auth.back_to_login')}</span>
              <span className={CTA_ARROW}><ArrowRight className="w-5 h-5" /></span>
            </button>
          </section>
        ) : invalid ? (
          /* Expired / used link */
          <section className="mt-4 rounded-[28px] p-5 border border-dashed border-foreground/25 bg-[var(--glass)] backdrop-blur-[28px] flex flex-col gap-2.5 glass-rise">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="glass-tile shrink-0 w-11 h-11 rounded-2xl bg-[var(--glass-strong)] flex items-center justify-center text-foreground">
                <Clock className="w-[22px] h-[22px]" strokeWidth={1.8} />
              </span>
              <div className="flex flex-col gap-0.5">
                <h1 className="text-[17px] font-semibold text-foreground">This link doesn't work</h1>
                <p className="text-sm text-muted-foreground">
                  Password reset links expire after 1 hour and can only be used once. Please request a new one.
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate('/forgot-password', { replace: true })}
              className="h-12 rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] text-[15px] font-medium text-foreground hover:bg-[var(--glass-tile)] transition-colors"
            >
              Request a new link
            </button>
          </section>
        ) : (
          <section className={CARD}>
            <div className="flex flex-col gap-2">
              <h1 className={TITLE}>Choose a new password</h1>
              <p className={BODY}>You’ll be signed out on your other devices.</p>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <div className="relative h-14">
                  <input
                    id="new-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className={`${FIELD} pr-[60px]`}
                    placeholder="Min 8 characters"
                    autoComplete="new-password"
                    aria-describedby="new-password-hint"
                    autoFocus
                    disabled={submitting}
                  />
                  <label htmlFor="new-password" className={FIELD_LABEL}>New password</label>
                  <Lock className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    aria-pressed={show}
                    className="absolute right-1.5 top-1.5 w-11 h-11 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {show ? <EyeOff className="w-5 h-5" strokeWidth={1.8} /> : <Eye className="w-5 h-5" strokeWidth={1.8} />}
                  </button>
                </div>
                <p id="new-password-hint" className="ml-4 text-xs text-muted-foreground">At least 8 characters</p>
              </div>
              <div className="relative h-14">
                <input
                  id="confirm-password"
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  className={FIELD}
                  autoComplete="new-password"
                  disabled={submitting}
                />
                <label htmlFor="confirm-password" className={FIELD_LABEL}>Confirm new password</label>
                <LockKeyhole className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <button type="submit" disabled={submitting || !password || !confirm} className={`${CTA} mt-1`}>
                <span>{submitting ? 'Saving…' : 'Save new password'}</span>
                <span className={CTA_ARROW}>
                  {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                </span>
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
