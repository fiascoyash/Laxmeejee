import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Invoice } from '../../types';
import { useLiveGst } from '../../hooks/useLiveGst';
import { currentTaxMonth, ITC_HEADS, validPeriod, totalTax } from '../../utils/rule88a';
import { gstSummaryCsv } from '../../utils/liveGst';
import { gstMoney } from './LiveItcStrip';
import { ItcLedgerEditor } from './ItcLedgerEditor';

export function LiveGstr3bDraft({ invoices, gstin, initialPeriod = currentTaxMonth() }: { invoices: Invoice[]; gstin: string; initialPeriod?: string }) {
  const [period, setPeriod] = useState(initialPeriod);
  const { ledger, output, opening, input, summary, carried, carriedFrom, hasBalance, loading } = useLiveGst(invoices, gstin, period);
  const download = () => {
    const url = URL.createObjectURL(new Blob([gstSummaryCsv(period, output.taxable, opening, input, summary, output)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `Hisaaboo_GSTR-3B_${period}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const rows = [
    ['3.1(a) Output GST', totalTax(output)], ['Opening / carry-forward credit', totalTax(opening)],
    ['4 Current GSTR-2B input', totalTax(input)], ['Total available credit', summary.availableITC],
    ['6.1 Utilised credit (by input head)', summary.utilisedITC], ['Remaining carry-forward credit', summary.remainingITC],
    ['6.1 Net cash payable', summary.netCashLiability],
  ] as const;
  return <section aria-label="Live GSTR-3B Draft" className="gst-wallet space-y-4 border-y border-border bg-background py-4 text-foreground">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold text-lg">Live GSTR-3B Draft</h3><p className="text-xs text-muted-foreground">{gstin || 'GSTIN not set'} · {period}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="month" aria-label="3B draft month" value={period} onChange={e => { if (validPeriod(e.target.value)) setPeriod(e.target.value); }} className="w-36 rounded-md border border-input bg-background px-2 py-2 text-sm" />
        <Button size="sm" variant="outline" onClick={download} disabled={!hasBalance || ledger.isError || loading}><Download />Download 3B Summary</Button>
      </div>
    </div>
    {loading ? <p role="status">Loading monthly balances…</p> : ledger.isError ? <div role="alert" className="text-sm text-destructive">{ledger.error.message} <Button size="sm" variant="outline" onClick={() => { void ledger.refetch(); }}>Retry</Button></div> : <>
      {carriedFrom && <p className="text-sm text-success">Opening credit carried forward automatically from {carriedFrom}, after that period's sales. Save balances to lock it for this month.</p>}
      {!hasBalance && <p className="text-sm text-muted-foreground">No reviewed ITC saved for this month. Save GSTR-2B input in the Analyzer; cash figures below assume zero credit.</p>}
      {(output.igst < 0 || output.cgst < 0 || output.sgst < 0) && <p role="alert" className="text-sm text-warning">Net sales tax is negative. Review credit notes on the GST Portal; it is not additional input credit.</p>}
      <p className="text-sm">3.1(a) Net taxable outward supplies: <strong>{gstMoney(output.taxable)}</strong></p>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted"><tr><th className="p-2 text-left">Section / amount</th>{ITC_HEADS.map(h => <th className="p-2 text-right" key={h}>{h.toUpperCase()}</th>)}<th className="p-2 text-right">Total</th></tr></thead>
        <tbody>{rows.map(([label, amounts]) => <tr key={label} className="border-t border-border"><th className="p-2 text-left font-medium">{label}</th>{ITC_HEADS.map(h => <td className="p-2 text-right whitespace-nowrap" key={h}>{gstMoney(amounts[h])}</td>)}<td className="p-2 text-right whitespace-nowrap font-medium">{gstMoney(amounts.total)}</td></tr>)}</tbody></table></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="text-left text-xs text-muted-foreground py-2">6.1 Credit allocation — IGST first, CGST-first allocation of surplus IGST</caption><thead className="bg-muted"><tr><th className="p-2 text-left">Input credit</th>{ITC_HEADS.map(h => <th key={h} className="p-2 text-right">To {h.toUpperCase()}</th>)}</tr></thead><tbody>{ITC_HEADS.map(h => <tr key={h} className="border-t border-border"><th className="p-2 text-left font-medium">{h.toUpperCase()}</th>{ITC_HEADS.map(target => <td key={target} className="p-2 text-right whitespace-nowrap">{gstMoney(summary.allocation[h][target])}</td>)}</tr>)}</tbody></table></div>
      <ItcLedgerEditor key={`${ledger.businessId}:${period}:${ledger.data?.updated_at || (carriedFrom ? `carried-${carriedFrom}` : 'new')}`} period={period} row={ledger.data || null} carried={carried} gstin={gstin} />
    </>}
    <p className="text-xs text-muted-foreground">Live GSTR-3B Draft for reference. Please verify RCM &amp; ineligible ITC before final portal filing. Opening credit is not current-period Table 4(A) ITC. RCM, cess, interest, late fees and Rule 86B are excluded. Rule 88A permits either CGST/SGST order for surplus IGST; this draft uses CGST first.</p>
  </section>;
}