import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch } from './api';
import { useAuth } from './AuthContext';

export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'AED' | 'SGD';

export interface CurrencyOption {
  code: SupportedCurrency;
  symbol: string;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'AED', symbol: 'AED', label: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar' },
];

interface CurrencyContextType {
  currency: SupportedCurrency;
  currencySymbol: string;
  setCurrency: (code: SupportedCurrency, familyId?: string) => Promise<void>;
}

const defaultCurrency: SupportedCurrency = 'INR';

// Use a globalThis-cached context to survive HMR (Hot Module Replacement).
const CURRENCY_CTX_KEY = '__trolleybee_currency_ctx__';
const CurrencyContext: React.Context<CurrencyContextType | null> =
  (globalThis as any)[CURRENCY_CTX_KEY] ??= createContext<CurrencyContextType | null>(null);

function getCurrencySymbol(code: SupportedCurrency): string {
  return CURRENCY_OPTIONS.find((c) => c.code === code)?.symbol ?? '₹';
}

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
    try {
      const stored = localStorage.getItem('trolleybee-currency') as SupportedCurrency | null;
      if (stored && CURRENCY_OPTIONS.some((c) => c.code === stored)) return stored;
    } catch {}
    return defaultCurrency;
  });

  // When the user's family changes, load the family currency from the server
  useEffect(() => {
    if (!user?.family_group_id) return;
    let cancelled = false;
    apiFetch(`/family/${user.family_group_id}`)
      .then((data) => {
        if (cancelled) return;
        const serverCurrency = data?.family?.currency as SupportedCurrency | undefined;
        if (serverCurrency && CURRENCY_OPTIONS.some((c) => c.code === serverCurrency)) {
          setCurrencyState(serverCurrency);
          try { localStorage.setItem('trolleybee-currency', serverCurrency); } catch {}
        }
      })
      .catch((err) => {
        console.warn('[CurrencyProvider] Failed to load family currency:', err);
      });
    return () => { cancelled = true; };
  }, [user?.family_group_id]);

  /** Changes the currency. Rejects (and restores the old one) if the server didn't save it. */
  const setCurrency = useCallback(async (code: SupportedCurrency, familyId?: string) => {
    const previous = currency;
    setCurrencyState(code);
    try { localStorage.setItem('trolleybee-currency', code); } catch {}
    const fid = familyId ?? user?.family_group_id;
    if (!fid) return;
    try {
      await apiFetch(`/family/${fid}`, {
        method: 'PUT',
        body: JSON.stringify({ currency: code }),
      });
    } catch (err) {
      setCurrencyState(previous);
      try { localStorage.setItem('trolleybee-currency', previous); } catch {}
      throw err;
    }
  }, [user?.family_group_id, currency]);

  return (
    <CurrencyContext.Provider value={{ currency, currencySymbol: getCurrencySymbol(currency), setCurrency }}>
      {children}
    </CurrencyContext.Provider>
  );
}

const currencyFallback: CurrencyContextType = {
  currency: 'INR',
  currencySymbol: '₹',
  setCurrency: async () => {},
};

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  return ctx ?? currencyFallback;
}
