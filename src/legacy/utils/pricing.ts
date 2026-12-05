import type { ProductCatalogItem } from '../types';

/** Every Indian GST rate a product can carry (incl. special slabs for gems, gold, rough diamonds). */
export const GST_SLABS = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40] as const;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Rate-before-tax for a catalog item. Inclusive prices are stored with GST baked in. */
export function catalogBaseRate(item: Pick<ProductCatalogItem, 'sellingPrice' | 'gstPercent'> & { priceIncludesGst?: boolean }) {
  const price = Number(item.sellingPrice) || 0;
  const gst = Number(item.gstPercent) || 0;
  return item.priceIncludesGst && gst > 0 ? r2(price / (1 + gst / 100)) : r2(price);
}

export type PriceDirection = 'above' | 'below' | 'same';

/** Compare a billed per-unit rate (before tax) with the catalog rate. */
export function priceDeviation(catalogRate: number, billedRate: number) {
  const base = r2(Number(catalogRate) || 0);
  const billed = r2(Number(billedRate) || 0);
  const diff = r2(billed - base);
  const direction: PriceDirection = Math.abs(diff) < 0.01 ? 'same' : diff > 0 ? 'above' : 'below';
  const percent = base > 0 ? r2((diff / base) * 100) : 0;
  return { catalogRate: base, billedRate: billed, diff, percent, direction };
}

export function priceRemark(catalogRate: number, billedRate: number) {
  const d = priceDeviation(catalogRate, billedRate);
  if (d.direction === 'same') return '';
  const sign = d.diff > 0 ? '+' : '';
  return `Sold ${d.direction} catalog price: Rs. ${d.billedRate} vs Rs. ${d.catalogRate} (${sign}${d.percent}%)`;
}

/** Margin of a selling price over cost, both compared before tax. */
export function marginInfo(purchasePrice: number, sellingPrice: number, gstPercent: number, priceIncludesGst = false) {
  const cost = Number(purchasePrice) || 0;
  const sell = catalogBaseRate({ sellingPrice, gstPercent, priceIncludesGst });
  const profit = r2(sell - cost);
  return { profit, marginPercent: sell > 0 ? r2((profit / sell) * 100) : 0, markupPercent: cost > 0 ? r2((profit / cost) * 100) : 0 };
}
