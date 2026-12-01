export const ITC_HEADS = ['igst', 'cgst', 'sgst'] as const;
export type TaxHead = typeof ITC_HEADS[number];
export type TaxAmounts = Record<TaxHead, number>;
export type TaxTotal = TaxAmounts & { total: number };
export const zeroTax = (): TaxAmounts => ({ igst: 0, cgst: 0, sgst: 0 });
export function validPeriod(period: string) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(period); }
export function currentTaxMonth(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(date)
    .filter(p => p.type === 'year' || p.type === 'month').map(p => p.value).join('-');
}
export function totalTax(a: TaxAmounts): TaxTotal {
  return { ...a, total: Math.round((a.igst + a.cgst + a.sgst) * 100) / 100 };
}
function paise(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new Error('Tax amounts must be finite and non-negative.');
  const amount = Math.round(value * 100);
  if (!Number.isSafeInteger(amount)) throw new Error('Tax amount is too large.');
  return amount;
}
/** Rule 88A permits CGST/SGST in either order after IGST liability.
 * This deterministic draft uses the merchant-requested CGST-first allocation.
 * Unusable credit can remain even when cash is payable under another tax head.
 */
export function calculateRule88a(opening: TaxAmounts, input: TaxAmounts, output: TaxAmounts) {
  const available = zeroTax(), remaining = zeroTax(), cash = zeroTax();
  const allocation: Record<TaxHead, TaxAmounts> = { igst: zeroTax(), cgst: zeroTax(), sgst: zeroTax() };
  for (const h of ITC_HEADS) {
    available[h] = paise(opening[h]) + paise(input[h]);
    remaining[h] = available[h]; cash[h] = paise(output[h]);
  }
  const offset = (credit: TaxHead, liability: TaxHead) => {
    const used = Math.min(remaining[credit], cash[liability]);
    remaining[credit] -= used; cash[liability] -= used; allocation[credit][liability] += used;
  };
  offset('igst', 'igst'); offset('igst', 'cgst'); offset('igst', 'sgst');
  if (remaining.igst === 0) {
    offset('cgst', 'cgst'); offset('cgst', 'igst');
    offset('sgst', 'sgst'); offset('sgst', 'igst');
  }
  const utilised = zeroTax();
  for (const h of ITC_HEADS) {
    utilised[h] = (available[h] - remaining[h]) / 100;
    available[h] /= 100; remaining[h] /= 100; cash[h] /= 100;
    for (const target of ITC_HEADS) allocation[h][target] /= 100;
  }
  return { availableITC: totalTax(available), utilisedITC: totalTax(utilised), remainingITC: totalTax(remaining), netCashLiability: totalTax(cash), allocation };
}