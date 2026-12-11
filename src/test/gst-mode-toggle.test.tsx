import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Root from '@/legacy/Root';
import { ProductTable } from '@/legacy/components/ProductTable';
import { recalcLine } from '@/legacy/utils/lineAmount';
import type { Invoice, Product } from '@/legacy/types';
import { techCompany, techCustomer, techProducts } from './fixtures/tech-document';

vi.mock('@tanstack/react-router', async orig => ({
  ...(await orig<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { children?: React.ReactNode; className?: string }) => <a href="/" className={className}>{children}</a>,
}));
vi.mock('@/components/tenant/AccountCard', () => ({ AccountCard: () => null }));

const invoice: Invoice = {
  id: 'gst-mode-test', invoiceNumber: 'GST-MODE-001', status: 'Unpaid', companyGstinAtIssue: '',
  customer: techCustomer, products: techProducts, date: '2026-12-08', dueDate: '2027-01-07',
  totalAmount: 4000, totalCgst: 360, totalSgst: 360, roundOff: 0, grandTotal: 4720,
  amountPaid: 0, createdAt: '2026-12-08', updatedAt: '2026-12-08',
};

const renderBilling = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Root />
  </QueryClientProvider>
);

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/billing#invoiceList');
  localStorage.setItem('solar_company_profile', JSON.stringify(techCompany));
  localStorage.setItem('solar_invoices', JSON.stringify([invoice]));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('GST mode switch removed from the bill forms', () => {
  it('opens the edit-invoice form without a GST Mode box', () => {
    renderBilling();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument();
    expect(screen.queryByText('GST Mode')).toBeNull();
    expect(document.querySelectorAll('input[name="gstMode"]')).toHaveLength(0);
    expect(screen.queryByText(/Inclusive GST/)).toBeNull();
    expect(screen.queryByText(/Exclusive GST/)).toBeNull();
  });
});

describe('Rate and Amount stay interchangeable', () => {
  const solarLine = () => recalcLine({
    id: 'p1', name: 'Solar Inverter 3kW', unitPrice: 12000, quantity: 1, gstPercent: 18, hsnSacCode: '8504',
  } as Product, 'inclusive');

  const renderTable = () => {
    const onChange = vi.fn();
    const utils = render(<ProductTable products={[solarLine()]} onChange={onChange} catalog={[]} />);
    return { ...utils, onChange };
  };

  const inputWithValue = (container: HTMLElement, value: string) =>
    Array.from(container.querySelectorAll<HTMLInputElement>('input[type="number"]')).find(i => i.value === value);

  it('back-calculates the rate when the merchant types the final amount', () => {
    const { container, onChange } = renderTable();
    const amount = inputWithValue(container, '14160');
    expect(amount).toBeDefined();
    fireEvent.change(amount!, { target: { value: '23600' } });
    const next = onChange.mock.calls.at(0)?.[0]?.[0];
    expect(next?.unitPrice).toBe(20000);
    expect(next?.manualAmount).toBe(23600);
  });

  it('updates the amount when the merchant types the rate', () => {
    const { container, onChange } = renderTable();
    const rate = inputWithValue(container, '12000');
    expect(rate).toBeDefined();
    fireEvent.change(rate!, { target: { value: '10000' } });
    const next = onChange.mock.calls.at(0)?.[0]?.[0];
    expect(next?.unitPrice).toBe(10000);
    expect(next?.manualAmount).toBe(11800);
  });
});
