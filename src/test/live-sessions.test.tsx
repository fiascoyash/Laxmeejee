import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveSessions } from '@/legacy/components/club/LiveSessions';
import type { ClubRecord, ClubRepository } from '@/lib/club-records';
import { settleLines } from '@/lib/clubSessions';
import { calculateGrandTotalAmount } from '@/legacy/utils/storage';
import { recalcLine } from '@/legacy/utils/lineAmount';
import type { Product } from '@/legacy/types';
const station = { id: 't1', name: 'Court 1', kind: 'other' as const, ratePerHour: 200, minMinutes: 30, blockMinutes: 15, gstPercent: 18 };
const startedAt = Date.now() - 75 * 60000;
const occupied: ClubRecord = { record_id: 't1', updated_at: 'v1', data: { station, history: [], active: { id: 's1', stationId: 't1', customerName: 'Nishant', phone: '', pin: '1234', startedAt, pausedMs: 0, items: [] } } };
function repo(seed: ClubRecord[] = []) {
  let rows = structuredClone(seed);
  const repository: ClubRepository = {
    read: vi.fn(async () => structuredClone(rows)),
    create: vi.fn(async (_business, data) => { const row = { record_id: data.station.id, updated_at: 'v1', data }; rows.push(row); return row; }),
    update: vi.fn(async (_business, previous, data) => { const row = { ...previous, updated_at: 'v2', data }; rows = rows.map(r => r.record_id === row.record_id ? row : r); return row; }),
  };
  return repository;
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('merchant live sessions', () => {
  it('creates a station then starts a saved session, and reloads the same start timestamp', async () => {
    const repository = repo();
    const mount = () => render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    const first = mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Add your first spot' }));
    fireEvent.change(screen.getByLabelText('Spot name'), { target: { value: 'Court 1' } });
    fireEvent.change(screen.getByLabelText('Price per hour (₹)'), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save spot' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
    fireEvent.change(screen.getByLabelText('Customer name'), { target: { value: 'Nishant' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start clock' }));
    await screen.findByRole('button', { name: 'Pause' });
    const call = vi.mocked(repository.update).mock.calls[0]!;
    expect(call[0]).toBe('shop-1');
    const start = call[2].active!.startedAt;
    first.unmount(); mount();
    await screen.findByRole('button', { name: 'Pause' });
    expect(screen.getByText('Nishant')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await screen.findByRole('button', { name: 'Resume' });
    expect(vi.mocked(repository.update).mock.calls[1]![2].active?.startedAt).toBe(start);
  });
  it('pause and resume preserve elapsed play while locking the active rate', async () => {
    const repository = repo([occupied]);
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    await screen.findByRole('button', { name: 'Resume' });
    expect(screen.getByRole('button', { name: 'Edit rates for Court 1' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await screen.findByRole('button', { name: 'Pause' });
    expect(vi.mocked(repository.update).mock.calls[1]![2].active?.pausedAt).toBeUndefined();
  });
  it('adds refreshments, ends only after confirmation, and reopens the same bill ID', async () => {
    const repository = repo([occupied]); const onInvoice = vi.fn();
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={onInvoice} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add items' }));
    fireEvent.change(screen.getByLabelText('Item name'), { target: { value: 'Cold drink' } });
    fireEvent.change(screen.getByLabelText('Price each (₹, GST included)'), { target: { value: '125' } });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    await waitFor(() => expect(screen.getByText('Add-ons (1)')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'End & review' }));
    expect(repository.update).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm end session' }));
    await screen.findByText('Session summary');
    const ended = vi.mocked(repository.update).mock.calls[1]![2];
    expect(ended.active).toBeUndefined();
    expect(ended.history[0]!.stationSnapshot.ratePerHour).toBe(200);
    expect(ended.history[0]!.items[0]!.qty).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open draft bill' }));
    const id = onInvoice.mock.calls[0]![1].invoiceId;
    fireEvent.click(screen.getByRole('button', { name: /Review ₹/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open draft bill' }));
    expect(onInvoice.mock.calls[1]![1].invoiceId).toBe(id);
  });
  it('accepting a table request moves it onto the bill; declining drops it unbilled', async () => {
    const req = (id: string, name: string) => ({ id, at: Date.now(), items: [{ productId: 'p-' + id, name, qty: 2, price: 125 }] });
    const repository = repo([{ ...occupied, data: { ...occupied.data, active: { ...occupied.data.active!, requests: [req('r1', 'Red Bull'), req('r2', 'Chips')] } } }]);
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Accept & add to bill' }))[0]!);
    await waitFor(() => expect(repository.update).toHaveBeenCalledTimes(1));
    const after = vi.mocked(repository.update).mock.calls[0]![2].active!;
    expect(after.items.map(i => [i.name, i.qty, i.price])).toEqual([['Red Bull', 2, 125]]);
    expect(after.requests!.map(q => q.id)).toEqual(['r2']);
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(repository.update).toHaveBeenCalledTimes(2));
    const final = vi.mocked(repository.update).mock.calls[1]![2].active!;
    expect(final.items).toHaveLength(1);
    expect(final.requests).toEqual([]);
  });
  it('deletes a vacant spot only after confirming', async () => {
    const repository = repo([{ ...occupied, data: { station, history: [] } }]);
    repository.remove = vi.fn(async () => {});
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit rates for Court 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete spot' }));
    expect(repository.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(repository.remove).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit rates for Court 1' })).not.toBeInTheDocument());
  });
  it('failed or stale saves never free the station or show a receipt', async () => {
    const repository = repo([occupied]);
    vi.mocked(repository.update).mockRejectedValue(new Error('This station changed at another counter.'));
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'End & review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm end session' }));
    await screen.findAllByText('This station changed at another counter.');
    expect(screen.queryByText('Session summary')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start session' })).not.toBeInTheDocument();
    expect(repository.update).toHaveBeenCalledTimes(1);
  });
  it('ended sessions retain the old tariff after station rates change', async () => {
    const session = { ...occupied.data.active!, endedAt: startedAt+75*60000, invoiceId: 'inv1', stationSnapshot: station };
    const repository = repo([{ ...occupied, data: { station: { ...station, ratePerHour: 900 }, history: [session] } }]);
    render(<LiveSessions businessId="shop-1" catalog={[]} repository={repository} onInvoice={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Review ₹250.00' }));
    expect(within(screen.getByRole('dialog')).getByText('Total (GST included)').parentElement).toHaveTextContent('₹250.00');
  });
  it('the inclusive session amount remains unchanged through invoice recalculation', () => {
    const lines = settleLines(station, occupied.data.active!, startedAt+75*60000);
    const products = lines.map((line,i) => recalcLine({ id: String(i), name: line.name, hsnSacCode: '', quantity: line.qty,
      gstPercent: line.gstPercent, unitPrice: line.price/(1+line.gstPercent/100), manualAmount: line.price*line.qty,
      isManualAmount: true, priceSource: 'amount' } as Product, 'inclusive'));
    expect(calculateGrandTotalAmount(products, 'inclusive')).toBe(250);
  });
});

it('persists chosen service, duration and upfront items in the first confirmed save', async () => {
  const repository = repo([{ record_id: 't1', updated_at: 'v1', data: { station: { ...station, activities: ['Foam wash'], pricingType: 'fixed', priceUnit: 'wash', ratePerHour: 350, addonIds: ['polish'] }, history: [] } }]);
  const product = { id: 'polish', name: 'Polish', sellingPrice: 50, gstPercent: 0, priceIncludesGst: true } as import('@/legacy/types').ProductCatalogItem;
  render(<LiveSessions businessId="shop-1" catalog={[product]} repository={repository} onInvoice={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start session' }));
  fireEvent.change(screen.getByLabelText('Customer name'), { target: { value: 'Nishant' } });
  fireEvent.click(screen.getByRole('button', { name: 'Foam wash' }));
  fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '30' } });
  fireEvent.change(screen.getByLabelText('Upfront quantity for Polish'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start clock' }));
  await screen.findByRole('button', { name: 'Pause' });
  const active = vi.mocked(repository.update).mock.calls[0]![2].active!;
  expect(active).toMatchObject({ service: 'Foam wash', plannedMinutes: 30 });
  expect(active.items).toHaveLength(1);
  expect(active.items[0]).toMatchObject({ name: 'Polish', qty: 2, price: 50 });
});
