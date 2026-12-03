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
        <Drawer.Overlay className="fixed inset-0 bg-[rgba(28,28,30,0.22)] z-50" />
        <Drawer.Content
          className="fixed z-50 left-2 right-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:left-1/2 sm:right-auto sm:w-[440px] sm:-translate-x-1/2 outline-none"
          aria-describedby={undefined}
        >
          <div className="glass-strong rounded-[36px] shadow-[0_-10px_40px_rgba(90,46,16,0.12)]">
            {/* Handle */}
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-[5px] rounded-full bg-foreground/20" />
            </div>

            <Drawer.Title className="sr-only">{t('items.edit_quantity', language)}</Drawer.Title>

            <div className="px-[18px] pb-[18px]">
              {/* Title */}
              <div className="flex items-baseline justify-between gap-3 mb-4 pt-1">
                <h3 className="text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground">
                  {t('items.edit_quantity', language)}
                </h3>
                <span className="text-[13px] text-muted-foreground truncate">{item.display_name}</span>
              </div>

              {/* Quantity stepper */}
              <div className="h-14 p-1 mb-4 rounded-full border border-foreground/[0.14] bg-white/80 dark:bg-white/[0.07] flex items-center justify-between">
                <button
                  onClick={decrementQty}
                  aria-label={t('items.decrease_quantity', language)}
                  className="w-12 h-12 rounded-full bg-foreground/[0.06] flex items-center justify-center transition-transform active:scale-95"
                >
                  <Minus className="w-5 h-5 text-foreground" strokeWidth={2.4} />
                </button>
                <input
                  ref={inputRef}
                  type="number"
                  value={quantity}
                  onChange={e => setQuantity(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                  min="0.1"
                  step="0.1"
                  aria-label={t('items.quantity', language)}
                  className="w-28 text-center text-3xl font-light tracking-[-0.02em] text-foreground outline-none bg-transparent"
                />
                <button
                  onClick={incrementQty}
                  aria-label={t('items.increase_quantity', language)}
                  className="w-12 h-12 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center transition-transform active:scale-95"
                >
                  <Plus className="w-5 h-5" strokeWidth={2.4} />
                </button>
              </div>

              {/* Unit selector */}
              <div className="mb-5">
                <label className="block text-[13px] font-medium text-muted-foreground mb-2">{t('items.unit', language)}</label>
                <div className="flex flex-wrap gap-2">
                  {allowedUnits.map(u => (
                    <button
                      key={u}
                      onClick={() => setUnit(u)}
                      aria-pressed={unit === u}
                      className={`h-10 px-4 rounded-full text-sm font-medium transition-all ${
                        unit === u
                          ? 'bg-foreground text-background'
                          : 'bg-white/80 dark:bg-white/10 border border-foreground/10 text-foreground'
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
                className="w-full h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 flex items-center justify-between text-base font-medium hover:opacity-90 disabled:opacity-60 transition-all active:scale-[0.98]"
              >
                {saving ? t('items.saving', language) : t('items.save_changes', language)}
                <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                  <Check className="w-5 h-5" strokeWidth={2.2} />
                </span>
              </button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}