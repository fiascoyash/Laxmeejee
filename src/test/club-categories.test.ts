import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn() } }));
import { tariffGroups, type BoardStation } from '@/lib/club-public';

const st = (id: string, kind: BoardStation['kind'], category?: string): BoardStation => ({ station_id: id, name: id, kind, rate_per_hour: 100, min_minutes: 0, block_minutes: 1, status: 'available', started_at: null, category: category ?? null });

describe('rate card categories', () => {
  it('groups spots under the merchant’s custom category instead of the preset label', () => {
    const g = tariffGroups([st('a', 'console', 'VR Lounge'), st('b', 'other', 'vr lounge'), st('c', 'console')]);
    expect(g.map(x => [x.label, x.stations.length])).toEqual([['VR Lounge', 2], ['PS5 / Console', 1]]);
  });
});
