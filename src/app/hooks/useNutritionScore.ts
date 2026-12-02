import { useState, useEffect } from 'react';

export interface NutritionScore {
  score: 1 | 2 | 3 | 4 | 5 | null;
  label: string;
  color: string;
}

const scoreColors: Record<number, string> = {
  5: '#4CAF50',
  4: '#8BC34A',
  3: '#FFC107',
  2: '#FF9800',
  1: '#F44336',
};

const scoreLabels: Record<number, string> = {
  5: 'Excellent',
  4: 'Good',
  3: 'Fair',
  2: 'Poor',
  1: 'Avoid',
};

const EMPTY_SCORE: NutritionScore = { score: null, label: '', color: '' };

// Module-level cache — persists for the lifetime of the browser session.
// "No data found" is cached too (as EMPTY_SCORE) so we don't re-query it.
const nutritionCache = new Map<string, NutritionScore>();
// Requests in flight, shared by every row showing the same item.
const inFlight = new Map<string, Promise<NutritionScore>>();

async function fetchNutrition(canonicalName: string, cacheKey: string): Promise<NutritionScore> {
  try {
    const searchTerm = encodeURIComponent(canonicalName.replace(/_/g, ' '));
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${searchTerm}&json=1&page_size=1`;
    const res = await fetch(url);
    // Server/network trouble: don't cache, a later mount may retry.
    if (!res.ok) return EMPTY_SCORE;
    const data = await res.json();

    const product = data?.products?.[0];
    if (!product) {
      nutritionCache.set(cacheKey, EMPTY_SCORE);
      return EMPTY_SCORE;
    }

    // Try Nutri-Score first, then fall back to nutrient estimation
    const nutriScore = product.nutriscore_grade || product.nutrition_grade_fr;
    let numScore: 1 | 2 | 3 | 4 | 5 | null = nutriScore ? nutriScoreToNumber(nutriScore) : null;
    if (numScore === null) numScore = estimateScoreFromNutrients(product);

    const scored: NutritionScore = numScore
      ? { score: numScore, label: scoreLabels[numScore], color: scoreColors[numScore] }
      : EMPTY_SCORE;
    nutritionCache.set(cacheKey, scored);
    return scored;
  } catch {
    // Nutrition data is non-critical
    return EMPTY_SCORE;
  } finally {
    inFlight.delete(cacheKey);
  }
}

function nutriScoreToNumber(grade: string): 1 | 2 | 3 | 4 | 5 | null {
  const g = grade?.toLowerCase();
  if (g === 'a') return 5;
  if (g === 'b') return 4;
  if (g === 'c') return 3;
  if (g === 'd') return 2;
  if (g === 'e') return 1;
  return null;
}

function estimateScoreFromNutrients(product: any): 1 | 2 | 3 | 4 | 5 | null {
  const n = product?.nutriments;
  if (!n) return null;

  const sugar = n['sugars_100g'] ?? n['sugars'] ?? null;
  const fat = n['fat_100g'] ?? n['fat'] ?? null;
  const fiber = n['fiber_100g'] ?? n['fiber'] ?? null;

  if (sugar === null && fat === null && fiber === null) return null;

  let score = 3; // start at Fair

  if (sugar !== null) {
    if (sugar < 5) score += 1;
    else if (sugar > 20) score -= 1;
  }
  if (fat !== null) {
    if (fat < 3) score += 0.5;
    else if (fat > 20) score -= 1;
  }
  if (fiber !== null) {
    if (fiber > 5) score += 0.5;
  }

  const clamped = Math.max(1, Math.min(5, Math.round(score)));
  return clamped as 1 | 2 | 3 | 4 | 5;
}

export function useNutritionScore(canonicalName: string): NutritionScore {
  const [result, setResult] = useState<NutritionScore>(EMPTY_SCORE);

  useEffect(() => {
    const cacheKey = (canonicalName || '').toLowerCase().trim();
    if (!cacheKey) {
      setResult(EMPTY_SCORE);
      return;
    }

    const cached = nutritionCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      return;
    }

    // Different item and nothing cached yet: clear the previous item's score.
    setResult(EMPTY_SCORE);

    let cancelled = false;
    let request = inFlight.get(cacheKey);
    if (!request) {
      request = fetchNutrition(canonicalName, cacheKey);
      inFlight.set(cacheKey, request);
    }
    request.then(scored => {
      if (!cancelled) setResult(scored);
    });
    return () => { cancelled = true; };
  }, [canonicalName]);

  return result;
}
