import { describe, expect, it } from 'vitest';
import { extractWalletItc, gstSummaryCsv, liveGstSummary, monthlyOutput, workbookTaxMonth } from '@/legacy/utils/liveGst';
import { zeroTax } from '@/legacy/utils/rule88a';
import { buildNoteFromInvoice, computeNote } from '@/legacy/utils/creditDebitNotes';
import { gstin, invoice, workbookResult } from './fixtures/gst-wallet';

describe('Monthly GST wallet rules', () => {
  it('reads the workbook month using the financial year', () => {
    expect(workbookTaxMonth({ taxPeriod: 'November', financialYear: '2026-27' })).toBe('2026-11');
    expect(workbookTaxMonth({ taxPeriod: 'January', financialYear: '2026-27' })).toBe('2027-01');
  });
  it('uses portal summary net of credit notes, not duplicate rows or RCM', () => {
    expect(extractWalletItc(workbookResult())).toEqual({ igst: 180, cgst: 1, sgst: 1 });
  });
  it('excludes drafts and invoices outside the chosen month', () => {
    expect(monthlyOutput([invoice, { ...invoice, status: 'Draft' }, { ...invoice, date: '2026-10-05' }], [], gstin, '2026-11')).toEqual({ taxable: 1000, igst: 180, cgst: 0, sgst: 0 });
  });
  it('recalculates output after an invoice edit or deletion', () => {
    expect(monthlyOutput([{ ...invoice, products: invoice.products.map(p => ({ ...p, quantity: 2 })) }], [], gstin, '2026-11').igst).toBe(360);
    expect(monthlyOutput([], [], gstin, '2026-11').igst).toBe(0);
  });
  it('deducts credit notes and adds debit notes exactly once', () => {
    const credit = computeNote(buildNoteFromInvoice(invoice, 'Credit Note', gstin, [], [], '2026-11-08'));
    const debit = computeNote({ ...buildNoteFromInvoice(invoice, 'Debit Note', gstin, [], [], '2026-11-09'), items: credit.items.map((item: { quantity: number }) => ({ ...item, quantity: 0.5 })) });
    expect(monthlyOutput([invoice], [credit, debit], gstin, '2026-11').igst).toBe(90);
  });
  it('never converts negative output from notes into spendable input', () => {
    const result = liveGstSummary(zeroTax(), zeroTax(), { igst: -180, cgst: 0, sgst: 0 });
    expect(result.remainingITC.total).toBe(0);
    expect(result.netCashLiability.total).toBe(0);
  });
  it('exports output, opening and net cash amounts from the same calculation', () => {
    const output = { igst: 180, cgst: 0, sgst: 0 };
    const result = liveGstSummary({ igst: 20, cgst: 0, sgst: 0 }, { igst: 100, cgst: 0, sgst: 0 }, output);
    const csv = gstSummaryCsv('2026-11', 1000, { igst: 20, cgst: 0, sgst: 0 }, { igst: 100, cgst: 0, sgst: 0 }, result, output);
    expect(result.netCashLiability.total).toBe(60);
    expect(csv).toContain('"3.1(a) Output GST","180","0","0","180"');
    expect(csv).toContain('"6.1 Net cash payable","60","0","0","60"');
  });
});
