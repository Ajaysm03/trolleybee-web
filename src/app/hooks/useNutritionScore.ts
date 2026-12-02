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

// Module-level cache — persists for the lifetime of the browser session
const nutritionCache = new Map<string, NutritionScore>();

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
  const [result, setResult] = useState<NutritionScore>({ score: null, label: '', color: '' });

  useEffect(() => {
    if (!canonicalName) return;

    const cacheKey = canonicalName.toLowerCase().trim();

    // Return cached result immediately
    if (nutritionCache.has(cacheKey)) {
      setResult(nutritionCache.get(cacheKey)!);
      return;
    }

    let cancelled = false;

    async function fetchNutrition() {
      try {
        const searchTerm = encodeURIComponent(canonicalName.replace(/_/g, ' '));
        const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${searchTerm}&json=1&page_size=1`;
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.json();

        const product = data?.products?.[0];
        if (!product) return;

        let numScore: 1 | 2 | 3 | 4 | 5 | null = null;

        // Try Nutri-Score first
        const nutriScore = product.nutriscore_grade || product.nutrition_grade_fr;
        if (nutriScore) {
          numScore = nutriScoreToNumber(nutriScore);
        }

        // Fall back to nutrient estimation
        if (numScore === null) {
          numScore = estimateScoreFromNutrients(product);
        }

        const scored: NutritionScore = {
          score: numScore,
          label: numScore ? scoreLabels[numScore] : '',
          color: numScore ? scoreColors[numScore] : '',
        };

        nutritionCache.set(cacheKey, scored);

        if (!cancelled) {
          setResult(scored);
        }
      } catch (err) {
        // Silently fail — nutrition data is non-critical
      }
    }

    fetchNutrition();
    return () => { cancelled = true; };
  }, [canonicalName]);

  return result;
}
