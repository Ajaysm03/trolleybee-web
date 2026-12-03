import React, { useCallback } from 'react';
import { Outlet, Navigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { DataProvider } from '../../lib/DataContext';
import { ThemeProvider } from '../../lib/ThemeContext';
import type { ThemePreference } from '../../lib/ThemeContext';
import { FamilySetup } from '../family/FamilySetup';
import { getPendingInvite } from '../../lib/pendingInvite';
import { GlassArt } from '../glass/GlassArt';
import { GlassBasket } from '../glass/GlassBasket';
import { GlassField } from '../glass/GlassField';
import { t } from '../../lib/i18n';

/**
 * Orchard Glass splash (GlassSplash design): basket hero, wordmark, tagline and
 * a small spinner pill at the bottom. Shown while the session is checked.
 */
export function SplashScreen() {
  return (
    <div className="relative overflow-hidden h-dvh" role="status" aria-live="polite">
      <GlassField />
      <div className="relative z-10 h-full flex flex-col items-center">
        <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center pb-24">
          <div className="flex justify-center w-full">
            <GlassBasket scale={1} className="[@media(max-height:700px)]:hidden" />
            <GlassBasket scale={0.7} className="hidden [@media(max-height:700px)]:block" />
          </div>
          <div className="mt-10 h-16 flex items-center justify-center gap-2 glass-rise" style={{ animationDelay: '1500ms' }}>
            <GlassArt art="trolley" size={38} />
            <span className="wordmark text-[36px] leading-none text-foreground">trolleybee</span>
          </div>
          <p className="px-6 text-center text-[15px] text-muted-foreground glass-rise" style={{ animationDelay: '1650ms' }}>
            Your family’s lists, kept together.
          </p>
        </div>
        <div className="absolute left-0 right-0 bottom-[72px] flex flex-col items-center gap-3">
          <div className="glass-tile w-11 h-11 rounded-full bg-[var(--glass-tile)] backdrop-blur-xl flex items-center justify-center">
            <span aria-hidden="true" className="w-[22px] h-[22px] rounded-full border-[3px] border-foreground/15 border-t-foreground animate-spin" />
          </div>
          <p className="h-7 px-3 rounded-full bg-[var(--glass-tile)] backdrop-blur-xl flex items-center text-[13px] font-medium text-foreground/80">
            {t('common.loading')}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Shared full-screen loading screen */
function LoadingScreen() {
  return <SplashScreen />;
}

/**
 * Guard for public auth pages (/login, /signup, /forgot-password).
 * Redirects authenticated users away:
 *  - If user has a family group → /lists
 *  - If user has no family group → /family-setup
 */
export function AuthGuard() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;

  if (user) {
    if (user.family_group_id) {
      // Signed in from an invite link while already in a family → offer to join it.
      const pending = getPendingInvite();
      if (pending) return <Navigate to={`/join?code=${encodeURIComponent(pending)}`} replace />;
      return <Navigate to="/lists" replace />;
    }
    return <Navigate to="/family-setup" replace />;
  }

  return <Outlet />;
}

/**
 * Guard for the main authenticated app (requires auth + family group).
 * Redirects:
 *  - Not authenticated → /login
 *  - No family group → /family-setup
 */
export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;

  if (!user) return <Navigate to="/login" replace />;

  if (!user.family_group_id) return <Navigate to="/family-setup" replace />;

  return <Outlet />;
}

/**
 * Layout for the /family-setup page.
 * Requires auth but no family group.
 * Wraps FamilySetup with ThemeProvider + DataProvider.
 */
export function FamilySetupLayout() {
  const { user, loading, updateUserProfile } = useAuth();

  const handleThemeChange = useCallback((pref: ThemePreference) => {
    if (user) {
      updateUserProfile({ theme_preference: pref }).catch(() => { /* theme still applies locally */ });
    }
  }, [user, updateUserProfile]);

  if (loading) return <LoadingScreen />;

  if (!user) return <Navigate to="/login" replace />;

  if (user.family_group_id) return <Navigate to="/lists" replace />;

  return (
    <ThemeProvider
      initialPreference={user.theme_preference || 'system'}
      onPreferenceChange={handleThemeChange}
    >
      <DataProvider>
        <FamilySetup />
      </DataProvider>
    </ThemeProvider>
  );
}
