import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Root from '@/legacy/Root';
import { storage } from '@/legacy/utils/storage';
import type { Invoice } from '@/legacy/types';
import { techCompany, techCustomer, techProducts } from './fixtures/tech-document';

vi.mock('@tanstack/react-router', async orig => ({
  ...(await orig<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { children?: React.ReactNode; className?: string }) => <a href="/" className={className}>{children}</a>,
}));
vi.mock('@/components/tenant/AccountCard', () => ({ AccountCard: () => null }));

const invoice = (status: Invoice['status'], id = 'test'): Invoice => ({
  id, invoiceNumber: `TEST-${id}`, status, companyGstinAtIssue: '',
  customer: techCustomer, products: techProducts, date: '2026-12-08', dueDate: '2027-01-07',
  totalAmount: 4000, totalCgst: 360, totalSgst: 360, roundOff: 0, grandTotal: 4720,
  amountPaid: status === 'Paid' ? 4720 : 0, createdAt: '2026-12-08', updatedAt: '2026-12-08',
});
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/billing#invoiceList');
  localStorage.setItem('solar_company_profile', JSON.stringify(techCompany));
  vi.spyOn(window, 'confirm').mockImplementation(() => { throw new Error('Native confirmation must not be used'); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const seed = (invoices: Invoice[]) => localStorage.setItem('solar_invoices', JSON.stringify(invoices));
const renderBilling = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Root />
  </QueryClientProvider>
);

describe('Invoice deletion safeguards', () => {
  it.each(['Paid', 'Partial Payment', 'Unpaid'] as const)('storage rejects deleting %s with blank GST snapshot', status => {
    seed([invoice(status)]);
    expect(() => storage.deleteInvoice('test')).toThrow('must be cancelled');
    expect(storage.getInvoices()).toHaveLength(1);
  });
  it('opens cancellation for a paid invoice and preserves its payment history', () => {
    seed([invoice('Paid')]);
    const payment = { id: 'p', invoiceId: 'test', amount: 4720, mode: 'cash', date: '2026-12-08', createdAt: '2026-12-08' };
    localStorage.setItem('laxmeejee_invoice_payments', JSON.stringify([payment]));
    renderBilling();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Invoice' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Already received: ₹4,720');
    expect(screen.getByRole('button', { name: 'Confirm cancellation' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Cancellation reason (required)'), { target: { value: 'Wrong bill' } });
    fireEvent.click(screen.getByLabelText('Restore stock to inventory'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm cancellation' }));
    expect(storage.getInvoiceById('test')?.status).toBe('Cancelled');
    expect(storage.getInvoiceById('test')?.cancellation?.receivedAmount).toBe(4720);
    expect(storage.getPayments()).toEqual([payment]);
  });
  it('requires on-screen confirmation before deleting a draft', () => {
    seed([invoice('Draft')]);
    renderBilling();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(storage.getInvoices()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Keep drafts' }));
    expect(storage.getInvoices()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    expect(storage.getInvoices()).toHaveLength(0);
    expect(window.confirm).not.toHaveBeenCalled();
  });
  it('rechecks a draft that became issued while confirmation was open', () => {
    seed([invoice('Draft')]);
    renderBilling();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    seed([invoice('Unpaid')]);
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Only existing drafts can be deleted');
    expect(storage.getInvoiceById('test')?.status).toBe('Unpaid');
  });
});