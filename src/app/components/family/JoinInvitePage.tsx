import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../lib/AuthContext';
import { apiFetch } from '../../lib/api';
import { savePendingInvite, getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import { GlassArt } from '../glass/GlassArt';
import { GlassBlobs } from '../glass/GlassField';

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

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-[2.5px] border-foreground/15 border-t-foreground animate-spin" role="status" aria-label="Loading" />
      </div>
    );
  }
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

  return (
    <div className="relative overflow-hidden min-h-dvh">
      <GlassBlobs tint="warm" />
      <div className="relative z-10 min-h-dvh flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md glass glass-rise rounded-[28px] p-8 text-center">
        <div className="flex items-center justify-center gap-2 mb-6">
          <GlassArt art="trolley" size={32} label="TrolleyBee" />
          <span className="wordmark text-[26px] leading-none text-foreground">trolleybee</span>
        </div>
        <div className="w-14 h-14 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center mx-auto mb-4">
          <Users className="w-6 h-6" />
        </div>
        <h1 className="font-display text-[28px] leading-tight text-foreground mb-2">Join another family?</h1>
        <p className="text-sm text-muted-foreground mb-6">
          You were invited with code <span className="font-mono font-semibold text-foreground">{code}</span>.
          You'll keep your current family and can switch between them in Settings.
        </p>
        <div className="flex gap-3">
          <button
            onClick={cancel}
            disabled={joining}
            className="flex-1 h-12 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground font-medium hover:bg-[var(--glass-strong)] transition-colors disabled:opacity-60"
          >
            Not now
          </button>
          <button
            onClick={join}
            disabled={joining}
            className="flex-1 h-12 rounded-full bg-primary text-primary-foreground font-medium hover:bg-primary-hover transition-colors shadow-[0_10px_24px_rgba(28,28,30,0.18)] dark:shadow-none disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {joining && <Loader2 className="w-4 h-4 animate-spin" />}
            Join family
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
