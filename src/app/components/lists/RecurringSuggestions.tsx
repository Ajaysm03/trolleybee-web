import React, { useState, useCallback } from 'react';
import { RefreshCw, Plus, Clock, AlertCircle, ChevronRight, X } from 'lucide-react';
import { useData, type RecurringSuggestion } from '../../lib/DataContext';
import { getLocalizedItemName, t } from '../../lib/i18n';
import { GlassTile, artForItem } from '../glass/GlassArt';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import type { SupportedLanguage, ItemCategory } from '../../lib/types';

interface RecurringSuggestionsProps {
  listId: string;
  language: SupportedLanguage;
}

export function RecurringSuggestions({ listId, language }: RecurringSuggestionsProps) {
  const { recurringSuggestions, addItem, loadRecurringSuggestions } = useData();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const visibleSuggestions = recurringSuggestions.filter(s => !dismissed.has(s.canonicalName));

  const handleAdd = useCallback(async (suggestion: RecurringSuggestion) => {
    setAdding(suggestion.canonicalName);
    try {
      await addItem(listId, {
        canonical_name: suggestion.canonicalName,
        display_name: getLocalizedItemName(suggestion.canonicalName, language),
        quantity: suggestion.quantity,
        unit: suggestion.unit,
        category: suggestion.category as ItemCategory,
      });
      setDismissed(prev => new Set(prev).add(suggestion.canonicalName));
      toast.success(t('items.added_name', language).replace('{name}', getLocalizedItemName(suggestion.canonicalName, language)));
    } catch {
      // Error handled in context
    } finally {
      setAdding(null);
    }
  }, [listId, language, addItem]);

  const handleDismiss = useCallback((name: string) => {
    setDismissed(prev => new Set(prev).add(name));
  }, []);

  // All hooks must run before this early return (Rules of Hooks).
  if (visibleSuggestions.length === 0) return null;

  const displaySuggestions = expanded ? visibleSuggestions : visibleSuggestions.slice(0, 5);

  const formatInterval = (days: number) => {
    if (days === 1) return t('recurring.daily', language);
    if (days === 7) return t('recurring.weekly', language);
    if (days === 14) return t('recurring.every_2_weeks', language);
    if (days === 30) return t('recurring.monthly', language);
    return t('recurring.every_n_days', language).replace('{days}', String(days));
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-[13px] font-medium text-muted-foreground uppercase tracking-[0.04em]">{t('recurring.buy_again', language)}</span>
          <span className="text-[10px] text-highlight-foreground bg-highlight font-semibold px-1.5 py-0.5 rounded-full">
            {visibleSuggestions.length}
          </span>
        </div>
        {visibleSuggestions.length > 5 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] text-foreground font-medium flex items-center gap-0.5 hover:opacity-80 transition-colors"
          >
            {expanded
              ? t('recurring.show_less', language)
              : t('recurring.more', language).replace('{count}', String(visibleSuggestions.length - 5))}
            <ChevronRight className={`w-3 h-3 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          </button>
        )}
      </div>

      {/* Horizontal scrollable chips */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 scrollbar-hide">
        <AnimatePresence mode="popLayout">
          {displaySuggestions.map((suggestion) => {
            const displayName = getLocalizedItemName(suggestion.canonicalName, language);
            const art = artForItem(suggestion.canonicalName || suggestion.displayName, suggestion.category as ItemCategory);
            const isOverdue = suggestion.overdueDays > 0;
            const isAdding = adding === suggestion.canonicalName;

            return (
              <motion.div
                key={suggestion.canonicalName}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8, x: -20 }}
                className={`glass flex-shrink-0 flex items-center gap-2 pl-1.5 pr-1.5 py-1.5 rounded-full transition-all ${
                  isOverdue ? '!border-warning/40' : ''
                }`}
              >
                <GlassTile art={art} size={32} radius={16} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate max-w-[90px]">{displayName}</p>
                  <p className={`text-[11px] whitespace-nowrap flex items-center gap-0.5 ${
                    isOverdue ? 'text-warning' : 'text-muted-foreground'
                  }`}>
                    {isOverdue ? (
                      <>
                        <AlertCircle className="w-2.5 h-2.5" />
                        {t('recurring.overdue', language).replace('{days}', String(suggestion.overdueDays))}
                      </>
                    ) : (
                      <>
                        <Clock className="w-2.5 h-2.5" />
                        {formatInterval(suggestion.avgIntervalDays)}
                      </>
                    )}
                  </p>
                </div>

                {/* Add button */}
                <button
                  onClick={() => handleAdd(suggestion)}
                  disabled={isAdding}
                  aria-label={t('recurring.add_aria', language).replace('{name}', displayName)}
                  className="w-7 h-7 rounded-full bg-[#1C1C1E] hover:opacity-90 flex items-center justify-center text-[#DCF24A] transition-colors flex-shrink-0 active:scale-90 dark:ring-1 dark:ring-white/10"
                >
                  {isAdding ? (
                    <div className="w-3 h-3 border-2 border-[#DCF24A] border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* Dismiss */}
                <button
                  onClick={() => handleDismiss(suggestion.canonicalName)}
                  aria-label={t('recurring.dismiss_aria', language).replace('{name}', displayName)}
                  className="w-6 h-6 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground/50 hover:text-muted-foreground transition-colors flex-shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
