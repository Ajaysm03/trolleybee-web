import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { getAllUnits } from '../../lib/unitDetection';
import { CATEGORY_LABELS } from '../../lib/types';
import { GlassArt, CATEGORY_ART } from '../glass/GlassArt';
import type { GroceryItem, ItemCategory } from '../../lib/types';
import { toast } from 'sonner';

interface ItemEditDialogProps {
  item: GroceryItem;
  onClose: () => void;
}

export function ItemEditDialog({ item, onClose }: ItemEditDialogProps) {
  const { updateItem } = useData();
  const [displayName, setDisplayName] = useState(item.display_name);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [unit, setUnit] = useState(item.unit);
  const [category, setCategory] = useState<ItemCategory>(item.category);
  const [brand, setBrand] = useState(item.brand || '');
  const [price, setPrice] = useState(item.price != null ? String(item.price) : '');
  const [notes, setNotes] = useState(item.notes || '');
  const [saving, setSaving] = useState(false);

  const units = getAllUnits();

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateItem(item.id, item.list_id, {
        display_name: displayName,
        quantity: parseFloat(quantity) || 1,
        unit,
        category,
        brand: brand || undefined,
        price: price ? parseFloat(price) : undefined,
        notes: notes || undefined,
      });
      toast.success('Item updated');
      onClose();
    } catch (err) {
      toast.error('Failed to update item');
    } finally {
      setSaving(false);
    }
  };

  // Close on escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="glass-strong rounded-[28px] shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 pb-3">
          <h3 className="font-display text-2xl text-foreground">Edit Item</h3>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] hover:opacity-80">
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Form */}
        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Name</label>
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Quantity</label>
              <input
                type="number"
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                min="0"
                step="0.1"
                className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Unit</label>
              <select
                value={unit}
                onChange={e => setUnit(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
              >
                {units.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Category</label>
            <div className="relative">
            <select
              value={category}
              onChange={e => setCategory(e.target.value as ItemCategory)}
              className="w-full pl-11 pr-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
            >
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
            <GlassArt art={CATEGORY_ART[category] ?? 'box'} size={26} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Brand (optional)</label>
            <input
              type="text"
              value={brand}
              onChange={e => setBrand(e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
              placeholder="e.g. Amul"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Price (optional)</label>
            <input
              type="number"
              value={price}
              onChange={e => setPrice(e.target.value)}
              min="0"
              step="0.01"
              className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none"
              placeholder="0.00"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground/80 mb-1">Notes (optional)</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full px-3 py-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none resize-none"
              rows={2}
              placeholder="Any special notes..."
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-5 pt-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground hover:opacity-80 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 py-3 px-4 rounded-full bg-primary text-primary-foreground font-medium hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}