/**
 * Format a monetary amount as Indian Rupees.
 * Uses the en-IN locale for proper comma formatting (1,00,000 style).
 *
 * @example
 * formatCurrency(1234.5)   // "₹1,234.50"
 * formatCurrency(0)        // "₹0.00"
 * formatCurrency(null)     // "₹0.00"
 * formatCurrency(1234.5, 'USD') // "$1,234.50"
 */
export function formatCurrency(
  amount: number | null | undefined,
  currency: string = 'INR',
): string {
  const value = amount ?? 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Compact currency format for charts and tight spaces.
 *
 * @example
 * formatCurrencyCompact(1234)   // "₹1.2K"
 * formatCurrencyCompact(50)     // "₹50"
 * formatCurrencyCompact(150000) // "₹1.5L"  (lakh notation)
 */
export function formatCurrencyCompact(
  amount: number | null | undefined,
): string {
  const value = amount ?? 0;
  if (value >= 100_000) {
    return `₹${(value / 100_000).toFixed(1)}L`;
  }
  if (value >= 1_000) {
    return `₹${(value / 1_000).toFixed(1)}K`;
  }
  return `₹${value.toFixed(0)}`;
}
