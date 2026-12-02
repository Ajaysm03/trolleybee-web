import React from 'react';
import { Clock, BookOpen, TrendingUp } from 'lucide-react';
import { getLocalizedItemName } from '../../lib/i18n';
import type { GroceryItem, SupportedLanguage } from '../../lib/types';
import { getDictionaryEntry } from '../../lib/unitDetection';

// Dictionary items for suggestion
const DICTIONARY_ITEMS = [
  'milk', 'rice', 'eggs', 'onion', 'tomato', 'potato', 'chicken', 'sugar',
  'salt', 'oil', 'bread', 'butter', 'cheese', 'yogurt', 'flour', 'dal',
  'tea', 'coffee', 'banana', 'apple', 'garlic', 'ginger', 'carrot',
  'cucumber', 'spinach', 'fish', 'paneer', 'coconut', 'lemon', 'soap',
  'detergent', 'toothpaste', 'water', 'capsicum', 'shrimp', 'curd',
];

export interface Suggestion {
  name: string;
  canonicalName: string;
  source: 'recent' | 'frequent' | 'dictionary';
  defaultQuantity?: number;
  defaultUnit?: string;
  category?: string;
}

export function getSuggestions(
  query: string,
  existingItems: GroceryItem[],
  language: SupportedLanguage,
  maxResults = 6
): Suggestion[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];

  const results: Suggestion[] = [];
  const seen = new Set<string>();

  // 1. Recently added items matching query
  const recentItems = [...existingItems]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50);

  for (const item of recentItems) {
    const name = item.canonical_name.toLowerCase();
    const display = item.display_name.toLowerCase();
    if ((name.includes(q) || display.includes(q)) && !seen.has(name)) {
      seen.add(name);
      results.push({
        name: getLocalizedItemName(item.canonical_name, language),
        canonicalName: item.canonical_name,
        source: 'recent',
        defaultQuantity: item.quantity,
        defaultUnit: item.unit,
        category: item.category,
      });
    }
    if (results.length >= maxResults) return results;
  }

  // 2. Frequently purchased (items appearing most often in list, already purchased)
  const freqMap = new Map<string, number>();
  for (const item of existingItems) {
    if (item.is_purchased) {
      freqMap.set(item.canonical_name, (freqMap.get(item.canonical_name) || 0) + 1);
    }
  }
  const freqSorted = [...freqMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([name]) => name.toLowerCase().includes(q) && !seen.has(name));

  for (const [name] of freqSorted) {
    if (results.length >= maxResults) return results;
    seen.add(name);
    const entry = getDictionaryEntry(name);
    results.push({
      name: getLocalizedItemName(name, language),
      canonicalName: name,
      source: 'frequent',
      defaultQuantity: entry?.default_quantity,
      defaultUnit: entry?.default_unit,
      category: entry?.category,
    });
  }

  // 3. Dictionary items matching query
  for (const canonical of DICTIONARY_ITEMS) {
    if (results.length >= maxResults) return results;
    if (seen.has(canonical)) continue;

    const localized = getLocalizedItemName(canonical, language).toLowerCase();
    if (canonical.includes(q) || localized.includes(q)) {
      seen.add(canonical);
      const entry = getDictionaryEntry(canonical);
      results.push({
        name: getLocalizedItemName(canonical, language),
        canonicalName: canonical,
        source: 'dictionary',
        defaultQuantity: entry?.default_quantity,
        defaultUnit: entry?.default_unit,
        category: entry?.category,
      });
    }
  }

  return results;
}

interface SmartSuggestionsDropdownProps {
  suggestions: Suggestion[];
  onSelect: (suggestion: Suggestion) => void;
  visible: boolean;
}

export function SmartSuggestionsDropdown({ suggestions, onSelect, visible }: SmartSuggestionsDropdownProps) {
  if (!visible || suggestions.length === 0) return null;

  const sourceIcon = (source: Suggestion['source']) => {
    switch (source) {
      case 'recent': return <Clock className="w-3 h-3 text-blue-400" />;
      case 'frequent': return <TrendingUp className="w-3 h-3 text-green-500" />;
      case 'dictionary': return <BookOpen className="w-3 h-3 text-primary" />;
    }
  };

  const sourceLabel = (source: Suggestion['source']) => {
    switch (source) {
      case 'recent': return 'Recent';
      case 'frequent': return 'Frequent';
      case 'dictionary': return 'Suggested';
    }
  };

  return (
    <div className="absolute bottom-full left-0 right-0 mb-1 bg-card rounded-xl shadow-xl border border-border overflow-hidden z-30 max-h-[220px] overflow-y-auto">
      {suggestions.map((s, i) => (
        <button
          key={`${s.canonicalName}-${i}`}
          type="button"
          onClick={() => onSelect(s)}
          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-primary/10 dark:hover:bg-primary/10 transition-colors text-left border-b border-border/50 last:border-b-0"
        >
          {sourceIcon(s.source)}
          <div className="flex-1 min-w-0">
            <span className="text-sm font-medium text-foreground">{s.name}</span>
            {s.defaultQuantity && s.defaultUnit && (
              <span className="text-xs text-muted-foreground ml-2">
                {s.defaultQuantity} {s.defaultUnit}
              </span>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider flex-shrink-0">
            {sourceLabel(s.source)}
          </span>
        </button>
      ))}
    </div>
  );
}