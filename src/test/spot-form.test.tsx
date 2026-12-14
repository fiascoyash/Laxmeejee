import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SpotForm } from '@/legacy/components/club/SpotForm';

const blank = { id: 'x', name: '', kind: 'other' as const, ratePerHour: 0, minMinutes: 0, blockMinutes: 1, gstPercent: 0 };

describe('SpotForm', () => {
  it('starts the price empty so typing 15 saves 15, not 015 or 0', () => {
    const onSubmit = vi.fn();
    render(<SpotForm initial={blank} catalog={[]} busy={false} error="" onSubmit={onSubmit} />);
    const price = screen.getByLabelText('Price per hour (₹)') as HTMLInputElement;
    expect(price.value).toBe('');
    fireEvent.change(price, { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Spot name'), { target: { value: 'PC 1' } });
    fireEvent.change(screen.getByLabelText('Activities or services'), { target: { value: 'GTA VI' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Activities or services'), { target: { value: 'FIFA 24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save spot' }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ name: 'PC 1', activities: ['GTA VI', 'FIFA 24'], title: 'GTA VI · FIFA 24', ratePerHour: 15, minMinutes: 0 });
  });
  it('a new add-on is linked to the spot and handed over for the product catalogue', () => {
    const onSubmit = vi.fn();
    render(<SpotForm initial={{ ...blank, ratePerHour: 100 }} catalog={[]} busy={false} error="" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Spot name'), { target: { value: 'Table 1' } });
    fireEvent.change(screen.getByLabelText('New add-on name'), { target: { value: 'Red Bull' } });
    fireEvent.change(screen.getByLabelText('New add-on price'), { target: { value: '125' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add new add-on' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save spot' }));
    const [spot, products] = onSubmit.mock.calls[0]!;
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ name: 'Red Bull', sellingPrice: 125 });
    expect(spot.addonIds).toEqual([products[0].id]);
  });
});
