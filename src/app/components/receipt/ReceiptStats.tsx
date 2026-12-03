import React, { useMemo } from 'react';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { ReceiptArtTile } from './ReceiptHistorySection';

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
  { key: 'monthlyTotal', labelKey: 'receipt.statsMonthlySpend', isCurrency: true, hero: true },
  { key: 'receiptCount', labelKey: 'receipt.statsReceipts', isCurrency: false, hero: false },
  { key: 'avgPerTrip', labelKey: 'receipt.statsAvgTrip', isCurrency: true, hero: false },
  { key: 'totalItems', labelKey: 'receipt.statsItems', isCurrency: false, hero: false },
] as const;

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

    const storeMap: Record<string, { count: number; total: number; sample: ReceiptHistoryRecord }> = {};
    for (const r of receipts) {
      const store = r.store_name || 'Unknown';
      if (!storeMap[store]) storeMap[store] = { count: 0, total: 0, sample: r };
      storeMap[store].count += 1;
      storeMap[store].total += Number(r.total) || 0;
    }
    const topStores = Object.entries(storeMap)
      .sort(([, a], [, b]) => b.count - a.count)
      .slice(0, 3)
      .map(([name, data]) => ({ name, ...data }));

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
    <section className="flex flex-col gap-2.5" aria-label={t('receipt.statsTitle', language)}>
      <h2 className="mx-1 mt-1 text-[13px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
        {t('receipt.statsTitle', language)}
      </h2>

      {/* 2×2 stat tiles — the month's spend is the lime hero tile */}
      <div className="grid grid-cols-2 gap-2.5">
        {STAT_CARDS.map(({ key, labelKey, isCurrency, hero }) => (
          <div
            key={key}
            className={hero
              ? 'rounded-[26px] px-4 py-3.5 bg-[#DCF24A] text-[#1C1C1E] border border-[var(--glass-border)]'
              : 'glass rounded-[26px] px-4 py-3.5'}
          >
            <p className={`text-[13px] ${hero ? 'text-[#1C1C1E]/70' : 'text-muted-foreground'}`}>
              {t(labelKey, language)}
            </p>
            <p className={`mt-0.5 text-[22px] leading-tight font-medium tracking-[-0.01em] ${hero ? 'text-[#1C1C1E]' : 'text-foreground'}`}>
              {isCurrency ? formatCurrency(values[key]) : values[key]}
            </p>
          </div>
        ))}
      </div>

      {/* Top stores */}
      {stats.topStores.length > 0 && (
        <>
          <h2 className="mx-1 mt-2 text-[13px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
            {t('receipt.statsTopStores', language)}
          </h2>
          {stats.topStores.map((store) => (
            <div key={store.name} className="glass h-16 pl-3 pr-[18px] rounded-[24px] flex items-center gap-3">
              <ReceiptArtTile receipt={store.sample} size={42} />
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="text-base font-medium text-foreground truncate">{store.name}</span>
                <span className="text-xs text-muted-foreground">
                  {store.count} {store.count === 1 ? 'trip' : 'trips'}
                </span>
              </span>
              <span className="text-base font-medium text-foreground flex-shrink-0">
                {formatCurrency(store.total)}
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
