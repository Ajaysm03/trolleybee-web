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
import { useData } from '../../lib/DataContext';
import { motion, AnimatePresence } from 'motion/react';
import { InlineEditSheet } from './InlineEditSheet';
import { FullEditSheet } from './FullEditSheet';
import { NutritionBadge } from './NutritionBadge';
import { GlassArt, GlassTile, artForItem } from '../glass/GlassArt';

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
  if (diffDays < 0) return { label: t('items.expired', language), color: 'text-muted-foreground border-border' };
  if (diffDays === 0) return { label: t('items.expires_today', language), color: 'text-destructive border-destructive/40' };
  if (diffDays <= 3) {
    return {
      label: t('items.days_left', language).replace('{days}', String(diffDays)),
      color: diffDays === 1 ? 'text-destructive border-destructive/40' : 'text-warning border-warning/40',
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
    const itemArt = artForItem(item.canonical_name || item.display_name, item.category);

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
            <div className={`absolute inset-y-0 left-0 flex items-center pl-5 pointer-events-none rounded-[22px] overflow-hidden transition-colors ${
                swipeRightX > SWIPE_THRESHOLD ? 'bg-highlight' : 'bg-highlight/40'
              }`}
              style={{ width: `${swipeRightX}px` }}
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1C1E]">
                <Pencil className="w-4 h-4" />
                {swipeRightX > SWIPE_THRESHOLD ? t('voice.edit', language) : ''}
              </div>
            </div>
          )}

          {/* Delete background (right side, revealed on swipe left) */}
          {swipeX > 0 && (
            <div className={`absolute inset-y-0 right-0 flex items-center justify-end pr-5 pointer-events-none rounded-[22px] overflow-hidden transition-colors ${
                swipeX > SWIPE_THRESHOLD ? 'bg-destructive' : 'bg-destructive/40'
              }`}
              style={{ width: `${swipeX}px` }}
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                {swipeX > SWIPE_THRESHOLD ? t('common.delete', language) : ''}
                <Trash2 className="w-4 h-4" />
              </div>
            </div>
          )}

          {/* The actual card (design: 58px glass row; purchased rows are fainter and struck through) */}
          <motion.div
            ref={ref}
            layout
            initial={{ opacity: 0, y: -20, scale: 0.97 }}
            animate={{
              opacity: 1,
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
            className={`group relative flex items-center gap-2.5 pl-1 pr-3 py-1.5 rounded-[22px] transition-colors ${
              isPurchased
                ? 'min-h-[52px] bg-white/25 dark:bg-white/[0.03] border border-white/60 dark:border-white/[0.06] text-muted-foreground'
                : 'min-h-[58px] glass shadow-none'
            } ${justEdited ? 'ring-2 ring-highlight' : ''}`}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Check button — 44px tap area around a 26px circle */}
            <motion.button
              onClick={handleToggle}
              aria-pressed={isPurchased}
              aria-label={(isPurchased ? t('items.mark_not_purchased', language) : t('items.mark_purchased', language)).replace('{name}', displayName)}
              className="flex-shrink-0 w-11 h-11 flex items-center justify-center rounded-full"
              whileTap={{ scale: 0.85 }}
            >
              <span
                className={`w-[26px] h-[26px] rounded-full flex items-center justify-center transition-colors ${
                  isPurchased
                    ? 'bg-[#1C1C1E] text-[#DCF24A] dark:ring-1 dark:ring-white/20'
                    : 'border-[1.5px] border-foreground/35 bg-white/60 dark:bg-white/5 group-hover:border-foreground/60'
                }`}
              >
                <AnimatePresence mode="wait">
                  {isPurchased && (
                    <motion.span
                      key="check"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            </motion.button>

            {/* Item art: glass tile while to buy, bare and faded once in the trolley */}
            {isPurchased ? (
              <span aria-hidden="true" className="flex-shrink-0 w-8 h-8 opacity-55 saturate-[0.6]">
                <GlassArt art={itemArt} size={32} />
              </span>
            ) : (
              <GlassTile art={itemArt} size={42} radius={14} fill={0.81} />
            )}

            {/* Item info */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center gap-1.5 min-w-0">
                {/* Tapping the name opens the full edit sheet */}
                <button
                  type="button"
                  onClick={handleOpenFullEdit}
                  className={`min-w-0 text-left break-words leading-tight hover:underline underline-offset-2 ${
                    isPurchased ? 'text-[15px] line-through' : 'text-base font-medium text-foreground'
                  }`}
                >
                  {displayName}
                </button>
                {!isPurchased && <NutritionBadge canonicalName={item.canonical_name} />}
                {isPurchased && item.expires_at && (() => {
                  const badge = expiryBadge(item.expires_at, language);
                  if (!badge) return null;
                  return (
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${badge.color}`}>
                      {badge.label}
                    </span>
                  );
                })()}
                {item.notes && (
                  <span className="text-[10px] text-highlight-foreground bg-highlight px-1.5 py-0.5 rounded-full flex-shrink-0 font-semibold">
                    {t('items.note_badge', language)}
                  </span>
                )}
              </div>

              {/* Quantity (tap to edit) · brand · who added / bought it */}
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground [&>span]:whitespace-nowrap">
                <button
                  onClick={handleQuantityTap}
                  aria-label={t('items.edit_quantity_of', language).replace('{name}', displayName)}
                  className="relative after:absolute after:content-[''] after:-inset-y-2.5 after:-inset-x-1 inline-flex items-center gap-1 rounded-full hover:text-foreground underline-offset-2 hover:underline"
                >
                  <span className="font-medium">{item.quantity}</span>
                  <span>{displayUnit}</span>
                </button>
                {item.brand && <span>· {item.brand}</span>}
                {!isPurchased && (item.created_by || item.created_by_name) && (
                  <span className="flex items-center gap-0.5">
                    · <User className="w-2.5 h-2.5" aria-hidden="true" />
                    {resolvedCreatorName}
                    {item.created_at && <><Clock className="w-2.5 h-2.5 ml-1" aria-hidden="true" />{timeAgo(item.created_at, language)}</>}
                  </span>
                )}
                {isPurchased && (item.purchased_by || item.purchased_by_name) && (
                  <span className="flex items-center gap-0.5">
                    · <Check className="w-2.5 h-2.5" aria-hidden="true" />
                    {resolvedPurchaserName}
                    {item.purchased_at && <span className="ml-0.5">{timeAgo(item.purchased_at, language)}</span>}
                  </span>
                )}
              </div>
            </div>

            {/* Price */}
            {item.price != null && item.price > 0 && (
              <span className={`flex-shrink-0 tabular-nums ${isPurchased ? 'text-[13px]' : 'text-sm font-medium text-foreground'}`}>
                {formatCurrency(item.price, currency)}
              </span>
            )}

            {/* Actions */}
            <div className="relative flex-shrink-0 -mr-1.5" ref={menuRef}>
              <button
                onClick={() => setShowMenu(!showMenu)}
                aria-label={t('items.options', language).replace('{name}', displayName)}
                aria-expanded={showMenu}
                aria-haspopup="menu"
                // Always visible on phones/touch screens and on keyboard focus; on
                // wide mouse-driven screens it fades in when the row is hovered/focused.
                className={`w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-all opacity-100 focus-visible:opacity-100 ${
                  showMenu ? '' : 'sm:pointer-fine:[.group:not(:hover):not(:focus-within)_&]:opacity-0'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {showMenu && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, scale: 0.9, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-9 glass-strong rounded-[22px] shadow-xl py-1.5 z-20 min-w-[160px]"
                  >
                    <button
                      role="menuitem"
                      onClick={handleOpenFullEdit}
                      className="w-full flex items-center gap-2.5 px-4 h-11 text-sm text-foreground hover:bg-foreground/5"
                    >
                      <Pencil className="w-4 h-4" /> {t('voice.edit', language)}
                    </button>
                    <button
                      role="menuitem"
                      onClick={handleDelete}
                      className="w-full flex items-center gap-2.5 px-4 h-11 text-sm text-destructive hover:bg-destructive/10"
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
              <div className="mt-1.5 flex items-center gap-2 pl-4 pr-2 py-2 glass shadow-none rounded-[22px] !border-destructive/30">
                <Trash2 className="w-4 h-4 text-destructive flex-shrink-0" />
                <span className="text-sm text-destructive flex-1">{t('items.delete_confirm', language).replace('{name}', displayName)}</span>
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="h-9 px-3.5 text-[13px] font-medium text-muted-foreground hover:bg-muted rounded-full transition-colors"
                >
                  {t('common.cancel', language)}
                </button>
                <button
                  onClick={confirmDelete}
                  className="h-9 px-3.5 text-[13px] font-medium text-white bg-destructive hover:opacity-90 rounded-full transition-colors"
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
          onDelete={() => { setShowFullEdit(false); setShowDeleteConfirm(true); }}
        />
      </>
    );
  }
);