import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { toast } from 'sonner';

/**
 * Opened from the "Reset my password" email. Better Auth checks the link and
 * sends the user here with ?token=… (or ?error=INVALID_TOKEN if it expired).
 */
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
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#EDF0E7] via-[#E5EBD8] to-[#DCE4CB] dark:from-[#171D1D] dark:via-[#171D1D] dark:to-[#1A2222] p-4">
      <div className="w-full max-w-md">
        {/* Card — brand header sits inside (same as Login), shown in every state below */}
        <div className="bg-card rounded-2xl shadow-xl dark:shadow-black/30 p-6 sm:p-8 border border-border">
          <div className="text-center mb-6 pb-6 border-b border-border">
            <img src={trolleyBeeLogo} alt="" className="w-16 h-16 object-contain mx-auto mb-3" />
            <h1 className="text-2xl font-bold text-foreground">TrolleyBee</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('app.tagline')}</p>
          </div>

          {done ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <h2 className="text-lg font-semibold text-foreground mb-2">Password changed</h2>
              <p className="text-sm text-muted-foreground mb-6">
                You can now log in with your new password. For safety, you were signed out on your other devices.
              </p>
              <button
                onClick={() => navigate('/login', { replace: true })}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md"
              >
                {t('auth.back_to_login')}
              </button>
            </div>
          ) : invalid ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400" />
              </div>
              <h2 className="text-lg font-semibold text-foreground mb-2">This link doesn't work</h2>
              <p className="text-sm text-muted-foreground mb-6">
                Password reset links expire after 1 hour and can only be used once. Please request a new one.
              </p>
              <button
                onClick={() => navigate('/forgot-password', { replace: true })}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md"
              >
                Request a new link
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-xl font-semibold text-foreground mb-2">Choose a new password</h2>
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-foreground/80 mb-1">New password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    id="new-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full pl-10 pr-12 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-foreground/80 mb-1">Confirm new password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    id="confirm-password"
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    onChange={e => setConfirm(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    autoComplete="new-password"
                    disabled={submitting}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || !password || !confirm}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving…
                  </span>
                ) : 'Save new password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
