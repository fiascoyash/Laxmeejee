import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MerchantStoreProvider } from '@/components/tenant/store-context';
import { SaveGstr2bItc } from '@/legacy/components/gst/ItcLedgerEditor';
import { LiveItcStrip } from '@/legacy/components/gst/LiveItcStrip';
import { LiveGstr3bDraft } from '@/legacy/components/gst/LiveGstr3bDraft';
import { Gstr2bAnalyzer } from '@/legacy/components/gst/Gstr2bAnalyzer';
import { ledgerPayload, type ItcLedger } from '@/lib/itc-ledger';
import { gstin, invoice, merchant, walletWorkbook, workbookResult } from './fixtures/gst-wallet';
import type { ReactNode } from 'react';

const transport = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), subscribe: vi.fn(() => () => {}) }));
vi.mock('@/lib/itc-ledger', async original => ({ ...(await original<typeof import('@/lib/itc-ledger')>()), readItcLedger: transport.read, readItcHistory: async () => saved ? [saved] : [], saveItcLedger: transport.save, subscribeItcLedger: transport.subscribe }));
let saved: ItcLedger | null;
let cache: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={cache}><MerchantStoreProvider value={merchant}>{children}</MerchantStoreProvider></QueryClientProvider>;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-15T12:00:00+05:30'));
  localStorage.clear(); saved = null; vi.clearAllMocks();
  cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  transport.read.mockImplementation(async () => saved);
  transport.save.mockImplementation(async payload => { saved = { ...payload }; return saved; });
});
afterEach(() => { cleanup(); cache.clear(); vi.useRealTimers(); });

const ready = () => waitFor(() => expect(screen.getByRole('button', { name: /Save ITC for/ })).toBeInTheDocument());
describe('Reviewed ITC saving and live views', () => {
  it('uploads a real workbook, saves reviewed totals and refreshes the invoice strip', async () => {
    render(<><Gstr2bAnalyzer gstin={gstin} invoices={[invoice]} /><LiveItcStrip invoices={[invoice]} gstin={gstin} onOpen={vi.fn()} /></>, { wrapper });
    const file = new File(['fixture'], 'November-2B.xlsx');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => walletWorkbook() });
    fireEvent.change(screen.getByLabelText('Upload GSTR-2B workbook'), { target: { files: [file] } });
    await ready();
    expect(transport.save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Opening / carry-forward IGST'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Save ITC for/ }));
    await waitFor(() => expect(saved?.igst_input).toBe(180));
    expect(saved?.opening_igst).toBe(20);
    expect(saved?.business_id).toBe('shop-1');
    expect(saved?.period_month).toBe('2026-11');
    expect(saved?.source_filename).toBe('November-2B.xlsx');
    await waitFor(() => expect(screen.getByRole('button', { name: 'View 3B' })).toBeInTheDocument());
    expect(cache.getQueryData<ItcLedger>(['gst-itc', 'shop-1', '2026-11'])?.opening_igst).toBe(20);
  });
  it('blocks saving another shop GSTIN', async () => {
    render(<SaveGstr2bItc result={workbookResult()} gstin="29BBBBB1111B1Z5" />, { wrapper });
    await ready(); fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: /Save ITC for/ })).toBeDisabled();
    expect(transport.save).not.toHaveBeenCalled();
  });
  it('does not save when the shop GSTIN is missing', async () => {
    render(<SaveGstr2bItc result={workbookResult()} gstin="" />, { wrapper });
    await ready(); fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: /Save ITC for/ })).toBeDisabled();
  });
  it('retains entries on denied save and permits retry', async () => {
    transport.save.mockRejectedValueOnce(new Error('Denied save'));
    render(<SaveGstr2bItc result={workbookResult()} gstin={gstin} />, { wrapper });
    await ready(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: /Save ITC for/ }));
    await screen.findByText('Denied save');
    expect(saved).toBeNull();
    expect(screen.getByLabelText('GSTR-2B input IGST')).toHaveValue(180);
    fireEvent.click(screen.getByRole('button', { name: /Save ITC for/ }));
    await waitFor(() => expect(saved?.igst_input).toBe(180));
  });
  it('recomputes immediately after invoices change and keeps unused other-head credit', async () => {
    saved = { ...ledgerPayload('shop-1', '2026-11', { igst: 0, cgst: 100, sgst: 0 }, { igst: 100, cgst: 0, sgst: 0 }, '2b.xlsx') };
    const onOpen = vi.fn();
    const view = render(<LiveItcStrip invoices={[invoice]} gstin={gstin} onOpen={onOpen} />, { wrapper });
    fireEvent.change(screen.getByLabelText('Live ITC month'), { target: { value: '2026-11' } });
    await screen.findByRole('button', { name: 'View 3B' });
    expect(screen.getByText(/ITC Remaining:/)).toHaveTextContent('₹20');
    expect(screen.getByText(/Utilised:/)).toHaveTextContent('₹180');
    view.rerender(<LiveItcStrip invoices={[]} gstin={gstin} onOpen={onOpen} />);
    await waitFor(() => expect(screen.getByText(/ITC Remaining:/)).toHaveTextContent('₹200'));
    fireEvent.click(screen.getByRole('button', { name: 'View 3B' }));
    expect(onOpen).toHaveBeenCalledWith({ view: 'live3b', period: '2026-11' });
  });
  it('does not present a failed read as zero ITC or permit exporting unknown balances', async () => {
    transport.read.mockRejectedValue(new Error('Unavailable balances'));
    render(<LiveGstr3bDraft invoices={[invoice]} gstin={gstin} initialPeriod="2026-11" />, { wrapper });
    await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(screen.getByRole('button', { name: /Download 3B Summary/ })).toBeDisabled();
  });
  it('refreshes notes after cloud data changes', async () => {
    render(<LiveItcStrip invoices={[invoice]} gstin={gstin} onOpen={vi.fn()} />, { wrapper });
    await screen.findByRole('button', { name: 'Upload 2B' });
    saved = { ...ledgerPayload('shop-1', '2026-11', { igst: 0, cgst: 0, sgst: 0 }, { igst: 200, cgst: 0, sgst: 0 }, '2b.xlsx') };
    await act(async () => { await cache.invalidateQueries({ queryKey: ['gst-itc'] }); });
    await screen.findByRole('button', { name: 'View 3B' });
    localStorage.setItem('hisaaboo_credit_debit_notes', JSON.stringify([{ date: '2026-11-09', noteType: 'Credit Note', items: [{ gstPercent: 18, taxableAmount: 100, igstAmount: 18, cgstAmount: 0, sgstAmount: 0 }] }]));
    act(() => window.dispatchEvent(new Event('hisaaboo:billing-refreshed')));
    await waitFor(() => expect(screen.getByText(/ITC Remaining:/)).toHaveTextContent('₹38'));
  });
});
