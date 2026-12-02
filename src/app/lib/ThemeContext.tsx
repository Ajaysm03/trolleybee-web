import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextType {
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setThemePreference: (pref: ThemePreference) => void;
}

// Use a globalThis-cached context to survive HMR (Hot Module Replacement).
const THEME_CTX_KEY = '__trolleybee_theme_ctx__';
const ThemeContext: React.Context<ThemeContextType | null> =
  (globalThis as any)[THEME_CTX_KEY] ??= createContext<ThemeContextType | null>(null);

const STORAGE_KEY = 'trolleybee-theme';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'system') return getSystemTheme();
  return pref;
}

function applyThemeToDOM(resolved: ResolvedTheme) {
  const root = document.documentElement;

  // Add transition class for smooth animation
  root.classList.add('theme-transition');

  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // Also set color-scheme for native UI elements (scrollbars, form controls)
  root.style.colorScheme = resolved;

  // Remove transition class after animation completes (300ms)
  setTimeout(() => {
    root.classList.remove('theme-transition');
  }, 350);
}

interface ThemeProviderProps {
  children: React.ReactNode;
  initialPreference?: ThemePreference;
  onPreferenceChange?: (pref: ThemePreference) => void;
}

export function ThemeProvider({ children, initialPreference, onPreferenceChange }: ThemeProviderProps) {
  // Initialize from: prop > localStorage > 'system'
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    if (initialPreference) return initialPreference;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
    } catch {}
    return 'system';
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => resolveTheme(themePreference));
  const isFirstRender = useRef(true);

  // Apply theme to DOM
  useEffect(() => {
    const resolved = resolveTheme(themePreference);
    setResolvedTheme(resolved);

    if (isFirstRender.current) {
      // On first render, apply immediately without transition
      const root = document.documentElement;
      if (resolved === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      root.style.colorScheme = resolved;
      isFirstRender.current = false;
    } else {
      applyThemeToDOM(resolved);
    }
  }, [themePreference]);

  // Listen for OS theme changes when preference is 'system'
  useEffect(() => {
    if (themePreference !== 'system') return;

    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      const resolved = e.matches ? 'dark' : 'light';
      setResolvedTheme(resolved);
      applyThemeToDOM(resolved);
    };

    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [themePreference]);

  // Sync with prop changes (e.g., from server/realtime)
  useEffect(() => {
    if (initialPreference && initialPreference !== themePreference) {
      setThemePreferenceState(initialPreference);
    }
  }, [initialPreference]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {}
    onPreferenceChange?.(pref);
  }, [onPreferenceChange]);

  return (
    <ThemeContext.Provider value={{ themePreference, resolvedTheme, setThemePreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}