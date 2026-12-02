import { useState } from 'react';
import { ArrowRight, CloudOff, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Invoice } from '../../types';
import { useLiveGst } from '../../hooks/useLiveGst';
import { currentTaxMonth, validPeriod } from '../../utils/rule88a';

export type GstWalletDestination = { view: 'gstr2b' | 'live3b'; period: string };
export const gstMoney = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

export function LiveItcStrip({ invoices, gstin, onOpen }: { invoices: Invoice[]; gstin: string; onOpen: (destination: GstWalletDestination) => void }) {
  const [period, setPeriod] = useState(currentTaxMonth);
  const { ledger, summary, hasBalance, carriedFrom, loading } = useLiveGst(invoices, gstin, period);
  const cashDue = summary.netCashLiability.total > 0;
  const month = new Date(`${period}-01T12:00:00Z`).toLocaleDateString('en-IN', { month: 'long' });
  const tone = ledger.isError || !hasBalance ? 'bg-muted text-muted-foreground' : cashDue ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success';
  return <section aria-label="Live ITC" className={`gst-wallet mb-4 flex flex-wrap items-center gap-3 border-y border-border px-3 py-3 ${tone}`}>
    {ledger.isError ? <CloudOff className="size-4 shrink-0" /> : <Wallet className="size-4 shrink-0" />}
    <div className="min-w-0 flex-1 text-sm" aria-live="polite">
      {loading ? 'Loading monthly ITC…' : ledger.isError ? 'ITC unavailable — saved balances could not be checked.' : !hasBalance ? 'Upload GSTR-2B to track live GST input & payable on every bill' : <>
        <span className="font-semibold">{month} {cashDue ? 'GST Payable (Cash)' : 'ITC Remaining'}: {gstMoney(cashDue ? summary.netCashLiability.total : summary.remainingITC.total)}</span>
        <span className="block text-xs mt-1">{cashDue ? summary.remainingITC.total > 0 ? `Credit remaining under other heads: ${gstMoney(summary.remainingITC.total)}` : 'ITC exhausted' : `Utilised: ${gstMoney(summary.utilisedITC.total)}`}{carriedFrom ? ` · Carried forward from ${new Date(`${carriedFrom}-01T12:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}` : ''}</span>
      </>}
    </div>
    <input type="month" aria-label="Live ITC month" value={period} onChange={e => { if (validPeriod(e.target.value)) setPeriod(e.target.value); }} className="w-36 min-w-0 rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
    {ledger.isError ? <Button variant="outline" size="sm" onClick={() => { void ledger.refetch(); }}>Retry</Button> : <Button variant="ghost" size="sm" disabled={loading} onClick={() => onOpen({ view: hasBalance ? 'live3b' : 'gstr2b', period })}>{hasBalance ? 'View 3B' : 'Upload 2B'}<ArrowRight className="size-4" /></Button>}
  </section>;
}