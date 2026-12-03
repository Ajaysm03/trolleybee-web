import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft, Archive, ArchiveRestore, MoreVertical, Trash2,
  ArrowUpDown, UserCircle2, ChevronDown, SortAsc, Clock, AArrowDown, Users, GripVertical,
  Share2, Copy, Printer, ShoppingCart
} from 'lucide-react';
import { CATEGORY_LABELS } from '../../lib/types';
import type { ItemCategory } from '../../lib/types';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { useRealtimeKvSync } from '../../lib/useRealtimeSync';
import { GroceryItemRow } from './GroceryItemRow';
import { QuickAddBar } from './QuickAddBar';
import { VoiceButton } from '../voice/VoiceButton';
import { ManageListMembers } from './ManageListMembers';
import { BudgetTracker } from './BudgetTracker';
import { RecurringSuggestions } from './RecurringSuggestions';
import { CompletionCelebration } from './CompletionCelebration';
import { GlassArt, GlassTile, CATEGORY_ART, artForListIcon } from '../glass/GlassArt';
import type { GroceryItem, GroceryList, SupportedLanguage } from '../../lib/types';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'motion/react';
import { t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';

type SortMode = 'recent' | 'az' | 'purchased_last' | 'custom';

const ITEM_TYPE = 'GROCERY_ITEM';

// Shop Mode: the order aisles are typically encountered walking through a store,
// used to group pending items for efficient in-store shopping.
const AISLE_ORDER: ItemCategory[] = [
  'fruits',
  'vegetables',
  'bakery',
  'dairy',
  'meat',
  'seafood',
  'frozen',
  'grains',
  'spices',
  'snacks',
  'beverages',
  'household',
  'personal_care',
  'baby',
  'other',
];

const aisleRank = (cat: ItemCategory): number => {
  const i = AISLE_ORDER.indexOf(cat);
  return i === -1 ? AISLE_ORDER.length : i;
};

interface ListDetailProps {
  list: GroceryList;
  language: SupportedLanguage;
  onBack: () => void;
}

// ── Draggable wrapper for GroceryItemRow ──────────────────────────
interface DraggableItemProps {
  item: GroceryItem;
  index: number;
  language: SupportedLanguage;
  /** Move the dragged item to where the hovered item is (by id). */
  moveItem: (dragId: string, hoverId: string) => void;
  /** Called once when a drag finishes (the item was dropped). */
  onDragEnd: () => void;
  isDragMode: boolean;
}

function DraggableItem({ item, index, language, moveItem, onDragEnd, isDragMode }: DraggableItemProps) {
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag, preview] = useDrag({
    type: ITEM_TYPE,
    item: () => ({ id: item.id, index }),
    canDrag: isDragMode,
    end: () => onDragEnd(),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [{ isOver }, drop] = useDrop({
    accept: ITEM_TYPE,
    hover(draggedItem: { id: string; index: number }, monitor) {
      if (!ref.current) return;
      const dragIndex = draggedItem.index;
      const hoverIndex = index;
      if (dragIndex === hoverIndex) return;

      const hoverBoundingRect = ref.current.getBoundingClientRect();
      const hoverMiddleY = (hoverBoundingRect.bottom - hoverBoundingRect.top) / 2;
      const clientOffset = monitor.getClientOffset();
      if (!clientOffset) return;
      const hoverClientY = clientOffset.y - hoverBoundingRect.top;

      // Only move when the mouse has crossed half of the item height
      if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
      if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;

      moveItem(draggedItem.id, item.id);
      draggedItem.index = hoverIndex;
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });

  preview(drop(ref));

  return (
    <div
      ref={ref}
      className={`relative ${isDragging ? 'opacity-30 scale-95' : ''} ${isOver ? 'border-t-2 border-highlight' : ''} transition-all`}
    >
      {isDragMode && (
        <div
          ref={drag}
          className="absolute left-0 top-0 bottom-0 z-10 flex items-center pl-1 cursor-grab active:cursor-grabbing touch-none"
          style={{ width: 32 }}
        >
          <div aria-label={t('lists.drag_to_reorder', language)} className="w-7 h-10 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] hover:opacity-80">
            <GripVertical className="w-4 h-4 text-muted-foreground" />
          </div>
        </div>
      )}
      <div className={isDragMode ? 'pl-8' : ''}>
        <GroceryItemRow item={item} language={language} />
      </div>
    </div>
  );
}

// ── Main ListDetail Component ─────────────────────────────────────
export function ListDetail({ list, language, onBack }: ListDetailProps) {
  const { items, loadItems, archiveList, unarchiveList, deleteList, reorderItems } = useData();
  const { user } = useAuth();
  // Same rule as the server (requireListManager in server/routes/lists.ts):
  // only the list's creator or an admin of the active family may change
  // members, archive/unarchive, delete, or set the budget.
  const canManage = !!user && (list.created_by === user.id || user.role === 'admin');
  const { currency } = useCurrency();
  const [showListMenu, setShowListMenu] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [filterPerson, setFilterPerson] = useState<string | null>(null);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showMembersSheet, setShowMembersSheet] = useState(false);
  // Custom sort: the user's order of pending item IDS (never item objects, so
  // edits/toggles from realtime refreshes always show the current item data).
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [shopMode, setShopMode] = useState(false);
  const prevProgressRef = useRef<number>(-1);

  // Initial load
  useEffect(() => {
    loadItems(list.id);
  }, [list.id, loadItems]);

  // Realtime sync
  useRealtimeKvSync(
    `items_rt_${list.id}`,
    `item:${list.id}:`,
    () => loadItems(list.id),
    { debounceMs: 300, fallbackPollMs: 120000 }
  );

  const listItems = items[list.id] || [];

  // Get unique people who added items
  const contributors = useMemo(() => {
    const people = new Map<string, string>();
    for (const item of listItems) {
      if (item.created_by && item.created_by_name) {
        people.set(item.created_by, item.created_by_name);
      }
    }
    return Array.from(people.entries()).map(([id, name]) => ({ id, name }));
  }, [listItems]);

  // Filter by person
  const filteredItems = useMemo(() => {
    if (!filterPerson) return listItems;
    return listItems.filter(item => item.created_by === filterPerson);
  }, [listItems, filterPerson]);

  // Sort and separate items
  const { pendingItems, purchasedItems } = useMemo(() => {
    const pending: GroceryItem[] = [];
    const purchased: GroceryItem[] = [];

    for (const item of filteredItems) {
      if (item.is_purchased) {
        purchased.push(item);
      } else {
        pending.push(item);
      }
    }

    if (sortMode !== 'custom') {
      const sortFn = (a: GroceryItem, b: GroceryItem) => {
        switch (sortMode) {
          case 'recent':
          case 'purchased_last':
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          case 'az':
            return (a.display_name || a.canonical_name).localeCompare(b.display_name || b.canonical_name);
          default:
            return 0;
        }
      };
      pending.sort(sortFn);
    }

    const purchasedTime = (i: GroceryItem) => new Date(i.purchased_at || i.created_at).getTime();
    if (sortMode === 'purchased_last') {
      // Oldest purchase first, so the most recently purchased item is at the very end.
      purchased.sort((a, b) => purchasedTime(a) - purchasedTime(b));
    } else {
      // Most recently purchased first.
      purchased.sort((a, b) => purchasedTime(b) - purchasedTime(a));
    }

    return { pendingItems: pending, purchasedItems: purchased };
  }, [filteredItems, sortMode]);

  // All pending (unpurchased) item ids in the list's stored order — the custom
  // order covers the whole list, even while a person filter is active.
  const allPendingIds = useMemo(
    () => listItems.filter(i => !i.is_purchased).map(i => i.id),
    [listItems]
  );

  // Enter/leave custom sort; while in it, add new ids at the end and drop removed ones.
  useEffect(() => {
    if (sortMode !== 'custom') {
      setLocalOrder(null);
      return;
    }
    setLocalOrder(prev => {
      if (!prev) return allPendingIds;
      const current = new Set(allPendingIds);
      const kept = prev.filter(id => current.has(id));
      const keptSet = new Set(kept);
      const added = allPendingIds.filter(id => !keptSet.has(id));
      if (added.length === 0 && kept.length === prev.length) return prev;
      return [...kept, ...added];
    });
  }, [sortMode, allPendingIds]);

  const displayPendingItems = useMemo(() => {
    if (sortMode !== 'custom' || !localOrder) return pendingItems;
    const byId = new Map(pendingItems.map(i => [i.id, i]));
    return localOrder.map(id => byId.get(id)).filter((i): i is GroceryItem => !!i);
  }, [sortMode, localOrder, pendingItems]);

  // Shop Mode: group pending items by category, ordered by typical store aisle flow.
  const shopAisles = useMemo(() => {
    if (!shopMode) return [];
    const groups = new Map<ItemCategory, GroceryItem[]>();
    for (const item of pendingItems) {
      const cat = (item.category || 'other') as ItemCategory;
      const arr = groups.get(cat);
      if (arr) arr.push(item);
      else groups.set(cat, [item]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => aisleRank(a) - aisleRank(b))
      .map(([category, items]) => ({ category, items }));
  }, [shopMode, pendingItems]);

  // Drag & drop move handler (by id, so a person filter doesn't break indices)
  const moveItem = useCallback((dragId: string, hoverId: string) => {
    setLocalOrder(prev => {
      if (!prev) return prev;
      const from = prev.indexOf(dragId);
      const to = prev.indexOf(hoverId);
      if (from === -1 || to === -1 || from === to) return prev;
      const updated = [...prev];
      updated.splice(from, 1);
      updated.splice(to, 0, dragId);
      return updated;
    });
  }, []);

  // Custom-order saving: only after an actual drop, debounced, flushed on unmount.
  const localOrderRef = useRef<string[] | null>(null);
  localOrderRef.current = localOrder;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const flushCustomOrder = useCallback(() => {
    clearTimeout(saveTimerRef.current);
    if (!pendingSaveRef.current || !localOrderRef.current) return;
    pendingSaveRef.current = false;
    // Send the reordered pending ids; the server merges them into the full order.
    reorderItems(list.id, localOrderRef.current).catch(() => {
      // DataContext already showed an error toast and reloaded the items.
    });
  }, [reorderItems, list.id]);

  const handleDragEnd = useCallback(() => {
    pendingSaveRef.current = true;
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(flushCustomOrder, 800);
  }, [flushCustomOrder]);

  // Save anything still pending when leaving the page (or the list changes).
  useEffect(() => () => flushCustomOrder(), [flushCustomOrder]);

  // Stats — always for the whole list (the person filter only affects what's shown).
  const totalItems = listItems.length;
  const purchasedCount = useMemo(() => listItems.filter(i => i.is_purchased).length, [listItems]);
  const progress = totalItems > 0 ? Math.round((purchasedCount / totalItems) * 100) : 0;

  // Money: an item's price is the LINE TOTAL for its whole quantity, so just sum prices.
  // estimatedTotal = every item on the list; spentTotal = purchased items only.
  const { estimatedTotal, spentTotal } = useMemo(() => {
    let estimated = 0;
    let spent = 0;
    let hasAnyPrice = false;
    for (const item of listItems) {
      if (item.price != null && item.price > 0) {
        estimated += item.price;
        if (item.is_purchased) spent += item.price;
        hasAnyPrice = true;
      }
    }
    return { estimatedTotal: hasAnyPrice ? estimated : null, spentTotal: spent };
  }, [listItems]);

  const handleArchive = async () => {
    setShowListMenu(false);
    if (!canManage) return;
    try {
      if (list.is_archived) {
        await unarchiveList(list.id);
      } else {
        await archiveList(list.id);
      }
    } catch {
      // DataContext already showed an error toast.
    }
  };

  const handleDelete = async () => {
    setShowListMenu(false);
    if (!canManage) return;
    if (!window.confirm(t('lists.delete_confirm', language))) return;
    try {
      await deleteList(list.id);
      onBack();
    } catch {
      // DataContext already showed an error toast; stay on the list.
    }
  };

  const scrollToTop = useCallback(() => {
    requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const sortLabel = (mode: SortMode) => {
    switch (mode) {
      case 'recent': return t('lists.sort_recent', language);
      case 'az': return t('lists.sort_az', language);
      case 'purchased_last': return t('lists.sort_purchased_last', language);
      case 'custom': return t('lists.custom_order', language);
    }
  };

  const filterPersonName = filterPerson
    ? contributors.find(c => c.id === filterPerson)?.name || t('lists.unknown_person', language)
    : null;

  const isDragMode = sortMode === 'custom';

  const buildShareText = useCallback(() => {
    const lines: string[] = [`📋 ${list.name}`];
    for (const item of pendingItems) {
      const qty = item.quantity !== 1 ? ` x${item.quantity}` : '';
      lines.push(`☐ ${item.display_name}${qty}`);
    }
    if (purchasedItems.length > 0) {
      lines.push(`✓ ${t('lists.share_done', language)}:`);
      for (const item of purchasedItems) {
        lines.push(`  ✓ ${item.display_name}`);
      }
    }
    return lines.join('\n');
  }, [list.name, pendingItems, purchasedItems, language]);

  const handleShareCopyText = useCallback(async () => {
    setShowShareMenu(false);
    try {
      await navigator.clipboard.writeText(buildShareText());
      toast.success(t('lists.copied', language));
    } catch {
      toast.error(t('lists.copy_failed', language));
    }
  }, [buildShareText, language]);

  const handleShareNative = useCallback(async () => {
    setShowShareMenu(false);
    if (!navigator.share) {
      toast.error(t('lists.share_unsupported', language));
      return;
    }
    try {
      await navigator.share({ title: list.name, text: buildShareText() });
    } catch (err) {
      // AbortError = the user closed the share sheet; not a failure.
      if ((err as { name?: string } | null)?.name === 'AbortError') return;
      toast.error(t('lists.share_failed', language));
    }
  }, [list.name, buildShareText, language]);

  const handlePrint = useCallback(() => {
    window.print();
    setShowShareMenu(false);
  }, []);

  // Show celebration when list is completed (not on initial load)
  useEffect(() => {
    if (totalItems > 0 && progress === 100 && prevProgressRef.current >= 0 && prevProgressRef.current < 100) {
      setShowCelebration(true);
    }
    prevProgressRef.current = progress;
  }, [progress, totalItems]);

  return (
    <DndProvider backend={TouchBackend} options={{ enableMouseEvents: true, delayTouchStart: 150 }}>
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
          <div className="flex items-center justify-between gap-2">
            {/* min-w-0 lets a long list name shrink instead of pushing the buttons off-screen */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button onClick={onBack} aria-label={t('common.back', language)} className="glass size-11 flex-shrink-0 rounded-full flex items-center justify-center hover:opacity-90 active:scale-95 transition-all">
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <GlassTile art={artForListIcon(list.icon)} size={40} className="hidden sm:inline-flex" />
                  {/* One line; long names end in an ellipsis and the full name is in the tooltip */}
                  <h2 className="font-display text-[22px] sm:text-[28px] text-foreground leading-tight truncate" title={list.name}>{list.name}</h2>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 flex-shrink-0">
              {/* Shop Mode toggle */}
              <button
                onClick={() => {
                  setShopMode(prev => {
                    const next = !prev;
                    if (next && sortMode === 'custom') setSortMode('recent');
                    return next;
                  });
                }}
                className={`size-11 flex items-center justify-center rounded-full transition-colors ${
                  shopMode
                    ? 'bg-highlight text-highlight-foreground shadow-sm'
                    : 'glass text-foreground hover:opacity-90'
                }`}
                aria-label={shopMode ? t('shop.exit', language) : t('shop.mode', language)}
                title={shopMode ? t('shop.exit', language) : t('shop.mode', language)}
              >
                <ShoppingCart className="w-5 h-5" />
              </button>

              {/* Share button */}
              <div className="relative">
                <button
                  onClick={() => { setShowShareMenu(!showShareMenu); setShowListMenu(false); }}
                  className="glass size-11 flex items-center justify-center rounded-full text-foreground hover:opacity-90"
                  aria-label={t('lists.share', language)}
                  aria-expanded={showShareMenu}
                  aria-haspopup="menu"
                >
                  <Share2 className="w-5 h-5" />
                </button>
                {showShareMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowShareMenu(false)} />
                    <div className="absolute right-0 top-12 glass-strong rounded-2xl shadow-xl py-1.5 z-20 min-w-[160px]">
                      <button
                        onClick={handleShareCopyText}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                      >
                        <Copy className="w-4 h-4" /> {t('lists.copy_as_text', language)}
                      </button>
                      <button
                        onClick={handleShareNative}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                      >
                        <Share2 className="w-4 h-4" /> {t('lists.share_action', language)}
                      </button>
                      <button
                        onClick={handlePrint}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                      >
                        <Printer className="w-4 h-4" /> {t('lists.print', language)}
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Everyone can view who the list is shared with; only the creator or a family admin
                  can change members, archive or delete (the server enforces the same rule). */}
              <div className="relative">
              <button
                onClick={() => { setShowListMenu(!showListMenu); setShowShareMenu(false); }}
                className="glass size-11 flex items-center justify-center rounded-full text-foreground hover:opacity-90"
                aria-label={t('lists.more_options', language)}
                aria-expanded={showListMenu}
                aria-haspopup="menu"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {showListMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowListMenu(false)} />
                  <div className="absolute right-0 top-12 glass-strong rounded-2xl shadow-xl py-1.5 z-20 min-w-[180px]">
                    <button
                      onClick={() => { setShowMembersSheet(true); setShowListMenu(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                    >
                      <Users className="w-4 h-4" /> {t(canManage ? 'lists.manage_members' : 'lists.view_members', language)}
                    </button>
                    {canManage && (<>
                    <button
                      onClick={handleArchive}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted"
                    >
                      {list.is_archived ? (
                        <><ArchiveRestore className="w-4 h-4" /> {t('lists.unarchive', language)}</>
                      ) : (
                        <><Archive className="w-4 h-4" /> {t('lists.archive', language)}</>
                      )}
                    </button>
                    <button
                      onClick={handleDelete}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="w-4 h-4" /> {t('lists.delete', language)}
                    </button>
                    </>)}
                  </div>
                </>
              )}
              </div>
            </div>
          </div>

          {/* Dynamic progress section */}
          <div className="mt-3 glass rounded-3xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground font-medium">
                {t('lists.progress', language)
                  .replace('{purchased}', String(purchasedCount))
                  .replace('{total}', String(totalItems))}
              </span>
              {estimatedTotal !== null && !list.budget && (
                <span className="text-sm font-semibold text-success">
                  {t('lists.estimated_total', language).replace('{amount}', formatCurrency(estimatedTotal, currency))}
                </span>
              )}
            </div>
            <div className="h-2.5 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-highlight rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </div>

            {/* Budget Tracker */}
            <BudgetTracker list={list} spentTotal={spentTotal} estimatedTotal={estimatedTotal} language={language} />
          </div>

          {/* Shop Mode hint banner */}
          {shopMode && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 flex items-center gap-2 px-4 py-2 bg-highlight rounded-full"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-highlight-foreground flex-shrink-0" />
              <span className="text-xs text-highlight-foreground font-medium">
                {t('shop.hint', language)}
              </span>
            </motion.div>
          )}

          {/* Sort + Filter toolbar (hidden in Shop Mode) */}
          {!shopMode && (
          <div className="flex items-center gap-2 mt-3">
            {/* Sort toggle */}
            <div className="relative">
              <button
                onClick={() => { setShowSortMenu(!showSortMenu); setShowFilterMenu(false); }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium transition-colors ${
                  isDragMode
                    ? 'bg-highlight text-highlight-foreground'
                    : 'glass text-foreground/80 hover:text-foreground'
                }`}
              >
                {isDragMode ? <GripVertical className="w-3.5 h-3.5" /> : <ArrowUpDown className="w-3.5 h-3.5" />}
                {sortLabel(sortMode)}
                <ChevronDown className="w-3 h-3" />
              </button>

              <AnimatePresence>
                {showSortMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowSortMenu(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute left-0 top-10 glass-strong rounded-2xl shadow-xl py-1.5 z-20 min-w-[170px]"
                    >
                      {(['recent', 'az', 'purchased_last', 'custom'] as SortMode[]).map(mode => (
                        <button
                          key={mode}
                          onClick={() => { setSortMode(mode); setShowSortMenu(false); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
                            sortMode === mode
                              ? 'text-highlight-foreground bg-highlight font-medium'
                              : 'text-foreground hover:bg-muted/50'
                          }`}
                        >
                          {mode === 'recent' && <Clock className="w-4 h-4" />}
                          {mode === 'az' && <AArrowDown className="w-4 h-4" />}
                          {mode === 'purchased_last' && <SortAsc className="w-4 h-4" />}
                          {mode === 'custom' && <GripVertical className="w-4 h-4" />}
                          {sortLabel(mode)}
                          {mode === 'custom' && (
                            <span className="text-[10px] ml-auto text-muted-foreground">{t('lists.drag', language)}</span>
                          )}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Filter by person */}
            {contributors.length > 1 && (
              <div className="relative">
                <button
                  onClick={() => { setShowFilterMenu(!showFilterMenu); setShowSortMenu(false); }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium transition-colors ${
                    filterPerson
                      ? 'bg-highlight text-highlight-foreground'
                      : 'glass text-foreground/80 hover:text-foreground'
                  }`}
                >
                  <UserCircle2 className="w-3.5 h-3.5" />
                  {filterPersonName || t('lists.everyone', language)}
                  <ChevronDown className="w-3 h-3" />
                </button>

                <AnimatePresence>
                  {showFilterMenu && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowFilterMenu(false)} />
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="absolute left-0 top-10 glass-strong rounded-2xl shadow-xl py-1.5 z-20 min-w-[150px]"
                      >
                        <button
                          onClick={() => { setFilterPerson(null); setShowFilterMenu(false); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${
                            !filterPerson ? 'text-highlight-foreground bg-highlight font-medium' : 'text-foreground hover:bg-muted/50'
                          }`}
                        >
                          {t('lists.everyone', language)}
                        </button>
                        {contributors.map(c => (
                          <button
                            key={c.id}
                            onClick={() => { setFilterPerson(c.id); setShowFilterMenu(false); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${
                              filterPerson === c.id ? 'text-highlight-foreground bg-highlight font-medium' : 'text-foreground hover:bg-muted/50'
                            }`}
                          >
                            <div className="w-5 h-5 rounded-full bg-[#1C1C1E] flex items-center justify-center text-[10px] text-[#DCF24A] font-bold">
                              {c.name.charAt(0).toUpperCase()}
                            </div>
                            {c.name}
                            {c.id === user?.id && (
                              <span className="text-[10px] text-muted-foreground ml-auto">{t('lists.you', language)}</span>
                            )}
                          </button>
                        ))}
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            )}

            {filterPerson && (
              <button
                onClick={() => setFilterPerson(null)}
                className="text-xs text-foreground underline underline-offset-2 hover:opacity-80 font-medium"
              >
                {t('lists.clear_filter', language)}
              </button>
            )}
          </div>
          )}

          {/* Custom sort hint */}
          {!shopMode && isDragMode && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-2 flex items-center gap-2 px-4 py-2 bg-highlight rounded-full"
            >
              <GripVertical className="w-3.5 h-3.5 text-highlight-foreground flex-shrink-0" />
              <span className="text-xs text-highlight-foreground font-medium">
                {t('lists.custom_hint', language)}
              </span>
            </motion.div>
          )}
        </div>

        {/* Items */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 pb-36">
          {/* Recurring suggestions */}
          <RecurringSuggestions listId={list.id} language={language} />

          {totalItems === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <div className="flex justify-center mb-4"><GlassTile art="trolley" size={88} /></div>
              <p className="font-display text-2xl text-foreground">{t('lists.no_items', language)}</p>
              <p className="text-sm mt-1">{t('lists.no_items_hint', language)}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Pending items */}
              {shopMode ? (
                // Shop Mode — pending items grouped by aisle/category
                shopAisles.map(({ category, items: aisleItems }) => (
                  <div key={category} className="space-y-2">
                    <div className="flex items-center gap-2 pt-3 pb-1">
                      <GlassArt art={CATEGORY_ART[category]} size={22} />
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {CATEGORY_LABELS[category]}
                      </span>
                      <span className="text-[11px] text-highlight-foreground bg-highlight px-2 py-0.5 rounded-full font-semibold">
                        {aisleItems.length}
                      </span>
                      <div className="h-px flex-1 bg-border" />
                    </div>
                    {aisleItems.map(item => (
                      <GroceryItemRow key={item.id} item={item} language={language} />
                    ))}
                  </div>
                ))
              ) : isDragMode ? (
                // Drag & drop mode — no AnimatePresence
                displayPendingItems.map((item, index) => (
                  <DraggableItem
                    key={item.id}
                    item={item}
                    index={index}
                    language={language}
                    moveItem={moveItem}
                    onDragEnd={handleDragEnd}
                    isDragMode={isDragMode}
                  />
                ))
              ) : (
                // Normal mode with animations
                <AnimatePresence mode="popLayout">
                  {displayPendingItems.map(item => (
                    <GroceryItemRow
                      key={item.id}
                      item={item}
                      language={language}
                    />
                  ))}
                </AnimatePresence>
              )}

              {/* Purchased items section */}
              {purchasedItems.length > 0 && (
                <>
                  <div className="flex items-center gap-2 pt-5 pb-2">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs font-semibold text-muted-foreground px-2 uppercase tracking-wider">
                      {t('items.purchased', language)} ({purchasedItems.length})
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                  <AnimatePresence mode="popLayout">
                    {purchasedItems.map(item => (
                      <GroceryItemRow
                        key={item.id}
                        item={item}
                        language={language}
                      />
                    ))}
                  </AnimatePresence>
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom bar: Quick Add + Voice */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-3xl glass-strong rounded-t-[28px] !border-b-0 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(120,70,80,0.10)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.35)]">
          <div className="flex items-end gap-3 max-w-lg mx-auto">
            <div className="flex-1">
              <QuickAddBar
                listId={list.id}
                language={language}
                allItems={listItems}
                onItemAdded={scrollToTop}
              />
            </div>
            <VoiceButton listId={list.id} language={language} />
          </div>
        </div>

        {/* Manage List Members Sheet */}
        <ManageListMembers
          open={showMembersSheet}
          onOpenChange={setShowMembersSheet}
          list={list}
          language={language}
        />

        {/* Completion Celebration */}
        <CompletionCelebration
          show={showCelebration}
          language={language}
          listIcon={list.icon}
          onComplete={() => setShowCelebration(false)}
        />
      </div>
    </DndProvider>
  );
}