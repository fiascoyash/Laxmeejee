import { describe, expect, it } from 'vitest';
import { findStation, rushLevel, tariffGroups, type BoardStation } from '@/lib/club-public';
const st = (name: string, status: BoardStation['status'], rate = 200, kind: BoardStation['kind'] = 'snooker'): BoardStation => ({ station_id: name, name, kind, rate_per_hour: rate, min_minutes: 30, block_minutes: 15, status, started_at: null });
describe('club public board', () => {
  it('rush gauge: 1 of 5 busy is Calm, 2 Moderate, 4 Housefull', () => {
    expect(rushLevel([st('A','busy'),st('B','available'),st('C','available'),st('D','available'),st('E','available')]).label).toBe('Calm');
    expect(rushLevel([st('A','busy'),st('B','paused'),st('C','available'),st('D','available'),st('E','available')])).toMatchObject({ label: 'Moderate', free: 3 });
    expect(rushLevel([st('A','busy'),st('B','busy'),st('C','busy'),st('D','busy'),st('E','available')]).label).toBe('Housefull');
  });
  it('QR table matches station name regardless of case', () => {
    expect(findStation([st('Table 1','busy')], 'table 1')?.station_id).toBe('Table 1');
    expect(findStation([st('Table 1','busy')], '')).toBeUndefined();
  });
  it('tariff shows the lowest rate per kind', () => {
    expect(tariffGroups([st('A','busy',250), st('B','busy',180), st('P','busy',120,'console')])[0]).toMatchObject({ from: 180 });
  });
});

import { whatsappNumber } from '@/lib/club-public';
describe('whatsappNumber', () => {
  it('adds India code to a 10-digit mobile and rejects junk', () => {
    expect(whatsappNumber('98765 43210')).toBe('919876543210');
    expect(whatsappNumber('+91-9876543210')).toBe('919876543210');
    expect(whatsappNumber('123')).toBe('');
  });
});
