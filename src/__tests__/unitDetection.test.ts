import { describe, it, expect } from 'vitest';
import { parseGroceryInput, convertToAllowedUnit, getItemIcon } from '../app/lib/unitDetection';

describe('parseGroceryInput units', () => {
  it('converts grams to kg when the item is sold in kg (500 g apples → 0.5 kg)', () => {
    const [item] = parseGroceryInput('500 g apples');
    expect(item.canonical_name).toBe('apple');
    expect(item.unit).toBe('kg');
    expect(item.quantity).toBe(0.5);
  });

  it('keeps an allowed unit as typed', () => {
    const [item] = parseGroceryInput('2 kg rice');
    expect(item).toMatchObject({ canonical_name: 'rice', quantity: 2, unit: 'kg' });
  });

  it('converts ml to liter when only liters are allowed-convertible', () => {
    expect(convertToAllowedUnit(1500, 'ml', ['liter', 'bottle'])).toEqual({ quantity: 1.5, unit: 'liter' });
    expect(convertToAllowedUnit(0.25, 'kg', ['g', 'pieces'])).toEqual({ quantity: 250, unit: 'g' });
  });

  it("keeps the user's unit when it can't be converted (never swaps the unit)", () => {
    expect(convertToAllowedUnit(500, 'g', ['pieces', 'pack'])).toEqual({ quantity: 500, unit: 'g' });
  });

  it('treats "1 onion" as 1 piece', () => {
    const [item] = parseGroceryInput('1 onion');
    expect(item).toMatchObject({ canonical_name: 'onion', quantity: 1, unit: 'pieces' });
  });

  it('treats "5 onions" as 5 pieces', () => {
    const [item] = parseGroceryInput('5 onions');
    expect(item).toMatchObject({ canonical_name: 'onion', quantity: 5, unit: 'pieces' });
  });

  it('uses the default unit when no quantity is given', () => {
    const [item] = parseGroceryInput('onion');
    expect(item).toMatchObject({ quantity: 1, unit: 'kg' });
  });
});

describe('parseGroceryInput separators', () => {
  it('splits on English connectors', () => {
    expect(parseGroceryInput('2kg rice and milk, eggs').map(i => i.canonical_name)).toEqual(['rice', 'milk', 'eggs']);
  });

  it.each([
    ['hi', 'चावल और दूध'],
    ['ta', 'அரிசி மற்றும் பால்'],
    ['te', 'బియ్యం మరియు పాలు'],
    ['kn', 'ಅಕ್ಕಿ ಮತ್ತು ಹಾಲು'],
    ['ml', 'അരി ഉം പാൽ'],
  ])('splits on the %s connector word', (_lang, text) => {
    expect(parseGroceryInput(text)).toHaveLength(2);
  });

  it('returns no items for filler-only input', () => {
    expect(parseGroceryInput('please')).toEqual([]);
  });
});

describe('getItemIcon keyword matching', () => {
  it('does not match "tea" inside "steak"', () => {
    expect(getItemIcon('steak', 'Steak', 'meat')).toBe('🥩');
  });

  it('still matches whole words and plurals', () => {
    expect(getItemIcon('green tea', 'Green tea', 'other')).toBe('🍵');
    expect(getItemIcon('choco cookies', 'Choco cookies', 'other')).toBe('🍪');
  });
});
