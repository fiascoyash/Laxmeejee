import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMerchantStore } from '@/components/tenant/store-context';
import { readItcHistory, subscribeItcLedger } from '@/lib/itc-ledger';
import type { Invoice } from '../../types';
import { useNotes } from '../../utils/creditDebitNotes';
import { itcHistoryBalances } from '../../utils/itcHistory';
import { gstMoney } from './LiveItcStrip';

export function ItcHistory({ invoices, gstin }: { invoices: Invoice[]; gstin: string }) {
  const businessId = useMerchantStore()?.business.id || '';
  const cache = useQueryClient();
  const notes = useNotes();
  const history = useQuery({
    queryKey: ['gst-itc', businessId, 'history'],
    queryFn: ({ signal }) => readItcHistory(businessId, signal),
    enabled: Boolean(businessId), staleTime: 5000, refetchInterval: 20000, retry: 1,
  });
  useEffect(() => {
    if (!businessId) return;
    return subscribeItcLedger(businessId, () => { void cache.invalidateQueries({ queryKey: ['gst-itc', businessId] }); });
  }, [businessId, cache]);

  return <section aria-label="Saved ITC history" className="gst-wallet min-w-0 space-y-3 border-y border-border bg-background py-4 text-foreground">
    <div className="flex items-center justify-between gap-3">
      <h4 className="flex items-center gap-2 font-semibold"><History className="size-4 shrink-0" />Saved ITC History</h4>
      <Button variant="ghost" size="icon" aria-label="Refresh ITC history" title="Refresh ITC history" disabled={!businessId || history.isFetching} onClick={() => { void history.refetch(); }}>
        <RefreshCw className={`size-4 ${history.isFetching ? 'animate-spin motion-reduce:animate-none' : ''}`} />
      </Button>
    </div>
    {!businessId ? <p className="text-sm text-muted-foreground">Select a shop to view saved ITC.</p> : history.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading saved months…</p> : history.isError ?
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">{history.error.message}<Button variant="outline" size="sm" onClick={() => { void history.refetch(); }}>Retry history</Button></div> :
      !history.data?.length ? <p className="text-sm text-muted-foreground">No saved ITC months yet.</p> : <>
        <div className="max-h-96 overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted text-muted-foreground"><tr>
              <th scope="col" className="p-3 text-left font-medium">Saved month</th>
              <th scope="col" className="p-3 text-left font-medium">Original file name</th>
              <th scope="col" className="p-3 text-left font-medium">Upload / save date</th>
              <th scope="col" className="p-3 text-right font-medium">Eligible input</th>
              <th scope="col" className="p-3 text-right font-medium">Remaining balance</th>
            </tr></thead>
            <tbody>{history.data.map(row => {
              const amounts = itcHistoryBalances(row, invoices, notes, gstin);
              const date = new Date(row.updated_at);
              return <tr key={row.period_month} className="border-t border-border">
                <th scope="row" className="whitespace-nowrap p-3 text-left font-medium">{new Date(`${row.period_month}-01T12:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</th>
                <td className="max-w-64 break-words p-3">{row.source_filename || 'Manual balance entry'}</td>
                <td className="whitespace-nowrap p-3" title={Number.isNaN(date.getTime()) ? undefined : date.toLocaleString('en-IN')}>{Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                <td className="whitespace-nowrap p-3 text-right tabular-nums">{gstMoney(amounts.eligible)}</td>
                <td className="whitespace-nowrap p-3 text-right font-medium tabular-nums text-success">{gstMoney(amounts.remaining)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Latest saved record per month · Date is the last confirmed save · Remaining balance is after that month’s finalized sales, not today’s total credit.</p>
      </>}
  </section>;
}