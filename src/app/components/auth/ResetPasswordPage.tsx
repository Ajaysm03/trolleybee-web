import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, ArrowRight, AlertTriangle } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassField } from '../glass/GlassField';
import { toast } from 'sonner';

/**
 * Opened from the "Reset my password" email. Better Auth checks the link and
 * sends the user here with ?token=… (or ?error=INVALID_TOKEN if it expired).
 */
/* Orchard Glass styling shared by the fields and buttons on this page. */
const FIELD =
  'w-full h-12 pl-11 pr-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 outline-none transition-all disabled:opacity-60';
const CTA =
  'w-full h-14 pl-6 pr-2 rounded-full bg-primary text-primary-foreground font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-8 h-8 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';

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
      {/* Animated colour field behind the page */}
      <GlassField />
      <div className="relative z-10 min-h-dvh flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md glass-rise">
        {/* Card — brand header sits inside (same as Login), shown in every state below */}
        <div className="glass rounded-[28px] p-6 sm:p-8">
          <div className="text-center mb-6 pb-6 border-b border-[var(--glass-border)]">
            <div className="flex items-center justify-center gap-2">
              <GlassArt art="trolley" size={36} />
              <h1 className="wordmark text-[32px] leading-none text-foreground">trolleybee</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-2">{t('app.tagline')}</p>
          </div>

          {done ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center mx-auto mb-4 shadow-[0_10px_24px_rgba(28,28,30,0.12)]">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="font-display text-2xl leading-tight text-foreground mb-2">Password changed</h2>
              <p className="text-sm text-muted-foreground mb-6">
                You can now log in with your new password. For safety, you were signed out on your other devices.
              </p>
              <button
                onClick={() => navigate('/login', { replace: true })}
                className={CTA}
              >
                <span>{t('auth.back_to_login')}</span>
                <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>
              </button>
            </div>
          ) : invalid ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full glass-tile bg-[var(--glass-tile)] flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-warning" />
              </div>
              <h2 className="font-display text-2xl leading-tight text-foreground mb-2">This link doesn't work</h2>
              <p className="text-sm text-muted-foreground mb-6">
                Password reset links expire after 1 hour and can only be used once. Please request a new one.
              </p>
              <button
                onClick={() => navigate('/forgot-password', { replace: true })}
                className={CTA}
              >
                <span>Request a new link</span>
                <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-[28px] leading-tight text-foreground mb-2">Choose a new password</h2>
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">New password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <input
                    id="new-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className={`${FIELD} pr-12`}
                    placeholder="Min 8 characters"
                    autoComplete="new-password"
                    autoFocus
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    aria-pressed={show}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">Confirm new password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <input
                    id="confirm-password"
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    className={FIELD}
                    autoComplete="new-password"
                    disabled={submitting}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || !password || !confirm}
                className={CTA}
              >
                <span>{submitting ? 'Saving…' : 'Save new password'}</span>
                {submitting ? <span className={CTA_ARROW}><Loader2 className="w-4 h-4 animate-spin" /></span> : <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>}
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
