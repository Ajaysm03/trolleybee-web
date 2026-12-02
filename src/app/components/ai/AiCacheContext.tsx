import React, { createContext, useContext, useCallback, useRef, useState, useEffect } from 'react';
import { apiFetch } from '../../lib/supabase';
import type { SupportedLanguage } from '../../lib/types';

// Cache TTL: 7 days
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'trolleybee_ai_cache';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  language: SupportedLanguage;
  familyGroupId: string;
}

interface AiCacheState {
  budget: CacheEntry<any> | null;
  nutrition: CacheEntry<any> | null;
  expiry: CacheEntry<any> | null;
}

interface AiCacheContextType {
  // Budget
  budgetData: any | null;
  budgetLoading: boolean;
  budgetError: string | null;
  fetchBudget: (familyGroupId: string, language: SupportedLanguage, force?: boolean) => Promise<any>;
  // Nutrition
  nutritionData: any | null;
  nutritionLoading: boolean;
  nutritionError: string | null;
  fetchNutrition: (familyGroupId: string, language: SupportedLanguage, force?: boolean) => Promise<any>;
  // Expiry
  expiryData: any | null;
  expiryLoading: boolean;
  expiryError: string | null;
  fetchExpiry: (familyGroupId: string, language: SupportedLanguage, force?: boolean) => Promise<any>;
  // Cache status
  getCacheAge: (type: 'budget' | 'nutrition' | 'expiry') => number | null;
  isStale: (type: 'budget' | 'nutrition' | 'expiry') => boolean;
}

const CACHE_CTX_KEY = '__trolleybee_ai_cache_ctx__';
const AiCacheContext: React.Context<AiCacheContextType | null> =
  (globalThis as any)[CACHE_CTX_KEY] ??= createContext<AiCacheContextType | null>(null);

// ── localStorage helpers ──

function loadFromStorage(): AiCacheState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { budget: null, nutrition: null, expiry: null };
    const parsed = JSON.parse(raw) as AiCacheState;
    // Prune entries older than TTL
    const now = Date.now();
    const prune = (entry: CacheEntry<any> | null) =>
      entry && (now - entry.timestamp) < CACHE_TTL_MS ? entry : null;
    return {
      budget: prune(parsed.budget),
      nutrition: prune(parsed.nutrition),
      expiry: prune(parsed.expiry),
    };
  } catch {
    return { budget: null, nutrition: null, expiry: null };
  }
}

function saveToStorage(state: AiCacheState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable — ignore
  }
}

export function AiCacheProvider({ children }: { children: React.ReactNode }) {
  // Restore persisted cache on mount
  const cacheRef = useRef<AiCacheState>(loadFromStorage());

  const [budgetData, setBudgetData] = useState<any | null>(cacheRef.current.budget?.data ?? null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const [nutritionData, setNutritionData] = useState<any | null>(cacheRef.current.nutrition?.data ?? null);
  const [nutritionLoading, setNutritionLoading] = useState(false);
  const [nutritionError, setNutritionError] = useState<string | null>(null);

  const [expiryData, setExpiryData] = useState<any | null>(cacheRef.current.expiry?.data ?? null);
  const [expiryLoading, setExpiryLoading] = useState(false);
  const [expiryError, setExpiryError] = useState<string | null>(null);

  const isCacheValid = useCallback((entry: CacheEntry<any> | null, familyGroupId: string, language: SupportedLanguage): boolean => {
    if (!entry) return false;
    if (entry.familyGroupId !== familyGroupId) return false;
    if (entry.language !== language) return false;
    return (Date.now() - entry.timestamp) < CACHE_TTL_MS;
  }, []);

  const getCacheAge = useCallback((type: 'budget' | 'nutrition' | 'expiry'): number | null => {
    const entry = cacheRef.current[type];
    if (!entry) return null;
    return Date.now() - entry.timestamp;
  }, []);

  const isStale = useCallback((type: 'budget' | 'nutrition' | 'expiry'): boolean => {
    const age = getCacheAge(type);
    if (age === null) return true;
    return age >= CACHE_TTL_MS;
  }, [getCacheAge]);

  // Helper to persist after updating cache
  const persistCache = useCallback(() => {
    saveToStorage(cacheRef.current);
  }, []);

  const fetchBudget = useCallback(async (familyGroupId: string, language: SupportedLanguage, force = false) => {
    if (!force && isCacheValid(cacheRef.current.budget, familyGroupId, language)) {
      const cached = cacheRef.current.budget!.data;
      setBudgetData(cached);
      setBudgetError(null);
      return cached;
    }

    setBudgetLoading(true);
    setBudgetError(null);
    try {
      const result = await apiFetch('/ai/budget-advisor', {
        method: 'POST',
        body: JSON.stringify({ familyGroupId, language }),
      });
      if (result.error) throw new Error(result.error);

      cacheRef.current.budget = {
        data: result,
        timestamp: Date.now(),
        language,
        familyGroupId,
      };
      persistCache();
      setBudgetData(result);
      return result;
    } catch (err: any) {
      const msg = err.message || 'Budget analysis failed';
      setBudgetError(msg);
      throw err;
    } finally {
      setBudgetLoading(false);
    }
  }, [isCacheValid, persistCache]);

  const fetchNutrition = useCallback(async (familyGroupId: string, language: SupportedLanguage, force = false) => {
    if (!force && isCacheValid(cacheRef.current.nutrition, familyGroupId, language)) {
      const cached = cacheRef.current.nutrition!.data;
      setNutritionData(cached);
      setNutritionError(null);
      return cached;
    }

    setNutritionLoading(true);
    setNutritionError(null);
    try {
      const result = await apiFetch('/ai/nutrition-insights', {
        method: 'POST',
        body: JSON.stringify({ familyGroupId, language }),
      });
      if (result.error) throw new Error(result.error);

      cacheRef.current.nutrition = {
        data: result,
        timestamp: Date.now(),
        language,
        familyGroupId,
      };
      persistCache();
      setNutritionData(result);
      return result;
    } catch (err: any) {
      const msg = err.message || 'Nutrition analysis failed';
      setNutritionError(msg);
      throw err;
    } finally {
      setNutritionLoading(false);
    }
  }, [isCacheValid, persistCache]);

  const fetchExpiry = useCallback(async (familyGroupId: string, language: SupportedLanguage, force = false) => {
    if (!force && isCacheValid(cacheRef.current.expiry, familyGroupId, language)) {
      const cached = cacheRef.current.expiry!.data;
      setExpiryData(cached);
      setExpiryError(null);
      return cached;
    }

    setExpiryLoading(true);
    setExpiryError(null);
    try {
      const result = await apiFetch('/ai/expiry-tracker', {
        method: 'POST',
        body: JSON.stringify({ familyGroupId, language }),
      });
      if (result.error) throw new Error(result.error);

      cacheRef.current.expiry = {
        data: result,
        timestamp: Date.now(),
        language,
        familyGroupId,
      };
      persistCache();
      setExpiryData(result);
      return result;
    } catch (err: any) {
      const msg = err.message || 'Expiry tracking failed';
      setExpiryError(msg);
      throw err;
    } finally {
      setExpiryLoading(false);
    }
  }, [isCacheValid, persistCache]);

  return (
    <AiCacheContext.Provider
      value={{
        budgetData, budgetLoading, budgetError, fetchBudget,
        nutritionData, nutritionLoading, nutritionError, fetchNutrition,
        expiryData, expiryLoading, expiryError, fetchExpiry,
        getCacheAge, isStale,
      }}
    >
      {children}
    </AiCacheContext.Provider>
  );
}

export function useAiCache() {
  const ctx = useContext(AiCacheContext);
  if (!ctx) throw new Error('useAiCache must be used inside AiCacheProvider');
  return ctx;
}
