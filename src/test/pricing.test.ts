import { describe, it, expect } from 'vitest';
import { GST_SLABS, catalogBaseRate, priceDeviation, priceRemark, marginInfo } from '@/legacy/utils/pricing';

describe('catalog pricing rules', () => {
  it('offers every GST slab including special rates', () => {
    for (const r of [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40]) expect(GST_SLABS).toContain(r);
  });
  it('removes GST from inclusive selling prices, keeps exclusive ones', () => {
    expect(catalogBaseRate({ sellingPrice: 118, gstPercent: 18, priceIncludesGst: true })).toBe(100);
    expect(catalogBaseRate({ sellingPrice: 118, gstPercent: 18 })).toBe(118);
  });
  it('flags billed rates above or below catalog', () => {
    expect(priceDeviation(100, 110)).toMatchObject({ direction: 'above', diff: 10, percent: 10 });
    expect(priceDeviation(100, 90).direction).toBe('below');
    expect(priceDeviation(100, 100).direction).toBe('same');
    expect(priceRemark(100, 90)).toContain('below');
    expect(priceRemark(100, 100)).toBe('');
  });
  it('computes margin on pre-tax selling price', () => {
    expect(marginInfo(80, 118, 18, true)).toMatchObject({ profit: 20, marginPercent: 20, markupPercent: 25 });
    expect(marginInfo(120, 100, 18).profit).toBe(-20);
  });
});
