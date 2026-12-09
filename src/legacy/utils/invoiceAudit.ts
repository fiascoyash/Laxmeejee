import type { Invoice } from '../types';

export type InvoiceAuditEvent = 'created' | 'edited' | 'cancelled' | 'draft_deleted' | 'payment_added' | 'payment_removed' | 'payment_updated';
export interface InvoiceAuditChange {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
}
export interface InvoiceAuditEntry {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  timestamp: string;
  event: InvoiceAuditEvent;
  changes: InvoiceAuditChange[];
}
const labels: Record<string, string> = {
  date: 'Invoice date', dueDate: 'Due date', unitPrice: 'Unit rate', quantity: 'Quantity',
  gstPercent: 'GST %', hsnSacCode: 'HSN / SAC', grandTotal: 'Grand total', totalAmount: 'Taxable total',
  totalCgst: 'CGST total', totalSgst: 'SGST total', roundOff: 'Round off', amountPaid: 'Amount received',
  gstNumber: 'GSTIN', companyGstinAtIssue: 'GSTIN at issue', paymentQr: 'Payment QR image', signature: 'Signature image',
};
const humanize = (key: string) => labels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
const excluded = new Set(['id', 'createdAt', 'updatedAt', 'editHistory']);
function flatten(value: unknown, path = '', label = '', result: Record<string, { label: string; value: string }> = {}) {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value).sort()) {
      if (excluded.has(key)) continue;
      const child = (value as Record<string, unknown>)[key];
      flatten(child, path ? `${path}.${key}` : key, label ? `${label} / ${humanize(key)}` : humanize(key), result);
    }
  } else if (value !== undefined && value !== null && value !== '') {
    // Keep images identifiable without duplicating base64 media in every audit record.
    const text = typeof value === 'string' && value.startsWith('data:')
      ? `Image (${value.length} characters; fingerprint ${fingerprint(value)})` : String(value);
    result[path] = { label, value: text };
  }
  return result;
}
function fingerprint(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
function fields(invoice: Invoice | undefined) {
  if (!invoice) return {};
  const { products, ...rest } = invoice;
  const result = flatten(rest);
  const occurrences = new Map<string, number>();
  products.forEach((product, index) => {
    const occurrence = (occurrences.get(product.id) ?? 0) + 1;
    occurrences.set(product.id, occurrence);
    const prefix = `items.${product.id || 'missing-id'}.${occurrence}`;
    const label = `Item ${index + 1}: ${product.name || 'Unnamed item'}`;
    result[`${prefix}.__present`] = { label: `${label} / Item`, value: product.name || 'Unnamed item' };
    result[`${prefix}.__position`] = { label: `${label} / Line position`, value: String(index + 1) };
    flatten(product, prefix, label, result);
  });
  return result;
}
export function diffInvoice(before: Invoice | undefined, after: Invoice | undefined): InvoiceAuditChange[] {
  const oldFields = fields(before), newFields = fields(after);
  return [...new Set([...Object.keys(oldFields), ...Object.keys(newFields)])].sort().flatMap(field => {
    const oldValue = oldFields[field], newValue = newFields[field];
    if (oldValue?.value === newValue?.value) return [];
    return [{ field, label: newValue?.label ?? oldValue?.label ?? field, before: oldValue?.value ?? null, after: newValue?.value ?? null }];
  });
}
export function makeInvoiceAudit(before: Invoice | undefined, after: Invoice | undefined, event: InvoiceAuditEvent, extraChanges: InvoiceAuditChange[] = []): InvoiceAuditEntry | null {
  const invoice = after ?? before;
  if (!invoice) return null;
  const changes = [...diffInvoice(before, after), ...extraChanges];
  if (!changes.length) return null;
  return { id: crypto.randomUUID(), invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber,
    timestamp: new Date().toISOString(), event, changes };
}
export const INVOICE_AUDIT_LABELS: Record<InvoiceAuditEvent, string> = {
  created: 'Invoice created', edited: 'Invoice edited', cancelled: 'Invoice cancelled', draft_deleted: 'Draft deleted',
  payment_added: 'Payment recorded', payment_removed: 'Payment removed', payment_updated: 'Payment balance updated',
};
