import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Invoice } from '../types';
import { useNotes } from '../utils/creditDebitNotes';
import { monthlyOutput, liveGstSummary, carryForward } from '../utils/liveGst';
import { ledgerAmounts, readPreviousItcLedger } from '@/lib/itc-ledger';
import { useItcLedger } from './useItcLedger';

export function useLiveGst(invoices: Invoice[], gstin: string, period: string) {
  const ledger = useItcLedger(period);
  const notes = useNotes();
  const output = useMemo(() => monthlyOutput(invoices, notes, gstin, period), [invoices, notes, gstin, period]);
  // When this month has no saved balance, roll unused credit forward from the latest earlier saved month.
  const needPrevious = Boolean(ledger.businessId) && ledger.isSuccess && !ledger.data;
  const previous = useQuery({
    queryKey: ['gst-itc', ledger.businessId, 'before', period],
    queryFn: ({ signal }) => readPreviousItcLedger(ledger.businessId, period, signal),
    enabled: needPrevious, staleTime: 5000, refetchInterval: 20000, retry: 1,
  });
  const carried = useMemo(() => {
    if (!needPrevious || !previous.data) return null;
    const base = ledgerAmounts(previous.data);
    return carryForward(previous.data.period_month, base.opening, base.input, period, m => monthlyOutput(invoices, notes, gstin, m));
  }, [needPrevious, previous.data, period, invoices, notes, gstin]);
  const amounts = ledgerAmounts(ledger.data);
  const opening = ledger.data ? amounts.opening : carried || amounts.opening;
  const summary = liveGstSummary(opening, amounts.input, output);
  return {
    ledger, output, opening, input: amounts.input, summary, carried,
    carriedFrom: carried ? previous.data!.period_month : null,
    hasBalance: Boolean(ledger.data || carried),
    loading: ledger.isLoading || (needPrevious && previous.isLoading),
    previousError: needPrevious && previous.isError,
  };
}
