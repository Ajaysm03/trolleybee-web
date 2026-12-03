import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from 'vaul';
import { Check, Minus, Plus, Loader2, ChevronDown, Trash2, X } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { getDictionaryEntry, getAllUnits } from '../../lib/unitDetection';
import { getLocalizedUnit, getLocalizedItemName, t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { CATEGORY_LABELS } from '../../lib/types';
import { GlassArt, GlassTile, CATEGORY_ART, artForItem } from '../glass/GlassArt';
import type { GroceryItem, SupportedLanguage, ItemCategory } from '../../lib/types';
import { toast } from 'sonner';

/** Item updates where `null` means "clear this field". */
type NullableItemUpdates = { [K in keyof GroceryItem]?: GroceryItem[K] | null };

/** Shared styles so every field in the sheet looks the same. */
const LABEL_CLASS = 'block text-[13px] font-medium text-muted-foreground mb-1.5';
const FIELD_BG = 'border border-foreground/[0.14] bg-white/80 dark:bg-white/[0.07]';
const INPUT_CLASS = `w-full h-12 px-3.5 rounded-2xl ${FIELD_BG} text-foreground text-base focus:ring-2 focus:ring-highlight outline-none transition-all`;
const SELECT_CLASS = `w-full h-12 appearance-none pl-3 pr-8 rounded-2xl ${FIELD_BG} text-foreground text-base focus:ring-2 focus:ring-highlight outline-none transition-all truncate`;

interface FullEditSheetProps {
  item: GroceryItem;
  language: SupportedLanguage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
  /** Optional: show a delete button in the header (the caller confirms and deletes). */
  onDelete?: () => void;
}

export function FullEditSheet({ item, language, open, onOpenChange, onSaved, onDelete }: FullEditSheetProps) {
  const { updateItem, lists } = useData();
  const listName = lists.find(l => l.id === item.list_id)?.name;
  const { currencySymbol } = useCurrency();
  const [displayName, setDisplayName] = useState(item.display_name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [qtyText, setQtyText] = useState(String(item.quantity));
  const [unit, setUnit] = useState(item.unit);
  const [category, setCategory] = useState<ItemCategory>(item.category);
  const [price, setPrice] = useState(item.price != null ? String(item.price) : '');
  const [notes, setNotes] = useState(item.notes || '');
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Get allowed units from dictionary, fallback to all units
  const dictEntry = getDictionaryEntry(item.canonical_name);
  const allowedUnits = dictEntry?.allowed_units || getAllUnits();
  // Make sure the item's current unit is always selectable, even if it's not in the list.
  const unitOptions = allowedUnits.includes(unit) ? allowedUnits : [unit, ...allowedUnits];

  const itemArt = artForItem(item.canonical_name || item.display_name, category);

  // Reset the form only when the sheet opens or a different item is shown.
  // (Not on every item object change — a realtime refresh would otherwise
  // wipe what the user is typing.)
  useEffect(() => {
    if (!open) return;
    setDisplayName(item.display_name);
    setQuantity(item.quantity);
    setQtyText(String(item.quantity));
    setUnit(item.unit);
    setCategory(item.category);
    setPrice(item.price != null ? String(item.price) : '');
    setNotes(item.notes || '');
    const timer = setTimeout(() => nameInputRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item.id]);

  // Stepper buttons update both the number and the text shown in the input.
  const applyQuantity = (next: number) => {
    setQuantity(next);
    setQtyText(String(next));
  };
  const incrementQty = () => applyQuantity(+(quantity + (quantity < 10 ? 0.5 : 1)).toFixed(1));
  const decrementQty = () => applyQuantity(Math.max(0.1, +(quantity - (quantity <= 10 ? 0.5 : 1)).toFixed(1)));

  // Typing: keep the raw text (so "0." or an empty field is allowed while editing),
  // and only update the real quantity when the text is a valid positive number.
  const handleQtyTextChange = (text: string) => {
    const normalized = text.replace(',', '.');
    if (normalized !== '' && !/^\d*\.?\d*$/.test(normalized)) return;
    setQtyText(normalized);
    const parsed = parseFloat(normalized);
    if (!isNaN(parsed) && parsed > 0) setQuantity(parsed);
  };

  // Empty price/notes fields mean "clear it" → null (undefined would be ignored by the server).
  const parsedPrice = price.trim() !== '' && !isNaN(parseFloat(price)) ? parseFloat(price) : null;
  const trimmedNotes = notes.trim() !== '' ? notes : null;

  const hasChanges =
    displayName !== item.display_name ||
    quantity !== item.quantity ||
    unit !== item.unit ||
    category !== item.category ||
    parsedPrice !== (item.price ?? null) ||
    trimmedNotes !== (item.notes || null);

  const handleSave = async () => {
    if (!hasChanges) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      const updates: NullableItemUpdates = {
        display_name: displayName,
        quantity,
        unit,
        category,
        price: parsedPrice,
        notes: trimmedNotes,
      };
      // null clears a field on the server.
      await updateItem(item.id, item.list_id, updates);
      toast.success(t('items.updated', language));
      onOpenChange(false);
      onSaved?.();
    } catch {
      // DataContext already showed an error toast; keep the sheet open so the user can retry.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-[rgba(28,28,30,0.22)] z-50" />
        <Drawer.Content
          className="fixed z-50 left-2 right-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:left-1/2 sm:right-auto sm:w-[460px] sm:-translate-x-1/2 outline-none"
          aria-describedby={undefined}
        >
          <div className="glass-strong rounded-[36px] shadow-[0_-10px_40px_rgba(90,46,16,0.12)] max-h-[calc(100dvh-112px)] flex flex-col">
            {/* Handle */}
            <div className="flex justify-center pt-2.5 pb-1 flex-shrink-0">
              <div className="w-10 h-[5px] rounded-full bg-foreground/20" />
            </div>

            <div className="overflow-y-auto flex-1 px-[18px] pb-[18px] flex flex-col gap-3">
              {/* Header: art · title · delete · close */}
              <div className="flex items-center gap-3 pt-1">
                <span className="flex-shrink-0" style={{ transformOrigin: '50% 90%' }}>
                  <GlassTile art={itemArt} size={58} radius={20} className="shadow-[0_8px_18px_rgba(120,70,80,0.12)]" />
                </span>
                <div className="flex-1 min-w-0">
                  <Drawer.Title className="text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground">{t('items.edit', language)}</Drawer.Title>
                  <p className="mt-0.5 text-[13px] text-muted-foreground truncate">
                    {listName || getLocalizedItemName(item.canonical_name, language) || item.display_name}
                  </p>
                </div>
                {onDelete && (
                  <button
                    type="button"
                    onClick={onDelete}
                    aria-label={t('items.delete_confirm', language).replace('{name}', item.display_name).replace('?', '')}
                    title={t('common.delete', language)}
                    className="flex-shrink-0 w-11 h-11 rounded-full border border-destructive/25 bg-white/80 dark:bg-white/10 text-destructive flex items-center justify-center hover:bg-destructive/10"
                  >
                    <Trash2 className="w-[19px] h-[19px]" />
                  </button>
                )}
                <Drawer.Close
                  aria-label={t('common.close', language)}
                  className="flex-shrink-0 w-11 h-11 rounded-full bg-foreground/[0.06] text-foreground flex items-center justify-center hover:opacity-80"
                >
                  <X className="w-[18px] h-[18px]" />
                </Drawer.Close>
              </div>

              {/* Name */}
              <div>
                <label className={LABEL_CLASS} htmlFor={`full-edit-name-${item.id}`}>{t('items.name', language)}</label>
                <input
                  id={`full-edit-name-${item.id}`}
                  ref={nameInputRef}
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              {/* Unit (104px) + Quantity stepper pill */}
              <div className="flex gap-2.5">
                <div className="w-[104px] flex-shrink-0">
                  <label className={LABEL_CLASS} htmlFor={`full-edit-unit-${item.id}`}>{t('items.unit', language)}</label>
                  <div className="relative">
                    <select
                      id={`full-edit-unit-${item.id}`}
                      value={unit}
                      onChange={e => setUnit(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      {unitOptions.map(u => (
                        <option key={u} value={u}>{getLocalizedUnit(u, language)}</option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <label className={LABEL_CLASS} htmlFor={`full-edit-qty-${item.id}`}>{t('items.quantity', language)}</label>
                  <div className={`h-12 p-0.5 rounded-full ${FIELD_BG} flex items-center justify-between`}>
                    <button
                      type="button"
                      onClick={decrementQty}
                      aria-label={t('items.decrease_quantity', language)}
                      className="w-11 h-[42px] rounded-full bg-foreground/[0.06] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Minus className="w-4 h-4 text-foreground" strokeWidth={2.4} />
                    </button>
                    <span className="flex items-baseline justify-center gap-1 min-w-0">
                      <input
                        id={`full-edit-qty-${item.id}`}
                        type="text"
                        inputMode="decimal"
                        value={qtyText}
                        onChange={e => handleQtyTextChange(e.target.value)}
                        onBlur={() => setQtyText(String(quantity))}
                        size={Math.max(1, qtyText.length)}
                        className="min-w-[1.5ch] max-w-[5ch] bg-transparent border-0 p-0 text-center text-lg font-medium text-foreground outline-none"
                      />
                      <span className="text-sm text-muted-foreground truncate">{getLocalizedUnit(unit, language)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={incrementQty}
                      aria-label={t('items.increase_quantity', language)}
                      className="w-11 h-[42px] rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Category: horizontal strip of art tiles */}
              <div>
                <span id={`full-edit-category-label-${item.id}`} className={LABEL_CLASS}>
                  {t('items.category', language)} · {CATEGORY_LABELS[category]}
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby={`full-edit-category-label-${item.id}`}
                  className="-mx-[18px] px-[18px] pt-0.5 pb-1.5 flex gap-2 overflow-x-auto scrollbar-hide"
                >
                  {(Object.keys(CATEGORY_LABELS) as ItemCategory[]).map(key => {
                    const selected = key === category;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setCategory(key)}
                        className={`flex-shrink-0 w-[66px] h-20 pt-1.5 pb-1 px-0.5 rounded-[20px] flex flex-col items-center justify-between transition-colors ${
                          selected
                            ? 'border-2 border-foreground bg-white/95 dark:bg-white/15'
                            : 'border border-[var(--glass-border)] bg-white/50 dark:bg-white/5 hover:bg-white/70'
                        }`}
                      >
                        <GlassArt art={CATEGORY_ART[key] ?? 'box'} size={42} />
                        <span className="text-[11px] font-medium text-foreground truncate max-w-[60px]">{CATEGORY_LABELS[key]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price (line total) */}
              <div>
                <label className={LABEL_CLASS} htmlFor={`full-edit-price-${item.id}`}>{t('items.price_optional', language)}</label>
                <div className={`h-12 px-3.5 rounded-2xl ${FIELD_BG} flex items-center gap-1.5 focus-within:ring-2 focus-within:ring-highlight`}>
                  <span aria-hidden="true" className="text-base text-muted-foreground">{currencySymbol}</span>
                  <input
                    id={`full-edit-price-${item.id}`}
                    type="number"
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    min="0"
                    step="0.01"
                    className="flex-1 min-w-0 h-11 bg-transparent border-0 p-0 text-base text-foreground outline-none"
                    placeholder="0.00"
                  />
                  <span className="text-xs text-muted-foreground whitespace-nowrap">{quantity} {getLocalizedUnit(unit, language)}</span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className={LABEL_CLASS} htmlFor={`full-edit-notes-${item.id}`}>{t('items.notes_optional', language)}</label>
                <textarea
                  id={`full-edit-notes-${item.id}`}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className={`w-full h-16 px-3.5 py-2.5 rounded-2xl ${FIELD_BG} text-foreground text-[15px] leading-[1.4] focus:ring-2 focus:ring-highlight outline-none transition-all resize-none`}
                  rows={2}
                  placeholder={t('items.notes_placeholder', language)}
                />
              </div>

              {/* Save */}
              <button
                onClick={handleSave}
                disabled={saving || !displayName.trim()}
                className="mt-1 h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 flex items-center justify-between text-base font-medium hover:opacity-90 disabled:opacity-60 transition-all active:scale-[0.98]"
              >
                {saving ? t('items.saving', language) : t('items.save_changes', language)}
                <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                  {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" strokeWidth={2.2} />}
                </span>
              </button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
