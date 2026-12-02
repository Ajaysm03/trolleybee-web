import React, { createContext, useContext, useState, useCallback } from 'react';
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

export function LanguageProvider({ initialLanguage, onLanguageChange, children }: LanguageProviderProps) {
  const [language, setLanguageState] = useState<SupportedLanguage>(initialLanguage);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    onLanguageChange?.(lang);
  }, [onLanguageChange]);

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
