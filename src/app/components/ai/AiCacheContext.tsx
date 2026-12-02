import React, { createContext, useContext, useCallback, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import type { SupportedLanguage } from '../../lib/types';

/**
 * Caches the AI Hub results (budget advisor, nutrition, expiry tracker).
 *
 * Every cached result is tied to a "scope": the signed-in user + the family
 * + the language it was generated for. A result is only ever shown when its
 * scope matches the current one, so switching family, language or account
 * never shows somebody else's analysis.
 */

// Cache TTL: 7 days
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// How many scopes to remember per AI feature (e.g. a couple of families × languages)
const MAX_ENTRIES_PER_TYPE = 6;

const STORAGE_KEY = 'trolleybee_ai_cache';
const STORAGE_VERSION = 2;

type AiType = 'budget' | 'nutrition' | 'expiry';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  userId: string;
  familyGroupId: string;
  language: SupportedLanguage;
}

type CacheBucket = Record<string, CacheEntry<any>>; // keyed by scope key

interface AiCacheState {
  version: number;
  budget: CacheBucket;
  nutrition: CacheBucket;
  expiry: CacheBucket;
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
  // Cache status (for the current user/family/language)
  getCacheAge: (type: AiType) => number | null;
  isStale: (type: AiType) => boolean;
}

const CACHE_CTX_KEY = '__trolleybee_ai_cache_ctx__';
const AiCacheContext: React.Context<AiCacheContextType | null> =
  (globalThis as any)[CACHE_CTX_KEY] ??= createContext<AiCacheContextType | null>(null);

const ENDPOINTS: Record<AiType, { path: string; failMessage: string }> = {
  budget: { path: '/ai/budget-advisor', failMessage: 'Budget analysis failed' },
  nutrition: { path: '/ai/nutrition-insights', failMessage: 'Nutrition analysis failed' },
  expiry: { path: '/ai/expiry-tracker', failMessage: 'Expiry tracking failed' },
};

export const AI_QUOTA_MESSAGE = "Your family has used today's AI allowance. Please try again tomorrow.";

function scopeKey(userId: string | undefined, familyGroupId: string | undefined, language: SupportedLanguage): string {
  return `${userId ?? ''}|${familyGroupId ?? ''}|${language}`;
}

// ── localStorage helpers ──

function emptyState(): AiCacheState {
  return { version: STORAGE_VERSION, budget: {}, nutrition: {}, expiry: {} };
}

function pruneBucket(bucket: unknown): CacheBucket {
  if (!bucket || typeof bucket !== 'object') return {};
  const now = Date.now();
  const out: CacheBucket = {};
  for (const [key, entry] of Object.entries(bucket as Record<string, any>)) {
    if (
      entry &&
      typeof entry.timestamp === 'number' &&
      typeof entry.userId === 'string' &&
      typeof entry.familyGroupId === 'string' &&
      now - entry.timestamp < CACHE_TTL_MS &&
      // The key must match the entry's own scope, otherwise ignore it.
      key === scopeKey(entry.userId, entry.familyGroupId, entry.language)
    ) {
      out[key] = entry;
    }
  }
  return out;
}

function loadFromStorage(): AiCacheState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    // Older cache formats were not scoped per user — throw them away.
    if (!parsed || parsed.version !== STORAGE_VERSION) return emptyState();
    return {
      version: STORAGE_VERSION,
      budget: pruneBucket(parsed.budget),
      nutrition: pruneBucket(parsed.nutrition),
      expiry: pruneBucket(parsed.expiry),
    };
  } catch {
    return emptyState();
  }
}

function saveToStorage(state: AiCacheState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable — ignore
  }
}

/** Keep only the newest MAX_ENTRIES_PER_TYPE entries in a bucket. */
function trimBucket(bucket: CacheBucket): CacheBucket {
  const entries = Object.entries(bucket).sort((a, b) => b[1].timestamp - a[1].timestamp);
  return Object.fromEntries(entries.slice(0, MAX_ENTRIES_PER_TYPE));
}

function friendlyError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 429) return AI_QUOTA_MESSAGE;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/** A value that belongs to one scope; shown only while that scope is current. */
interface Scoped<T> {
  key: string;
  value: T;
}

export function AiCacheProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const userId = user?.id;
  const currentKey = scopeKey(userId, user?.family_group_id, language);

  // Restore persisted cache on mount
  const cacheRef = useRef<AiCacheState>(loadFromStorage());
  // Latest request id per type, so late responses can't overwrite newer state.
  const requestIdRef = useRef<Record<AiType, number>>({ budget: 0, nutrition: 0, expiry: 0 });

  const [data, setData] = useState<Record<AiType, Scoped<any> | null>>({ budget: null, nutrition: null, expiry: null });
  const [loading, setLoading] = useState<Record<AiType, Scoped<boolean> | null>>({ budget: null, nutrition: null, expiry: null });
  const [errors, setErrors] = useState<Record<AiType, Scoped<string> | null>>({ budget: null, nutrition: null, expiry: null });

  const getCacheEntry = useCallback((type: AiType, key: string): CacheEntry<any> | null => {
    const entry = cacheRef.current[type][key];
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= CACHE_TTL_MS) return null;
    return entry;
  }, []);

  const getCacheAge = useCallback((type: AiType): number | null => {
    const entry = cacheRef.current[type][currentKey];
    if (!entry) return null;
    return Date.now() - entry.timestamp;
  }, [currentKey]);

  const isStale = useCallback((type: AiType): boolean => {
    const age = getCacheAge(type);
    if (age === null) return true;
    return age >= CACHE_TTL_MS;
  }, [getCacheAge]);

  const fetchType = useCallback(async (
    type: AiType,
    familyGroupId: string,
    lang: SupportedLanguage,
    force: boolean,
  ) => {
    if (!userId) throw new Error('Please sign in first');
    const key = scopeKey(userId, familyGroupId, lang);

    if (!force) {
      const cached = getCacheEntry(type, key);
      if (cached) {
        setData(prev => ({ ...prev, [type]: { key, value: cached.data } }));
        setErrors(prev => ({ ...prev, [type]: null }));
        return cached.data;
      }
    }

    const requestId = ++requestIdRef.current[type];
    const isLatest = () => requestIdRef.current[type] === requestId;

    setLoading(prev => ({ ...prev, [type]: { key, value: true } }));
    setErrors(prev => ({ ...prev, [type]: null }));
    try {
      const result = await apiFetch(ENDPOINTS[type].path, {
        method: 'POST',
        body: JSON.stringify({ familyGroupId, language: lang }),
      });
      if (!result || typeof result !== 'object') throw new Error(ENDPOINTS[type].failMessage);
      if ((result as any).error) throw new Error(String((result as any).error));

      // Always cache under the scope the request was made for.
      cacheRef.current[type] = trimBucket({
        ...cacheRef.current[type],
        [key]: { data: result, timestamp: Date.now(), userId, familyGroupId, language: lang },
      });
      saveToStorage(cacheRef.current);

      if (isLatest()) setData(prev => ({ ...prev, [type]: { key, value: result } }));
      return result;
    } catch (err) {
      if (isLatest()) {
        setErrors(prev => ({ ...prev, [type]: { key, value: friendlyError(err, ENDPOINTS[type].failMessage) } }));
      }
      throw err;
    } finally {
      if (isLatest()) setLoading(prev => ({ ...prev, [type]: null }));
    }
  }, [userId, getCacheEntry]);

  const fetchBudget = useCallback(
    (familyGroupId: string, lang: SupportedLanguage, force = false) => fetchType('budget', familyGroupId, lang, force),
    [fetchType],
  );
  const fetchNutrition = useCallback(
    (familyGroupId: string, lang: SupportedLanguage, force = false) => fetchType('nutrition', familyGroupId, lang, force),
    [fetchType],
  );
  const fetchExpiry = useCallback(
    (familyGroupId: string, lang: SupportedLanguage, force = false) => fetchType('expiry', familyGroupId, lang, force),
    [fetchType],
  );

  // Only expose values that belong to the current user + family + language.
  const pick = <T,>(scoped: Scoped<T> | null): T | null =>
    scoped && scoped.key === currentKey ? scoped.value : null;

  return (
    <AiCacheContext.Provider
      value={{
        budgetData: pick(data.budget),
        budgetLoading: pick(loading.budget) ?? false,
        budgetError: pick(errors.budget),
        fetchBudget,
        nutritionData: pick(data.nutrition),
        nutritionLoading: pick(loading.nutrition) ?? false,
        nutritionError: pick(errors.nutrition),
        fetchNutrition,
        expiryData: pick(data.expiry),
        expiryLoading: pick(loading.expiry) ?? false,
        expiryError: pick(errors.expiry),
        fetchExpiry,
        getCacheAge,
        isStale,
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
