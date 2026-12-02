import type { Invoice } from '../types';
import type { Gstr2bResult } from './gstr2b';
import { buildGstr3bReport } from './gstr3b';
import { outwardNet } from './creditDebitNotes';
import { calculateRule88a, currentTaxMonth, ITC_HEADS, totalTax, validPeriod, zeroTax, type TaxAmounts } from './rule88a';

export function workbookTaxMonth(meta: Gstr2bResult['meta']): string | null {
  const text = String(meta.taxPeriod || '').trim();
  if (validPeriod(text)) return text;
  const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].findIndex(m => text.toLowerCase().includes(m));
  const explicitYear = text.match(/\b(20\d{2})\b/)?.[1];
  const fy = String(meta.financialYear || '').match(/(20\d{2})/);
  if (month < 0 || (!explicitYear && !fy)) return null;
  const year = explicitYear ? Number(explicitYear) : Number(fy?.[1]) + (month < 3 ? 1 : 0);
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

/** Use existing portal-summary precedence and original-only fallback, not headline gross tax.
 * RCM credit is excluded until payment and eligibility are verified separately.
 */
export function extractWalletItc(result: Gstr2bResult): TaxAmounts {
  const report = buildGstr3bReport(result, {});
  const eligible = report.sections.flatMap(s => s.rows).filter(row => ['itc_impG', 'itc_isd', 'itc_oth'].includes(row.key));
  const input = zeroTax();
  for (const row of eligible) for (const head of ITC_HEADS) input[head] += Number(row.values[head] || 0);
  for (const head of ITC_HEADS) input[head] = Math.round(input[head] * 100) / 100;
  return input;
}

export function monthlyOutput(invoices: Invoice[], notes: Parameters<typeof outwardNet>[1], gstin: string, period: string) {
  if (!validPeriod(period)) throw new Error('Choose a valid month.');
  const finalized = invoices.filter(invoice => !/^(draft|cancelled|canceled|void)$/i.test(String(invoice.status)));
  const books = outwardNet(finalized, notes, gstin, period).net;
  return { taxable: Number(books['taxable'] || 0), igst: Number(books['igst'] || 0), cgst: Number(books['cgst'] || 0), sgst: Number(books['sgst'] || 0) };
}

export function liveGstSummary(opening: TaxAmounts, input: TaxAmounts, output: TaxAmounts) {
  // A negative net sales tax requires portal review; never turn it into spendable input credit.
  const liability = { igst: Math.max(0, output.igst), cgst: Math.max(0, output.cgst), sgst: Math.max(0, output.sgst) };
  return calculateRule88a(opening, input, liability);
}

export function gstSummaryCsv(period: string, taxable: number, opening: TaxAmounts, input: TaxAmounts, summary: ReturnType<typeof calculateRule88a>, output?: TaxAmounts) {
  const rows: (string | number)[][] = [
    ['Hisaaboo Live GSTR-3B Draft', period],
    ['Section', 'IGST (INR)', 'CGST (INR)', 'SGST (INR)', 'Total (INR)'],
    ['3.1(a) Taxable value (INR)', taxable],
    ...(output ? [['3.1(a) Output GST', ...ITC_HEADS.map(h => output[h]), totalTax(output).total]] : []),
    ['4 Opening balance', ...ITC_HEADS.map(h => opening[h]), totalTax(opening).total],
    ['4 GSTR-2B input', ...ITC_HEADS.map(h => input[h]), totalTax(input).total],
    ['Available credit (opening + current input)', ...ITC_HEADS.map(h => summary.availableITC[h]), summary.availableITC.total],
    ['6.1 Utilised credit by input head', ...ITC_HEADS.map(h => summary.utilisedITC[h]), summary.utilisedITC.total],
    ['Remaining carry-forward credit', ...ITC_HEADS.map(h => summary.remainingITC[h]), summary.remainingITC.total],
    ['6.1 Net cash payable', ...ITC_HEADS.map(h => summary.netCashLiability[h]), summary.netCashLiability.total],
    ['Credit head', 'To output IGST', 'To output CGST', 'To output SGST'],
    ...ITC_HEADS.map(h => [h.toUpperCase(), ...ITC_HEADS.map(target => summary.allocation[h][target])]),
    ['Allocation: IGST first; remaining IGST to CGST then SGST. Rule 88A permits either order.'],
    ['Live GSTR-3B Draft for reference. Please verify RCM & ineligible ITC before final portal filing.'],
    ['Opening credit is not current-period Table 4(A) ITC. RCM, cess, interest, late fees and Rule 86B are excluded.'],
  ];
  return '\uFEFF' + rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
export { currentTaxMonth };
export function nextMonth(period: string) {
  const [y = 0, m = 1] = period.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
/** Carries unused credit from the latest saved month through every unsaved month up to (not including) `period`.
 * Each month's finalized sales consume credit under Rule 88A before the remainder moves on. */
export function carryForward(fromPeriod: string, opening: TaxAmounts, input: TaxAmounts, period: string, outputFor: (month: string) => TaxAmounts): TaxAmounts {
  let credit = { ...opening }, extra = { ...input }, month = fromPeriod, guard = 0;
  while (month < period && guard++ < 600) {
    const left = liveGstSummary(credit, extra, outputFor(month)).remainingITC;
    credit = { igst: left.igst, cgst: left.cgst, sgst: left.sgst };
    extra = { igst: 0, cgst: 0, sgst: 0 };
    month = nextMonth(month);
  }
  return credit;
}
