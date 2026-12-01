import * as XLSX from 'xlsx';
import type { Invoice } from '@/legacy/types';
import { parseGstr2bWorkbook } from '@/legacy/utils/gstr2b';
import type { MerchantStoreContextValue } from '@/components/tenant/store-context';

export const gstin = '27AAAAA0000A1Z5';
export function walletWorkbook() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Goods and Services Tax - GSTR 2B'], ['Financial Year', '2026-27'], ['Tax Period', 'November'], ['GSTIN', gstin],
  ]), 'Read me');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['ITC Available'], ['Heading', 'GSTR-3B table', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess'],
    ['B2B - Invoices', '4(A)(5)', 180, 10, 10, 0], ['B2B - Credit notes', '4(A)(5)', 0, 9, 9, 0],
    ['Inward supplies liable for reverse charge', '4(A)(3)', 500, 0, 0, 0],
  ]), 'ITC Available');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['GSTIN of supplier', 'Invoice number', 'Invoice Date', 'Taxable Value', 'Integrated Tax', 'Central Tax', 'State/UT Tax', 'Cess', 'ITC Availability'],
    ['29BBBBB1111B1Z5', 'INV-1', '01/11/2026', 1000, 999, 0, 0, 0, 'Yes'],
  ]), 'B2B');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}
export const workbookResult = () => parseGstr2bWorkbook(walletWorkbook(), 'November-2B.xlsx');
export const invoice: Invoice = {
  id: 'invoice-1', invoiceNumber: 'INV-1', date: '2026-11-05', dueDate: '2026-11-20',
  customer: { name: 'Customer', billingAddress: '', mobile: '', district: '', village: '', gstNumber: '29BBBBB1111B1Z5' },
  products: [{ id: 'product-1', name: 'Goods', hsnSacCode: '8541', quantity: 1, unitPrice: 1000, gstPercent: 18 }],
  totalAmount: 1000, totalCgst: 0, totalSgst: 0, grandTotal: 1180, roundOff: 0, status: 'Unpaid',
  createdAt: '', updatedAt: '', gstMode: 'exclusive',
};
export const merchant: MerchantStoreContextValue = {
  business: { id: 'shop-1', slug: 'test-shop', public_name: 'Test shop', is_published: false, category: null, city: null, locality: null, address: null, phone: null, hours: null, tagline: null },
  newOrders: 0, activeOrders: 0, publishedProducts: 0, recentOrders: [], ordersVersion: 0, storeError: null, publishing: false,
  openOrders: () => {}, openShopSettings: () => {}, togglePublish: async () => {}, signOut: async () => {}, refreshStore: async () => {},
};
