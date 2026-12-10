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

const invoice = (status: Invoice['status'], id = 'save-test'): Invoice => ({
  id, invoiceNumber: `SAVE-${id}`, status, companyGstinAtIssue: '',
  customer: techCustomer, products: techProducts, date: '2026-12-08', dueDate: '2027-01-07',
  totalAmount: 4000, totalCgst: 360, totalSgst: 360, roundOff: 0, grandTotal: 4720,
  amountPaid: 0, createdAt: '2026-12-08', updatedAt: '2026-12-08',
});

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/billing#invoiceList');
  localStorage.setItem('solar_company_profile', JSON.stringify(techCompany));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

// Real saves take a few milliseconds, so the stamp written just before the
// write and the stamp generated inside it land in different milliseconds.
// Advancing the clock per clock read reproduces that without waiting on it.
const advanceClockPerDateRead = () => {
  const RealDate = Date;
  let clock = RealDate.now();
  class FakeDate extends RealDate {
    constructor(...args: any[]) {
      if (args.length) super(...(args as [any]));
      else { clock += 5; super(clock); }
    }
  }
  vi.stubGlobal('Date', FakeDate);
};

const seed = (invoices: Invoice[]) => localStorage.setItem('solar_invoices', JSON.stringify(invoices));
const renderBilling = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Root />
  </QueryClientProvider>
);

describe('Saving an edited invoice', () => {
  it('keeps the updatedAt stamp the caller passed so the write can be verified', () => {
    seed([invoice('Unpaid')]);
    const updated: Invoice = { ...invoice('Unpaid'), updatedAt: '2026-12-10T04:00:00.000Z', notes: 'Deliver before 5 PM' };
    storage.saveInvoice(updated);
    expect(storage.getInvoiceById('save-test')?.updatedAt).toBe('2026-12-10T04:00:00.000Z');
    expect(storage.getInvoiceById('save-test')?.notes).toBe('Deliver before 5 PM');
  });

  it('stamps a new updatedAt when the caller does not provide one', () => {
    seed([invoice('Unpaid')]);
    const updated = { ...invoice('Unpaid'), notes: 'No stamp supplied' } as Invoice;
    delete (updated as Partial<Invoice>).updatedAt;
    storage.saveInvoice(updated);
    expect(storage.getInvoiceById('save-test')?.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('confirms the save instead of showing a red error when changes are saved', async () => {
    seed([invoice('Unpaid')]);
    advanceClockPerDateRead();
    renderBilling();
    const editButton = screen.getAllByRole('button', { name: 'Edit' })[0];
    if (!editButton) throw new Error('Edit action is missing from the invoice list');
    fireEvent.click(editButton);
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await screen.findByText('Changes Saved Successfully!');
    expect(screen.queryByText(/Could not save changes/)).toBeNull();
    expect(storage.getInvoiceById('save-test')?.status).toBe('Unpaid');
  });
});
