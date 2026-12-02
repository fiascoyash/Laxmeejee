import { describe, expect, it } from 'vitest';
import { carryForward, nextMonth } from '@/legacy/utils/liveGst';

const z = { igst: 0, cgst: 0, sgst: 0 };
describe('ITC carry-forward', () => {
  it('moves unused July credit untouched into December when no sales happened', () => {
    const left = carryForward('2026-07', z, { igst: 1000, cgst: 500, sgst: 500 }, '2026-12', () => z);
    expect(left).toEqual({ igst: 1000, cgst: 500, sgst: 500 });
  });
  it('deducts sales in the months in between before carrying the rest', () => {
    const left = carryForward('2026-07', { igst: 0, cgst: 100, sgst: 100 }, { igst: 0, cgst: 400, sgst: 400 }, '2026-12',
      m => m === '2026-09' ? { igst: 0, cgst: 200, sgst: 150 } : z);
    expect(left).toEqual({ igst: 0, cgst: 300, sgst: 350 });
  });
  it('rolls over year end', () => { expect(nextMonth('2026-12')).toBe('2027-01'); });
});
