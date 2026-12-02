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
    iconColor: 'text-emerald-500 dark:text-emerald-400',
    bgLight: 'from-emerald-50 to-green-50/60',
    bgDark: 'dark:from-emerald-950/40 dark:to-green-950/30',
    borderLight: 'border-emerald-100',
    borderDark: 'dark:border-emerald-800/30',
    isCurrency: true,
  },
  {
    key: 'receiptCount',
    labelKey: 'receipt.statsReceipts',
    Icon: Receipt,
    iconColor: 'text-sky-500 dark:text-sky-400',
    bgLight: 'from-sky-50 to-blue-50/60',
    bgDark: 'dark:from-sky-950/40 dark:to-blue-950/30',
    borderLight: 'border-sky-100',
    borderDark: 'dark:border-sky-800/30',
    isCurrency: false,
  },
  {
    key: 'avgPerTrip',
    labelKey: 'receipt.statsAvgTrip',
    Icon: TrendingUp,
    iconColor: 'text-violet-500 dark:text-violet-400',
    bgLight: 'from-violet-50 to-purple-50/60',
    bgDark: 'dark:from-violet-950/40 dark:to-purple-950/30',
    borderLight: 'border-violet-100',
    borderDark: 'dark:border-violet-800/30',
    isCurrency: true,
  },
  {
    key: 'totalItems',
    labelKey: 'receipt.statsItems',
    Icon: Package,
    iconColor: 'text-orange-500 dark:text-orange-400',
    bgLight: 'from-orange-50 to-amber-50/60',
    bgDark: 'dark:from-orange-950/40 dark:to-amber-950/30',
    borderLight: 'border-orange-100',
    borderDark: 'dark:border-orange-800/30',
    isCurrency: false,
  },
] as const;

// Store letter-to-color mapping (deterministic)
const STORE_COLORS = ['#4A90D9', '#E87040', '#A070D0', '#44B48A', '#D0704A'];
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
        <TrendingUp className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">{t('receipt.statsTitle', language)}</h2>
      </div>

      {/* 2×2 Premium stat cards */}
      <div className="grid grid-cols-2 gap-2.5 mb-3">
        {STAT_CARDS.map(({ key, labelKey, Icon, iconColor, bgLight, bgDark, borderLight, borderDark, isCurrency }) => (
          <div
            key={key}
            className={`bg-gradient-to-br ${bgLight} ${bgDark} rounded-2xl border ${borderLight} ${borderDark} p-3.5`}
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2.5 ${iconColor} bg-white/60 dark:bg-black/20`}
            >
              <Icon className="w-4 h-4" />
            </div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium leading-tight mb-1">
              {t(labelKey, language)}
            </p>
            <p className="text-xl font-bold text-foreground leading-tight">
              {isCurrency ? formatCurrency(values[key]) : values[key]}
            </p>
          </div>
        ))}
      </div>

      {/* Top stores — premium ranked card */}
      {stats.topStores.length > 0 && (
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <div className="flex items-center gap-1.5 px-4 pt-3 pb-2 border-b border-border/50">
            <Store className="w-3.5 h-3.5 text-primary" />
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {t('receipt.statsTopStores', language)}
            </p>
          </div>
          <div className="divide-y divide-border/50">
            {stats.topStores.map((store, i) => (
              <div key={store.name} className="flex items-center gap-3 px-4 py-3">
                {/* Rank badge */}
                <span
                  className="w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center flex-shrink-0 text-white"
                  style={{ background: i === 0 ? '#F59E0B' : i === 1 ? '#94A3B8' : '#92694A' }}
                >
                  {i + 1}
                </span>
                {/* Store avatar */}
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-extrabold flex-shrink-0"
                  style={{
                    background: store.color + '22',
                    border: `1.5px solid ${store.color}55`,
                    color: store.color,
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
                <span
                  className="text-sm font-bold flex-shrink-0"
                  style={{ color: i === 0 ? 'var(--primary)' : undefined }}
                >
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
