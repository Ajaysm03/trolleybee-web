import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../lib/AuthContext';
import { apiFetch } from '../../lib/api';
import { savePendingInvite, getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';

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
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EDF0E7] via-[#E5EBD8] to-[#DCE4CB] dark:from-[#171D1D] dark:via-[#171D1D] dark:to-[#1A2222] p-4">
      <div className="w-full max-w-md bg-card rounded-2xl shadow-xl dark:shadow-black/30 p-8 border border-border text-center">
        <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-16 h-16 object-contain mx-auto mb-4" />
        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Users className="w-6 h-6 text-primary" />
        </div>
        <h1 className="text-xl font-semibold text-foreground mb-2">Join another family?</h1>
        <p className="text-sm text-muted-foreground mb-6">
          You were invited with code <span className="font-mono font-semibold text-foreground">{code}</span>.
          You'll keep your current family and can switch between them in Settings.
        </p>
        <div className="flex gap-3">
          <button
            onClick={cancel}
            disabled={joining}
            className="flex-1 py-3 rounded-xl border border-border text-foreground font-medium hover:bg-muted disabled:opacity-60"
          >
            Not now
          </button>
          <button
            onClick={join}
            disabled={joining}
            className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary-hover disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {joining && <Loader2 className="w-4 h-4 animate-spin" />}
            Join family
          </button>
        </div>
      </div>
    </div>
  );
}
