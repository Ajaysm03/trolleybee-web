import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from 'vaul';
import { Check, Minus, Plus } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { getDictionaryEntry, getAllUnits } from '../../lib/unitDetection';
import { getLocalizedUnit, t } from '../../lib/i18n';
import type { GroceryItem, SupportedLanguage } from '../../lib/types';
import { toast } from 'sonner';

interface InlineEditSheetProps {
  item: GroceryItem;
  language: SupportedLanguage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InlineEditSheet({ item, language, open, onOpenChange }: InlineEditSheetProps) {
  const { updateItem } = useData();
  const [quantity, setQuantity] = useState(item.quantity);
  const [unit, setUnit] = useState(item.unit);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Get allowed units from dictionary, fallback to all units
  const dictEntry = getDictionaryEntry(item.canonical_name);
  const allowedUnits = dictEntry?.allowed_units || getAllUnits();

  // Reset the form only when the sheet opens (or a different item is shown),
  // so a realtime refresh of the item doesn't wipe what the user is typing.
  useEffect(() => {
    if (!open) return;
    setQuantity(item.quantity);
    setUnit(item.unit);
    const timer = setTimeout(() => inputRef.current?.select(), 200);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item.id]);

  const handleSave = async () => {
    if (quantity === item.quantity && unit === item.unit) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      await updateItem(item.id, item.list_id, { quantity, unit });
      toast.success(t('items.updated', language));
      onOpenChange(false);
    } catch {
      // DataContext already showed an error toast; keep the sheet open so the user can retry.
    } finally {
      setSaving(false);
    }
  };

  const incrementQty = () => setQuantity(prev => +(prev + (prev < 10 ? 0.5 : 1)).toFixed(1));
  const decrementQty = () => setQuantity(prev => Math.max(0.1, +(prev - (prev <= 10 ? 0.5 : 1)).toFixed(1)));

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="glass-strong rounded-t-[28px] shadow-2xl pb-[env(safe-area-inset-bottom)]">
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="sr-only">{t('items.edit_quantity', language)}</Drawer.Title>

            <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {/* Title */}
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-display text-2xl text-foreground">
                  {t('items.edit_quantity', language)}
                </h3>
                <span className="text-sm text-muted-foreground">{item.display_name}</span>
              </div>

              {/* Quantity stepper */}
              <div className="flex items-center justify-center gap-4 mb-5">
                <button
                  onClick={decrementQty}
                  aria-label={t('items.decrease_quantity', language)}
                  className="w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-highlight/40 flex items-center justify-center transition-colors active:scale-95"
                >
                  <Minus className="w-5 h-5 text-foreground" />
                </button>
                <input
                  ref={inputRef}
                  type="number"
                  value={quantity}
                  onChange={e => setQuantity(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                  min="0.1"
                  step="0.1"
                  aria-label={t('items.quantity', language)}
                  className="w-24 text-center font-display text-4xl text-foreground border-b-2 border-highlight outline-none bg-transparent py-1"
                />
                <button
                  onClick={incrementQty}
                  aria-label={t('items.increase_quantity', language)}
                  className="w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-highlight/40 flex items-center justify-center transition-colors active:scale-95"
                >
                  <Plus className="w-5 h-5 text-foreground" />
                </button>
              </div>

              {/* Unit selector */}
              <div className="mb-5">
                <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">{t('items.unit', language)}</label>
                <div className="flex flex-wrap gap-2">
                  {allowedUnits.map(u => (
                    <button
                      key={u}
                      onClick={() => setUnit(u)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                        unit === u
                          ? 'bg-highlight text-highlight-foreground shadow-sm'
                          : 'glass-tile bg-[var(--glass-tile)] text-foreground/80 hover:text-foreground'
                      }`}
                    >
                      {getLocalizedUnit(u, language)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Save button */}
              <button
                onClick={handleSave}
                disabled={saving}
                className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98]"
              >
                <Check className="w-4 h-4" />
                {saving ? t('items.saving', language) : t('items.save_changes', language)}
              </button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}