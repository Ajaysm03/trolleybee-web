import React, { useState } from 'react';
import { getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { t } from '../../lib/i18n';
import { Home, ArrowRight, ChevronLeft, LogOut, Loader2 } from 'lucide-react';
import { GlassArt, type GlassArtKey } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';
import { toast } from 'sonner';

/* Orchard Glass styling (GlassFamilySetup / Create / Join designs). */
const FIELD =
  'w-full h-14 pt-[22px] pb-1.5 pl-12 pr-4 rounded-[18px] border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-foreground/25 focus:ring-[3px] focus:ring-ring/30 transition-all disabled:opacity-60';
const FIELD_LABEL = 'absolute left-12 top-2 text-[11px] font-medium text-muted-foreground pointer-events-none';
const FIELD_ICON = 'absolute left-4 top-[18px] w-5 h-5 text-muted-foreground pointer-events-none';
const CTA =
  'w-full h-14 pl-6 pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed';
const CTA_ARROW =
  'w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0';
const ROUND_BACK =
  'w-11 h-11 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center justify-center text-foreground hover:bg-[var(--glass-strong)] transition-colors';
const CARD = 'glass rounded-[32px] px-5 pt-[26px] pb-[22px] flex flex-col gap-4 glass-rise';
const TITLE = 'text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground';
const BODY = 'text-[15px] leading-[1.45] text-muted-foreground';

/** Glass tile holding a bobbing illustration, with a coloured glow under it. */
function ArtTile({ art, glow, size, radius, artSize, bob = 4.4 }: {
  art: GlassArtKey; glow: string; size: number; radius: number; artSize: number; bob?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="glass-tile shrink-0 flex items-center justify-center shadow-[0_10px_22px_rgba(120,70,80,0.12)] dark:shadow-none"
      style={{
        width: size, height: size, borderRadius: radius,
        background: `radial-gradient(circle at 50% 70%, ${glow}, rgba(255,255,255,0) 70%), var(--glass-tile)`,
      }}
    >
      <span style={{ width: artSize, height: artSize, animation: `os-bob ${bob}s ease-in-out infinite` }}>
        <GlassArt art={art} size={artSize} />
      </span>
    </span>
  );
}

export function FamilySetup() {
  const { logout } = useAuth();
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

  const codeChars = inviteCode.slice(0, 6).split('');

  return (
    <div className="relative overflow-hidden min-h-dvh">
      <GlassBlobs />

      <main className="relative z-10 min-h-dvh w-full max-w-md mx-auto px-4 pt-12 pb-10 flex flex-col gap-5">
        {mode === 'choose' && (
          <>
            <div className="pt-2 flex items-center gap-1.5">
              <GlassArt art="trolley" size={26} label="TrolleyBee" />
              <span className="wordmark text-xl leading-none text-foreground">trolleybee</span>
            </div>

            <header className="flex flex-col gap-2.5 glass-rise">
              <h1 className="page-title">{t('family.setup')}</h1>
              <p className="text-[15px] leading-[1.45] text-muted-foreground">
                Lists, budgets and receipts are shared with the people in your family group.
              </p>
            </header>

            <button
              type="button"
              onClick={() => setMode('create')}
              className="glass w-full p-5 rounded-[30px] flex items-center gap-4 text-left hover:bg-[var(--glass-strong)] active:scale-[0.99] transition-all glass-rise"
              style={{ animationDelay: '100ms' }}
            >
              <ArtTile art="home" glow="#F7BE8A" size={76} radius={26} artSize={54} bob={4.2} />
              <span className="flex-1 flex flex-col gap-1">
                <span className="text-lg font-semibold text-foreground">{t('family.create')}</span>
                <span className="text-sm leading-[1.4] text-muted-foreground">Start fresh. You’ll be the admin.</span>
              </span>
              <span aria-hidden="true" className="shrink-0 w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                <ArrowRight className="w-5 h-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode('join')}
              className="glass w-full p-5 rounded-[30px] flex items-center gap-4 text-left hover:bg-[var(--glass-strong)] active:scale-[0.99] transition-all glass-rise"
              style={{ animationDelay: '200ms' }}
            >
              <ArtTile art="party" glow="#F7B4CB" size={76} radius={26} artSize={54} bob={4.8} />
              <span className="flex-1 flex flex-col gap-1">
                <span className="text-lg font-semibold text-foreground">{t('family.join')}</span>
                <span className="text-sm leading-[1.4] text-muted-foreground">Use the 6-character code from a family member.</span>
              </span>
              <span aria-hidden="true" className="glass-tile shrink-0 w-11 h-11 rounded-full bg-[var(--glass-strong)] text-foreground flex items-center justify-center">
                <ArrowRight className="w-5 h-5" />
              </span>
            </button>

            <div className="mt-auto pt-6 flex justify-center">
              <button
                type="button"
                onClick={() => { logout().catch(() => {}); }}
                className="h-12 px-[22px] rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center gap-2 text-[15px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-colors"
              >
                <LogOut className="w-[18px] h-[18px]" strokeWidth={1.8} aria-hidden="true" />
                {t('auth.logout')}
              </button>
            </div>
          </>
        )}

        {mode === 'create' && (
          <>
            <button type="button" onClick={() => setMode('choose')} aria-label={t('common.back')} className={ROUND_BACK}>
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="self-center mt-3 glass-rise">
              <ArtTile art="home" glow="#F7BE8A" size={132} radius={42} artSize={96} />
            </div>

            <section className={CARD} style={{ animationDelay: '120ms' }}>
              <div className="flex flex-col gap-2">
                <h1 className={TITLE}>{t('family.create')}</h1>
                <p className={BODY}>Give your household a name. You can invite people next.</p>
              </div>
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div className="relative h-14">
                  <input
                    id="family-name"
                    type="text"
                    value={familyName}
                    onChange={e => setFamilyName(e.target.value)}
                    className={FIELD}
                    placeholder="The Smiths"
                    autoComplete="off"
                    autoFocus
                  />
                  <label htmlFor="family-name" className={FIELD_LABEL}>{t('family.name')}</label>
                  <Home className={FIELD_ICON} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <button type="submit" disabled={loading || !familyName.trim()} className={CTA}>
                  <span>{loading ? t('common.loading') : t('family.create')}</span>
                  <span className={CTA_ARROW}>
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                  </span>
                </button>
              </form>
            </section>

            <p className="text-center text-sm text-muted-foreground">
              Have a code instead?{' '}
              <button
                type="button"
                onClick={() => setMode('join')}
                className="inline-flex items-center min-h-11 px-1 font-semibold text-foreground underline underline-offset-[3px]"
              >
                {t('family.join')}
              </button>
            </p>
          </>
        )}

        {mode === 'join' && (
          <>
            <button type="button" onClick={() => setMode('choose')} aria-label={t('common.back')} className={ROUND_BACK}>
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="self-center mt-3 glass-rise">
              <ArtTile art="party" glow="#F7B4CB" size={132} radius={42} artSize={96} bob={4.6} />
            </div>

            <section className={CARD} style={{ animationDelay: '120ms' }}>
              <div className="flex flex-col gap-2">
                <h1 className={TITLE}>{t('family.join')}</h1>
                <p className={BODY}>Ask a family member for their invite code. It’s in their Settings.</p>
              </div>
              <form onSubmit={handleJoin} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor="family-invite-code" className="text-[13px] font-semibold text-foreground/80">
                    {t('family.invite_code')}
                  </label>
                  {/* Six glass boxes show the code; a transparent input on top takes the typing. */}
                  <div className="group relative h-[60px]">
                    <div aria-hidden="true" className="absolute inset-0 grid grid-cols-6 gap-2">
                      {Array.from({ length: 6 }, (_, k) => {
                        const ch = codeChars[k];
                        const isCursor = k === Math.min(codeChars.length, 5);
                        return (
                          <span
                            key={k}
                            className={`glass-tile rounded-2xl bg-[var(--glass-strong)] flex items-center justify-center text-2xl font-medium text-foreground transition-all ${
                              isCursor ? 'group-focus-within:border-foreground/40 group-focus-within:ring-[3px] group-focus-within:ring-ring/30' : ''
                            }`}
                            style={{ animation: `os-pop 500ms ${300 + k * 70}ms cubic-bezier(.2,.8,.2,1) both` }}
                          >
                            {ch ?? ''}
                          </span>
                        );
                      })}
                    </div>
                    <input
                      id="family-invite-code"
                      type="text"
                      value={inviteCode}
                      onChange={e => setInviteCode(e.target.value.replace(/\s/g, '').toUpperCase())}
                      className="absolute inset-0 w-full h-full p-0 border-0 rounded-2xl bg-transparent text-transparent caret-transparent outline-none cursor-text selection:bg-transparent"
                      maxLength={6}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      aria-describedby="family-invite-help"
                      autoFocus
                    />
                  </div>
                  <p id="family-invite-help" className="text-xs text-muted-foreground">6 characters. Not case sensitive.</p>
                </div>
                <button type="submit" disabled={loading || inviteCode.length < 6} className={`${CTA} mt-1`}>
                  <span>{loading ? t('common.loading') : t('family.join')}</span>
                  <span className={CTA_ARROW}>
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                  </span>
                </button>
              </form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
