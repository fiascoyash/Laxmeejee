import { describe, it, expect } from 'vitest';
import { canDeleteInvoice, invoiceDocumentLabel, invoiceOutstanding, prepareCancellation, isActiveInvoice } from '../legacy/utils/invoiceLifecycle';

const inv = (o: any = {}) => ({ id: '1', status: 'Unpaid', grandTotal: 1000, amountPaid: 0, companyGstinAtIssue: '27ABCDE1234F1Z5', ...o }) as any;
const base = { reason: 'Wrong bill', restoreStock: true, paymentResolution: 'none' as const, paymentNote: '' };

describe('invoice lifecycle', () => {
  it('only allows deleting drafts', () => {
    expect(canDeleteInvoice(inv(), '')).toBe(false);
    expect(canDeleteInvoice(inv({ status: 'Draft' }), 'X')).toBe(true);
    expect(canDeleteInvoice(inv({ companyGstinAtIssue: '' }), 'X')).toBe(false);
    expect(canDeleteInvoice(inv({ status: 'Cancelled' }), '')).toBe(false);
  });
  it.each(['Paid', 'Partial Payment', 'Unpaid'])('protects %s invoices with blank or missing GST snapshots', status => {
    for (const companyGstinAtIssue of ['', ' ', undefined]) {
      expect(canDeleteInvoice(inv({ status, companyGstinAtIssue }), '09AQRPK2727M2Z5')).toBe(false);
      expect(canDeleteInvoice(inv({ status, companyGstinAtIssue }), '')).toBe(false);
    }
  });
  it('uses the profile GSTIN for a blank legacy document snapshot', () => {
    expect(invoiceDocumentLabel('invoice', inv({ companyGstinAtIssue: '' }), '09AQRPK2727M2Z5')).toBe('TAX INVOICE');
    expect(invoiceDocumentLabel('invoice', inv({ companyGstinAtIssue: ' ' }), '09AQRPK2727M2Z5')).toBe('TAX INVOICE');
    expect(invoiceDocumentLabel('invoice', inv({ companyGstinAtIssue: '' }), '')).toBe('INVOICE');
  });
  it('labels drafts and cancelled invoices', () => {
    expect(invoiceDocumentLabel('invoice', inv({ status: 'Draft' }))).toBe('DRAFT / PRO FORMA');
    expect(invoiceDocumentLabel('invoice', inv({ status: 'Cancelled' }))).toBe('CANCELLED INVOICE');
    expect(invoiceDocumentLabel('invoice', inv())).toBe('TAX INVOICE');
  });
  it('cancelled invoices have no dues and are inactive', () => {
    const c = inv({ status: 'Cancelled' });
    expect(isActiveInvoice(c)).toBe(false);
    expect(invoiceOutstanding(c)).toBe(0);
  });
  it('requires reason and payment resolution when money was received', () => {
    expect(() => prepareCancellation(inv(), { ...base, reason: ' ' }, 0)).toThrow();
    expect(() => prepareCancellation(inv(), base, 500)).toThrow();
    expect(() => prepareCancellation(inv(), { ...base, paymentResolution: 'refunded_externally' }, 500)).toThrow();
    const ok = prepareCancellation(inv(), { ...base, paymentResolution: 'refund_pending' }, 500);
    expect(ok.status).toBe('Cancelled');
    expect(ok.cancellation?.receivedAmount).toBe(500);
    expect(() => prepareCancellation(ok, base, 0)).toThrow();
  });
});
