import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MerchantStoreProvider } from '@/components/tenant/store-context';
import { ItcHistory } from '@/legacy/components/gst/ItcHistory';
import { Gstr2bAnalyzer } from '@/legacy/components/gst/Gstr2bAnalyzer';
import { SaveGstr2bItc } from '@/legacy/components/gst/ItcLedgerEditor';
import { itcHistoryBalances } from '@/legacy/utils/itcHistory';
import type { ItcLedger } from '@/lib/itc-ledger';
import { gstin, invoice, merchant, workbookResult } from './fixtures/gst-wallet';

const transport = vi.hoisted(() => ({ history: vi.fn(), read: vi.fn(), save: vi.fn(), subscribe: vi.fn(() => () => {}) }));
vi.mock('@/lib/itc-ledger', async original => ({ ...(await original<typeof import('@/lib/itc-ledger')>()), readItcHistory: transport.history, readItcLedger: transport.read, saveItcLedger: transport.save, subscribeItcLedger: transport.subscribe }));
let records: ItcLedger[];
let cache: QueryClient;
const row: ItcLedger = { business_id: 'shop-1', period_month: '2026-11', igst_input: 500, cgst_input: 0, sgst_input: 0, opening_igst: 20, opening_cgst: 0, opening_sgst: 0, source_filename: 'November-2B.xlsx', updated_at: '2026-12-02T05:00:00Z' };
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={cache}><MerchantStoreProvider value={merchant}>{children}</MerchantStoreProvider></QueryClientProvider>;
}
beforeEach(() => {
  vi.clearAllMocks(); records = [{ ...row }];
  cache = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 1 }, mutations: { retry: false } } });
  transport.history.mockImplementation(async () => records);
  transport.read.mockImplementation(async () => records[0] || null);
  transport.save.mockImplementation(async payload => { records = [{ ...payload }]; return records[0]; });
});
afterEach(() => { cleanup(); cache.clear(); });

describe('Saved ITC history', () => {
  it('calculates eligible input without opening credit and deducts finalized sales only', () => {
    expect(itcHistoryBalances(row, [invoice, { ...invoice, id: 'draft', status: 'Draft' }], [], gstin)).toEqual({ eligible: 500, remaining: 340 });
  });
  it('keeps July and November balances separate rather than adding old credit twice', () => {
    const july = { ...row, period_month: '2026-07', igst_input: 237233.01, opening_igst: 0 };
    const julySale = { ...invoice, date: '2026-07-15' };
    expect(itcHistoryBalances(july, [julySale, invoice], [], gstin).remaining).toBe(237053.01);
    expect(itcHistoryBalances(row, [julySale, invoice], [], gstin).remaining).toBe(340);
  });
  it('loads persisted months with no workbook and reads them again after remounting', async () => {
    const view = render(<Gstr2bAnalyzer gstin={gstin} invoices={[invoice]} />, { wrapper });
    await screen.findByText('November-2B.xlsx');
    expect(transport.history).toHaveBeenCalledWith('shop-1', expect.any(AbortSignal));
    view.unmount(); cache.clear();
    render(<Gstr2bAnalyzer gstin={gstin} invoices={[invoice]} />, { wrapper });
    await screen.findByText('November-2B.xlsx');
    expect(transport.history).toHaveBeenCalledTimes(2);
    expect(transport.save).not.toHaveBeenCalled();
  });
  it('refreshes history immediately after a confirmed save', async () => {
    render(<><ItcHistory gstin={gstin} invoices={[invoice]} /><SaveGstr2bItc result={workbookResult()} gstin={gstin} /></>, { wrapper });
    await screen.findByText('₹500.00');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Save ITC for/ }));
    await waitFor(() => expect(transport.save).toHaveBeenCalledTimes(1));
    await screen.findByText('₹182.00');
    expect(transport.history.mock.calls.length).toBeGreaterThan(1);
  });
  it('reports failed reads rather than an empty ledger and retries without saving', async () => {
    transport.history.mockRejectedValue(new Error('History connection failed'));
    render(<ItcHistory gstin={gstin} invoices={[]} />, { wrapper });
    await screen.findByRole('alert');
    expect(screen.queryByText('No saved ITC months yet.')).not.toBeInTheDocument();
    transport.history.mockResolvedValue(records);
    fireEvent.click(screen.getByRole('button', { name: 'Retry history' }));
    await screen.findByText('November-2B.xlsx');
    expect(transport.save).not.toHaveBeenCalled();
  });
});