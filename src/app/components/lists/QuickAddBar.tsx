import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { parseGroceryInput } from '../../lib/unitDetection';
import { getLocalizedItemName, t } from '../../lib/i18n';
import { useData } from '../../lib/DataContext';
import { toast } from 'sonner';
import type { SupportedLanguage, GroceryItem } from '../../lib/types';
import { getSuggestions, SmartSuggestionsDropdown } from './SmartSuggestions';
import type { Suggestion } from './SmartSuggestions';

interface QuickAddBarProps {
  listId: string;
  language: SupportedLanguage;
  placeholder?: string;
  allItems?: GroceryItem[];
  onItemAdded?: () => void;
}

export function QuickAddBar({
  listId,
  language,
  placeholder,
  allItems = [],
  onItemAdded,
}: QuickAddBarProps) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { addItem, addItems } = useData();
  // Ref guard so a fast double-tap/Enter can't submit twice before `loading` re-renders.
  const submittingRef = useRef(false);

  const suggestions = useMemo(
    () => getSuggestions(text, allItems, language, 6),
    [text, allItems, language]
  );

  // Close suggestions when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || loading || submittingRef.current) return;

    const parsed = parseGroceryInput(text.trim());
    if (parsed.length === 0) {
      // Nothing recognisable — don't call the API or claim we added 0 items.
      toast.error(t('items.nothing_to_add', language));
      inputRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setShowSuggestions(false);
    try {
      if (parsed.length === 1) {
        const p = parsed[0];
        await addItem(listId, {
          canonical_name: p.canonical_name,
          display_name: getLocalizedItemName(p.canonical_name, language),
          quantity: p.quantity,
          unit: p.unit,
          category: p.category,
        });
      } else {
        await addItems(
          listId,
          parsed.map(p => ({
            canonical_name: p.canonical_name,
            display_name: getLocalizedItemName(p.canonical_name, language),
            quantity: p.quantity,
            unit: p.unit,
            category: p.category,
          }))
        );
      }

      setText('');
      toast.success(
        parsed.length === 1
          ? t('items.added_one', language)
          : t('items.added_many', language).replace('{count}', String(parsed.length))
      );
      onItemAdded?.();
    } catch (err: any) {
      // Error toast already shown by DataContext; keep the text so the user can retry.
      console.error('Quick add error:', err);
    } finally {
      submittingRef.current = false;
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleSuggestionSelect = useCallback(async (suggestion: Suggestion) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setShowSuggestions(false);
    setLoading(true);
    try {
      await addItem(listId, {
        canonical_name: suggestion.canonicalName,
        display_name: suggestion.name,
        quantity: suggestion.defaultQuantity || 1,
        unit: suggestion.defaultUnit || 'pieces',
        category: (suggestion.category as any) || 'other',
      });
      setText('');
      toast.success(t('items.added_name', language).replace('{name}', suggestion.name));
      onItemAdded?.();
    } catch (err) {
      console.error('Suggestion add error:', err);
    } finally {
      submittingRef.current = false;
      setLoading(false);
      inputRef.current?.focus();
    }
  }, [listId, addItem, onItemAdded, language]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setText(e.target.value);
    setShowSuggestions(e.target.value.length >= 1);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Smart suggestions dropdown */}
      <SmartSuggestionsDropdown
        suggestions={suggestions}
        onSelect={handleSuggestionSelect}
        visible={showSuggestions && text.length >= 1}
      />

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="flex-1 relative">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={handleInputChange}
            onFocus={() => text.length >= 1 && setShowSuggestions(true)}
            placeholder={placeholder ?? t('items.quick_add_placeholder', language)}
            aria-label={t('items.quick_add_label', language)}
            aria-busy={loading}
            className="w-full pl-4 pr-4 py-3 rounded-xl border border-border bg-card text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all text-sm shadow-sm"
            enterKeyHint="done"
            data-quick-add
          />
        </div>
        <button
          type="submit"
          disabled={!text.trim() || loading}
          aria-label={t('items.add_submit', language)}
          className="flex-shrink-0 w-12 h-12 flex items-center justify-center rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-md active:scale-95"
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Plus className="w-5 h-5" />
          )}
        </button>
      </form>
    </div>
  );
}