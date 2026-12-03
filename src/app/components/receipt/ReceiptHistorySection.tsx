import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  ChevronLeft, Search, X, Download, Trash2, RefreshCw, SlidersHorizontal, Loader2, RotateCcw,
} from 'lucide-react';
import { useLanguage } from '../../lib/LanguageContext';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { apiFetch } from '../../lib/api';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';
import { useCurrency } from '../../lib/currencyContext';
import { GlassArt, GlassTile, ART_GLOW, artForItem, type GlassArtKey } from '../glass/GlassArt';

/**
 * Make one CSV cell safe:
 *  - cells starting with = + - @ (or tab/CR) get a leading ' so spreadsheet
 *    apps don't run them as formulas (CSV injection);
 *  - every cell is quoted and inner quotes are doubled.
 */
function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Today's date as YYYY-MM-DD in local time (for file names). */
function localDateString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** First day of the current local month as YYYY-MM-DD (for the "This month" chip). */
function monthStartString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export interface ReceiptHistoryRecord {
  id: string;
  family_group_id?: string;
  store_name: string;
  receipt_date: string;
  items: Array<{ name: string; quantity: number; unit: string; price: number }>;
  total: number;
  item_count: number;
  list_name: string | null;
  user_name: string;
  created_at: string;
}

/** Short "28 Nov" style date for a local YYYY-MM-DD receipt date. */
export function formatReceiptDate(dateStr: string, withYear = false): string {
  try {
    // "YYYY-MM-DD" is a local calendar day — don't let it be read as UTC midnight
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-IN', withYear
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'short' });
  } catch {
    return dateStr;
  }
}

/** The illustration for a receipt: its first recognisable item, else a trolley. */
export function receiptArt(receipt: Pick<ReceiptHistoryRecord, 'items'>): GlassArtKey {
  for (const item of receipt.items || []) {
    const art = artForItem(item.name);
    if (art !== 'box') return art;
  }
  return 'trolley';
}

/** One-line summary of a receipt: "28 Nov · 14 items · Rahul". */
export function receiptMeta(receipt: ReceiptHistoryRecord): string {
  return [formatReceiptDate(receipt.receipt_date), `${receipt.item_count} items`, receipt.user_name]
    .filter(Boolean)
    .join(' · ');
}

/** The glass art tile used beside a receipt (44px, rounded 16 by default). */
export function ReceiptArtTile({ receipt, size = 44 }: { receipt: Pick<ReceiptHistoryRecord, 'items'>; size?: number }) {
  const art = receiptArt(receipt);
  const glow = ART_GLOW[art] ?? '#F3E4D4';
  return (
    <span
      aria-hidden="true"
      className="glass-tile flex-shrink-0 flex items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size >= 44 ? 16 : 14,
        background: `radial-gradient(circle at 50% 75%, ${glow}, transparent 72%), var(--glass-tile)`,
      }}
    >
      <GlassArt art={art} size={Math.round(size * 0.78)} />
    </span>
  );
}

interface ReceiptHistorySectionProps {
  receipts: ReceiptHistoryRecord[];
  onRefresh: () => void;
  onReAddReceipt: (receipt: ReceiptHistoryRecord) => void;
  loading: boolean;
  /** Back to the scanner (shows the round back button in the header). */
  onBack?: () => void;
  /** Receipt to open expanded when the page first shows. */
  initialExpandedId?: string | null;
}

export function ReceiptHistorySection({
  receipts,
  onRefresh,
  onReAddReceipt,
  loading,
  onBack,
  initialExpandedId = null,
}: ReceiptHistorySectionProps) {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { currency } = useCurrency();
  const formatMoney = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(n) || 0);
  const [expandedReceipt, setExpandedReceipt] = useState<string | null>(initialExpandedId ?? receipts[0]?.id ?? null);
  const [showAllItems, setShowAllItems] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterStore, setFilterStore] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Swipe state for delete
  const touchStartX = useRef<number>(0);
  const [swipedId, setSwipedId] = useState<string | null>(null);

  // Unique stores for filter dropdown
  const uniqueStores = useMemo(() => {
    const stores = new Set(receipts.map(r => r.store_name));
    return Array.from(stores).sort();
  }, [receipts]);

  // The two most-visited stores become quick filter chips
  const topStores = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of receipts) counts[r.store_name] = (counts[r.store_name] || 0) + 1;
    return Object.entries(counts).sort(([, a], [, b]) => b - a).slice(0, 2).map(([name]) => name);
  }, [receipts]);

  // Filtered receipts
  const filteredReceipts = useMemo(() => {
    let result = receipts;

    // Search across item names, store names
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(r =>
        r.store_name.toLowerCase().includes(q) ||
        r.items.some(item => item.name.toLowerCase().includes(q))
      );
    }

    // Store filter
    if (filterStore) {
      result = result.filter(r => r.store_name === filterStore);
    }

    // Date range filter
    if (filterDateFrom) {
      result = result.filter(r => r.receipt_date >= filterDateFrom);
    }
    if (filterDateTo) {
      result = result.filter(r => r.receipt_date <= filterDateTo);
    }

    return result;
  }, [receipts, searchQuery, filterStore, filterDateFrom, filterDateTo]);

  const hasActiveFilters = filterStore || filterDateFrom || filterDateTo;
  const monthStart = monthStartString();
  const thisMonthOn = filterDateFrom === monthStart && !filterDateTo;

  const clearFilters = () => {
    setFilterStore('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setSearchQuery('');
  };

  const handleDelete = useCallback(async (receiptId: string) => {
    if (!user?.family_group_id) return;
    setDeletingId(receiptId);
    try {
      await apiFetch(`/receipt/history/${user.family_group_id}/${receiptId}`, {
        method: 'DELETE',
      });
      toast.success(t('receipt.historyDeleted', language));
      onRefresh();
      if (swipedId === receiptId) setSwipedId(null);
    } catch (err) {
      console.error('Delete receipt error:', err);
      toast.error(t('receipt.historyDeleteFailed', language));
    } finally {
      setDeletingId(null);
    }
  }, [user?.family_group_id, language, onRefresh, swipedId]);

  const handleExportCSV = useCallback(() => {
    // Export exactly what the user sees (search + filters applied)
    const data = filteredReceipts;
    if (data.length === 0) {
      toast.error('No receipts match your filters — nothing to export');
      return;
    }

    const rows: string[] = [
      ['Receipt Date', 'Store', 'Item', 'Quantity', 'Unit', `Price (${currency}, line total)`, `Receipt Total (${currency})`, 'Scanned By']
        .map(csvCell).join(','),
    ];

    for (const r of data) {
      for (const item of (r.items || [])) {
        rows.push([
          r.receipt_date || '',
          r.store_name || '',
          item.name || '',
          item.quantity || 1,
          item.unit || 'pieces',
          (Number(item.price) || 0).toFixed(2),
          (Number(r.total) || 0).toFixed(2),
          r.user_name || '',
        ].map(csvCell).join(','));
      }
    }

    // BOM so Excel opens UTF-8 (currency symbols, Indian-language names) correctly
    const csvContent = '﻿' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trolleybee-receipts-${localDateString()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(t('receipt.exportSuccess', language));
  }, [filteredReceipts, currency, language]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent, id: string) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (diff > 80) {
      setSwipedId(id);
    } else if (diff < -40) {
      setSwipedId(null);
    }
  };

  // Shared chip look (40px pill; dark when selected)
  const chip = (on: boolean) =>
    `h-10 px-3.5 rounded-full border text-sm font-medium whitespace-nowrap flex-shrink-0 transition-colors ${
      on
        ? 'bg-[#1C1C1E] border-[#1C1C1E] text-white dark:bg-foreground dark:border-foreground dark:text-background'
        : 'bg-[var(--glass-tile)] border-[var(--glass-border)] text-foreground hover:bg-foreground/10'
    }`;
  const roundGlassBtn =
    'flex-shrink-0 w-11 h-11 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-foreground flex items-center justify-center hover:bg-foreground/10 transition-colors';

  const VISIBLE_LINES = 3;

  return (
    <section className="flex flex-col gap-3" aria-label={t('receipt.historyTitle', language)}>
      {/* ── Header: back · title · Export CSV ── */}
      <div className="flex items-center gap-3">
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t('common.back', language)} className={roundGlassBtn}>
            <ChevronLeft className="w-5 h-5" strokeWidth={2.2} />
          </button>
        )}
        <h1 className="flex-1 min-w-0 text-[32px] leading-[1.05] font-light tracking-[-0.03em] text-foreground truncate">
          {t('receipt.historyTitle', language)}
        </h1>
        <button
          type="button"
          onClick={handleExportCSV}
          disabled={receipts.length === 0}
          title={t('receipt.exportCSV', language)}
          aria-label="Export receipts as CSV"
          className="flex-shrink-0 h-11 px-3.5 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-foreground text-sm font-medium flex items-center gap-1.5 hover:bg-foreground/10 transition-colors disabled:opacity-40"
        >
          <Download className="w-4 h-4" />
          {t('receipt.exportCSV', language)}
        </button>
      </div>

      {/* ── Search ── */}
      <label
        htmlFor="receipt-history-search"
        className="h-[50px] px-4 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] flex items-center gap-2.5 text-muted-foreground focus-within:border-foreground/40"
        style={{ backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)' }}
      >
        <Search className="w-[18px] h-[18px] flex-shrink-0" />
        <input
          id="receipt-history-search"
          type="search"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder={t('receipt.searchPlaceholder', language)}
          aria-label={t('receipt.searchPlaceholder', language)}
          className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-foreground placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="w-8 h-8 -mr-2 rounded-full flex items-center justify-center hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </label>

      {/* ── Filter chips ── */}
      <div role="group" aria-label="Filter receipts" className="flex items-center gap-2 overflow-x-auto -mx-4 px-4 pb-0.5 [scrollbar-width:none]">
        <button
          type="button"
          aria-pressed={!hasActiveFilters}
          onClick={() => { setFilterStore(''); setFilterDateFrom(''); setFilterDateTo(''); }}
          className={chip(!hasActiveFilters)}
        >
          {t('receipt.filterAllStores', language)}
        </button>
        {topStores.map(store => (
          <button
            key={store}
            type="button"
            aria-pressed={filterStore === store}
            onClick={() => setFilterStore(filterStore === store ? '' : store)}
            className={`${chip(filterStore === store)} max-w-[160px] truncate`}
          >
            {store}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={thisMonthOn}
          onClick={() => {
            if (thisMonthOn) { setFilterDateFrom(''); }
            else { setFilterDateFrom(monthStart); setFilterDateTo(''); }
          }}
          className={chip(thisMonthOn)}
        >
          {t('receipt.statsTitle', language)}
        </button>
        <button
          type="button"
          onClick={() => setShowFilters(!showFilters)}
          aria-label="Toggle filters"
          aria-expanded={showFilters}
          className={`${chip(showFilters)} w-10 px-0 flex items-center justify-center`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Refresh"
          aria-label="Refresh receipt history"
          className={`${chip(false)} w-10 px-0 flex items-center justify-center`}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Expandable filters (store + date range) */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="glass rounded-[24px] p-4 space-y-3">
              <div>
                <label htmlFor="receipt-filter-store" className="section-label">{t('receipt.filterStore', language)}</label>
                <select
                  id="receipt-filter-store"
                  value={filterStore}
                  onChange={e => setFilterStore(e.target.value)}
                  className="w-full mt-1.5 h-11 px-4 text-[15px] rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground outline-none focus:border-foreground/40"
                >
                  <option value="">{t('receipt.filterAllStores', language)}</option>
                  {uniqueStores.map(store => (
                    <option key={store} value={store}>{store}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="receipt-filter-from" className="section-label">{t('receipt.filterFrom', language)}</label>
                  <input
                    id="receipt-filter-from"
                    type="date"
                    value={filterDateFrom}
                    onChange={e => setFilterDateFrom(e.target.value)}
                    className="w-full mt-1.5 h-11 px-3.5 text-sm rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground outline-none focus:border-foreground/40"
                  />
                </div>
                <div>
                  <label htmlFor="receipt-filter-to" className="section-label">{t('receipt.filterTo', language)}</label>
                  <input
                    id="receipt-filter-to"
                    type="date"
                    value={filterDateTo}
                    onChange={e => setFilterDateTo(e.target.value)}
                    className="w-full mt-1.5 h-11 px-3.5 text-sm rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground outline-none focus:border-foreground/40"
                  />
                </div>
              </div>
              {(hasActiveFilters || searchQuery) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-11 text-sm text-foreground underline underline-offset-[3px] font-medium hover:opacity-70"
                >
                  {t('receipt.clearFilters', language)}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── States ── */}
      {loading && receipts.length === 0 && (
        <div className="glass rounded-[28px] py-8 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {receipts.length === 0 && !loading && (
        <div className="glass rounded-[28px] px-5 py-7 flex flex-col items-center text-center gap-2 glass-rise">
          <GlassTile art="notepad" size={64} radius={22} />
          <p className="mt-1 text-[17px] font-medium text-foreground">{t('receipt.historyEmpty', language)}</p>
          <p className="text-sm text-muted-foreground">{t('receipt.historyEmptyHint', language)}</p>
        </div>
      )}

      {filteredReceipts.length === 0 && !loading && receipts.length > 0 && (
        <div className="glass rounded-[28px] px-5 py-7 flex flex-col items-center text-center gap-2">
          <span className="w-11 h-11 rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] flex items-center justify-center text-muted-foreground">
            <Search className="w-5 h-5" />
          </span>
          <p className="text-[15px] text-muted-foreground">{t('receipt.noResults', language)}</p>
        </div>
      )}

      {/* ── Receipts ── */}
      {filteredReceipts.map((receipt, idx) => {
        const isExpanded = expandedReceipt === receipt.id;
        const isSwiped = swipedId === receipt.id;
        const isDeleting = deletingId === receipt.id;
        const allShown = showAllItems === receipt.id;
        const lines = allShown ? receipt.items : receipt.items.slice(0, VISIBLE_LINES);
        const hidden = receipt.items.length - lines.length;
        const delay = Math.min(idx, 6) * 0.06;

        return (
          <motion.div
            key={receipt.id}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay, ease: [0.2, 0.8, 0.2, 1] }}
            className={`relative overflow-hidden ${isExpanded ? 'rounded-[28px]' : 'rounded-[24px]'}`}
          >
            {/* Delete button behind the card (swipe reveal) */}
            <div className="absolute right-0 top-0 bottom-0 w-20 bg-destructive flex items-center justify-center">
              <button
                type="button"
                onClick={() => handleDelete(receipt.id)}
                disabled={isDeleting}
                aria-label={`Delete receipt from ${receipt.store_name}`}
                tabIndex={isSwiped ? 0 : -1}
                className="text-white w-11 h-11 flex items-center justify-center"
              >
                {isDeleting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
              </button>
            </div>

            <motion.div
              animate={{ x: isSwiped ? -72 : 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 35 }}
              className={`glass relative z-10 ${isExpanded ? 'rounded-[28px] p-3.5 flex flex-col gap-2.5' : 'rounded-[24px]'}`}
              onTouchStart={handleTouchStart}
              onTouchEnd={(e) => handleTouchEnd(e, receipt.id)}
            >
              {/* Summary row (tap to open / close) */}
              <button
                type="button"
                onClick={() => {
                  if (isSwiped) { setSwipedId(null); return; }
                  setExpandedReceipt(isExpanded ? null : receipt.id);
                }}
                aria-expanded={isExpanded}
                className={`w-full flex items-center gap-3 text-left ${isExpanded ? '' : 'h-[68px] pl-3 pr-[18px]'}`}
              >
                <ReceiptArtTile receipt={receipt} />
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className={`${isExpanded ? 'text-[17px]' : 'text-base'} font-medium text-foreground truncate`}>
                    {receipt.store_name}
                  </span>
                  <span className="text-[13px] text-muted-foreground truncate">
                    {isExpanded
                      ? [formatReceiptDate(receipt.receipt_date), `${receipt.item_count} items`, `${t('receipt.scannedBy', language)} ${receipt.user_name}`].join(' · ')
                      : receiptMeta(receipt)}
                  </span>
                </span>
                <span className={`${isExpanded ? 'text-[17px]' : 'text-base'} font-medium text-foreground flex-shrink-0`}>
                  {formatMoney(receipt.total)}
                </span>
              </button>

              {/* Expanded: item lines + actions */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden flex flex-col gap-2.5"
                  >
                    <div className="py-1 border-t border-foreground/[0.08] flex flex-col">
                      {lines.map((item, i) => (
                        <div key={i} className="min-h-[46px] flex items-center gap-2.5">
                          <GlassTile art={artForItem(item.name)} size={38} radius={13} fill={0.79} />
                          <span className="flex-1 min-w-0 text-[15px] text-foreground truncate">
                            {item.name}
                            {(item.quantity > 1 || item.unit !== 'pieces') && (
                              <span className="ml-1.5 text-[13px] text-muted-foreground">
                                {item.quantity > 1 ? `×${item.quantity}` : ''}{item.unit !== 'pieces' ? ` ${item.unit}` : ''}
                              </span>
                            )}
                          </span>
                          <span className="text-[15px] font-medium text-foreground flex-shrink-0">{formatMoney(item.price)}</span>
                        </div>
                      ))}
                      {hidden > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllItems(receipt.id)}
                          className="self-start min-h-[32px] pl-12 text-[13px] text-muted-foreground hover:text-foreground"
                        >
                          {`+ ${hidden} more`}
                        </button>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onReAddReceipt(receipt); }}
                        className="flex-1 min-w-0 h-[50px] pl-[5px] pr-4 rounded-full bg-[#1C1C1E] text-white text-[15px] font-medium flex items-center gap-2.5 active:scale-[0.98] transition-transform"
                      >
                        <span className="w-10 h-10 flex-shrink-0 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                          <RotateCcw className="w-[18px] h-[18px]" strokeWidth={2.2} />
                        </span>
                        <span className="truncate">{t('receipt.reAddToList', language)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDelete(receipt.id); }}
                        disabled={isDeleting}
                        aria-label={`${t('common.delete', language)} receipt from ${receipt.store_name}`}
                        className="flex-shrink-0 w-[50px] h-[50px] rounded-full bg-[var(--glass-tile)] border border-[var(--glass-border)] text-destructive flex items-center justify-center hover:bg-destructive/10 transition-colors"
                      >
                        {isDeleting ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Trash2 className="w-[18px] h-[18px]" />}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        );
      })}
    </section>
  );
}
