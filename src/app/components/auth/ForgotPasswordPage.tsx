import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Mail, ArrowLeft, Loader2, CheckCircle2, ArrowRight } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassField } from '../glass/GlassField';
import { toast } from 'sonner';

/* Orchard Glass styling shared by the fields and buttons on this page. */
const FIELD =
  'w-full h-12 pl-11 pr-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 outline-none transition-all disabled:opacity-60';
const CTA =
  'w-full h-14 pl-6 pr-2 rounded-full bg-primary text-primary-foreground font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-8 h-8 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';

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
    <div className="relative overflow-hidden min-h-dvh">
      {/* Animated colour field behind the page */}
      <GlassField />
      <div className="relative z-10 min-h-dvh flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md glass-rise">
        {/* Card — brand header sits inside, same as the Login page */}
        <div className="glass rounded-[28px] p-6 sm:p-8">
          <div className="text-center mb-6 pb-6 border-b border-[var(--glass-border)]">
            <div className="flex items-center justify-center gap-2">
              <GlassArt art="trolley" size={36} />
              <h1 className="wordmark text-[32px] leading-none text-foreground">trolleybee</h1>
            </div>
            <p className="text-sm text-muted-foreground mt-2">{t('app.tagline')}</p>
          </div>

          {/* Back link — sits right above the title it belongs to */}
          <button
            onClick={() => navigate('/login')}
            className="inline-flex items-center gap-1.5 h-9 pl-2.5 pr-4 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-sm text-muted-foreground hover:text-foreground transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('auth.back_to_login')}
          </button>

          <h2 className="font-display text-[28px] leading-tight text-foreground mb-2">
            {t('auth.forgot_password')}
          </h2>
          <p className="text-sm text-muted-foreground mb-6">
            {t('auth.forgot_password_desc')}
          </p>

          {sent ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center mx-auto mb-4 shadow-[0_10px_24px_rgba(28,28,30,0.12)]">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="font-display text-2xl leading-tight text-foreground mb-2">
                {t('auth.check_inbox')}
              </h3>
              <p className="text-sm text-muted-foreground mb-6">
                {t('auth.reset_email_sent_desc')}
              </p>
              <button
                onClick={() => navigate('/login')}
                className={CTA}
              >
                <span>{t('auth.back_to_login')}</span>
                <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className={FIELD}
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
                className={CTA}
              >
                <span>{submitting ? t('auth.sending_reset') : t('auth.send_reset_link')}</span>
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
