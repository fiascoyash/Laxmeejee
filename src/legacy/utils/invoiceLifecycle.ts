import type { Invoice } from '../types';

export const isActiveInvoice = (invoice: Pick<Invoice, 'status'>) =>
  invoice.status !== 'Draft' && invoice.status !== 'Cancelled';

// Keep the legacy argument for callers; GST registration never permits deleting an issued bill.
export const canDeleteInvoice = (invoice: Invoice, _companyGstin = '') =>
  invoice.status === 'Draft';

export const invoiceOutstanding = (invoice: Invoice) =>
  isActiveInvoice(invoice) ? Math.max(0, invoice.grandTotal - (invoice.amountPaid || 0)) : 0;

export function invoiceDocumentLabel(documentType: string, invoice?: Invoice, companyGstin = '') {
  if (documentType !== 'invoice') return 'QUOTATION';
  if (invoice?.status === 'Draft') return 'DRAFT / PRO FORMA';
  if (invoice?.status === 'Cancelled') return 'CANCELLED INVOICE';
  return (invoice?.companyGstinAtIssue?.trim() || companyGstin.trim()) ? 'TAX INVOICE' : 'INVOICE';
}

export function prepareCancellation(invoice: Invoice, input: Pick<NonNullable<Invoice['cancellation']>, 'reason' | 'restoreStock' | 'paymentResolution' | 'paymentNote'>, receivedAmount: number): Invoice {
  if (!isActiveInvoice(invoice)) throw new Error('Only an active issued invoice can be cancelled.');
  if (!input.reason.trim()) throw new Error('Please enter a cancellation reason.');
  if (receivedAmount > 0 && !['refund_pending', 'refunded_externally'].includes(input.paymentResolution))
    throw new Error('Choose how the received payment will be resolved.');
  if (receivedAmount > 0 && input.paymentResolution === 'refunded_externally' && !input.paymentNote.trim())
    throw new Error('Enter a reference or note for the external refund.');
  return { ...invoice, status: 'Cancelled', cancellation: {
    ...input, reason: input.reason.trim(), paymentNote: input.paymentNote.trim(),
    paymentResolution: receivedAmount > 0 ? input.paymentResolution : 'none',
    receivedAmount, cancelledAt: new Date().toISOString(),
  } };
}