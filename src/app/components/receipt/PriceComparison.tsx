import React, { useState, useMemo } from 'react';
import { BarChart3, ChevronDown, TrendingDown, TrendingUp, Minus, Search } from 'lucide-react';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { motion, AnimatePresence } from 'motion/react';

interface ReceiptHistoryRecord {
  id: string;
  store_name: string;
  receipt_date: string;
  items: Array<{ name: string; quantity: number; unit: string; price: number }>;
  total: number;
  created_at: string;
}

interface PricePoint {
  store: string;
  date: string;
  price: number;
  quantity: number;
  unit: string;
  unitPrice: number;
}

interface ItemPriceData {
  name: string;
  pricePoints: PricePoint[];
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  bestStore: string;
  trend: 'up' | 'down' | 'stable';
}

interface PriceComparisonProps {
  receipts: ReceiptHistoryRecord[];
  currencySymbol?: string;
}

export function PriceComparison({ receipts, currencySymbol }: PriceComparisonProps) {
  const { language } = useLanguage();
  const { currencySymbol: ctxSymbol } = useCurrency();
  const sym = currencySymbol ?? ctxSymbol;
  const [expanded, setExpanded] = useState(false);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const itemPriceMap = useMemo(() => {
    const map: Record<string, PricePoint[]> = {};

    for (const receipt of receipts) {
      for (const item of (receipt.items || [])) {
        const key = (item.name || '').toLowerCase().trim();
        if (!key) continue;
        if (!map[key]) map[key] = [];
        const qty = Number(item.quantity) || 1;
        const price = Number(item.price) || 0;
        const unitPrice = qty > 0 ? price / qty : price;
        map[key].push({
          store: receipt.store_name || 'Unknown',
          date: receipt.receipt_date || '',
          price,
          quantity: qty,
          unit: item.unit || 'pieces',
          unitPrice,
        });
      }
    }

    // Only keep items with 2+ price points
    const result: ItemPriceData[] = [];
    for (const [name, points] of Object.entries(map)) {
      if (points.length < 2) continue;

      points.sort((a, b) => a.date.localeCompare(b.date));

      const prices = points.map(p => p.unitPrice);
      const avg = prices.reduce((s, p) => s + p, 0) / prices.length;
      const min = Math.min(...prices);
      const max = Math.max(...prices);

      // Best store = lowest average unit price
      const storeAvg: Record<string, { total: number; count: number }> = {};
      for (const p of points) {
        if (!storeAvg[p.store]) storeAvg[p.store] = { total: 0, count: 0 };
        storeAvg[p.store].total += p.unitPrice;
        storeAvg[p.store].count += 1;
      }
      const bestStore = Object.entries(storeAvg)
        .map(([store, d]) => ({ store, avg: d.total / d.count }))
        .sort((a, b) => a.avg - b.avg)[0]?.store || '';

      // Trend: compare first half avg to second half avg
      const mid = Math.floor(prices.length / 2);
      const firstHalf = prices.slice(0, mid);
      const secondHalf = prices.slice(mid);
      const firstAvg = firstHalf.reduce((s, p) => s + p, 0) / (firstHalf.length || 1);
      const secondAvg = secondHalf.reduce((s, p) => s + p, 0) / (secondHalf.length || 1);
      const diff = secondAvg - firstAvg;
      const trend: 'up' | 'down' | 'stable' =
        Math.abs(diff) < avg * 0.05 ? 'stable' : diff > 0 ? 'up' : 'down';

      result.push({
        name: points[0].store ? name : name,
        pricePoints: points,
        avgPrice: avg,
        minPrice: min,
        maxPrice: max,
        bestStore,
        trend,
      });
    }

    // Sort by most data points
    result.sort((a, b) => b.pricePoints.length - a.pricePoints.length);
    return result;
  }, [receipts]);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return itemPriceMap;
    const q = searchQuery.toLowerCase();
    return itemPriceMap.filter(item => item.name.includes(q));
  }, [itemPriceMap, searchQuery]);

  const selectedData = selectedItem
    ? itemPriceMap.find(i => i.name === selectedItem)
    : null;

  if (itemPriceMap.length === 0) return null;

  const formatPrice = (n: number) =>
    sym + n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const TrendIcon = ({ trend }: { trend: 'up' | 'down' | 'stable' }) => {
    if (trend === 'up') return <TrendingUp className="w-3.5 h-3.5 text-red-500" />;
    if (trend === 'down') return <TrendingDown className="w-3.5 h-3.5 text-green-500" />;
    return <Minus className="w-3.5 h-3.5 text-muted-foreground" />;
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="mt-6">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 mb-3"
      >
        <BarChart3 className="w-4 h-4 text-primary" />
        <h2 className="font-semibold text-foreground">{t('receipt.priceComparison', language)}</h2>
        <span className="text-xs text-muted-foreground ml-1">({itemPriceMap.length} items)</span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground ml-auto transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            {/* Search */}
            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('receipt.searchItems', language)}
                className="w-full pl-8 pr-3 py-2 text-sm rounded-xl border border-border bg-input-background text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary"
              />
            </div>

            {/* Item list */}
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {filteredItems.slice(0, 20).map(item => {
                const isSelected = selectedItem === item.name;
                const displayName = item.name.charAt(0).toUpperCase() + item.name.slice(1);

                return (
                  <div key={item.name}>
                    <button
                      onClick={() => setSelectedItem(isSelected ? null : item.name)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-primary/5 border-primary/30'
                          : 'bg-card border-border hover:bg-muted/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <TrendIcon trend={item.trend} />
                          <span className="font-medium text-sm text-foreground truncate">{displayName}</span>
                          <span className="text-xs text-muted-foreground">({item.pricePoints.length}x)</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-xs text-muted-foreground">
                            {formatPrice(item.minPrice)} - {formatPrice(item.maxPrice)}
                          </span>
                        </div>
                      </div>
                      {!isSelected && item.bestStore && (
                        <p className="text-xs text-muted-foreground mt-0.5 ml-5.5">
                          {t('receipt.bestAt', language)} {item.bestStore}
                        </p>
                      )}
                    </button>

                    {/* Expanded price history */}
                    <AnimatePresence>
                      {isSelected && selectedData && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="mx-2 mt-1 mb-2 bg-muted/30 rounded-lg p-3 space-y-2">
                            {/* Summary bar */}
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>{t('receipt.avgPrice', language)}: <span className="text-foreground font-medium">{formatPrice(selectedData.avgPrice)}</span></span>
                              <span>{t('receipt.bestAt', language)}: <span className="text-foreground font-medium">{selectedData.bestStore}</span></span>
                            </div>

                            {/* Visual price bar chart */}
                            <div className="space-y-1.5">
                              {selectedData.pricePoints.map((p, idx) => {
                                const maxP = selectedData.maxPrice;
                                const width = maxP > 0 ? Math.max(20, (p.unitPrice / maxP) * 100) : 50;
                                const isMin = p.unitPrice === selectedData.minPrice;
                                const isMax = p.unitPrice === selectedData.maxPrice;

                                return (
                                  <div key={idx} className="flex items-center gap-2 text-xs">
                                    <span className="w-14 text-muted-foreground truncate flex-shrink-0">{formatDate(p.date)}</span>
                                    <div className="flex-1 h-5 bg-border/30 rounded overflow-hidden relative">
                                      <div
                                        className={`h-full rounded transition-all ${
                                          isMin ? 'bg-green-500/60' : isMax ? 'bg-red-500/40' : 'bg-primary/30'
                                        }`}
                                        style={{ width: `${width}%` }}
                                      />
                                      <span className="absolute right-2 top-0.5 text-[10px] font-medium text-foreground">
                                        {formatPrice(p.unitPrice)}
                                      </span>
                                    </div>
                                    <span className="w-20 text-muted-foreground truncate flex-shrink-0 text-right">{p.store}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            {filteredItems.length === 0 && (
              <p className="text-sm text-center text-muted-foreground py-4">
                {t('receipt.noPriceData', language)}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}