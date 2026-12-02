import React, { useState, useRef, useCallback } from 'react';
import { Check, MoreHorizontal, Pencil, Trash2, User, Clock } from 'lucide-react';
import {
  getLocalizedItemName,
  getLocalizedUnit,
  hasLocalizedItemName,
  isDictionaryItemName,
  t,
} from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import type { GroceryItem, SupportedLanguage } from '../../lib/types';
import { getItemIcon } from '../../lib/unitDetection';
import { useData } from '../../lib/DataContext';
import { motion, AnimatePresence } from 'motion/react';
import { InlineEditSheet } from './InlineEditSheet';
import { FullEditSheet } from './FullEditSheet';
import { NutritionBadge } from './NutritionBadge';

interface GroceryItemRowProps {
  item: GroceryItem;
  language: SupportedLanguage;
  onEdit?: (item: GroceryItem) => void;
}

function expiryBadge(expiresAt: string, language: SupportedLanguage): { label: string; color: string } | null {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(expiresAt);
  exp.setHours(0, 0, 0, 0);
  const diffDays = Math.round((exp.getTime() - now.getTime()) / 86400000);
  if (diffDays < 0) return { label: t('items.expired', language), color: 'text-gray-500 border-gray-300 dark:border-gray-600' };
  if (diffDays === 0) return { label: t('items.expires_today', language), color: 'text-red-600 border-red-300 dark:border-red-700' };
  if (diffDays <= 3) {
    return {
      label: t('items.days_left', language).replace('{days}', String(diffDays)),
      color: diffDays === 1 ? 'text-red-600 border-red-300 dark:border-red-700' : 'text-orange-600 border-orange-300 dark:border-orange-700',
    };
  }
  return null;
}

function timeAgo(dateStr: string, language: SupportedLanguage): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('time.just_now', language);
  if (mins < 60) return t('time.minutes_ago', language).replace('{n}', String(mins));
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('time.hours_ago', language).replace('{n}', String(hrs));
  const days = Math.floor(hrs / 24);
  if (days < 7) return t('time.days_ago', language).replace('{n}', String(days));
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Pick the name to show for an item, in order of preference:
 * 1. a server-provided translation for the viewer's language
 * 2. the item's display_name, if the user renamed it (differs from the canonical/dictionary name)
 * 3. the dictionary's localized name, when the dictionary knows this item
 * 4. the item's display_name
 */
function resolveDisplayName(item: GroceryItem, language: SupportedLanguage): string {
  const translated = (item as GroceryItem & { display_name_translations?: Partial<Record<SupportedLanguage, string>> })
    .display_name_translations?.[language];
  if (translated) return translated;
  if (item.display_name && !isDictionaryItemName(item.canonical_name, item.display_name)) {
    return item.display_name;
  }
  if (hasLocalizedItemName(item.canonical_name)) {
    return getLocalizedItemName(item.canonical_name, language);
  }
  return item.display_name || item.canonical_name;
}

const SWIPE_THRESHOLD = 80;
const MAX_SWIPE = 120;

export const GroceryItemRow = React.forwardRef<HTMLDivElement, GroceryItemRowProps>(
  function GroceryItemRow({ item, language, onEdit }, ref) {
    const { togglePurchased, deleteItem, getMemberName } = useData();
    const { currency } = useCurrency();
    const [showMenu, setShowMenu] = useState(false);
    const [showInlineEdit, setShowInlineEdit] = useState(false);
    const [showFullEdit, setShowFullEdit] = useState(false);
    const [swiping, setSwiping] = useState(false);
    const [swipeX, setSwipeX] = useState(0);       // > 0 means swiped left (delete)
    const [swipeRightX, setSwipeRightX] = useState(0); // > 0 means swiped right (edit)
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [justEdited, setJustEdited] = useState(false);
    const touchStartX = useRef(0);
    const touchStartY = useRef(0);
    const isHorizontalSwipe = useRef(false);
    const swipeDirection = useRef<'left' | 'right' | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    const displayName = resolveDisplayName(item, language);
    const displayUnit = getLocalizedUnit(item.unit, language);
    const categoryIcon = getItemIcon(item.canonical_name, item.display_name, item.category) || '📦';

    // Resolve display names: use getMemberName for "Former Member" support
    const resolvedCreatorName = item.created_by ? getMemberName(item.created_by) : item.created_by_name || '';
    const resolvedPurchaserName = item.purchased_by ? getMemberName(item.purchased_by) : item.purchased_by_name || '';

    const handleToggle = useCallback(() => {
      // DataContext shows its own error toast on failure.
      togglePurchased(item.id, item.list_id).catch(() => {});
    }, [item.id, item.list_id, togglePurchased]);

    const handleDelete = useCallback(() => {
      setShowDeleteConfirm(true);
      setShowMenu(false);
    }, []);

    const confirmDelete = useCallback(async () => {
      setShowDeleteConfirm(false);
      try {
        await deleteItem(item.id, item.list_id);
      } catch {
        // DataContext already showed an error toast.
      }
    }, [item.id, item.list_id, deleteItem]);

    const handleOpenFullEdit = useCallback(() => {
      setShowMenu(false);
      setShowFullEdit(true);
    }, []);

    const handleFullEditSaved = useCallback(() => {
      setJustEdited(true);
      setTimeout(() => setJustEdited(false), 1200);
    }, []);

    // Bidirectional swipe
    const handleTouchStart = useCallback((e: React.TouchEvent) => {
      touchStartX.current = e.touches[0].clientX;
      touchStartY.current = e.touches[0].clientY;
      isHorizontalSwipe.current = false;
      swipeDirection.current = null;
      setSwiping(true);
    }, []);

    const handleTouchMove = useCallback((e: React.TouchEvent) => {
      if (!swiping) return;
      const dx = touchStartX.current - e.touches[0].clientX; // positive = finger moved left
      const dy = Math.abs(touchStartY.current - e.touches[0].clientY);

      // Determine if horizontal swipe (only decide once per gesture)
      if (!isHorizontalSwipe.current && (Math.abs(dx) > 10 || dy > 10)) {
        isHorizontalSwipe.current = Math.abs(dx) > dy;
        if (isHorizontalSwipe.current) {
          swipeDirection.current = dx > 0 ? 'left' : 'right';
        }
      }

      if (!isHorizontalSwipe.current) return;

      if (swipeDirection.current === 'left' && dx > 0) {
        // Swiping left → delete
        setSwipeX(Math.min(dx, MAX_SWIPE));
        setSwipeRightX(0);
      } else if (swipeDirection.current === 'right' && dx < 0) {
        // Swiping right → edit
        setSwipeRightX(Math.min(Math.abs(dx), MAX_SWIPE));
        setSwipeX(0);
      }
    }, [swiping]);

    const handleTouchEnd = useCallback(() => {
      if (swipeX > SWIPE_THRESHOLD) {
        setShowDeleteConfirm(true);
      }
      if (swipeRightX > SWIPE_THRESHOLD) {
        setShowFullEdit(true);
      }
      setSwipeX(0);
      setSwipeRightX(0);
      setSwiping(false);
      isHorizontalSwipe.current = false;
      swipeDirection.current = null;
    }, [swipeX, swipeRightX]);

    // Tap on quantity/unit to open inline edit
    const handleQuantityTap = useCallback((e: React.MouseEvent) => {
      e.stopPropagation();
      setShowInlineEdit(true);
    }, []);

    // Close menu when clicking outside
    React.useEffect(() => {
      const handler = (e: MouseEvent) => {
        if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
          setShowMenu(false);
        }
      };
      if (showMenu) document.addEventListener('mousedown', handler);
      return () => document.removeEventListener('mousedown', handler);
    }, [showMenu]);

    const isPurchased = item.is_purchased;

    // Compute translation: positive = right, negative = left
    const translateX = swipeRightX > 0 ? swipeRightX : -swipeX;

    return (
      <>
        {/* Swipe background layer (sits behind the card) */}
        <div className="relative">
          {/* Edit background (left side, revealed on swipe right) */}
          {swipeRightX > 0 && (
            <div className="absolute inset-y-0 left-0 flex items-center pl-5 pointer-events-none rounded-2xl overflow-hidden"
              style={{ width: `${swipeRightX}px` }}
            >
              <div className={`flex items-center gap-1.5 text-sm font-medium transition-colors ${
                swipeRightX > SWIPE_THRESHOLD ? 'text-primary' : 'text-muted-foreground'
              }`}>
                <Pencil className="w-4 h-4" />
                {swipeRightX > SWIPE_THRESHOLD ? t('voice.edit', language) : ''}
              </div>
            </div>
          )}

          {/* Delete background (right side, revealed on swipe left) */}
          {swipeX > 0 && (
            <div className="absolute inset-y-0 right-0 flex items-center justify-end pr-5 pointer-events-none rounded-2xl overflow-hidden"
              style={{ width: `${swipeX}px` }}
            >
              <div className={`flex items-center gap-1.5 text-sm font-medium transition-colors ${
                swipeX > SWIPE_THRESHOLD ? 'text-red-500' : 'text-muted-foreground'
              }`}>
                {swipeX > SWIPE_THRESHOLD ? t('common.delete', language) : ''}
                <Trash2 className="w-4 h-4" />
              </div>
            </div>
          )}

          {/* The actual card */}
          <motion.div
            ref={ref}
            layout
            initial={{ opacity: 0, y: -20, scale: 0.97 }}
            animate={{
              opacity: isPurchased ? 0.6 : 1,
              y: 0,
              scale: 1,
              x: translateX,
            }}
            exit={{ opacity: 0, x: -200, scale: 0.9 }}
            transition={{
              layout: { type: 'spring', stiffness: 500, damping: 35 },
              opacity: { duration: 0.3 },
              x: swiping ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 30 },
            }}
            className={`group relative flex items-center gap-3 p-3.5 rounded-2xl transition-colors ${
              justEdited
                ? 'ring-2 ring-primary/50 bg-primary/10 dark:bg-primary/10'
                : isPurchased
                  ? 'bg-muted/50'
                  : 'bg-card shadow-[0_1px_4px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.2)] hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:bg-primary/5 dark:hover:bg-primary/5'
            }`}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Check button */}
            <motion.button
              onClick={handleToggle}
              aria-pressed={isPurchased}
              aria-label={(isPurchased ? t('items.mark_not_purchased', language) : t('items.mark_purchased', language)).replace('{name}', displayName)}
              // after:-inset-2.5 = a 44px invisible tap area around the 28px circle (measured inside the 2px border)
              className={`relative after:absolute after:content-[''] after:-inset-2.5 flex-shrink-0 w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all ${
                isPurchased
                  ? 'bg-green-500 border-green-500'
                  : 'border-muted-foreground/30 hover:border-primary hover:bg-primary/10 dark:hover:bg-primary/10'
              }`}
              whileTap={{ scale: 0.85 }}
            >
              <AnimatePresence mode="wait">
                {isPurchased && (
                  <motion.div
                    key="check"
                    initial={{ scale: 0, rotate: -45 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                  >
                    <Check className="w-4 h-4 text-white" />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.button>

            {/* Category icon */}
            <span className="text-lg flex-shrink-0">{categoryIcon}</span>

            {/* Item info */}
            <div className="flex-1 min-w-0">
              <div className={`flex items-center gap-1.5 font-medium text-sm leading-tight ${
                isPurchased ? 'line-through text-muted-foreground' : 'text-foreground'
              }`}>
                <span className="min-w-0 break-words">{displayName}</span>
                {!isPurchased && (
                  <NutritionBadge canonicalName={item.canonical_name} />
                )}
                {isPurchased && item.expires_at && (() => {
                  const badge = expiryBadge(item.expires_at, language);
                  if (!badge) return null;
                  return (
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badge.color}`}>
                      {badge.label}
                    </span>
                  );
                })()}
              </div>

              {/* Tappable quantity/unit */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                <button
                  onClick={handleQuantityTap}
                  aria-label={t('items.edit_quantity_of', language).replace('{name}', displayName)}
                  className={`relative after:absolute after:content-[''] after:-inset-y-2.5 after:-inset-x-1 inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-md transition-colors ${
                    isPurchased
                      ? 'text-muted-foreground'
                      : 'text-primary bg-primary/10 dark:bg-primary/10 hover:bg-primary/15 dark:hover:bg-primary/20 active:bg-primary/25 dark:active:bg-primary/30'
                  }`}
                >
                  <span className="font-semibold">{item.quantity}</span>
                  <span>{displayUnit}</span>
                </button>
                {item.brand && (
                  <span className="text-xs text-muted-foreground">| {item.brand}</span>
                )}
                {item.price != null && item.price > 0 && (
                  <span className="text-xs text-green-600 dark:text-green-400 font-semibold">{formatCurrency(item.price, currency)}</span>
                )}
              </div>

              {/* Added by + time ago */}
              {/* Each phrase stays on one line; the row wraps between phrases on narrow screens */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
                {(item.created_by || item.created_by_name) && (
                  <span className="text-[11px] text-muted-foreground flex items-center gap-0.5 whitespace-nowrap">
                    <User className="w-2.5 h-2.5" />
                    {resolvedCreatorName}
                    {item.created_at && (
                      <>
                        <Clock className="w-2.5 h-2.5 ml-1" />
                        {timeAgo(item.created_at, language)}
                      </>
                    )}
                  </span>
                )}
                {isPurchased && (item.purchased_by || item.purchased_by_name) && (
                  <span className="text-[11px] text-green-600 dark:text-green-400 flex items-center gap-0.5 whitespace-nowrap">
                    <Check className="w-2.5 h-2.5" />
                    {resolvedPurchaserName}
                    {item.purchased_at && (
                      <span className="ml-0.5">{timeAgo(item.purchased_at, language)}</span>
                    )}
                  </span>
                )}
              </div>
            </div>

            {/* Notes indicator */}
            {item.notes && (
              <span className="text-[11px] text-primary bg-primary/10 dark:bg-primary/10 px-2 py-0.5 rounded-full flex-shrink-0 font-medium">
                {t('items.note_badge', language)}
              </span>
            )}

            {/* Actions */}
            <div className="relative flex-shrink-0" ref={menuRef}>
              <button
                onClick={() => setShowMenu(!showMenu)}
                aria-label={t('items.options', language).replace('{name}', displayName)}
                aria-expanded={showMenu}
                aria-haspopup="menu"
                // Always visible on phones/touch screens and on keyboard focus; on
                // wide mouse-driven screens it fades in when the row is hovered/focused.
                className={`p-2.5 -m-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-all opacity-100 focus-visible:opacity-100 ${
                  showMenu ? '' : 'sm:pointer-fine:[.group:not(:hover):not(:focus-within)_&]:opacity-0'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {showMenu && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-10 bg-card rounded-xl shadow-xl border border-border py-1 z-20 min-w-[160px]"
                  >
                    <button
                      onClick={handleOpenFullEdit}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" /> {t('voice.edit', language)}
                    </button>
                    <button
                      onClick={handleDelete}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" /> {t('common.delete', language)}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>

        {/* Delete confirmation overlay */}
        <AnimatePresence>
          {showDeleteConfirm && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/20">
                <Trash2 className="w-4 h-4 text-red-500 flex-shrink-0" />
                <span className="text-sm text-red-700 dark:text-red-400 flex-1">{t('items.delete_confirm', language).replace('{name}', displayName)}</span>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-card rounded-lg transition-colors"
                >
                  {t('common.cancel', language)}
                </button>
                <button
                  onClick={confirmDelete}
                  className="px-3 py-1 text-xs font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors"
                >
                  {t('common.delete', language)}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline edit bottom sheet (quantity/unit quick edit) */}
        <InlineEditSheet
          item={item}
          language={language}
          open={showInlineEdit}
          onOpenChange={setShowInlineEdit}
        />

        {/* Full edit bottom sheet (all fields) */}
        <FullEditSheet
          item={item}
          language={language}
          open={showFullEdit}
          onOpenChange={setShowFullEdit}
          onSaved={handleFullEditSaved}
        />
      </>
    );
  }
);