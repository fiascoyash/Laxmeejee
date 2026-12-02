import { beforeEach, describe, expect, it, vi } from 'vitest';
const query = vi.hoisted(() => ({ select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), abortSignal: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => query } }));
import { readItcHistory } from '@/lib/itc-ledger';
beforeEach(() => {
  vi.clearAllMocks(); query.select.mockReturnValue(query); query.eq.mockReturnValue(query); query.order.mockReturnValue(query);
});
describe('History read boundaries', () => {
  it('pages beyond 100 records and scopes every page to the selected shop', async () => {
    const page = Array.from({ length: 100 }, (_, index) => ({ period_month: `row-${index}` }));
    query.range.mockResolvedValueOnce({ data: page, error: null }).mockResolvedValueOnce({ data: [{ period_month: 'last' }], error: null });
    const records = await readItcHistory('shop-1');
    expect(records).toHaveLength(101);
    expect(query.range.mock.calls).toEqual([[0, 99], [100, 199]]);
    expect(query.eq.mock.calls).toEqual([['business_id', 'shop-1'], ['business_id', 'shop-1']]);
  });
  it('does not return partial history when a later page fails', async () => {
    query.range.mockResolvedValueOnce({ data: Array.from({ length: 100 }, () => ({})), error: null }).mockResolvedValueOnce({ data: null, error: { code: '42501' } });
    await expect(readItcHistory('shop-1')).rejects.toThrow('Saved ITC history could not be loaded');
  });
});