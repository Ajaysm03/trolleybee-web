import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, X, Plus, Loader2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useData } from '../../lib/DataContext';
import type { ItemCategory } from '../../lib/types';
import { GlassArt, artForItem } from '../glass/GlassArt';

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
    <div className="glass mb-4 rounded-[28px] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-highlight flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-highlight-foreground" />
          </span>
          <span className="font-display text-lg text-foreground">Suggested this week</span>
        </div>
        <button
          onClick={handleDismiss}
          className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label="Dismiss suggestions"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Items */}
      <div className="px-5 pb-4">
        {loading ? (
          <div className="flex items-center gap-2 py-2">
            <Loader2 className="w-4 h-4 text-foreground animate-spin" />
            <span className="text-sm text-muted-foreground">Analyzing your shopping patterns...</span>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-3">
              {items.slice(0, 6).map((item, i) => {
                const art = artForItem(item.canonical_name || item.name, (item.category || 'other') as ItemCategory);
                return (
                  <span
                    key={i}
                    className="glass-tile inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-xs font-medium bg-[var(--glass-tile)] text-foreground"
                  >
                    <GlassArt art={art} size={20} />
                    <span>{item.name}</span>
                  </span>
                );
              })}
            </div>
            <button
              onClick={handleAddAll}
              disabled={adding}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-primary text-primary-foreground rounded-full transition-all hover:opacity-90 disabled:opacity-60"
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
