import type { ProductCatalogItem } from '../types';
import { getExpiryStatus, isLowStock } from './storage';

export type CatalogChip = 'all' | 'out_of_stock' | 'low_stock' | 'expiring_soon' | 'expired';
export type CatalogSortKey = 'name' | 'category' | 'stock' | 'price' | 'value' | 'expiry';
export type SortDir = 'asc' | 'desc';

export function matchesChip(p: ProductCatalogItem, chip: CatalogChip): boolean {
  switch (chip) {
    case 'out_of_stock': return (p.stockQuantity || 0) <= 0;
    case 'low_stock': return (p.stockQuantity || 0) > 0 && isLowStock(p);
    case 'expiring_soon': return getExpiryStatus(p.expiryDate) === 'expiring_soon';
    case 'expired': return getExpiryStatus(p.expiryDate) === 'expired';
    default: return true;
  }
}

export function chipCounts(catalog: ProductCatalogItem[]): Record<CatalogChip, number> {
  const chips: CatalogChip[] = ['all', 'out_of_stock', 'low_stock', 'expiring_soon', 'expired'];
  return Object.fromEntries(chips.map(c => [c, catalog.filter(p => matchesChip(p, c)).length])) as Record<CatalogChip, number>;
}

const sortValue = (p: ProductCatalogItem, key: CatalogSortKey): string | number | null => {
  switch (key) {
    case 'name': return (p.name || '').toLowerCase();
    case 'category': return (p.category || '').toLowerCase();
    case 'stock': return p.stockQuantity || 0;
    case 'price': return p.sellingPrice || 0;
    case 'value': return (p.purchasePrice || 0) * (p.stockQuantity || 0);
    case 'expiry': return p.expiryDate || null;
  }
};

/** Stable sort; products without an expiry date always go last. */
export function sortProducts(list: ProductCatalogItem[], key: CatalogSortKey | null, dir: SortDir): ProductCatalogItem[] {
  if (!key) return list;
  const mul = dir === 'asc' ? 1 : -1;
  return list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      const va = sortValue(a.p, key), vb = sortValue(b.p, key);
      if (va === null && vb === null) return a.i - b.i;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (va < vb) return -1 * mul;
      if (va > vb) return 1 * mul;
      return a.i - b.i;
    })
    .map(x => x.p);
}

export interface PriceAdjustment {
  field: 'sellingPrice' | 'purchasePrice';
  mode: 'percent' | 'fixed';
  /** Positive raises, negative lowers. */
  amount: number;
}

/** Applies a price change, rounded to paise and never below zero. */
export function adjustPrice(price: number, adj: PriceAdjustment): number {
  const base = price || 0;
  const next = adj.mode === 'percent' ? base * (1 + adj.amount / 100) : base + adj.amount;
  return Math.max(0, Math.round(next * 100) / 100);
}

export function applyToSelected(
  catalog: ProductCatalogItem[],
  ids: Set<string>,
  change: (p: ProductCatalogItem) => Partial<ProductCatalogItem>,
  now = new Date().toISOString(),
): ProductCatalogItem[] {
  return catalog.map(p => (ids.has(p.id) ? { ...p, ...change(p), updatedAt: now } : p));
}

const CSV_COLUMNS: [string, (p: ProductCatalogItem) => unknown][] = [
  ['Name', p => p.name], ['SKU', p => p.sku], ['Category', p => p.category], ['Brand', p => p.brand],
  ['HSN/SAC', p => p.hsnSacCode], ['Unit', p => p.unit], ['GST %', p => p.gstPercent],
  ['Purchase Price', p => p.purchasePrice], ['Selling Price', p => p.sellingPrice],
  ['Stock', p => p.stockQuantity], ['Min Stock Alert', p => p.minStockAlert],
  ['Batch', p => p.batchNumber], ['Expiry', p => p.expiryDate],
  ['Value On Hand', p => (p.purchasePrice || 0) * (p.stockQuantity || 0)],
];

function csvCell(v: unknown): string {
  if (v === undefined || v === null) return '';
  let s = String(v);
  // Block spreadsheet formula injection.
  if (/^[=+\-@]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function catalogToCsv(list: ProductCatalogItem[]): string {
  const rows = [CSV_COLUMNS.map(c => c[0]), ...list.map(p => CSV_COLUMNS.map(c => c[1](p)))];
  return rows.map(r => r.map(csvCell).join(',')).join('\r\n');
}

export function downloadCatalogCsv(list: ProductCatalogItem[], filename: string) {
  const blob = new Blob(['\ufeff' + catalogToCsv(list)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
