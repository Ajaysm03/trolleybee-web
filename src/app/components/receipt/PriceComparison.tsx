import React, { useState, useMemo } from 'react';
import { BarChart3, ChevronDown, TrendingDown, TrendingUp, Minus, Search } from 'lucide-react';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { useCurrency } from '../../lib/currencyContext';
import { motion, AnimatePresence } from 'motion/react';
import { GlassTile, artForItem } from '../glass/GlassArt';

interface ReceiptHistoryRecord {
  id: string;
  store_name: string;
  receipt_date: string;
  items: Array<{ name: string; quantity: number; unit: string; price: number }>;
  total: number;
  created_at: string;
}

/**
 * Units are converted to a base unit so prices compare fairly:
 * g → kg, ml → l, dozen → pieces. Only items in the same base unit are
 * compared with each other (₹/kg is never compared with ₹/piece).
 */
const UNIT_TO_BASE: Record<string, { base: string; factor: number }> = {
  kg: { base: 'kg', factor: 1 }, kgs: { base: 'kg', factor: 1 }, kilogram: { base: 'kg', factor: 1 },
  g: { base: 'kg', factor: 0.001 }, gm: { base: 'kg', factor: 0.001 }, gms: { base: 'kg', factor: 0.001 }, gram: { base: 'kg', factor: 0.001 }, grams: { base: 'kg', factor: 0.001 },
  l: { base: 'l', factor: 1 }, liter: { base: 'l', factor: 1 }, litre: { base: 'l', factor: 1 }, liters: { base: 'l', factor: 1 }, ltr: { base: 'l', factor: 1 },
  ml: { base: 'l', factor: 0.001 },
  pieces: { base: 'piece', factor: 1 }, piece: { base: 'piece', factor: 1 }, pcs: { base: 'piece', factor: 1 }, pc: { base: 'piece', factor: 1 },
  dozen: { base: 'piece', factor: 12 },
  pack: { base: 'pack', factor: 1 }, packs: { base: 'pack', factor: 1 }, packet: { base: 'pack', factor: 1 },
  bundle: { base: 'bundle', factor: 1 }, bundles: { base: 'bundle', factor: 1 },
};

function toBaseUnit(unit: string | undefined): { base: string; factor: number } {
  const key = (unit || 'pieces').toLowerCase().trim();
  return UNIT_TO_BASE[key] ?? { base: key, factor: 1 };
}

interface PricePoint {
  store: string;
  date: string;
  price: number;
  quantity: number;
  unit: string;
  unitPrice: number;
  /** Base unit the unitPrice is expressed in (kg, l, piece, pack…) */
  baseUnit: string;
}

interface ItemPriceData {
  name: string;
  baseUnit: string;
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
        // price is the line total for the whole quantity
        const price = Number(item.price) || 0;
        if (price <= 0) continue;
        const { base, factor } = toBaseUnit(item.unit);
        const baseQty = qty * factor;
        const unitPrice = baseQty > 0 ? price / baseQty : price;
        map[key].push({
          store: receipt.store_name || 'Unknown',
          date: receipt.receipt_date || '',
          price,
          quantity: qty,
          unit: item.unit || 'pieces',
          unitPrice,
          baseUnit: base,
        });
      }
    }

    // Only keep items with 2+ price points
    const result: ItemPriceData[] = [];
    for (const [name, allPoints] of Object.entries(map)) {
      // Compare only purchases in compatible units: use the most common base unit
      const unitCounts: Record<string, number> = {};
      for (const p of allPoints) unitCounts[p.baseUnit] = (unitCounts[p.baseUnit] || 0) + 1;
      const baseUnit = Object.entries(unitCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'piece';
      const points = allPoints.filter(p => p.baseUnit === baseUnit);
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
        name,
        baseUnit,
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
    if (trend === 'up') return <TrendingUp className="w-3.5 h-3.5 text-destructive" />;
    if (trend === 'down') return <TrendingDown className="w-3.5 h-3.5 text-success" />;
    return <Minus className="w-3.5 h-3.5 text-muted-foreground" />;
  };

  const formatPerUnit = (n: number, baseUnit: string) => `${formatPrice(n)}/${baseUnit}`;

  const formatDate = (dateStr: string) => {
    try {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
      const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="glass rounded-[28px] p-4">
      <button
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="w-full min-h-[44px] flex items-center gap-2"
      >
        <BarChart3 className="w-4 h-4 text-foreground" />
        <h2 className="text-[17px] font-medium text-foreground">{t('receipt.priceComparison', language)}</h2>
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
            <div className="relative mb-3 mt-3">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('receipt.searchItems', language)}
                aria-label={t('receipt.searchItems', language)}
                className="w-full pl-8 pr-3 py-2 text-sm rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-foreground/40"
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
                      className={`w-full px-3 py-2.5 rounded-[20px] border text-left transition-all ${
                        isSelected
                          ? 'bg-highlight/30 border-[#DCF24A]'
                          : 'bg-[var(--glass-tile)] border-[var(--glass-border)] hover:bg-foreground/5'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <GlassTile art={artForItem(item.name)} size={32} />
                          <TrendIcon trend={item.trend} />
                          <span className="font-medium text-sm text-foreground truncate">{displayName}</span>
                          <span className="text-xs text-muted-foreground">({item.pricePoints.length}x)</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-xs text-muted-foreground">
                            {formatPrice(item.minPrice)} - {formatPerUnit(item.maxPrice, item.baseUnit)}
                          </span>
                        </div>
                      </div>
                      {!isSelected && item.bestStore && (
                        <p className="text-xs text-muted-foreground mt-0.5 ml-[62px]">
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
                          <div className="mx-2 mt-1 mb-2 glass-tile bg-[var(--glass-tile)] rounded-[20px] p-3 space-y-2">
                            {/* Summary bar */}
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>{t('receipt.avgPrice', language)}: <span className="text-foreground font-medium">{formatPerUnit(selectedData.avgPrice, selectedData.baseUnit)}</span></span>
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
                                    <div className="flex-1 h-5 bg-foreground/5 rounded-full overflow-hidden relative">
                                      <div
                                        className={`h-full rounded-full transition-all ${
                                          isMin ? 'bg-[#DCF24A]' : isMax ? 'bg-destructive/35' : 'bg-foreground/15'
                                        }`}
                                        style={{ width: `${width}%` }}
                                      />
                                      <span className="absolute right-2 top-0.5 text-[10px] font-medium text-foreground">
                                        {formatPerUnit(p.unitPrice, p.baseUnit)}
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