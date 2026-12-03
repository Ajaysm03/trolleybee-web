import React, { useMemo } from 'react';
import { Wallet, Receipt, TrendingUp, Package, Store } from 'lucide-react';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';

/** YYYY-MM of a date in the user's LOCAL time zone. */
function localMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Which month a receipt belongs to: its printed receipt date (already a local
 * YYYY-MM-DD), or — when missing — the local month it was saved in.
 */
function receiptMonth(r: { receipt_date?: string; created_at?: string }): string {
  if (r.receipt_date && /^\d{4}-\d{2}/.test(r.receipt_date)) return r.receipt_date.slice(0, 7);
  if (r.created_at) {
    const d = new Date(r.created_at);
    if (!isNaN(d.getTime())) return localMonthKey(d);
  }
  return '';
}

interface ReceiptHistoryRecord {
  id: string;
  store_name: string;
  receipt_date: string;
  items: Array<{ name: string; quantity: number; unit: string; price: number }>;
  total: number;
  item_count: number;
  created_at: string;
}

interface ReceiptStatsProps {
  receipts: ReceiptHistoryRecord[];
}

const STAT_CARDS = [
  {
    key: 'monthlyTotal',
    labelKey: 'receipt.statsMonthlySpend',
    Icon: Wallet,
    // Hero tile: lime with ink text
    cardClass: 'bg-highlight text-highlight-foreground border border-[var(--glass-border)] shadow-[var(--glass-shadow)]',
    iconClass: 'bg-[#1C1C1E] text-[#DCF24A]',
    labelClass: 'text-[#1C1C1E]/70',
    valueClass: 'text-[#1C1C1E]',
    isCurrency: true,
  },
  {
    key: 'receiptCount',
    labelKey: 'receipt.statsReceipts',
    Icon: Receipt,
    cardClass: 'glass',
    iconClass: 'glass-tile bg-[var(--glass-tile)] text-foreground',
    labelClass: 'text-muted-foreground',
    valueClass: 'text-foreground',
    isCurrency: false,
  },
  {
    key: 'avgPerTrip',
    labelKey: 'receipt.statsAvgTrip',
    Icon: TrendingUp,
    cardClass: 'glass',
    iconClass: 'glass-tile bg-[var(--glass-tile)] text-foreground',
    labelClass: 'text-muted-foreground',
    valueClass: 'text-foreground',
    isCurrency: true,
  },
  {
    key: 'totalItems',
    labelKey: 'receipt.statsItems',
    Icon: Package,
    cardClass: 'glass',
    iconClass: 'glass-tile bg-[var(--glass-tile)] text-foreground',
    labelClass: 'text-muted-foreground',
    valueClass: 'text-foreground',
    isCurrency: false,
  },
] as const;

// Store letter-to-color mapping (deterministic)
// Orchard Glass accents: lime, apricot, blush, sage, butter
const STORE_COLORS = ['#DCF24A', '#F7BE8A', '#F2B6C6', '#CFE2B0', '#F8D27A'];
function getStoreColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return STORE_COLORS[Math.abs(hash) % STORE_COLORS.length];
}

export function ReceiptStats({ receipts }: ReceiptStatsProps) {
  const { language } = useLanguage();
  const { currency } = useCurrency();

  const stats = useMemo(() => {
    const currentMonth = localMonthKey(new Date());

    const thisMonthReceipts = receipts.filter(r => receiptMonth(r) === currentMonth);

    const monthlyTotal = thisMonthReceipts.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
    const avgPerTrip = thisMonthReceipts.length > 0
      ? monthlyTotal / thisMonthReceipts.length
      : 0;

    const storeMap: Record<string, { count: number; total: number }> = {};
    for (const r of receipts) {
      const store = r.store_name || 'Unknown';
      if (!storeMap[store]) storeMap[store] = { count: 0, total: 0 };
      storeMap[store].count += 1;
      storeMap[store].total += Number(r.total) || 0;
    }
    const topStores = Object.entries(storeMap)
      .sort(([, a], [, b]) => b.count - a.count)
      .slice(0, 3)
      .map(([name, data]) => ({ name, ...data, color: getStoreColor(name) }));

    const totalItems = thisMonthReceipts.reduce((sum, r) => {
      const count = r.item_count || (Array.isArray(r.items) ? r.items.length : 0);
      return sum + count;
    }, 0);

    return { monthlyTotal, receiptCount: thisMonthReceipts.length, avgPerTrip, topStores, totalItems };
  }, [receipts]);

  if (receipts.length === 0) return null;

  const formatCurrency = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);

  const values: Record<string, number> = {
    monthlyTotal: stats.monthlyTotal,
    receiptCount: stats.receiptCount,
    avgPerTrip: stats.avgPerTrip,
    totalItems: stats.totalItems,
  };

  return (
    <div className="mb-6">
      {/* Section header */}
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="w-4 h-4 text-foreground" />
        <h2 className="font-display text-xl text-foreground">{t('receipt.statsTitle', language)}</h2>
      </div>

      {/* 2×2 Premium stat cards */}
      <div className="grid grid-cols-2 gap-2.5 mb-3">
        {STAT_CARDS.map(({ key, labelKey, Icon, cardClass, iconClass, labelClass, valueClass, isCurrency }) => (
          <div
            key={key}
            className={`${cardClass} rounded-[28px] p-4`}
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center mb-2.5 ${iconClass}`}
            >
              <Icon className="w-4 h-4" />
            </div>
            <p className={`text-[10px] uppercase tracking-wider font-medium leading-tight mb-1 ${labelClass}`}>
              {t(labelKey, language)}
            </p>
            <p className={`font-display text-2xl leading-tight ${valueClass}`}>
              {isCurrency ? formatCurrency(values[key]) : values[key]}
            </p>
          </div>
        ))}
      </div>

      {/* Top stores — premium ranked card */}
      {stats.topStores.length > 0 && (
        <div className="glass rounded-[28px] overflow-hidden">
          <div className="flex items-center gap-1.5 px-4 pt-3.5 pb-2 border-b border-[var(--glass-border)]">
            <Store className="w-3.5 h-3.5 text-foreground" />
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {t('receipt.statsTopStores', language)}
            </p>
          </div>
          <div className="divide-y divide-[var(--glass-border)]">
            {stats.topStores.map((store, i) => (
              <div key={store.name} className="flex items-center gap-3 px-4 py-3">
                {/* Rank badge */}
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center flex-shrink-0 ${
                    i === 0 ? 'bg-[#DCF24A] text-[#1C1C1E]' : 'bg-foreground text-background'
                  }`}
                >
                  {i + 1}
                </span>
                {/* Store avatar */}
                <div
                  className="glass-tile w-9 h-9 rounded-full flex items-center justify-center font-display text-base flex-shrink-0"
                  style={{
                    background: `radial-gradient(circle at 50% 74%, ${store.color}, transparent 80%), var(--glass-tile)`,
                    color: 'var(--foreground)',
                  }}
                >
                  {store.name.charAt(0).toUpperCase()}
                </div>
                {/* Store name + trips */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{store.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {store.count} {store.count === 1 ? 'trip' : 'trips'}
                  </p>
                </div>
                {/* Total */}
                <span className="font-display text-base text-foreground flex-shrink-0">
                  {formatCurrency(store.total)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
