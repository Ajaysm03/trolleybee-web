import React, { useCallback } from 'react';
import { Outlet } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { DataProvider } from '../../lib/DataContext';
import { ThemeProvider } from '../../lib/ThemeContext';
import { LanguageProvider } from '../../lib/LanguageContext';
import { BudgetAlertProvider } from '../analytics/BudgetAlertProvider';
import { AiCacheProvider } from '../ai/AiCacheContext';
import type { ThemePreference } from '../../lib/ThemeContext';
import type { SupportedLanguage } from '../../lib/types';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';

/** Keyboard shortcuts for every signed-in page (including the full-screen list view). */
function GlobalShortcuts() {
  useKeyboardShortcuts();
  return null;
}

/**
 * Root layout for the authenticated app.
 * Wraps all child routes with ThemeProvider, DataProvider, and LanguageProvider.
 */
export function AppLayout() {
  const { user, updateUserProfile } = useAuth();

  const handleThemeChange = useCallback((pref: ThemePreference) => {
    if (user) {
      // The theme is applied immediately; saving it to the profile is best-effort.
      updateUserProfile({ theme_preference: pref }).catch(() => {});
    }
  }, [user, updateUserProfile]);

  const handleLanguageChange = useCallback((lang: SupportedLanguage) => {
    if (user) {
      updateUserProfile({ language: lang }).catch(() => {});
    }
  }, [user, updateUserProfile]);

  return (
    <ThemeProvider
      initialPreference={user?.theme_preference || 'system'}
      onPreferenceChange={handleThemeChange}
    >
      <DataProvider>
        <LanguageProvider
          initialLanguage={user?.language || 'en'}
          onLanguageChange={handleLanguageChange}
        >
          <BudgetAlertProvider>
            <AiCacheProvider>
              <GlobalShortcuts />
              <Outlet />
            </AiCacheProvider>
          </BudgetAlertProvider>
        </LanguageProvider>
      </DataProvider>
    </ThemeProvider>
  );
}