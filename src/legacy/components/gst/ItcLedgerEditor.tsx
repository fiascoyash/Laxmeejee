import { useState } from 'react';
import { Save, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ledgerAmounts, ledgerPayload, type ItcLedger } from '@/lib/itc-ledger';
import { useItcLedger } from '../../hooks/useItcLedger';
import type { Gstr2bResult } from '../../utils/gstr2b';
import { extractWalletItc, workbookTaxMonth } from '../../utils/liveGst';
import { currentTaxMonth, ITC_HEADS, validPeriod, type TaxAmounts } from '../../utils/rule88a';

export function ItcLedgerEditor({ period, row, result, gstin = '', carried = null }: { period: string; row: ItcLedger | null; result?: Gstr2bResult; gstin?: string; carried?: TaxAmounts | null }) {
  const ledger = useItcLedger(period);
  const [opening, setOpening] = useState(() => row ? ledgerAmounts(row).opening : carried || ledgerAmounts(row).opening);
  const [input, setInput] = useState(() => result ? extractWalletItc(result) : ledgerAmounts(row).input);
  const [reviewed, setReviewed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const filePeriod = result ? workbookTaxMonth(result.meta) : null;
  const mismatch = result?.meta.gstin && gstin && result.meta.gstin.trim().toUpperCase() !== gstin.trim().toUpperCase();
  const missingGstin = Boolean(result && (!result.meta.gstin || !gstin));
  const change = (setter: (value: TaxAmounts | ((previous: TaxAmounts) => TaxAmounts)) => void, head: keyof TaxAmounts, value: string) => {
    setter(previous => ({ ...previous, [head]: value === '' ? NaN : Number(value) })); setSaved(false); setReviewed(false); setError('');
  };
  const submit = async () => {
    if (!reviewed || mismatch || missingGstin) return;
    setError(''); setSaved(false);
    try {
      await ledger.save.mutateAsync(ledgerPayload(ledger.businessId, period, opening, input, result?.fileName || row?.source_filename || null));
      setSaved(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'ITC save failed. Please retry.'); }
  };
  const fields = (label: string, amounts: TaxAmounts, setter: typeof setInput, editable: boolean) => (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium mb-2">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        {ITC_HEADS.map(head => <label key={head} className="min-w-0 text-xs text-muted-foreground">{head.toUpperCase()} (₹)
          <input type="number" min="0" max="9999999999.99" step="0.01" disabled={ledger.save.isPending || !editable} value={Number.isNaN(amounts[head]) ? '' : amounts[head]}
            onChange={e => change(setter, head, e.target.value)} aria-label={`${label} ${head.toUpperCase()}`}
            className="mt-1 w-full min-w-0 rounded-md border border-input bg-background px-2 py-2 text-foreground disabled:opacity-60" />
        </label>)}
      </div>
    </fieldset>
  );
  return <div className="gst-wallet space-y-4 border-t border-border pt-4">
    <div className="grid gap-4 md:grid-cols-2">
      {fields('Opening / carry-forward', opening, setOpening, true)}
      {fields('GSTR-2B input', input, setInput, true)}
    </div>
    {result && <p className="text-xs text-muted-foreground">{result.fileName} · File period: {filePeriod || result.meta.taxPeriod || 'Not identified'} · Saving to: {period}. RCM credit and cess are excluded; review eligibility and reversals.</p>}
    {filePeriod && filePeriod !== period && <p role="alert" className="text-sm text-warning">The selected month differs from this workbook. Confirm the period before saving.</p>}
    {mismatch && <p role="alert" className="text-sm text-destructive">This workbook’s GSTIN does not match your company profile. Upload this shop’s GSTR-2B instead.</p>}
    {missingGstin && <p role="alert" className="text-sm text-destructive">Set your company GSTIN and upload a workbook containing its GSTIN before saving.</p>}
    <label className="flex items-start gap-2 text-xs text-muted-foreground">
      <input type="checkbox" checked={reviewed} disabled={ledger.save.isPending} onChange={e => { setReviewed(e.target.checked); setSaved(false); }} className="mt-0.5" />
      I verified the month, GSTIN, eligible input and opening balance against my GST records.
    </label>
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm" onClick={() => { void submit(); }} disabled={!reviewed || Boolean(mismatch) || missingGstin || ledger.save.isPending || !ledger.businessId || !validPeriod(period)}>
        {ledger.save.isPending ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Save />} {result ? `Save ITC for ${period}` : 'Save balances'}
      </Button>
      {saved && <span role="status" className="flex items-center gap-1 text-xs text-success"><CheckCircle2 className="size-4" />Saved to this shop</span>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  </div>;
}

export function SaveGstr2bItc({ result, gstin }: { result: Gstr2bResult; gstin: string }) {
  const [period, setPeriod] = useState(() => workbookTaxMonth(result.meta) || currentTaxMonth());
  const ledger = useItcLedger(period);
  return <section className="gst-wallet border-y border-border bg-background px-4 py-4 space-y-3" aria-label="Save GSTR-2B ITC">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h4 className="font-semibold">ITC wallet</h4>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">ITC month
        <input type="month" aria-label="ITC month" value={period} onChange={e => { if (validPeriod(e.target.value)) setPeriod(e.target.value); }} className="min-w-0 rounded-md border border-input bg-background px-2 py-1.5 text-foreground" />
      </label>
    </div>
    {ledger.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading saved balances…</p> : ledger.isError ? <div role="alert" className="text-sm text-destructive">{ledger.error.message} <Button size="sm" variant="outline" onClick={() => { void ledger.refetch(); }}>Retry</Button></div> :
      <ItcLedgerEditor key={`${ledger.businessId}:${period}`} period={period} row={ledger.data || null} result={result} gstin={gstin} />}
  </section>;
}