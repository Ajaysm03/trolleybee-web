import React, { useState } from 'react';
import { getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { t } from '../../lib/i18n';
import { Users, Plus, LogIn, Copy, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { GlassArt } from '../glass/GlassArt';
import { GlassField } from '../glass/GlassField';
import { toast } from 'sonner';

/* Orchard Glass styling shared by the fields and buttons on this page. */
const FIELD =
  'w-full h-12 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 outline-none transition-all';
const CTA =
  'w-full h-14 pl-6 pr-2 rounded-full bg-primary text-primary-foreground font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-8 h-8 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';
const BACK =
  'inline-flex items-center gap-1.5 h-9 pl-2.5 pr-4 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-sm text-muted-foreground hover:text-foreground transition-colors mb-2';

export function FamilySetup() {
  const { user } = useAuth();
  const { createFamily, joinFamily } = useData();
  // Arrived from an invite link? Open the "join" form with the code filled in.
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(() => (getPendingInvite() ? 'join' : 'choose'));
  const [familyName, setFamilyName] = useState('');
  const [inviteCode, setInviteCode] = useState(() => getPendingInvite() ?? '');
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyName.trim()) return;
    setLoading(true);
    try {
      await createFamily(familyName.trim());
      clearPendingInvite();
      toast.success('Family group created!');
    } catch (err) {
      // Error handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setLoading(true);
    try {
      await joinFamily(inviteCode.trim().toUpperCase());
      clearPendingInvite();
      toast.success('Joined family group!');
    } catch (err) {
      // Error handled in context
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative overflow-hidden min-h-dvh">
      {/* Animated colour field behind the page */}
      <GlassField />
      <div className="relative z-10 min-h-dvh flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md glass-rise">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-5">
            <GlassArt art="trolley" size={36} label="TrolleyBee" />
            <span className="wordmark text-[30px] leading-none text-foreground">trolleybee</span>
          </div>
          <h1 className="font-display text-[34px] leading-tight text-foreground">
            Welcome, {user?.name}!
          </h1>
          <p className="text-muted-foreground mt-1">{t('family.setup')}</p>
        </div>

        <div className="glass rounded-[28px] p-6 sm:p-8">
          {mode === 'choose' && (
            <div className="space-y-4">
              <p className="text-center text-muted-foreground mb-6">
                Create a new family group or join an existing one to start sharing grocery lists.
              </p>

              <button
                onClick={() => setMode('create')}
                className="w-full p-4 rounded-[22px] border border-[var(--glass-border)] bg-[var(--glass-strong)] hover:bg-[var(--glass-tile)] active:scale-[0.99] transition-all flex items-center gap-4 shadow-[0_8px_20px_rgba(120,70,80,0.08)] dark:shadow-none"
              >
                <div className="w-12 h-12 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center shrink-0">
                  <Plus className="w-6 h-6" />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-foreground">{t('family.create')}</div>
                  <div className="text-sm text-muted-foreground">Start a new family and invite members</div>
                </div>
              </button>

              <button
                onClick={() => setMode('join')}
                className="w-full p-4 rounded-[22px] border border-[var(--glass-border)] bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] active:scale-[0.99] transition-all flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <LogIn className="w-6 h-6" />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-foreground">{t('family.join')}</div>
                  <div className="text-sm text-muted-foreground">Enter an invite code to join</div>
                </div>
              </button>
            </div>
          )}

          {mode === 'create' && (
            <form onSubmit={handleCreate} className="space-y-4">
              <button
                type="button"
                onClick={() => setMode('choose')}
                className={BACK}
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                {t('common.back')}
              </button>
              <h3 className="font-display text-2xl leading-tight text-foreground">{t('family.create')}</h3>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">{t('family.name')}</label>
                <div className="relative">
                  <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground" />
                  <input
                    type="text"
                    value={familyName}
                    onChange={e => setFamilyName(e.target.value)}
                    className={`${FIELD} pl-11 pr-4`}
                    placeholder="The Smiths"
                    autoFocus
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || !familyName.trim()}
                className={CTA}
              >
                <span>{loading ? t('common.loading') : t('family.create')}</span>
                <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>
              </button>
            </form>
          )}

          {mode === 'join' && (
            <form onSubmit={handleJoin} className="space-y-4">
              <button
                type="button"
                onClick={() => setMode('choose')}
                className={BACK}
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                {t('common.back')}
              </button>
              <h3 className="font-display text-2xl leading-tight text-foreground">{t('family.join')}</h3>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5 ml-1">{t('family.invite_code')}</label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={e => setInviteCode(e.target.value.toUpperCase())}
                  className={`${FIELD} h-14 px-4 text-center tracking-[0.5em] text-lg font-mono`}
                  placeholder="ABC123"
                  maxLength={6}
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={loading || inviteCode.length < 6}
                className={CTA}
              >
                <span>{loading ? t('common.loading') : t('family.join')}</span>
                <span className={CTA_ARROW}><ArrowRight className="w-4 h-4" /></span>
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}