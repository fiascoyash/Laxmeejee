import type { CompanyProfile, Customer, Product, Quotation } from '../../legacy/types';

export const techCompany: CompanyProfile = {
  companyName: 'Aarav Business Solutions', logo: '', gstNumber: '07AABCA1234A1Z5',
  address: '42 Market Road, New Delhi 110001', email: 'billing@example.com', phone: '9876543210',
  bankName: 'Business Bank', bankAccount: '1234567890', bankIfsc: 'TEST0001234', bankBranch: 'New Delhi', signature: '',
};
export const techCustomer: Customer = { name: 'Mehta Trading Company', billingAddress: '18 Station Road, New Delhi', mobile: '9876543211', district: 'Delhi', village: '' };
export const techProducts: Product[] = [
  { id: 'one', name: 'Premium business consultation and installation', hsnSacCode: '9983', gstPercent: 18, quantity: 2, unitPrice: 1500 },
  { id: 'two', name: 'Annual maintenance service', hsnSacCode: '9987', gstPercent: 18, quantity: 1, unitPrice: 1000 },
];
export const techQuotation: Quotation = {
  id: 'sample', quotationNumber: 'QT-2026-0042', date: '2026-12-03', customer: techCustomer, products: techProducts,
  totalAmount: 4000, totalCgst: 360, totalSgst: 360, roundOff: 0, grandTotal: 4720,
  createdAt: '2026-12-03T04:00:00Z', gstMode: 'exclusive',
};