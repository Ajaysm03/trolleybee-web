import React, { useMemo, useState } from 'react';
import { Search, ArrowUpRight, ArrowDownRight, Minus, TrendingUp } from 'lucide-react';
import type { GroceryItem, SupportedLanguage } from '../../lib/types';
import { getLocalizedItemName } from '../../lib/i18n';
import { t } from '../../lib/i18n';
import { motion, AnimatePresence } from 'motion/react';
import {
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

const tooltipStyle = {
  borderRadius: '16px',
  border: '1px solid var(--glass-border)',
  backgroundColor: 'var(--glass-solid)',
  boxShadow: 'var(--glass-shadow)',
  color: 'var(--foreground)',
  fontSize: '12px',
};

interface PriceTrendSectionProps {
  purchasedItems: GroceryItem[];
  language: SupportedLanguage;
}

interface PriceEntry {
  date: string;
  price: number;
  dateLabel: string;
}

interface ItemPriceData {
  canonicalName: string;
  localizedName: string;
  dataPoints: PriceEntry[];
  latestPrice: number;
  earliestPrice: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  priceChange: number; // percentage
  trend: 'up' | 'down' | 'stable';
}

export function PriceTrendSection({ purchasedItems, language }: PriceTrendSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  // Compute price history per item
  const priceData = useMemo(() => {
    const priceMap: Record<string, PriceEntry[]> = {};

    for (const item of purchasedItems) {
      if (item.price && item.price > 0 && item.purchased_at) {
        const name = item.canonical_name || item.display_name?.toLowerCase() || '';
        if (!name) continue;
        if (!priceMap[name]) priceMap[name] = [];
        priceMap[name].push({
          date: item.purchased_at.substring(0, 10),
          price: item.price,
          dateLabel: new Date(item.purchased_at).toLocaleDateString('en', {
            month: 'short', day: 'numeric',
          }),
        });
      }
    }

    const items: ItemPriceData[] = [];
    for (const [name, entries] of Object.entries(priceMap)) {
      if (entries.length < 2) continue; // Need at least 2 data points for a trend

      // Sort chronologically
      entries.sort((a, b) => a.date.localeCompare(b.date));

      // Deduplicate same-day entries (average them)
      const deduped: PriceEntry[] = [];
      let i = 0;
      while (i < entries.length) {
        let j = i;
        let sum = 0;
        while (j < entries.length && entries[j].date === entries[i].date) {
          sum += entries[j].price;
          j++;
        }
        deduped.push({
          date: entries[i].date,
          price: Math.round((sum / (j - i)) * 100) / 100,
          dateLabel: entries[i].dateLabel,
        });
        i = j;
      }

      const prices = deduped.map(e => e.price);
      const earliest = prices[0];
      const latest = prices[prices.length - 1];
      const avg = Math.round((prices.reduce((s, p) => s + p, 0) / prices.length) * 100) / 100;
      const change = earliest > 0 ? Math.round(((latest - earliest) / earliest) * 100) : 0;

      items.push({
        canonicalName: name,
        localizedName: getLocalizedItemName(name, language),
        dataPoints: deduped,
        latestPrice: latest,
        earliestPrice: earliest,
        avgPrice: avg,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
        priceChange: change,
        trend: change > 5 ? 'up' : change < -5 ? 'down' : 'stable',
      });
    }

    // Sort by most data points (most purchased first)
    items.sort((a, b) => b.dataPoints.length - a.dataPoints.length);
    return items;
  }, [purchasedItems, language]);

  // Filter items by search
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return priceData;
    const q = searchQuery.toLowerCase();
    return priceData.filter(item =>
      item.localizedName.toLowerCase().includes(q) ||
      item.canonicalName.toLowerCase().includes(q)
    );
  }, [priceData, searchQuery]);

  // Selected item details
  const selectedItemData = useMemo(() => {
    if (!selectedItem) return null;
    return priceData.find(item => item.canonicalName === selectedItem) || null;
  }, [selectedItem, priceData]);

  if (priceData.length === 0) return null;

  return (
    <div className="glass rounded-[28px] p-5 mb-6">
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="w-5 h-5 text-foreground" />
        <h3 className="font-display text-xl text-foreground">{t('analytics.price_history', language)}</h3>
      </div>

      {/* Search bar */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => { setSearchQuery(e.target.value); setSelectedItem(null); }}
          placeholder="Search items..."
          className="w-full pl-9 pr-4 py-2.5 text-sm rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:ring-2 focus:ring-foreground/10 outline-none transition-all"
        />
      </div>

      {/* Item pills — scrollable horizontal list */}
      <div className="flex gap-2 overflow-x-auto pb-3 scrollbar-hide">
        {filteredItems.slice(0, 20).map(item => (
          <button
            key={item.canonicalName}
            onClick={() => setSelectedItem(
              selectedItem === item.canonicalName ? null : item.canonicalName
            )}
            className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              selectedItem === item.canonicalName
                ? 'bg-foreground text-background shadow-sm'
                : 'glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-foreground/10'
            }`}
          >
            <span className="truncate max-w-[120px]">{item.localizedName}</span>
            {item.trend === 'up' && <ArrowUpRight className="w-3 h-3 text-destructive flex-shrink-0" />}
            {item.trend === 'down' && <ArrowDownRight className="w-3 h-3 text-success flex-shrink-0" />}
            {item.trend === 'stable' && <Minus className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
          </button>
        ))}
      </div>

      {/* Price chart for selected item */}
      <AnimatePresence mode="wait">
        {selectedItemData ? (
          <motion.div
            key={selectedItemData.canonicalName}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {/* Stats row */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              <div className="text-center p-2 glass-tile bg-[var(--glass-tile)] rounded-2xl">
                <p className="text-[10px] text-muted-foreground">Latest</p>
                <p className="font-display text-sm text-foreground">
                  {'\u20B9'} {selectedItemData.latestPrice.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-center p-2 glass-tile bg-[var(--glass-tile)] rounded-2xl">
                <p className="text-[10px] text-muted-foreground">Average</p>
                <p className="font-display text-sm text-foreground">
                  {'\u20B9'} {selectedItemData.avgPrice.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-center p-2 glass-tile bg-[var(--glass-tile)] rounded-2xl">
                <p className="text-[10px] text-muted-foreground">Min / Max</p>
                <p className="font-display text-sm text-foreground">
                  {'\u20B9'} {selectedItemData.minPrice} - {selectedItemData.maxPrice}
                </p>
              </div>
              <div className="text-center p-2 glass-tile bg-[var(--glass-tile)] rounded-2xl">
                <p className="text-[10px] text-muted-foreground">Change</p>
                <p className={`text-xs font-bold flex items-center justify-center gap-0.5 ${
                  selectedItemData.trend === 'up' ? 'text-destructive' :
                  selectedItemData.trend === 'down' ? 'text-success' :
                  'text-muted-foreground'
                }`}>
                  {selectedItemData.trend === 'up' && <ArrowUpRight className="w-3 h-3" />}
                  {selectedItemData.trend === 'down' && <ArrowDownRight className="w-3 h-3" />}
                  {selectedItemData.priceChange > 0 ? '+' : ''}{selectedItemData.priceChange}%
                </p>
              </div>
            </div>

            {/* Line chart */}
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={selectedItemData.dataPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 10 }}
                    stroke="var(--muted-foreground)"
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    stroke="var(--muted-foreground)"
                    tickFormatter={v => `₹${v}`}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number) => [`₹ ${value.toLocaleString('en-IN')}`, 'Price']}
                  />
                  <Line
                    type="monotone"
                    dataKey="price"
                    stroke={
                      selectedItemData.trend === 'up' ? 'var(--destructive)' :
                      selectedItemData.trend === 'down' ? 'var(--success)' :
                      'var(--foreground)'
                    }
                    strokeWidth={2.5}
                    dot={{ fill: '#DCF24A', strokeWidth: 2, r: 4, stroke: selectedItemData.trend === 'up' ? 'var(--destructive)' : selectedItemData.trend === 'down' ? 'var(--success)' : 'var(--foreground)' }}
                    activeDot={{ r: 6, fill: '#DCF24A' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <p className="text-[10px] text-muted-foreground text-center mt-2">
              {selectedItemData.dataPoints.length} price points recorded
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-6 text-muted-foreground"
          >
            <p className="text-sm">Select an item above to see its price trend</p>
            <p className="text-xs mt-1">{priceData.length} items with price history</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
