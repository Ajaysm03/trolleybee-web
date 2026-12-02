import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, X, Plus, Loader2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useData } from '../../lib/DataContext';

interface PredictedItem {
  name: string;
  canonical_name?: string;
  category?: string;
  emoji?: string;
}

interface PredictiveListCardProps {
  familyGroupId?: string;
}

const DISMISS_KEY = 'trolleybee_predictive_dismissed_until';
const CATEGORY_EMOJI: Record<string, string> = {
  dairy: '🥛',
  grains: '🌾',
  vegetables: '🥕',
  fruits: '🍎',
  meat: '🥩',
  seafood: '🐟',
  beverages: '🥤',
  snacks: '🍿',
  spices: '🌶️',
  bakery: '🍞',
  frozen: '🧊',
  household: '🏠',
  personal_care: '🧴',
  baby: '👶',
  other: '📦',
};

export function PredictiveListCard({ familyGroupId }: PredictiveListCardProps) {
  const { createList, addItems } = useData();
  const [items, setItems] = useState<PredictedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [adding, setAdding] = useState(false);

  // Check dismissal state on mount
  useEffect(() => {
    const dismissedUntil = localStorage.getItem(DISMISS_KEY);
    if (dismissedUntil && Date.now() < Number(dismissedUntil)) {
      setDismissed(true);
    }
  }, []);

  const fetchPredictions = useCallback(async () => {
    if (!familyGroupId || dismissed) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/ai/predict-list?familyGroupId=${encodeURIComponent(familyGroupId)}`, {});
      const predicted: PredictedItem[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
        ? data.items
        : [];
      setItems(predicted);
    } catch (err) {
      console.error('Predictive list fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [familyGroupId, dismissed]);

  useEffect(() => {
    fetchPredictions();
  }, [fetchPredictions]);

  const handleDismiss = () => {
    const until = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    localStorage.setItem(DISMISS_KEY, String(until));
    setDismissed(true);
  };

  const handleAddAll = async () => {
    if (adding || items.length === 0) return;
    setAdding(true);
    try {
      const newList = await createList('Suggested This Week', '✨');
      const itemsToAdd = items.map(item => ({
        canonical_name: item.canonical_name || item.name.toLowerCase(),
        display_name: item.name,
        quantity: 1,
        unit: 'pieces',
        category: (item.category as any) || 'other',
        is_purchased: false,
      }));
      await addItems(newList.id, itemsToAdd);
      setDismissed(true);
    } catch (err) {
      console.error('Add all predicted items error:', err);
    } finally {
      setAdding(false);
    }
  };

  // Don't render if dismissed, loading is done but < 2 items, or no familyGroupId
  if (dismissed || !familyGroupId) return null;
  if (!loading && items.length < 2) return null;

  return (
    <div className="mb-4 rounded-2xl border border-primary/20 overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--primary) 8%, var(--card)), var(--card))',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Suggested this week</span>
        </div>
        <button
          onClick={handleDismiss}
          className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Dismiss suggestions"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Items */}
      <div className="px-4 pb-3">
        {loading ? (
          <div className="flex items-center gap-2 py-2">
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
            <span className="text-sm text-muted-foreground">Analyzing your shopping patterns...</span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-3">
              {items.slice(0, 6).map((item, i) => {
                const emoji = item.emoji || CATEGORY_EMOJI[item.category || 'other'] || '📦';
                return (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium"
                    style={{
                      background: 'color-mix(in srgb, var(--primary) 12%, var(--background))',
                      border: '1px solid color-mix(in srgb, var(--primary) 20%, transparent)',
                      color: 'var(--foreground)',
                    }}
                  >
                    <span>{emoji}</span>
                    <span>{item.name}</span>
                  </span>
                );
              })}
            </div>
            <button
              onClick={handleAddAll}
              disabled={adding}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary-foreground rounded-xl transition-all hover:opacity-90 disabled:opacity-60"
              style={{ background: 'var(--primary)' }}
            >
              {adding ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Add all to new list
            </button>
          </>
        )}
      </div>
    </div>
  );
}
