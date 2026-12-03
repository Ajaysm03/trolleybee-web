import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from 'vaul';
import { Check, Minus, Plus, Loader2, ChevronDown } from 'lucide-react';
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
const LABEL_CLASS = 'block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide';
const SELECT_CLASS =
  'w-full h-11 appearance-none pl-3.5 pr-9 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none transition-all text-sm truncate';

interface FullEditSheetProps {
  item: GroceryItem;
  language: SupportedLanguage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

export function FullEditSheet({ item, language, open, onOpenChange, onSaved }: FullEditSheetProps) {
  const { updateItem } = useData();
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
        <Drawer.Overlay className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="glass-strong rounded-t-[28px] shadow-2xl pb-[env(safe-area-inset-bottom)] max-h-[85dvh] flex flex-col">
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="sr-only">{t('items.edit', language)}</Drawer.Title>

            <div className="overflow-y-auto flex-1 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {/* Header */}
              <div className="flex items-center gap-3 mb-4 pt-1">
                <GlassTile art={itemArt} size={48} />
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-2xl leading-tight text-foreground">{t('items.edit', language)}</h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {getLocalizedItemName(item.canonical_name, language) || item.display_name}
                  </p>
                </div>
              </div>

              {/* Name field */}
              <div className="mb-4">
                <label className={LABEL_CLASS} htmlFor={`full-edit-name-${item.id}`}>{t('items.name', language)}</label>
                <input
                  id={`full-edit-name-${item.id}`}
                  ref={nameInputRef}
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none transition-all text-sm"
                />
              </div>

              {/* Unit (left) + Quantity stepper (right) on one row */}
              <div className="mb-4 flex items-end gap-3">
                {/* Unit: native select — compact, never overflows, opens the OS picker on phones */}
                <div className="flex-1 min-w-0">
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
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </div>

                {/* Quantity: − value + */}
                <div className="flex-shrink-0">
                  <label className={LABEL_CLASS} htmlFor={`full-edit-qty-${item.id}`}>{t('items.quantity', language)}</label>
                  <div className="flex items-center gap-1 h-11">
                    <button
                      type="button"
                      onClick={decrementQty}
                      aria-label={t('items.decrease_quantity', language)}
                      className="w-10 h-10 rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-highlight/40 flex items-center justify-center transition-colors active:scale-95"
                    >
                      <Minus className="w-4 h-4 text-foreground" />
                    </button>
                    <input
                      id={`full-edit-qty-${item.id}`}
                      type="text"
                      inputMode="decimal"
                      value={qtyText}
                      onChange={e => handleQtyTextChange(e.target.value)}
                      onBlur={() => setQtyText(String(quantity))}
                      className="w-14 h-11 text-center font-display text-xl text-foreground rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] focus:ring-2 focus:ring-highlight outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={incrementQty}
                      aria-label={t('items.increase_quantity', language)}
                      className="w-10 h-10 rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-highlight/40 flex items-center justify-center transition-colors active:scale-95"
                    >
                      <Plus className="w-4 h-4 text-foreground" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Category: native select with emoji + label */}
              <div className="mb-4">
                <label className={LABEL_CLASS} htmlFor={`full-edit-category-${item.id}`}>{t('items.category', language)}</label>
                <div className="relative">
                  <select
                    id={`full-edit-category-${item.id}`}
                    value={category}
                    onChange={e => setCategory(e.target.value as ItemCategory)}
                    className={`${SELECT_CLASS} !pl-11`}
                  >
                    {(Object.keys(CATEGORY_LABELS) as ItemCategory[]).map(key => (
                      <option key={key} value={key}>
                        {CATEGORY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                  <GlassArt art={CATEGORY_ART[category] ?? 'box'} size={26} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
                </div>
              </div>

              {/* Price */}
              <div className="mb-4">
                <label className={LABEL_CLASS} htmlFor={`full-edit-price-${item.id}`}>{t('items.price_optional', language)}</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                    {currencySymbol}
                  </span>
                  <input
                    id={`full-edit-price-${item.id}`}
                    type="number"
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    min="0"
                    step="0.01"
                    className={`w-full ${currencySymbol.length > 1 ? 'pl-14' : 'pl-8'} pr-3.5 h-11 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none transition-all text-sm`}
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="mb-5">
                <label className={LABEL_CLASS} htmlFor={`full-edit-notes-${item.id}`}>{t('items.notes_optional', language)}</label>
                <textarea
                  id={`full-edit-notes-${item.id}`}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none transition-all resize-none text-sm"
                  rows={2}
                  placeholder={t('items.notes_placeholder', language)}
                />
              </div>

              {/* Save button */}
              <button
                onClick={handleSave}
                disabled={saving || !displayName.trim()}
                className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98]"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('items.saving', language)}
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    {t('items.save_changes', language)}
                  </>
                )}
              </button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}