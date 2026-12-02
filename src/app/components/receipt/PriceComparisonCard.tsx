import React, { useMemo } from 'react';
import { TrendingDown, Store, ChevronDown, ChevronUp } from 'lucide-react';

interface ReceiptItem {
  name: string;
  price: number;
  quantity?: number;
}

interface Receipt {
  id: string;
  store_name: string;
  scan_date: string;
  items: ReceiptItem[];
}

interface PriceComparisonCardProps {
  receipts: Receipt[];
  currencySymbol?: string;
}

interface ItemPriceData {
  itemName: string;
  stores: { storeName: string; price: number; date: string }[];
  cheapestStore: string;
  mostExpensiveStore: string;
  savings: number;
}

export function PriceComparisonCard({
  receipts,
  currencySymbol = '₹',
}: PriceComparisonCardProps) {
  const [expanded, setExpanded] = React.useState(false);

  const comparisons = useMemo<ItemPriceData[]>(() => {
    // Group prices by item name across stores
    const itemMap = new Map<string, Map<string, { price: number; date: string }>>();

    for (const receipt of receipts) {
      if (!receipt.store_name || !receipt.items) continue;
      for (const item of receipt.items) {
        if (!item.name || !item.price || item.price <= 0) continue;
        const key = item.name.toLowerCase().trim();
        if (!itemMap.has(key)) itemMap.set(key, new Map());
        const storeMap = itemMap.get(key)!;
        // Keep the most recent price per store
        if (!storeMap.has(receipt.store_name)) {
          storeMap.set(receipt.store_name, {
            price: item.price,
            date: receipt.scan_date,
          });
        }
      }
    }

    // Only include items seen at 2+ stores
    const result: ItemPriceData[] = [];
    for (const [itemName, storeMap] of itemMap.entries()) {
      if (storeMap.size < 2) continue;
      const stores = Array.from(storeMap.entries()).map(
        ([storeName, { price, date }]) => ({ storeName, price, date })
      );
      stores.sort((a, b) => a.price - b.price);
      result.push({
        itemName: itemName.charAt(0).toUpperCase() + itemName.slice(1),
        stores,
        cheapestStore: stores[0].storeName,
        mostExpensiveStore: stores[stores.length - 1].storeName,
        savings: stores[stores.length - 1].price - stores[0].price,
      });
    }

    return result.sort((a, b) => b.savings - a.savings).slice(0, 20);
  }, [receipts]);

  if (comparisons.length === 0) return null;

  const visibleItems = expanded ? comparisons : comparisons.slice(0, 5);

  return (
    <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-5">
      <div className="flex items-center gap-2 mb-4">
        <TrendingDown className="w-5 h-5 text-green-400" />
        <h3 className="font-semibold text-white">Price Comparison</h3>
        <span className="ml-auto text-xs text-white/50">
          {comparisons.length} items across stores
        </span>
      </div>

      <div className="space-y-3">
        {visibleItems.map((item) => (
          <div key={item.itemName} className="bg-white/5 rounded-xl p-3">
            <div className="flex items-start justify-between mb-2">
              <span className="text-sm font-medium text-white">{item.itemName}</span>
              <span className="text-xs text-green-400 font-medium">
                Save {currencySymbol}{item.savings.toFixed(0)}
              </span>
            </div>
            <div className="space-y-1">
              {item.stores.map((store, i) => (
                <div key={store.storeName} className="flex items-center gap-2">
                  <Store className="w-3 h-3 text-white/40 shrink-0" />
                  <span className="text-xs text-white/70 flex-1 truncate">
                    {store.storeName}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      i === 0
                        ? 'text-green-400'
                        : i === item.stores.length - 1
                        ? 'text-red-400'
                        : 'text-white/70'
                    }`}
                  >
                    {currencySymbol}{store.price.toFixed(2)}
                  </span>
                  {i === 0 && (
                    <span className="text-[10px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded-full">
                      Best
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {comparisons.length > 5 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-3 w-full flex items-center justify-center gap-1 text-xs text-white/50 hover:text-white/80 transition-colors"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-3 h-3" /> Show less
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" /> Show {comparisons.length - 5} more items
            </>
          )}
        </button>
      )}
    </div>
  );
}
