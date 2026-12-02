import type { ItcLedger } from '@/lib/itc-ledger';
import { ledgerAmounts } from '@/lib/itc-ledger';
import type { Invoice } from '../types';
import { liveGstSummary, monthlyOutput } from './liveGst';
import { totalTax } from './rule88a';
import type { outwardNet } from './creditDebitNotes';

/** Match the live strip for each saved month's explicit input and opening credit. */
export function itcHistoryBalances(row: ItcLedger, invoices: Invoice[], notes: Parameters<typeof outwardNet>[1], gstin: string) {
  const { opening, input } = ledgerAmounts(row);
  const summary = liveGstSummary(opening, input, monthlyOutput(invoices, notes, gstin, row.period_month));
  return { eligible: totalTax(input).total, remaining: summary.remainingITC.total };
}