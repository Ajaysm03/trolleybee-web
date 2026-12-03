import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Loader2, X, Plus, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../lib/AuthContext';
import { apiFetch } from '../../lib/api';
import { savePendingInvite, getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import { GlassArt } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';
import { SplashScreen } from '../auth/RouteGuards';

/**
 * Landing page for invite links and QR codes: /join?code=ABC123
 *
 * - Not signed in → remember the code, go to sign up (the code is pre-filled afterwards).
 * - Signed in without a family → family setup, with the code pre-filled.
 * - Signed in with a family → ask whether to also join this family.
 */
export function JoinInvitePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading, refreshUser } = useAuth();
  const [joining, setJoining] = useState(false);

  const fromUrl = params.get('code');
  useEffect(() => {
    if (fromUrl) savePendingInvite(fromUrl);
  }, [fromUrl]);
  const code = (fromUrl || getPendingInvite() || '').trim().toUpperCase();

  if (loading) return <SplashScreen />;
  if (!code) return <Navigate to="/" replace />;
  if (!user) {
    // Remember the code first (the effect above may not have run yet).
    savePendingInvite(code);
    return <Navigate to="/signup" replace />;
  }
  if (!user.family_group_id) return <Navigate to="/family-setup" replace />;

  const join = async () => {
    setJoining(true);
    try {
      await apiFetch('/family/join', { method: 'POST', body: JSON.stringify({ inviteCode: code }) });
      clearPendingInvite();
      await refreshUser();
      toast.success('Joined family group!');
      navigate('/lists', { replace: true });
    } catch (err: any) {
      toast.error(err.message || 'Could not join this family');
      setJoining(false);
    }
  };

  const cancel = () => {
    clearPendingInvite();
    navigate('/lists', { replace: true });
  };

  /** Tilted glass tile with a glowing illustration (GlassJoinInvite design). */
  const tile = (art: 'home' | 'party', glow: string, rotate: number, bob: boolean, delay: number) => (
    <span
      className="glass-tile w-[104px] h-[104px] rounded-[34px] flex items-center justify-center shadow-[0_14px_30px_rgba(120,70,80,0.14)] dark:shadow-none glass-rise"
      style={{
        background: `radial-gradient(circle at 50% 70%, ${glow}, rgba(255,255,255,0) 70%), var(--glass-tile)`,
        rotate: `${rotate}deg`,
        animationDelay: `${delay}ms`,
      }}
    >
      <span style={{ width: 72, height: 72, animation: bob ? 'os-bob 4.4s ease-in-out infinite' : undefined }}>
        <GlassArt art={art} size={72} />
      </span>
    </span>
  );

  return (
    <div className="relative overflow-hidden min-h-dvh">
      <GlassBlobs />
      <main className="relative z-10 min-h-dvh w-full max-w-md mx-auto px-4 pt-12 pb-10 flex flex-col gap-5">
        {/* Top bar: close (same as "Not now") + small wordmark */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={cancel}
            disabled={joining}
            aria-label="Close and go to lists"
            className="w-11 h-11 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] backdrop-blur-xl flex items-center justify-center text-foreground hover:bg-[var(--glass-strong)] transition-colors disabled:opacity-60"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1.5">
            <GlassArt art="trolley" size={26} label="TrolleyBee" />
            <span className="wordmark text-xl leading-none text-foreground">trolleybee</span>
          </div>
        </div>

        {/* Your home + a new family */}
        <div aria-hidden="true" className="self-center mt-7 flex items-center">
          {tile('home', '#F7BE8A', -6, false, 0)}
          <span
            className="-ml-[18px] z-[1] w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] border-[3px] border-background flex items-center justify-center glass-rise"
            style={{ animationDelay: '120ms' }}
          >
            <Plus className="w-5 h-5" strokeWidth={2.2} />
          </span>
          <span className="-ml-[18px]">{tile('party', '#F7B4CB', 6, true, 200)}</span>
        </div>

        <section className="glass rounded-[32px] px-5 pt-[26px] pb-[22px] flex flex-col gap-4 glass-rise" style={{ animationDelay: '160ms' }}>
          <div className="flex flex-col gap-2.5">
            <h1 className="text-[30px] leading-tight font-light tracking-[-0.02em] text-foreground">Join another family?</h1>
            <p className="text-[15px] leading-normal text-muted-foreground">
              You were invited with code{' '}
              <span className="inline-block px-2 rounded-full bg-[#DCF24A] text-[#1C1C1E] font-semibold tracking-[0.08em]">{code}</span>.
              {' '}You'll keep your current family and can switch between them in Settings.
            </p>
          </div>
          <button
            type="button"
            onClick={join}
            disabled={joining}
            className="w-full h-14 pl-6 pr-1.5 rounded-full bg-primary text-primary-foreground text-base font-medium flex items-center justify-between gap-3 hover:bg-primary-hover active:scale-[0.99] transition-all disabled:opacity-60"
          >
            <span>Join family</span>
            <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] dark:bg-[#1C1C1E] dark:text-[#DCF24A] flex items-center justify-center shrink-0">
              {joining ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
            </span>
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={joining}
            className="h-12 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-colors disabled:opacity-60"
          >
            Not now
          </button>
        </section>
      </main>
    </div>
  );
}
