import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  Receipt, Store, Calendar, ChevronDown, Check,
  Search, X, Download, Trash2, RefreshCw, Filter, Loader2,
} from 'lucide-react';
import { useLanguage } from '../../lib/LanguageContext';
import { useAuth } from '../../lib/AuthContext';
import { t } from '../../lib/i18n';
import { apiFetch } from '../../lib/supabase';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'motion/react';

interface ReceiptHistoryRecord {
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

interface ReceiptHistorySectionProps {
  receipts: ReceiptHistoryRecord[];
  onRefresh: () => void;
  onReAddReceipt: (receipt: ReceiptHistoryRecord) => void;
  loading: boolean;
}

export function ReceiptHistorySection({
  receipts,
  onRefresh,
  onReAddReceipt,
  loading,
}: ReceiptHistorySectionProps) {
  const { language } = useLanguage();
  const { user } = useAuth();
  const [expandedReceipt, setExpandedReceipt] = useState<string | null>(null);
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
    const data = filteredReceipts.length > 0 ? filteredReceipts : receipts;
    if (data.length === 0) {
      toast.error('No receipts to export');
      return;
    }

    const rows: string[] = [
      'Receipt Date,Store,Item,Quantity,Unit,Price,Total,Scanned By'
    ];

    for (const r of data) {
      for (const item of (r.items || [])) {
        rows.push([
          r.receipt_date || '',
          `"${(r.store_name || '').replace(/"/g, '""')}"`,
          `"${(item.name || '').replace(/"/g, '""')}"`,
          item.quantity || 1,
          item.unit || 'pieces',
          (Number(item.price) || 0).toFixed(2),
          (Number(r.total) || 0).toFixed(2),
          `"${(r.user_name || '').replace(/"/g, '""')}"`,
        ].join(','));
      }
    }

    const csvContent = rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trolleybee-receipts-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(t('receipt.exportSuccess', language));
  }, [filteredReceipts, receipts, language]);

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const handleTouchStart = (e: React.TouchEvent, id: string) => {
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

  const getStoreColor = (name: string) => {
    const colors = ['#4A90D9', '#E87040', '#A070D0', '#44B48A', '#D0704A'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  };

  if (receipts.length === 0 && !loading) return null;

  return (
    <div className="mt-6">
      {/* Section header */}
      <div className="flex items-center gap-2 mb-3">
        <Receipt className="w-4 h-4 text-primary" />
        <h2 className="font-semibold text-foreground">{t('receipt.historyTitle', language)}</h2>
        <span
          className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
          style={{ background: 'color-mix(in srgb, var(--primary) 12%, transparent)', color: 'var(--primary)' }}
        >
          {receipts.length}
        </span>
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
            title="Refresh"
            aria-label="Refresh receipt history"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleExportCSV}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors"
            title={t('receipt.exportCSV', language)}
            aria-label="Export receipts as CSV"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search & Filter bar */}
      <div className="space-y-2 mb-3">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('receipt.searchPlaceholder', language)}
              className="w-full pl-9 pr-8 py-2 text-sm rounded-full border border-border bg-input-background text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary"
              style={{ boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.06)' }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Toggle filters"
            aria-expanded={showFilters}
            className={`px-3 py-2 rounded-full border text-sm flex items-center gap-1.5 transition-colors ${
              hasActiveFilters
                ? 'bg-primary/10 border-primary/30 text-primary'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Expandable filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="bg-card rounded-xl border border-border p-3 space-y-2.5">
                <div>
                  <label className="text-xs text-muted-foreground font-medium">{t('receipt.filterStore', language)}</label>
                  <select
                    value={filterStore}
                    onChange={e => setFilterStore(e.target.value)}
                    className="w-full mt-1 px-3 py-2 text-sm rounded-lg border border-border bg-input-background text-foreground outline-none focus:border-primary"
                  >
                    <option value="">{t('receipt.filterAllStores', language)}</option>
                    {uniqueStores.map(store => (
                      <option key={store} value={store}>{store}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground font-medium">{t('receipt.filterFrom', language)}</label>
                    <input
                      type="date"
                      value={filterDateFrom}
                      onChange={e => setFilterDateFrom(e.target.value)}
                      className="w-full mt-1 px-3 py-2 text-sm rounded-lg border border-border bg-input-background text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium">{t('receipt.filterTo', language)}</label>
                    <input
                      type="date"
                      value={filterDateTo}
                      onChange={e => setFilterDateTo(e.target.value)}
                      className="w-full mt-1 px-3 py-2 text-sm rounded-lg border border-border bg-input-background text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-xs text-primary hover:text-primary-hover font-medium"
                  >
                    {t('receipt.clearFilters', language)}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Receipt list */}
      {loading && receipts.length === 0 && (
        <div className="text-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground mx-auto" />
        </div>
      )}

      {filteredReceipts.length === 0 && !loading && receipts.length > 0 && (
        <div className="text-center py-6 text-muted-foreground">
          <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">{t('receipt.noResults', language)}</p>
        </div>
      )}

      <div className="space-y-2.5">
        {filteredReceipts.map((receipt) => {
          const storeColor = getStoreColor(receipt.store_name);
          const isExpanded = expandedReceipt === receipt.id;
          const isSwiped = swipedId === receipt.id;
          const isDeleting = deletingId === receipt.id;

          return (
            <div key={receipt.id} className="relative overflow-hidden rounded-2xl">
              {/* Delete button behind the card (swipe reveal) */}
              <div className="absolute right-0 top-0 bottom-0 w-20 bg-destructive flex items-center justify-center rounded-r-2xl">
                <button
                  onClick={() => handleDelete(receipt.id)}
                  disabled={isDeleting}
                  className="text-white p-2"
                >
                  {isDeleting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                </button>
              </div>

              <motion.div
                animate={{ x: isSwiped ? -72 : 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                className="bg-card rounded-2xl border border-border relative z-10 overflow-hidden"
                onTouchStart={(e) => handleTouchStart(e, receipt.id)}
                onTouchEnd={(e) => handleTouchEnd(e, receipt.id)}
              >
                {/* Receipt header */}
                <button
                  onClick={() => {
                    if (isSwiped) { setSwipedId(null); return; }
                    setExpandedReceipt(isExpanded ? null : receipt.id);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-muted/20 transition-colors"
                >
                  <div
                    className="w-11 h-11 rounded-[13px] flex items-center justify-center flex-shrink-0 text-base font-extrabold"
                    style={{ background: storeColor + '22', border: `1.5px solid ${storeColor}55`, color: storeColor }}
                  >
                    {receipt.store_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-foreground truncate">
                      {receipt.store_name}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDate(receipt.receipt_date)}
                      </span>
                      <span>·</span>
                      <span>{receipt.item_count} items</span>
                      {receipt.list_name && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-[80px]">{receipt.list_name}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 flex flex-col items-end gap-1">
                    <p className="text-sm font-bold" style={{ color: 'var(--primary)' }}>
                      ₹{receipt.total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </p>
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center"
                      style={{
                        background: isExpanded ? 'color-mix(in srgb, var(--primary) 12%, transparent)' : 'rgba(0,0,0,0.06)',
                        transition: 'transform 0.25s ease, background 0.2s',
                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      }}
                    >
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                  </div>
                </button>

                {/* Expanded items */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-border">
                        <div className="px-4 py-2">
                          {receipt.items.map((item, idx) => (
                            <div key={idx}>
                              <div className="flex items-center gap-2.5 py-2">
                                <div
                                  className="w-[18px] h-[18px] rounded-full flex items-center justify-center flex-shrink-0"
                                  style={{ background: 'color-mix(in srgb, var(--primary) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 35%, transparent)' }}
                                >
                                  <Check className="w-2.5 h-2.5 text-primary" />
                                </div>
                                <span className="flex-1 text-sm text-foreground truncate">{item.name}</span>
                                <span className="text-xs text-muted-foreground flex-shrink-0 mr-2">
                                  {item.quantity > 1 ? `×${item.quantity}` : ''}{item.unit !== 'pieces' ? ` ${item.unit}` : ''}
                                </span>
                                <span className="text-sm font-semibold text-foreground flex-shrink-0">
                                  ₹{item.price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                                </span>
                              </div>
                              {idx < receipt.items.length - 1 && <div className="h-px bg-border/50 ml-7" />}
                            </div>
                          ))}
                        </div>
                        {/* Footer */}
                        <div className="px-4 py-2 border-t border-border/60 flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">
                            {t('receipt.scannedBy', language)} {receipt.user_name}
                          </span>
                          <span className="text-sm font-bold text-foreground">
                            ₹{receipt.total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                          </span>
                        </div>
                        {/* Action buttons — pill style */}
                        <div className="px-4 pb-3.5 pt-1.5 flex gap-2.5">
                          <button
                            onClick={(e) => { e.stopPropagation(); onReAddReceipt(receipt); }}
                            className="flex-1 h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.97]"
                            style={{ background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 30%, transparent)', color: 'var(--primary)' }}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {t('receipt.reAddToList', language)}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(receipt.id); }}
                            disabled={isDeleting}
                            className="h-9 px-4 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.97]"
                            style={{ background: 'color-mix(in srgb, var(--destructive) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--destructive) 30%, transparent)', color: 'var(--destructive)' }}
                          >
                            {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                            {t('common.delete', language)}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
