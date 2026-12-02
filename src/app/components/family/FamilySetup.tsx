import React, { useState } from 'react';
import { getPendingInvite, clearPendingInvite } from '../../lib/pendingInvite';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { t } from '../../lib/i18n';
import { Users, Plus, LogIn, Copy, Check } from 'lucide-react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { toast } from 'sonner';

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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#EDF0E7] via-[#E5EBD8] to-[#DCE4CB] dark:from-[#171D1D] dark:via-[#171D1D] dark:to-[#1A2222] p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-20 h-20 object-contain mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-foreground">
            Welcome, {user?.name}!
          </h1>
          <p className="text-muted-foreground mt-1">{t('family.setup')}</p>
        </div>

        <div className="bg-card rounded-2xl shadow-xl dark:shadow-black/30 p-8 border border-border">
          {mode === 'choose' && (
            <div className="space-y-4">
              <p className="text-center text-muted-foreground mb-6">
                Create a new family group or join an existing one to start sharing grocery lists.
              </p>

              <button
                onClick={() => setMode('create')}
                className="w-full p-4 rounded-xl border-2 border-primary/30 dark:border-primary/30 bg-primary/10 dark:bg-primary/10 hover:bg-primary/15 dark:hover:bg-primary/20 transition-all flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center">
                  <Plus className="w-6 h-6 text-primary-foreground" />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-foreground">{t('family.create')}</div>
                  <div className="text-sm text-muted-foreground">Start a new family and invite members</div>
                </div>
              </button>

              <button
                onClick={() => setMode('join')}
                className="w-full p-4 rounded-xl border-2 border-border hover:border-primary/30 dark:hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-primary/10 transition-all flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-muted-foreground flex items-center justify-center">
                  <LogIn className="w-6 h-6 text-white" />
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
                className="text-sm text-muted-foreground hover:text-foreground mb-2"
              >
                &larr; {t('common.back')}
              </button>
              <h3 className="text-lg font-semibold text-foreground">{t('family.create')}</h3>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1">{t('family.name')}</label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input
                    type="text"
                    value={familyName}
                    onChange={e => setFamilyName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                    placeholder="The Smiths"
                    autoFocus
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || !familyName.trim()}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md disabled:opacity-60"
              >
                {loading ? t('common.loading') : t('family.create')}
              </button>
            </form>
          )}

          {mode === 'join' && (
            <form onSubmit={handleJoin} className="space-y-4">
              <button
                type="button"
                onClick={() => setMode('choose')}
                className="text-sm text-muted-foreground hover:text-foreground mb-2"
              >
                &larr; {t('common.back')}
              </button>
              <h3 className="text-lg font-semibold text-foreground">{t('family.join')}</h3>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1">{t('family.invite_code')}</label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={e => setInviteCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all text-center tracking-[0.5em] text-lg font-mono"
                  placeholder="ABC123"
                  maxLength={6}
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={loading || inviteCode.length < 6}
                className="w-full py-3 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover transition-all shadow-md disabled:opacity-60"
              >
                {loading ? t('common.loading') : t('family.join')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}