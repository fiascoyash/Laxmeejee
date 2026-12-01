import { describe, expect, it } from 'vitest';
import { calculateRule88a, currentTaxMonth, validPeriod, zeroTax } from '@/legacy/utils/rule88a';
describe('Live ITC set-off', () => {
  it('adds opening credit to the current 2B input', () => {
    const r = calculateRule88a({ igst: 20, cgst: 10, sgst: 5 }, { igst: 80, cgst: 30, sgst: 15 }, zeroTax());
    expect(r.availableITC).toEqual({ igst: 100, cgst: 40, sgst: 20, total: 160 });
  });
  it('exhausts IGST first against IGST then CGST then SGST', () => {
    const r = calculateRule88a(zeroTax(), { igst: 150, cgst: 100, sgst: 100 }, { igst: 50, cgst: 60, sgst: 80 });
    expect(r.allocation.igst).toEqual({ igst: 50, cgst: 60, sgst: 40 });
    expect(r.utilisedITC).toEqual({ igst: 150, cgst: 0, sgst: 40, total: 190 });
    expect(r.netCashLiability.total).toBe(0);
  });
  it('uses CGST against CGST then IGST, never SGST', () => {
    const r = calculateRule88a(zeroTax(), { igst: 0, cgst: 100, sgst: 0 }, { igst: 20, cgst: 30, sgst: 40 });
    expect(r.allocation.cgst).toEqual({ igst: 20, cgst: 30, sgst: 0 });
    expect(r.netCashLiability.sgst).toBe(40);
    expect(r.remainingITC.cgst).toBe(50);
  });
  it('uses SGST against SGST then IGST, never CGST', () => {
    const r = calculateRule88a(zeroTax(), { igst: 0, cgst: 0, sgst: 100 }, { igst: 20, cgst: 40, sgst: 30 });
    expect(r.allocation.sgst).toEqual({ igst: 20, cgst: 0, sgst: 30 });
    expect(r.netCashLiability.cgst).toBe(40);
    expect(r.remainingITC.sgst).toBe(50);
  });
  it('does not use other credits before remaining IGST is exhausted', () => {
    const r = calculateRule88a(zeroTax(), { igst: 500, cgst: 50, sgst: 50 }, { igst: 10, cgst: 20, sgst: 30 });
    expect(r.remainingITC).toEqual({ igst: 440, cgst: 50, sgst: 50, total: 540 });
    expect(r.utilisedITC.cgst).toBe(0);
  });
  it('calculates cents without floating point residual cash', () => {
    const r = calculateRule88a({ igst: 0.1, cgst: 0, sgst: 0 }, { igst: 0.2, cgst: 0, sgst: 0 }, { igst: 0.3, cgst: 0, sgst: 0 });
    expect(r.netCashLiability.total).toBe(0);
    expect(r.utilisedITC.total).toBe(0.3);
  });
  it('rejects invalid balances instead of calculating misleading credit', () => {
    expect(() => calculateRule88a(zeroTax(), { igst: -1, cgst: 0, sgst: 0 }, zeroTax())).toThrow();
    expect(() => calculateRule88a(zeroTax(), zeroTax(), { igst: NaN, cgst: 0, sgst: 0 })).toThrow();
  });
  it('defaults to the Indian calendar month at a UTC boundary', () => {
    expect(currentTaxMonth(new Date('2026-10-31T20:00:00Z'))).toBe('2026-11');
    expect(validPeriod('2026-11')).toBe(true);
    expect(validPeriod('2026-13')).toBe(false);
  });
});