import { describe, it, expect } from 'vitest';
import { formatCurrency, formatCurrencyCompact } from '../app/lib/formatCurrency';

describe('formatCurrency', () => {
  it('formats zero', () => {
    expect(formatCurrency(0)).toContain('0.00');
  });

  it('formats positive amount with ₹ symbol', () => {
    const result = formatCurrency(1234.5);
    expect(result).toContain('₹');
    expect(result).toContain('1,234.50');
  });

  it('handles null gracefully', () => {
    const result = formatCurrency(null);
    expect(result).toContain('0.00');
  });

  it('handles undefined gracefully', () => {
    const result = formatCurrency(undefined);
    expect(result).toContain('0.00');
  });

  it('rounds to 2 decimal places', () => {
    const result = formatCurrency(99.999);
    expect(result).toContain('100.00');
  });
});

describe('formatCurrencyCompact', () => {
  it('formats small amounts without K/L suffix', () => {
    expect(formatCurrencyCompact(500)).toBe('₹500');
  });

  it('formats thousands with K suffix', () => {
    expect(formatCurrencyCompact(1500)).toBe('₹1.5K');
  });

  it('formats lakhs with L suffix', () => {
    expect(formatCurrencyCompact(150000)).toBe('₹1.5L');
  });

  it('handles null as zero', () => {
    expect(formatCurrencyCompact(null)).toBe('₹0');
  });
});
