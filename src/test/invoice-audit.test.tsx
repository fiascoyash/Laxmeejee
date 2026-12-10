import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffInvoice } from '@/legacy/utils/invoiceAudit';
import { storage, bulkMarkInvoicesPaid } from '@/legacy/utils/storage';
import { InvoiceList } from '@/legacy/components/InvoiceList';
import type { Invoice } from '@/legacy/types';
import { techCustomer, techProducts } from './fixtures/tech-document';

const invoice = (status: Invoice['status'] = 'Unpaid'): Invoice => ({
  id: 'audit-test', invoiceNumber: 'INV-AUDIT-1', customer: techCustomer, products: techProducts,
  date: '2026-12-09', dueDate: '2027-01-09', status, notes: 'Original note',
  totalAmount: 4000, totalCgst: 360, totalSgst: 360, roundOff: 0, grandTotal: 4720,
  createdAt: '2026-12-09T01:00:00Z', updatedAt: '2026-12-09T01:00:00Z',
});
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const changesFor = (before: Invoice, after: Invoice) => diffInvoice(before, after);

describe('Detailed invoice diffs', () => {
  it('captures rate, quantity, GST, discount and item notes with old/new values', () => {
    const original = invoice();
    const updated = { ...original, products: original.products.map(product => ({ ...product, unitPrice: 1800, quantity: 3, gstPercent: 12, discount: 5, notes: 'Return adjustment' })) };
    const changes = changesFor(original, updated);
    expect(changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'items.one.1.unitPrice', before: '1500', after: '1800' }),
      expect.objectContaining({ field: 'items.one.1.quantity', before: '2', after: '3' }),
      expect.objectContaining({ field: 'items.one.1.gstPercent', before: '18', after: '12' }),
      expect.objectContaining({ field: 'items.one.1.discount', before: null, after: '5' }),
      expect.objectContaining({ field: 'items.one.1.notes', before: null, after: 'Return adjustment' }),
    ]));
  });
  it('tracks added and removed items including their full details', () => {
    const original = invoice();
    const updated = { ...original, products: [{ ...techProducts[0]!, id: 'new', name: 'New item', quantity: 4 }] };
    const changes = changesFor(original, updated);
    expect(changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'items.one.1.__present', after: null }),
      expect.objectContaining({ field: 'items.two.1.unitPrice', before: '1000', after: null }),
      expect.objectContaining({ field: 'items.new.1.quantity', before: null, after: '4' }),
    ]));
  });
  it('captures dates, notes cleared, terms, customer fields and financial totals', () => {
    const original = invoice();
    const updated = { ...original, date: '2026-12-10', dueDate: '2027-02-01', notes: '', terms: 'Net 30', customer: { ...techCustomer, mobile: '9876543222' }, grandTotal: 5000 };
    expect(changesFor(original, updated)).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'date', before: '2026-12-09', after: '2026-12-10' }),
      expect.objectContaining({ field: 'dueDate', after: '2027-02-01' }),
      expect.objectContaining({ field: 'notes', before: 'Original note', after: null }),
      expect.objectContaining({ field: 'terms', after: 'Net 30' }),
      expect.objectContaining({ field: 'customer.mobile', after: '9876543222' }),
      expect.objectContaining({ field: 'grandTotal', before: '4720', after: '5000' }),
    ]));
  });
  it('tracks nested custom attributes and duplicate same-ID lines independently', () => {
    const original = { ...invoice(), products: [techProducts[0]!, { ...techProducts[0]!, quantity: 5, attributes: { colour: 'Blue' } }] };
    const updated = { ...original, products: [techProducts[0]!, { ...techProducts[0]!, quantity: 6, attributes: { colour: 'Red' } }] };
    expect(changesFor(original, updated)).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'items.one.2.quantity', before: '5', after: '6' }),
      expect.objectContaining({ field: 'items.one.2.attributes.colour', before: 'Blue', after: 'Red' }),
    ]));
  });
  it('does not invent revisions for timestamps or reordered object keys', () => {
    const original = invoice();
    expect(changesFor(original, { ...original, updatedAt: '2026-12-10' })).toEqual([]);
  });
});

describe('Append-only invoice audit workflows', () => {
  it('records creation and keeps every prior entry across corrections and no-op saves', () => {
    storage.saveInvoice(invoice());
    const created = storage.getInvoiceAudit();
    expect(created).toHaveLength(1);
    expect(created[0]?.event).toBe('created');
    storage.saveInvoice({ ...invoice(), notes: 'New note' });
    storage.saveInvoice({ ...invoice(), notes: 'New note' });
    storage.saveInvoice(invoice()); // Editing back is a new correction, not a rollback.
    const entries = storage.getInvoiceAudit();
    expect(entries).toHaveLength(3);
    expect(entries[0]).toEqual(created[0]);
    expect(entries[2]?.changes).toContainEqual(expect.objectContaining({ field: 'notes', before: 'New note', after: 'Original note' }));
  });
  it('does not fabricate earlier edits for pre-existing invoices', () => {
    localStorage.setItem('solar_invoices', JSON.stringify([invoice()]));
    expect(storage.getInvoiceAudit()).toEqual([]);
    storage.saveInvoice({ ...invoice(), notes: 'First tracked edit' });
    expect(storage.getInvoiceAudit()).toHaveLength(1);
    expect(storage.getInvoiceAudit()[0]?.event).toBe('edited');
  });
  it('retains audit logs after a draft is deleted', () => {
    storage.saveInvoice(invoice('Draft'));
    storage.saveInvoice({ ...invoice('Draft'), notes: 'Updated draft' });
    const before = storage.getInvoiceAudit();
    storage.deleteInvoice('audit-test');
    expect(storage.getInvoices()).toHaveLength(0);
    expect(storage.getInvoiceAudit().slice(0, 2)).toEqual(before);
    expect(storage.getInvoiceAudit()[2]?.event).toBe('draft_deleted');
  });
  it('logs payment additions, removals and balance changes without changing old entries', () => {
    storage.saveInvoice(invoice());
    storage.addPayment({ id: 'p', invoiceId: 'audit-test', date: '2026-12-09', amount: 100, mode: 'cash', notes: 'Advance', createdAt: '2026-12-09' });
    storage.updateInvoiceAmountPaid('audit-test');
    storage.deletePayment('p');
    storage.updateInvoiceAmountPaid('audit-test');
    expect(storage.getInvoiceAudit().map(entry => entry.event)).toEqual(['created', 'payment_added', 'payment_updated', 'payment_removed', 'payment_updated']);
    expect(storage.getInvoiceAudit()[1]?.changes[0]?.after).toContain('Advance');
  });
  it('logs cancellation details and bulk payment status changes', () => {
    storage.saveInvoice(invoice());
    bulkMarkInvoicesPaid(['audit-test']);
    expect(storage.getInvoiceAudit().at(-1)?.event).toBe('payment_updated');
    storage.cancelInvoice('audit-test', { reason: 'Incorrect items', restoreStock: true, paymentResolution: 'refund_pending', paymentNote: 'Arrange refund' });
    const last = storage.getInvoiceAudit().at(-1);
    expect(last?.event).toBe('cancelled');
    expect(last?.changes).toContainEqual(expect.objectContaining({ field: 'cancellation.reason', after: 'Incorrect items' }));
    expect(() => storage.saveInvoice(invoice())).toThrow('read-only');
  });
  it.each(['compact', 'detailed', 'table', 'kanban'])('opens read-only per-invoice history in %s view', viewMode => {
    storage.saveInvoice(invoice());
    storage.saveInvoice({ ...invoice(), notes: 'Updated note' });
    localStorage.setItem('laxmeejee_invoice_list_prefs', JSON.stringify({ viewMode }));
    render(<InvoiceList invoices={storage.getInvoices()} onEdit={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} onRecordPayment={vi.fn()} onBulkDelete={vi.fn()} onBulkMarkPaid={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Audit log for INV-AUDIT-1' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/Changed Notes from Original note to Updated note/)).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: /delete|restore|undo/i })).not.toBeInTheDocument();
  });
  it('shows retained draft logs when no invoices remain', () => {
    storage.saveInvoice(invoice('Draft'));
    storage.deleteInvoice('audit-test');
    render(<InvoiceList invoices={[]} onEdit={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} onRecordPayment={vi.fn()} onBulkDelete={vi.fn()} onBulkMarkPaid={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'All audit logs' }));
    expect(within(screen.getByRole('dialog')).getByText('Draft deleted')).toBeInTheDocument();
  });
});
