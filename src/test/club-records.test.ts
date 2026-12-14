import { beforeEach, describe, expect, it, vi } from 'vitest';
const { chain, from } = vi.hoisted(() => {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ['select','eq','order','range','abortSignal','insert','update','single','maybeSingle']) chain[method] = vi.fn();
  return { chain, from: vi.fn(() => chain) };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));
import { clubRepository, type ClubRecord } from '@/lib/club-records';
const record: ClubRecord = { record_id: 't1', updated_at: 'old-version', data: { station: { id: 't1', name: 'Table 1', kind: 'pool', ratePerHour: 200, minMinutes: 0, blockMinutes: 1, gstPercent: 0 }, history: [] } };
beforeEach(() => { vi.clearAllMocks(); Object.values(chain).forEach(fn => fn.mockReturnValue(chain)); });
describe('shop-scoped activity records', () => {
  it('compares business, collection, station and last version before confirming a change', async () => {
    chain['maybeSingle']!.mockResolvedValue({ data: { ...record, updated_at: 'new-version' }, error: null });
    expect((await clubRepository.update('shop-1', record, record.data)).updated_at).toBe('new-version');
    expect(from).toHaveBeenCalledWith('business_records');
    expect(chain['eq']).toHaveBeenCalledWith('business_id', 'shop-1');
    expect(chain['eq']).toHaveBeenCalledWith('collection', 'activity_stations');
    expect(chain['eq']).toHaveBeenCalledWith('record_id', 't1');
    expect(chain['eq']).toHaveBeenCalledWith('updated_at', 'old-version');
    expect(chain['eq']).toHaveBeenCalledWith('deleted', false);
  });
  it('rejects an update that matched no station version', async () => {
    chain['maybeSingle']!.mockResolvedValue({ data: null, error: null });
    await expect(clubRepository.update('shop-1',record,record.data)).rejects.toThrow('changed at another counter');
  });
  it('never reports an unconfirmed insert as saved', async () => {
    chain['single']!.mockResolvedValue({ data: null, error: new Error('denied') });
    await expect(clubRepository.create('shop-1', record.data)).rejects.toThrow('Could not confirm');
  });
});
