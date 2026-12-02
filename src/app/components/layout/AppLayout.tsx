import React, { useCallback } from 'react';
import { Outlet } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { DataProvider } from '../../lib/DataContext';
import { ThemeProvider } from '../../lib/ThemeContext';
import { LanguageProvider } from '../../lib/LanguageContext';
import { BudgetAlertProvider } from '../analytics/BudgetAlertProvider';
import { AiCacheProvider } from '../ai/AiCacheContext';
import type { ThemePreference } from '../../lib/ThemeContext';

/**
 * Root layout for the authenticated app.
 * Wraps all child routes with ThemeProvider, DataProvider, and LanguageProvider.
 */
export function AppLayout() {
  const { user, updateUserProfile } = useAuth();

  const handleThemeChange = useCallback((pref: ThemePreference) => {
    if (user) {
      updateUserProfile({ theme_preference: pref } as any);
    }
  }, [user, updateUserProfile]);

  const handleLanguageChange = useCallback((lang: any) => {
    if (user) {
      updateUserProfile({ language: lang });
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
              <Outlet />
            </AiCacheProvider>
          </BudgetAlertProvider>
        </LanguageProvider>
      </DataProvider>
    </ThemeProvider>
  );
}