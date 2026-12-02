/**
 * Small, shared helpers for spend/budget numbers.
 *
 * Rules used everywhere:
 *  - An item's `price` is the LINE TOTAL for its whole quantity (as printed on
 *    the receipt), so spend = sum of price. Never price × quantity.
 *  - "This month" is the user's LOCAL calendar month, not the UTC month.
 */
import type { GroceryItem } from '../../lib/types';

/** YYYY-MM for a date, using the user's local time zone. */
export function localMonthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** YYYY-MM-DD for a date, using the user's local time zone. */
export function localDateKey(d: Date = new Date()): string {
  return `${localMonthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Local YYYY-MM of an ISO timestamp, or null if it can't be read. */
export function monthOfTimestamp(iso: string | undefined | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : localMonthKey(d);
}

/** The local month a purchased item belongs to (purchase time, else creation time). */
export function purchaseMonth(item: Pick<GroceryItem, 'purchased_at' | 'created_at'>): string | null {
  return monthOfTimestamp(item.purchased_at || item.created_at);
}

/** Money spent on one item: its price (line total). */
export function itemSpend(item: Pick<GroceryItem, 'price'>): number {
  const n = Number(item.price);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Total spend of purchased items. */
export function purchasedSpend(items: GroceryItem[]): number {
  return items.reduce((sum, i) => (i.is_purchased ? sum + itemSpend(i) : sum), 0);
}

/** Short month label ("Dec 26") for a YYYY-MM key, built in local time. */
export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en', { month: 'short', year: '2-digit' });
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
