import { useMemo } from 'react';
import type { Invoice } from '../types';
import { useNotes } from '../utils/creditDebitNotes';
import { monthlyOutput, liveGstSummary } from '../utils/liveGst';
import { ledgerAmounts } from '@/lib/itc-ledger';
import { useItcLedger } from './useItcLedger';

export function useLiveGst(invoices: Invoice[], gstin: string, period: string) {
  const ledger = useItcLedger(period);
  const notes = useNotes();
  const output = useMemo(() => monthlyOutput(invoices, notes, gstin, period), [invoices, notes, gstin, period]);
  const amounts = ledgerAmounts(ledger.data);
  const summary = liveGstSummary(amounts.opening, amounts.input, output);
  return { ledger, output, ...amounts, summary };
}