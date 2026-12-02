import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { SupportedLanguage } from './types';

interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
}

// Use a globalThis-cached context to survive HMR (Hot Module Replacement).
const LANG_CTX_KEY = '__trolleybee_lang_ctx__';
const LanguageContext: React.Context<LanguageContextType | null> =
  (globalThis as any)[LANG_CTX_KEY] ??= createContext<LanguageContextType | null>(null);

interface LanguageProviderProps {
  initialLanguage: SupportedLanguage;
  onLanguageChange?: (lang: SupportedLanguage) => void;
  children: React.ReactNode;
}

// BCP-47 tag for each supported app language, used for <html lang="...">
// so screen readers pronounce text with the right voice.
const HTML_LANG: Record<SupportedLanguage, string> = {
  en: 'en',
  ml: 'ml',
  hi: 'hi',
  ta: 'ta',
  te: 'te',
  kn: 'kn',
};

export function LanguageProvider({ initialLanguage, onLanguageChange, children }: LanguageProviderProps) {
  const [language, setLanguageState] = useState<SupportedLanguage>(initialLanguage);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    onLanguageChange?.(lang);
  }, [onLanguageChange]);

  // Keep the page language in sync (runs on first load and on every change).
  // When the provider unmounts (e.g. logout), fall back to English to match index.html.
  useEffect(() => {
    document.documentElement.lang = HTML_LANG[language] ?? 'en';
  }, [language]);
  useEffect(() => () => {
    document.documentElement.lang = 'en';
  }, []);

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

const langFallback: LanguageContextType = {
  language: 'en',
  setLanguage: () => {},
};

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  return ctx ?? langFallback;
}
