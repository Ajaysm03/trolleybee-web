import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { authClient } from '../../lib/api';
import { t } from '../../lib/i18n';
import { Mail, ChevronLeft, Loader2, ArrowRight } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';
import { toast } from 'sonner';

/* Orchard Glass styling (GlassForgot design). */
const FIELD =
  'w-full h-14 pt-[22px] pb-1.5 pl-12 pr-4 rounded-[18px] border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 transition-all disabled:opacity-60';
const FIELD_LABEL = 'absolute left-12 top-2 text-[11px] font-medium text-muted-foreground pointer-events-none';
const FIELD_ICON = 'absolute left-4 top-[18px] w-5 h-5 text-muted-foreground pointer-events-none';
const CTA =
  'w-full h-14 pl-6 pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';
const CARD = 'glass mt-10 rounded-[32px] px-5 pt-7 pb-6 flex flex-col gap-4 glass-rise';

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
      <GlassBlobs />

      <main className="relative z-10 w-full max-w-md mx-auto px-4 pt-12 pb-8 flex flex-col gap-5">
        {/* Top bar: back pill + small wordmark */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => navigate('/login')}
            className="h-11 pl-2.5 pr-4 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center gap-1 text-sm font-medium text-foreground hover:bg-[var(--glass-strong)] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            {t('auth.back_to_login')}
          </button>
          <div className="flex items-center gap-1.5">
            <GlassArt art="trolley" size={26} />
            <span className="wordmark text-xl leading-none text-foreground">trolleybee</span>
          </div>
        </div>

        {sent ? (
          <section role="status" className={CARD}>
            <div aria-hidden="true" className="w-16 h-16 rounded-[22px] bg-highlight text-highlight-foreground flex items-center justify-center">
              <Mail className="w-[30px] h-[30px]" strokeWidth={1.8} />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className="text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground">{t('auth.check_inbox')}</h1>
              <p className="text-[15px] leading-[1.45] text-muted-foreground">{t('auth.reset_email_sent_desc')}</p>
              <p className="text-[15px] font-semibold text-foreground break-all">{email}</p>
            </div>
            <button onClick={() => navigate('/login')} className={CTA}>
              <span>{t('auth.back_to_login')}</span>
              <span className={CTA_ARROW}><ArrowRight className="w-5 h-5" /></span>
            </button>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="h-12 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-colors"
            >
              Use a different email
            </button>
          </section>
        ) : (
          <section className={CARD}>
            <div
              aria-hidden="true"
              className="glass-tile w-16 h-16 rounded-[22px] flex items-center justify-center"
              style={{ background: 'radial-gradient(circle at 50% 70%, #F6E7B0, rgba(255,255,255,0) 70%), var(--glass-tile)' }}
            >
              <GlassArt art="notepad" size={44} />
            </div>
            <div className="flex flex-col gap-2">
              <h1 className="text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground">{t('auth.forgot_password')}</h1>
              <p className="text-[15px] leading-[1.45] text-muted-foreground">{t('auth.forgot_password_desc')}</p>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="relative h-14">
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
                <label htmlFor="reset-email" className={FIELD_LABEL}>{t('auth.email')}</label>
                <Mail className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <button type="submit" disabled={submitting || !email} className={CTA}>
                <span>{submitting ? t('auth.sending_reset') : t('auth.send_reset_link')}</span>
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
