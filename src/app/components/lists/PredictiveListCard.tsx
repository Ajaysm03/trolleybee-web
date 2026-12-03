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

  const names = items.slice(0, 6).map(item => item.name);

  // Same layout as the design's "Running low" card: lime chip, one sentence, dark action pill.
  return (
    <section className="glass relative rounded-[28px] pl-[18px] pr-4 py-4 flex items-center gap-3.5">
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <span className="self-start h-6 pl-1.5 pr-2.5 rounded-full bg-highlight text-highlight-foreground flex items-center gap-1 text-[11px] font-semibold tracking-[0.03em]">
          <Sparkles className="w-3 h-3" aria-hidden="true" />
          Suggested this week
        </span>
        {loading ? (
          <p className="flex items-center gap-2 text-[15px] leading-[1.35] text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Analyzing your shopping patterns...
          </p>
        ) : (
          <>
            <p className="text-[15px] leading-[1.35] text-foreground">
              {names.join(', ')}
              {items.length > names.length ? ` +${items.length - names.length}` : ''}
            </p>
            <div className="flex -space-x-1.5" aria-hidden="true">
              {items.slice(0, 6).map((item, i) => (
                <span key={i} className="glass-tile w-7 h-7 rounded-full bg-[var(--glass-tile)] flex items-center justify-center">
                  <GlassArt art={artForItem(item.canonical_name || item.name, (item.category || 'other') as ItemCategory)} size={20} />
                </span>
              ))}
            </div>
          </>
        )}
      </div>
      {!loading && (
        <button
          onClick={handleAddAll}
          disabled={adding}
          aria-label="Add all to new list"
          title="Add all to new list"
          className="self-end flex-shrink-0 h-11 px-4 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 text-sm font-medium flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60 transition-opacity"
        >
          {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 text-[#DCF24A]" strokeWidth={2.4} />}
          Add {items.length}
        </button>
      )}
      <button
        onClick={handleDismiss}
        className="absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        aria-label="Dismiss suggestions"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </section>
  );
}
