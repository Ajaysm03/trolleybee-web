import React, { useState, useEffect, useRef } from 'react';
import { Drawer } from 'vaul';
import { Check, Minus, Plus, Loader2 } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { getDictionaryEntry, getAllUnits, getItemIcon } from '../../lib/unitDetection';
import { getLocalizedUnit, getLocalizedItemName } from '../../lib/i18n';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../../lib/types';
import type { GroceryItem, SupportedLanguage, ItemCategory } from '../../lib/types';
import { toast } from 'sonner';

interface FullEditSheetProps {
  item: GroceryItem;
  language: SupportedLanguage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

export function FullEditSheet({ item, language, open, onOpenChange, onSaved }: FullEditSheetProps) {
  const { updateItem } = useData();
  const [displayName, setDisplayName] = useState(item.display_name);
  const [quantity, setQuantity] = useState(item.quantity);
  const [unit, setUnit] = useState(item.unit);
  const [category, setCategory] = useState<ItemCategory>(item.category);
  const [price, setPrice] = useState(item.price != null ? String(item.price) : '');
  const [notes, setNotes] = useState(item.notes || '');
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Get allowed units from dictionary, fallback to all units
  const dictEntry = getDictionaryEntry(item.canonical_name);
  const allowedUnits = dictEntry?.allowed_units || getAllUnits();

  const categoryIcon = getItemIcon(item.canonical_name, item.display_name, item.category);

  // Sync state when item changes or sheet opens
  useEffect(() => {
    if (open) {
      setDisplayName(item.display_name);
      setQuantity(item.quantity);
      setUnit(item.unit);
      setCategory(item.category);
      setPrice(item.price != null ? String(item.price) : '');
      setNotes(item.notes || '');
      setTimeout(() => nameInputRef.current?.focus(), 250);
    }
  }, [item, open]);

  const incrementQty = () => setQuantity(prev => +(prev + (prev < 10 ? 0.5 : 1)).toFixed(1));
  const decrementQty = () => setQuantity(prev => Math.max(0.1, +(prev - (prev <= 10 ? 0.5 : 1)).toFixed(1)));

  const hasChanges =
    displayName !== item.display_name ||
    quantity !== item.quantity ||
    unit !== item.unit ||
    category !== item.category ||
    (price ? parseFloat(price) : undefined) !== (item.price ?? undefined) ||
    (notes || undefined) !== (item.notes || undefined);

  const handleSave = async () => {
    if (!hasChanges) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      await updateItem(item.id, item.list_id, {
        display_name: displayName,
        quantity,
        unit,
        category,
        price: price ? parseFloat(price) : undefined,
        notes: notes || undefined,
      });
      toast.success('Item updated');
      onOpenChange(false);
      onSaved?.();
    } catch {
      toast.error('Failed to update item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/30 z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="bg-card rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col">
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="sr-only">Edit Item</Drawer.Title>

            <div className="overflow-y-auto flex-1 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {/* Header */}
              <div className="flex items-center gap-3 mb-5 pt-1">
                <span className="text-2xl">{categoryIcon}</span>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-semibold text-foreground">Edit Item</h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {getLocalizedItemName(item.canonical_name, language) || item.display_name}
                  </p>
                </div>
              </div>

              {/* Name field */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">Name</label>
                <input
                  ref={nameInputRef}
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all text-sm"
                />
              </div>

              {/* Quantity stepper */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">Quantity</label>
                <div className="flex items-center justify-center gap-4">
                  <button
                    onClick={decrementQty}
                    className="w-10 h-10 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors active:scale-95"
                  >
                    <Minus className="w-4 h-4 text-foreground" />
                  </button>
                  <input
                    type="number"
                    value={quantity}
                    onChange={e => setQuantity(Math.max(0.1, parseFloat(e.target.value) || 0.1))}
                    min="0.1"
                    step="0.1"
                    className="w-20 text-center text-xl font-bold text-foreground border-b-2 border-primary outline-none bg-transparent py-1"
                  />
                  <button
                    onClick={incrementQty}
                    className="w-10 h-10 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors active:scale-95"
                  >
                    <Plus className="w-4 h-4 text-foreground" />
                  </button>
                </div>
              </div>

              {/* Unit selector */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">Unit</label>
                <div className="flex flex-wrap gap-2">
                  {allowedUnits.map(u => (
                    <button
                      key={u}
                      onClick={() => setUnit(u)}
                      className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition-all ${
                        unit === u
                          ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20 dark:shadow-primary/20'
                          : 'bg-muted text-muted-foreground hover:bg-muted/80'
                      }`}
                    >
                      {getLocalizedUnit(u, language)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category selector */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">Category</label>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.entries(CATEGORY_LABELS) as [ItemCategory, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setCategory(key)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                        category === key
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-muted text-muted-foreground hover:bg-muted/80'
                      }`}
                    >
                      <span className="text-sm">{CATEGORY_ICONS[key]}</span>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Price */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">Price (optional)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                    &#8377;
                  </span>
                  <input
                    type="number"
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    min="0"
                    step="0.01"
                    className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all text-sm"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="mb-5">
                <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">Notes (optional)</label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none text-sm"
                  rows={2}
                  placeholder="Any special notes..."
                />
              </div>

              {/* Save button */}
              <button
                onClick={handleSave}
                disabled={saving || !displayName.trim()}
                className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary-hover disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 dark:shadow-primary/20 transition-all active:scale-[0.98]"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Save Changes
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