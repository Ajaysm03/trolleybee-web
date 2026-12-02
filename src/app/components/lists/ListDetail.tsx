import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  ArrowLeft, Archive, ArchiveRestore, MoreVertical, Trash2,
  ArrowUpDown, UserCircle2, ChevronDown, SortAsc, Clock, AArrowDown, Users, GripVertical,
  Share2, Copy, Printer, ShoppingCart
} from 'lucide-react';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../../lib/types';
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
import type { GroceryItem, GroceryList, SupportedLanguage } from '../../lib/types';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'motion/react';
import { t } from '../../lib/i18n';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';

type SortMode = 'recent' | 'az' | 'purchased_last' | 'custom';

const ITEM_TYPE = 'GROCERY_ITEM';

// Shop Mode: the order aisles are typically encountered walking through a store,
// used to group pending items for efficient in-store shopping. Mirrors the
// Flutter "Shop Mode" / aisle-ordering behaviour.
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
  moveItem: (dragIndex: number, hoverIndex: number) => void;
  isDragMode: boolean;
}

function DraggableItem({ item, index, language, moveItem, isDragMode }: DraggableItemProps) {
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag, preview] = useDrag({
    type: ITEM_TYPE,
    item: () => ({ id: item.id, index }),
    canDrag: isDragMode,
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

      moveItem(dragIndex, hoverIndex);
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
      className={`relative ${isDragging ? 'opacity-30 scale-95' : ''} ${isOver ? 'border-t-2 border-primary' : ''} transition-all`}
    >
      {isDragMode && (
        <div
          ref={drag}
          className="absolute left-0 top-0 bottom-0 z-10 flex items-center pl-1 cursor-grab active:cursor-grabbing touch-none"
          style={{ width: 32 }}
        >
          <div className="w-7 h-10 flex items-center justify-center rounded-lg bg-muted/80 hover:bg-muted">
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
  const { items, loadItems, archiveList, unarchiveList, deleteList, reorderItems, familyMembers } = useData();
  const { user } = useAuth();
  const [showListMenu, setShowListMenu] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [filterPerson, setFilterPerson] = useState<string | null>(null);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showMembersSheet, setShowMembersSheet] = useState(false);
  const [localOrder, setLocalOrder] = useState<GroceryItem[] | null>(null);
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
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          case 'az':
            return (a.display_name || a.canonical_name).localeCompare(b.display_name || b.canonical_name);
          case 'purchased_last':
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          default:
            return 0;
        }
      };
      pending.sort(sortFn);
    }

    purchased.sort((a, b) => {
      if (a.purchased_at && b.purchased_at) {
        return new Date(b.purchased_at).getTime() - new Date(a.purchased_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return { pendingItems: pending, purchasedItems: purchased };
  }, [filteredItems, sortMode]);

  // Initialize localOrder when entering custom sort
  useEffect(() => {
    if (sortMode === 'custom') {
      setLocalOrder(pendingItems);
    } else {
      setLocalOrder(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortMode]);

  // Update localOrder when items change in custom mode
  useEffect(() => {
    if (sortMode === 'custom' && localOrder) {
      // Add any new items not in localOrder
      const localIds = new Set(localOrder.map(i => i.id));
      const newItems = pendingItems.filter(i => !localIds.has(i.id));
      if (newItems.length > 0) {
        setLocalOrder(prev => prev ? [...prev, ...newItems] : pendingItems);
      }
      // Remove deleted items
      const pendingIds = new Set(pendingItems.map(i => i.id));
      setLocalOrder(prev => prev ? prev.filter(i => pendingIds.has(i.id)) : null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingItems.length]);

  const displayPendingItems = sortMode === 'custom' && localOrder ? localOrder : pendingItems;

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

  // Drag & drop move handler
  const moveItem = useCallback((dragIndex: number, hoverIndex: number) => {
    setLocalOrder(prev => {
      if (!prev) return prev;
      const updated = [...prev];
      const [removed] = updated.splice(dragIndex, 1);
      updated.splice(hoverIndex, 0, removed);
      return updated;
    });
  }, []);

  // Save custom order
  const saveCustomOrder = useCallback(() => {
    if (localOrder) {
      const orderedIds = localOrder.map(i => i.id);
      reorderItems(list.id, orderedIds);
    }
  }, [localOrder, reorderItems, list.id]);

  // Auto-save when localOrder changes (debounced)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (sortMode === 'custom' && localOrder) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(saveCustomOrder, 800);
    }
    return () => clearTimeout(saveTimerRef.current);
  }, [localOrder, sortMode, saveCustomOrder]);

  // Stats
  const totalItems = filteredItems.length;
  const purchasedCount = purchasedItems.length;
  const progress = totalItems > 0 ? Math.round((purchasedCount / totalItems) * 100) : 0;

  // Estimated total spend
  const estimatedTotal = useMemo(() => {
    let total = 0;
    let hasAnyPrice = false;
    for (const item of filteredItems) {
      if (item.price != null && item.price > 0) {
        total += item.price * item.quantity;
        hasAnyPrice = true;
      }
    }
    return hasAnyPrice ? total : null;
  }, [filteredItems]);

  const handleArchive = async () => {
    if (list.is_archived) {
      await unarchiveList(list.id);
    } else {
      await archiveList(list.id);
    }
    setShowListMenu(false);
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this list and all its items?')) {
      await deleteList(list.id);
      onBack();
    }
    setShowListMenu(false);
  };

  const scrollToTop = useCallback(() => {
    requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const sortLabel = (mode: SortMode) => {
    switch (mode) {
      case 'recent': return 'Recent';
      case 'az': return 'A-Z';
      case 'purchased_last': return 'Purchased Last';
      case 'custom': return 'Custom';
    }
  };

  const filterPersonName = filterPerson
    ? contributors.find(c => c.id === filterPerson)?.name || 'Unknown'
    : null;

  const isDragMode = sortMode === 'custom';

  const buildShareText = useCallback(() => {
    const lines: string[] = [`📋 ${list.name}`];
    for (const item of pendingItems) {
      const qty = item.quantity !== 1 ? ` x${item.quantity}` : '';
      lines.push(`☐ ${item.display_name}${qty}`);
    }
    if (purchasedItems.length > 0) {
      lines.push('✓ Done:');
      for (const item of purchasedItems) {
        lines.push(`  ✓ ${item.display_name}`);
      }
    }
    return lines.join('\n');
  }, [list.name, pendingItems, purchasedItems]);

  const handleShareCopyText = useCallback(async () => {
    const text = buildShareText();
    await navigator.clipboard.writeText(text);
    toast.success('List copied to clipboard');
    setShowShareMenu(false);
  }, [buildShareText]);

  const handleShareNative = useCallback(async () => {
    if (!navigator.share) {
      toast.error('Sharing not supported on this device');
      return;
    }
    await navigator.share({ title: list.name, text: buildShareText() });
    setShowShareMenu(false);
  }, [list.name, buildShareText]);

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
      <div className="flex flex-col h-full bg-background">
        {/* Header */}
        <div className="bg-card border-b border-border px-4 pt-3 pb-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button onClick={onBack} className="p-2 -ml-2 rounded-xl hover:bg-muted active:bg-muted/80 transition-colors">
                <ArrowLeft className="w-5 h-5 text-foreground" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl">{list.icon}</span>
                  <h2 className="text-lg font-bold text-foreground">{list.name}</h2>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Shop Mode toggle */}
              <button
                onClick={() => {
                  setShopMode(prev => {
                    const next = !prev;
                    if (next && sortMode === 'custom') setSortMode('recent');
                    return next;
                  });
                }}
                className={`p-2 rounded-xl transition-colors ${
                  shopMode
                    ? 'bg-primary/15 dark:bg-primary/20 text-primary ring-1 ring-primary/30'
                    : 'hover:bg-muted text-foreground'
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
                  className="p-2 rounded-xl hover:bg-muted text-foreground"
                  aria-label="Share list"
                >
                  <Share2 className="w-5 h-5" />
                </button>
                {showShareMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowShareMenu(false)} />
                    <div className="absolute right-0 top-10 bg-card rounded-xl shadow-lg border border-border py-1 z-20 min-w-[160px]">
                      <button
                        onClick={handleShareCopyText}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted"
                      >
                        <Copy className="w-4 h-4" /> Copy as text
                      </button>
                      <button
                        onClick={handleShareNative}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted"
                      >
                        <Share2 className="w-4 h-4" /> Share
                      </button>
                      <button
                        onClick={handlePrint}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted"
                      >
                        <Printer className="w-4 h-4" /> Print
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="relative">
              <button
                onClick={() => setShowListMenu(!showListMenu)}
                className="p-2 rounded-xl hover:bg-muted text-foreground"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {showListMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowListMenu(false)} />
                  <div className="absolute right-0 top-10 bg-card rounded-xl shadow-lg border border-border py-1 z-20 min-w-[180px]">
                    <button
                      onClick={() => { setShowMembersSheet(true); setShowListMenu(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      <Users className="w-4 h-4" /> {t('lists.manage_members', language)}
                    </button>
                    <button
                      onClick={handleArchive}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      {list.is_archived ? (
                        <><ArchiveRestore className="w-4 h-4" /> Unarchive</>
                      ) : (
                        <><Archive className="w-4 h-4" /> Archive</>
                      )}
                    </button>
                    <button
                      onClick={handleDelete}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" /> Delete List
                    </button>
                  </div>
                </>
              )}
              </div>
            </div>
          </div>

          {/* Dynamic progress section */}
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm text-muted-foreground font-medium">
                {purchasedCount} of {totalItems} items purchased
              </span>
              {estimatedTotal !== null && !list.budget && (
                <span className="text-sm font-semibold text-green-600 dark:text-green-400">
                  Est. {'\u20B9'} {estimatedTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </span>
              )}
            </div>
            <div className="h-2.5 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </div>

            {/* Budget Tracker */}
            <BudgetTracker list={list} estimatedTotal={estimatedTotal} language={language} />
          </div>

          {/* Shop Mode hint banner */}
          {shopMode && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 flex items-center gap-2 px-3 py-1.5 bg-primary/10 dark:bg-primary/10 rounded-lg"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="text-xs text-primary font-medium">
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
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  isDragMode
                    ? 'bg-primary/15 dark:bg-primary/20 text-primary ring-1 ring-primary/30'
                    : 'bg-muted/50 hover:bg-muted text-muted-foreground'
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
                      className="absolute left-0 top-9 bg-card rounded-xl shadow-xl border border-border py-1 z-20 min-w-[170px]"
                    >
                      {(['recent', 'az', 'purchased_last', 'custom'] as SortMode[]).map(mode => (
                        <button
                          key={mode}
                          onClick={() => { setSortMode(mode); setShowSortMenu(false); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
                            sortMode === mode
                              ? 'text-primary bg-primary/10 font-medium'
                              : 'text-foreground hover:bg-muted/50'
                          }`}
                        >
                          {mode === 'recent' && <Clock className="w-4 h-4" />}
                          {mode === 'az' && <AArrowDown className="w-4 h-4" />}
                          {mode === 'purchased_last' && <SortAsc className="w-4 h-4" />}
                          {mode === 'custom' && <GripVertical className="w-4 h-4" />}
                          {sortLabel(mode)}
                          {mode === 'custom' && (
                            <span className="text-[10px] ml-auto text-muted-foreground">Drag</span>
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
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    filterPerson
                      ? 'bg-primary/15 dark:bg-primary/20 text-primary hover:bg-primary/25 dark:hover:bg-primary/30'
                      : 'bg-muted/50 hover:bg-muted text-muted-foreground'
                  }`}
                >
                  <UserCircle2 className="w-3.5 h-3.5" />
                  {filterPersonName || 'Everyone'}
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
                        className="absolute left-0 top-9 bg-card rounded-xl shadow-xl border border-border py-1 z-20 min-w-[150px]"
                      >
                        <button
                          onClick={() => { setFilterPerson(null); setShowFilterMenu(false); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${
                            !filterPerson ? 'text-primary bg-primary/10 font-medium' : 'text-foreground hover:bg-muted/50'
                          }`}
                        >
                          Everyone
                        </button>
                        {contributors.map(c => (
                          <button
                            key={c.id}
                            onClick={() => { setFilterPerson(c.id); setShowFilterMenu(false); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${
                              filterPerson === c.id ? 'text-primary bg-primary/10 font-medium' : 'text-foreground hover:bg-muted/50'
                            }`}
                          >
                            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-[10px] text-primary-foreground font-bold">
                              {c.name.charAt(0).toUpperCase()}
                            </div>
                            {c.name}
                            {c.id === user?.id && (
                              <span className="text-[10px] text-muted-foreground ml-auto">(you)</span>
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
                className="text-xs text-primary hover:text-primary-hover font-medium"
              >
                Clear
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
              className="mt-2 flex items-center gap-2 px-3 py-1.5 bg-primary/10 dark:bg-primary/10 rounded-lg"
            >
              <GripVertical className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="text-xs text-primary font-medium">
                Drag items to reorder. Changes are auto-saved.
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
              <div className="text-5xl mb-4">🛒</div>
              <p className="text-lg font-medium">No items yet</p>
              <p className="text-sm">Type below or use the mic to add items</p>
            </div>
          ) : (
            <div className="space-y-2">
              {/* Pending items */}
              {shopMode ? (
                // Shop Mode — pending items grouped by aisle/category
                shopAisles.map(({ category, items: aisleItems }) => (
                  <div key={category} className="space-y-2">
                    <div className="flex items-center gap-2 pt-3 pb-1">
                      <span className="text-base">{CATEGORY_ICONS[category]}</span>
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {CATEGORY_LABELS[category]}
                      </span>
                      <span className="text-[11px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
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
                      Purchased ({purchasedItems.length})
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
        <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-border p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_12px_rgba(0,0,0,0.06)] dark:shadow-[0_-2px_12px_rgba(0,0,0,0.2)]">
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