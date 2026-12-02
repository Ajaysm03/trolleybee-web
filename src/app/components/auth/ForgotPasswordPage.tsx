import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Mail, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { toast } from 'sonner';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error(t('auth.enter_email'));
      return;
    }
    setSubmitting(true);
    try {
      // The email links to /reset-password, where the user picks a new password.
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(error.status === 429 ? 'Too many requests. Please wait a minute.' : error.message);
      setSent(true);
      toast.success(t('auth.reset_email_sent'));
    } catch (err: any) {
      console.error('Password reset error:', err);
      toast.error(err.message || t('auth.reset_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#EDF0E7] via-[#E5EBD8] to-[#DCE4CB] dark:from-[#171D1D] dark:via-[#171D1D] dark:to-[#1A2222] p-4">
      <div className="w-full max-w-md">
        {/* Card — brand header sits inside, same as the Login page */}
        <div className="bg-card rounded-2xl shadow-xl dark:shadow-black/30 p-6 sm:p-8 border border-border">
          <div className="text-center mb-6 pb-6 border-b border-border">
            <img src={trolleyBeeLogo} alt="" className="w-16 h-16 object-contain mx-auto mb-3" />
            <h1 className="text-2xl font-bold text-foreground">TrolleyBee</h1>
            <p className="text-sm text-muted-foreground mt-1">{t('app.tagline')}</p>
          </div>

          {/* Back link — sits right above the title it belongs to */}
          <button
            onClick={() => navigate('/login')}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('auth.back_to_login')}
          </button>

          <h2 className="text-xl font-semibold text-foreground mb-2">
            {t('auth.forgot_password')}
          </h2>
          <p className="text-sm text-muted-foreground mb-6">
            {t('auth.forgot_password_desc')}
          </p>

          {sent ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                {t('auth.check_inbox')}
              </h3>
              <p className="text-sm text-muted-foreground mb-6">
                {t('auth.reset_email_sent_desc')}
              </p>
              <button
                onClick={() => navigate('/login')}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md"
              >
                {t('auth.back_to_login')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-foreground/80 mb-1">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoFocus
                    disabled={submitting}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !email}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('auth.sending_reset')}
                  </span>
                ) : (
                  t('auth.send_reset_link')
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
