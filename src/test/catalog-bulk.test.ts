import { describe, it, expect } from 'vitest';
import { adjustPrice, applyToSelected, catalogToCsv, matchesChip, sortProducts } from '@/legacy/utils/catalogBulk';

const p = (o: any) => ({ id: o.id, name: o.name ?? o.id, category: 'C', unit: 'piece', purchasePrice: 10, sellingPrice: 20, gstPercent: 18, stockQuantity: 5, createdAt: '', updatedAt: '', ...o });

describe('catalog bulk', () => {
  it('adjusts prices by percent and fixed amounts, never below zero', () => {
    expect(adjustPrice(100, { field: 'sellingPrice', mode: 'percent', amount: 10 })).toBe(110);
    expect(adjustPrice(100, { field: 'sellingPrice', mode: 'percent', amount: -15 })).toBe(85);
    expect(adjustPrice(100, { field: 'sellingPrice', mode: 'fixed', amount: 25 })).toBe(125);
    expect(adjustPrice(10, { field: 'sellingPrice', mode: 'fixed', amount: -50 })).toBe(0);
  });
  it('changes only selected products', () => {
    const out = applyToSelected([p({ id: 'a' }), p({ id: 'b' })], new Set(['b']), () => ({ gstPercent: 5 }));
    expect(out.map(x => x.gstPercent)).toEqual([18, 5]);
  });
  it('separates out-of-stock from low stock', () => {
    const zero = p({ id: 'z', stockQuantity: 0, minStockAlert: 5 });
    const low = p({ id: 'l', stockQuantity: 3, minStockAlert: 5 });
    expect(matchesChip(zero, 'out_of_stock')).toBe(true);
    expect(matchesChip(zero, 'low_stock')).toBe(false);
    expect(matchesChip(low, 'low_stock')).toBe(true);
  });
  it('sorts by stock both ways and puts missing expiry last', () => {
    const list = [p({ id: 'a', stockQuantity: 3 }), p({ id: 'b', stockQuantity: 9, expiryDate: '2027-01-01' })];
    expect(sortProducts(list, 'stock', 'desc').map(x => x.id)).toEqual(['b', 'a']);
    expect(sortProducts(list, 'expiry', 'asc').map(x => x.id)).toEqual(['b', 'a']);
  });
  it('escapes CSV cells and blocks formulas', () => {
    const csv = catalogToCsv([p({ id: 'a', name: 'Box, "XL"', brand: '=HYPERLINK()' })]);
    expect(csv).toContain('"Box, ""XL"""');
    expect(csv).toContain("'=HYPERLINK()");
  });
});
