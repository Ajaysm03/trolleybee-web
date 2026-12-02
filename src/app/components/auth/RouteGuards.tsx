import React, { useCallback } from 'react';
import { Outlet, Navigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { DataProvider } from '../../lib/DataContext';
import { ThemeProvider } from '../../lib/ThemeContext';
import type { ThemePreference } from '../../lib/ThemeContext';
import { FamilySetup } from '../family/FamilySetup';
import { Loader2 } from 'lucide-react';
import { getPendingInvite } from '../../lib/pendingInvite';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';

/** Shared full-screen loading spinner */
function LoadingScreen() {
  return (
    <div className="h-screen flex flex-col items-center justify-center bg-background">
      <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-20 h-20 object-contain mb-6" />
      <h1 className="text-2xl font-bold text-foreground mb-2">TrolleyBee</h1>
      <Loader2 className="w-6 h-6 text-primary animate-spin mt-4" />
    </div>
  );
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
