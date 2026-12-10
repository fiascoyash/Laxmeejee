// @ts-nocheck -- original Hisaaboo code, type-checked loosely
import { billingStorage } from '@/lib/billing-cache';
import { addTechTemplates } from './techTemplates';
import { canDeleteInvoice, isActiveInvoice, prepareCancellation } from './invoiceLifecycle';
import { makeInvoiceAudit, type InvoiceAuditEntry, type InvoiceAuditEvent, type InvoiceAuditChange } from './invoiceAudit';
import { loadNotes } from './creditDebitNotes';
import {
  CompanyProfile, Product, ProductCatalogItem, Quotation, QuotationTemplate, TableColumn,
  Invoice, InvoiceStatus, NumberingSettings, GstMode, CustomerData,
  DEFAULT_TEMPLATE_SETTINGS, TemplateSchema, UnitType, IndustryType, ExpiryStatus, UNIT_OPTIONS,
  SupplierData, SupplierTransaction, ProductPurchase, ProductStockMovement, StockMovementType,
  InvoicePayment,
  DocumentLabelsNotesSettings, DEFAULT_DOCUMENT_LABELS_NOTES, DocumentNoteConfig, COMMON_NOTE_DEFINITIONS,
} from '../types';

const STORAGE_KEYS = {
  COMPANY_PROFILE: 'solar_company_profile',
  QUOTATIONS: 'solar_quotations',
  PRODUCT_CATALOG: 'solar_product_catalog',
  TEMPLATES: 'solar_quotation_templates',
  INVOICES: 'solar_invoices',
  INVOICE_AUDIT: 'hisaaboo_invoice_audit',
  NUMBERING: 'solar_numbering_settings',
  CUSTOMERS: 'solar_customers',
  SUPPLIERS: 'laxmeejee_suppliers',
  SUPPLIER_TRANSACTIONS: 'laxmeejee_supplier_transactions',
  LAST_USED_QUOTATION_COLUMNS: 'laxmeejee_last_used_quotation_columns',
  LAST_USED_INVOICE_COLUMNS: 'laxmeejee_last_used_invoice_columns',
  PRODUCT_PURCHASES: 'laxmeejee_product_purchases',
  PRODUCT_STOCK_MOVEMENTS: 'laxmeejee_product_stock_movements',
  INVOICE_PAYMENTS: 'laxmeejee_invoice_payments',
  PRODUCT_USAGE: 'laxmeejee_product_usage',
  DOCUMENT_LABELS_NOTES: 'laxmeejee_document_labels_notes',
};

const getDefaultNumberingSettings = (): NumberingSettings => ({
  quotationPrefix: 'QT',
  quotationIncludeYear: true,
  quotationStartNumber: 1,
  quotationAutoIncrement: true,
  quotationNextNumber: 1,
  invoicePrefix: 'INV',
  invoiceIncludeYear: true,
  invoiceStartNumber: 1,
  invoiceAutoIncrement: true,
  invoiceNextNumber: 1,
});

export const storage = {
  // Company Profile
  getCompanyProfile: (): CompanyProfile => {
    const data = billingStorage.getItem(STORAGE_KEYS.COMPANY_PROFILE);
    return data ? JSON.parse(data) : {
      companyName: 'Solar Energy Solutions Pvt Ltd',
      logo: '',
      gstNumber: '',
      address: '',
      email: '',
      phone: '',
      bankName: '',
      bankAccount: '',
      bankIfsc: '',
      bankBranch: '',
      signature: '',
      businessType: 'general',
      compliance: {},
    };
  },

  saveCompanyProfile: (profile: CompanyProfile): void => {
    billingStorage.setItem(STORAGE_KEYS.COMPANY_PROFILE, JSON.stringify(profile));
  },

  // Quotations
  getQuotations: (): Quotation[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.QUOTATIONS);
    return data ? JSON.parse(data) : [];
  },

  saveQuotation: (quotation: Quotation): void => {
    const quotations = storage.getQuotations();
    const existingIndex = quotations.findIndex(q => q.id === quotation.id);
    if (existingIndex >= 0) {
      quotations[existingIndex] = quotation;
    } else {
      quotations.unshift(quotation);
    }
    billingStorage.setItem(STORAGE_KEYS.QUOTATIONS, JSON.stringify(quotations));
  },

  deleteQuotation: (id: string): void => {
    const quotations = storage.getQuotations().filter(q => q.id !== id);
    billingStorage.setItem(STORAGE_KEYS.QUOTATIONS, JSON.stringify(quotations));
  },

  duplicateQuotation: (id: string): Quotation | null => {
    const quotations = storage.getQuotations();
    const original = quotations.find(q => q.id === id);
    if (!original) return null;

    const newQuotation: Quotation = {
      ...original,
      id: generateId(),
      quotationNumber: generateQuotationNumber(),
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
    };

    storage.saveQuotation(newQuotation);
    incrementQuotationNumber();
    return newQuotation;
  },

  // Product Catalog
  getProductCatalog: (): ProductCatalogItem[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.PRODUCT_CATALOG);
    return data ? JSON.parse(data) : getDefaultProducts();
  },

  saveProductCatalog: (products: ProductCatalogItem[]): void => {
    billingStorage.setItem(STORAGE_KEYS.PRODUCT_CATALOG, JSON.stringify(products));
  },

  addCatalogProduct: (product: ProductCatalogItem): void => {
    const catalog = storage.getProductCatalog();
    catalog.push(product);
    storage.saveProductCatalog(catalog);
  },

  updateCatalogProduct: (product: ProductCatalogItem): void => {
    const catalog = storage.getProductCatalog();
    const index = catalog.findIndex(p => p.id === product.id);
    if (index >= 0) {
      catalog[index] = product;
      storage.saveProductCatalog(catalog);
    }
  },

  deleteCatalogProduct: (id: string): void => {
    const catalog = storage.getProductCatalog().filter(p => p.id !== id);
    storage.saveProductCatalog(catalog);
  },

  // Templates - Loads saved templates from localStorage, or initializes defaults
  getTemplates: (): QuotationTemplate[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.TEMPLATES);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (!parsed.some(t => t.libraryVersion === 1)) {
            const upgraded = addTechTemplates(parsed);
            billingStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(upgraded));
            return upgraded;
          }
          return parsed;
        }
      } catch {
        // Fall through to defaults if parsing fails
      }
    }
    // Only initialize defaults if localStorage is empty
    const defaults = addTechTemplates(getDefaultTemplates());
    billingStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(defaults));
    return defaults;
  },

  saveTemplates: (templates: QuotationTemplate[]): void => {
    billingStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  },

  saveTemplate: (template: QuotationTemplate): void => {
    const templates = storage.getTemplates();
    const existingIndex = templates.findIndex(t => t.id === template.id);
    if (existingIndex >= 0) {
      templates[existingIndex] = { ...template, updatedAt: new Date().toISOString() };
    } else {
      templates.push(template);
    }
    storage.saveTemplates(templates);
  },

  deleteTemplate: (id: string): void => {
    const templates = storage.getTemplates().filter(t => t.id !== id);
    storage.saveTemplates(templates);
  },

  duplicateTemplate: (id: string): QuotationTemplate | null => {
    const templates = storage.getTemplates();
    const original = templates.find(t => t.id === id);
    if (!original) return null;

    const newTemplate: QuotationTemplate = {
      ...original,
      id: generateId(),
      name: `${original.name} (Copy)`,
      category: original.category || 'professional',
      themeId: (original as any).themeId || 'professional_corporate',
      settings: original.settings ? { ...original.settings } : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDefault: false,
      isPremium: false,
    };

    storage.saveTemplate(newTemplate);
    return newTemplate;
  },

  getDefaultTemplate: (): QuotationTemplate | undefined => {
    const templates = storage.getTemplates();
    return templates.find(t => t.isDefault) || templates[0];
  },

  getTemplateById: (id: string): QuotationTemplate | undefined => {
    const templates = storage.getTemplates();
    return templates.find(t => t.id === id);
  },

  // Numbering Settings
  getNumberingSettings: (): NumberingSettings => {
    const data = billingStorage.getItem(STORAGE_KEYS.NUMBERING);
    return data ? { ...getDefaultNumberingSettings(), ...JSON.parse(data) } : getDefaultNumberingSettings();
  },

  saveNumberingSettings: (settings: NumberingSettings): void => {
    billingStorage.setItem(STORAGE_KEYS.NUMBERING, JSON.stringify(settings));
  },

  // Document Labels & Notes
  getDocumentLabelsNotes: (): DocumentLabelsNotesSettings => {
    const data = billingStorage.getItem(STORAGE_KEYS.DOCUMENT_LABELS_NOTES);
    if (!data) return JSON.parse(JSON.stringify(DEFAULT_DOCUMENT_LABELS_NOTES));
    try {
      const parsed = JSON.parse(data) as DocumentLabelsNotesSettings;
      return migrateDocumentLabelsNotes(parsed);
    } catch {
      return JSON.parse(JSON.stringify(DEFAULT_DOCUMENT_LABELS_NOTES));
    }
  },

  saveDocumentLabelsNotes: (settings: DocumentLabelsNotesSettings): void => {
    billingStorage.setItem(STORAGE_KEYS.DOCUMENT_LABELS_NOTES, JSON.stringify(settings));
  },

  // Invoices
  getInvoices: (): Invoice[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.INVOICES);
    return data ? JSON.parse(data) : [];
  },

  getInvoiceAudit: (invoiceId?: string): InvoiceAuditEntry[] => {
    const raw = billingStorage.getItem(STORAGE_KEYS.INVOICE_AUDIT);
    const entries: InvoiceAuditEntry[] = raw ? JSON.parse(raw) : [];
    return invoiceId ? entries.filter(entry => entry.invoiceId === invoiceId) : entries;
  },

  recordInvoiceAudit: (before: Invoice | undefined, after: Invoice | undefined, event: InvoiceAuditEvent, extra: InvoiceAuditChange[] = []): void => {
    const entry = makeInvoiceAudit(before, after, event, extra);
    if (entry) billingStorage.setItem(STORAGE_KEYS.INVOICE_AUDIT, JSON.stringify([...storage.getInvoiceAudit(), entry]));
  },

  saveInvoice: (invoice: Invoice): void => {
    const invoices = storage.getInvoices();
    const existingIndex = invoices.findIndex(i => i.id === invoice.id);
    const existing = invoices[existingIndex];
    if (existing?.status === 'Cancelled') throw new Error('Cancelled invoices are read-only.');
    if (invoice.status === 'Cancelled') throw new Error('Use the cancellation workflow.');
    if (invoices.some(i => i.id !== invoice.id && i.invoiceNumber.trim().toUpperCase() === invoice.invoiceNumber.trim().toUpperCase()))
      throw new Error('Invoice number already exists.');
    if (existing && isActiveInvoice(existing) && !canDeleteInvoice(existing, storage.getCompanyProfile().gstNumber || '') &&
        (invoice.status === 'Draft' || invoice.invoiceNumber !== existing.invoiceNumber))
      throw new Error('Issued invoice numbers and issuance cannot be changed.');
    if (isActiveInvoice(invoice)) invoice = { ...invoice,
      companyGstinAtIssue: existing?.companyGstinAtIssue ?? invoice.companyGstinAtIssue ?? storage.getCompanyProfile().gstNumber ?? '' };
    storage.recordInvoiceAudit(existing, invoice, existing ? 'edited' : 'created');
    if (existingIndex >= 0) {
      // Keep the stamp the caller wrote: App.tsx verifies the save by re-reading
      // this invoice and comparing updatedAt, so regenerating it here makes every
      // edit of an existing invoice report "Could not save changes".
      invoices[existingIndex] = { ...invoice, updatedAt: invoice.updatedAt || new Date().toISOString() };
    } else {
      invoices.unshift(invoice);
    }
    billingStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    // Lets the shop layer mark a linked pickup order as collected once it is billed.
    if (invoice.sourcePickupOrderId && isActiveInvoice(invoice)) {
      try { window.dispatchEvent(new CustomEvent('hisaaboo:invoice-saved', { detail: { orderId: invoice.sourcePickupOrderId, invoiceNumber: invoice.invoiceNumber } })); } catch { /* ignore */ }
    }
  },

  deleteInvoice: (id: string): void => {
    const invoice = storage.getInvoiceById(id);
    if (invoice && !canDeleteInvoice(invoice, storage.getCompanyProfile().gstNumber || ''))
      throw new Error('Issued invoices must be cancelled, not deleted.');
    if (invoice) storage.recordInvoiceAudit(invoice, undefined, 'draft_deleted');
    const invoices = storage.getInvoices().filter(i => i.id !== id);
    billingStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    // Also remove all payment records for this invoice
    const payments = storage.getPayments().filter(p => p.invoiceId !== id);
    billingStorage.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, JSON.stringify(payments));
  },

  cancelInvoice: (id: string, input: Pick<NonNullable<Invoice['cancellation']>, 'reason' | 'restoreStock' | 'paymentResolution' | 'paymentNote'>): Invoice => {
    const invoices = storage.getInvoices();
    const index = invoices.findIndex(i => i.id === id);
    if (index < 0) throw new Error('Invoice no longer exists.');
    if (loadNotes().some(n => n.originalInvoiceId === id))
      throw new Error('This invoice already has credit/debit notes. Use its existing adjustment workflow instead of cancelling it to avoid counting adjustments twice.');
    const invoice = invoices[index];
    const received = Math.max(invoice.amountPaid || 0, storage.getInvoiceAmountPaid(id));
    const cancelled = prepareCancellation(invoice, input, received);
    storage.recordInvoiceAudit(invoice, cancelled, 'cancelled');
    invoices[index] = { ...cancelled, companyGstinAtIssue: invoice.companyGstinAtIssue ?? storage.getCompanyProfile().gstNumber ?? '', updatedAt: new Date().toISOString() };
    billingStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    return invoices[index];
  },

  duplicateInvoice: (id: string): Invoice | null => {
    const invoices = storage.getInvoices();
    const original = invoices.find(i => i.id === id);
    if (!original) return null;

    const newInvoice: Invoice = {
      ...original,
      id: generateId(),
      invoiceNumber: (() => { const n = generateInvoiceNumber(); incrementInvoiceNumber(); return n; })(),
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Draft',
      amountPaid: 0,
      cancellation: undefined,
      companyGstinAtIssue: undefined,
      sourcePickupOrderId: undefined,
      sourceQuotationId: undefined,
      sourceQuotationNumber: undefined,
    };

    storage.saveInvoice(newInvoice);
    return newInvoice;
  },

  getInvoiceById: (id: string): Invoice | undefined => {
    return storage.getInvoices().find(i => i.id === id);
  },

  // Customers (Party Management)
  getCustomers: (): CustomerData[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.CUSTOMERS);
    return data ? JSON.parse(data) : [];
  },

  saveCustomer: (customer: CustomerData): void => {
    const customers = storage.getCustomers();
    const existingIndex = customers.findIndex(c => c.id === customer.id);
    if (existingIndex >= 0) {
      customers[existingIndex] = { ...customer, updatedAt: new Date().toISOString() };
    } else {
      customers.unshift(customer);
    }
    billingStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(customers));
  },

  deleteCustomer: (id: string): void => {
    const customers = storage.getCustomers().filter(c => c.id !== id);
    billingStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(customers));
  },

  getCustomerById: (id: string): CustomerData | undefined => {
    return storage.getCustomers().find(c => c.id === id);
  },

  getCustomerByMobile: (mobile: string): CustomerData | undefined => {
    return storage.getCustomers().find(c => c.mobile === mobile);
  },

  searchCustomers: (query: string): CustomerData[] => {
    const customers = storage.getCustomers();
    const lowerQuery = query.toLowerCase();
    return customers.filter(c =>
      c.name.toLowerCase().includes(lowerQuery) ||
      c.mobile.includes(query) ||
      (c.gstNumber && c.gstNumber.toLowerCase().includes(lowerQuery))
    );
  },

  getRecentCustomers: (limit: number = 5): CustomerData[] => {
    const customers = storage.getCustomers();
    return customers.slice(0, limit);
  },

  isCustomerExists: (mobile: string): boolean => {
    return storage.getCustomers().some(c => c.mobile === mobile);
  },

  // ─── Suppliers / Vendors ──────────────────────────────────────────────────

  getSuppliers: (): SupplierData[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.SUPPLIERS);
    return data ? JSON.parse(data) : [];
  },

  saveSupplier: (supplier: SupplierData): void => {
    const suppliers = storage.getSuppliers();
    const existingIndex = suppliers.findIndex(s => s.id === supplier.id);
    if (existingIndex >= 0) {
      suppliers[existingIndex] = { ...supplier, updatedAt: new Date().toISOString() };
    } else {
      suppliers.unshift(supplier);
    }
    billingStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
  },

  deleteSupplier: (id: string): void => {
    const suppliers = storage.getSuppliers().filter(s => s.id !== id);
    billingStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
    // Also delete all transactions for this supplier
    const txns = storage.getSupplierTransactions().filter(t => t.supplierId !== id);
    billingStorage.setItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, JSON.stringify(txns));
  },

  getSupplierById: (id: string): SupplierData | undefined => {
    return storage.getSuppliers().find(s => s.id === id);
  },

  // Supplier Transactions
  getSupplierTransactions: (): SupplierTransaction[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS);
    return data ? JSON.parse(data) : [];
  },

  getSupplierTransactionsBySupplierId: (supplierId: string): SupplierTransaction[] => {
    return storage.getSupplierTransactions()
      .filter(t => t.supplierId === supplierId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  },

  saveSupplierTransaction: (transaction: SupplierTransaction): void => {
    const txns = storage.getSupplierTransactions();
    const existingIndex = txns.findIndex(t => t.id === transaction.id);
    if (existingIndex >= 0) {
      txns[existingIndex] = transaction;
    } else {
      txns.push(transaction);
    }
    billingStorage.setItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, JSON.stringify(txns));
  },

  deleteSupplierTransaction: (id: string): void => {
    const txns = storage.getSupplierTransactions().filter(t => t.id !== id);
    billingStorage.setItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, JSON.stringify(txns));
  },

  // Recalculate running balance for a supplier's transactions (call after any change)
  recalculateSupplierBalance: (supplierId: string): void => {
    const supplier = storage.getSupplierById(supplierId);
    if (!supplier) return;

    const txns = storage.getSupplierTransactions()
      .filter(t => t.supplierId === supplierId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    // Opening balance: positive = we owe supplier (to_pay), negative = advance
    let runningBalance = supplier.openingBalanceType === 'to_pay'
      ? supplier.openingBalance
      : -supplier.openingBalance;

    const updatedTxns = txns.map(t => {
      runningBalance += t.purchaseAmount - t.paymentMade;
      return { ...t, runningBalance };
    });

    const allTxns = storage.getSupplierTransactions().filter(t => t.supplierId !== supplierId);
    billingStorage.setItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, JSON.stringify([...allTxns, ...updatedTxns]));
  },

  // Last Used Column Configuration - persisted separately for quotations and invoices
  getLastUsedQuotationColumns: (): TableColumn[] | null => {
    const data = billingStorage.getItem(STORAGE_KEYS.LAST_USED_QUOTATION_COLUMNS);
    return data ? JSON.parse(data) : null;
  },

  saveLastUsedQuotationColumns: (columns: TableColumn[]): void => {
    billingStorage.setItem(STORAGE_KEYS.LAST_USED_QUOTATION_COLUMNS, JSON.stringify(columns));
  },

  getLastUsedInvoiceColumns: (): TableColumn[] | null => {
    const data = billingStorage.getItem(STORAGE_KEYS.LAST_USED_INVOICE_COLUMNS);
    return data ? JSON.parse(data) : null;
  },

  saveLastUsedInvoiceColumns: (columns: TableColumn[]): void => {
    billingStorage.setItem(STORAGE_KEYS.LAST_USED_INVOICE_COLUMNS, JSON.stringify(columns));
  },

  // ─── Product Purchases (Stock History) ─────────────────────────────────────

  getProductPurchases: (): ProductPurchase[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.PRODUCT_PURCHASES);
    return data ? JSON.parse(data) : [];
  },

  saveProductPurchase: (purchase: ProductPurchase): void => {
    const purchases = storage.getProductPurchases();
    const existingIndex = purchases.findIndex(p => p.id === purchase.id);
    if (existingIndex >= 0) {
      purchases[existingIndex] = purchase;
    } else {
      purchases.unshift(purchase);
    }
    billingStorage.setItem(STORAGE_KEYS.PRODUCT_PURCHASES, JSON.stringify(purchases));
  },

  getProductPurchasesByProductId: (productId: string): ProductPurchase[] => {
    return storage.getProductPurchases()
      .filter(p => p.productId === productId)
      .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime());
  },

  // ─── Product Stock Movements ───────────────────────────────────────────────

  getProductStockMovements: (): ProductStockMovement[] => {
    const data = billingStorage.getItem(STORAGE_KEYS.PRODUCT_STOCK_MOVEMENTS);
    return data ? JSON.parse(data) : [];
  },

  saveProductStockMovement: (movement: ProductStockMovement): void => {
    const movements = storage.getProductStockMovements();
    const existingIndex = movements.findIndex(m => m.id === movement.id);
    if (existingIndex >= 0) {
      movements[existingIndex] = movement;
    } else {
      movements.unshift(movement);
    }
    billingStorage.setItem(STORAGE_KEYS.PRODUCT_STOCK_MOVEMENTS, JSON.stringify(movements));
  },

  getProductStockMovementsByProductId: (productId: string): ProductStockMovement[] => {
    return storage.getProductStockMovements()
      .filter(m => m.productId === productId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  // --- Invoice Payments ---

  getPayments: (): InvoicePayment[] => {
    try {
      const data = billingStorage.getItem(STORAGE_KEYS.INVOICE_PAYMENTS);
      return data ? JSON.parse(data) : [];
    } catch { return []; }
  },

  addPayment: (payment: InvoicePayment): void => {
    if (storage.getInvoiceById(payment.invoiceId)?.status === 'Cancelled') throw new Error('Cancelled invoices cannot receive payments.');
    const payments = storage.getPayments();
    const invoice = storage.getInvoiceById(payment.invoiceId);
    if (invoice) storage.recordInvoiceAudit(invoice, invoice, 'payment_added', [{ field: 'payment', label: 'Recorded payment', before: null, after: JSON.stringify(payment, null, 2) }]);
    payments.unshift(payment);
    billingStorage.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, JSON.stringify(payments));
  },

  deletePayment: (id: string): void => {
    const payment = storage.getPayments().find(p => p.id === id);
    if (payment && storage.getInvoiceById(payment.invoiceId)?.status === 'Cancelled') throw new Error('Cancelled invoice payment history is read-only.');
    const invoice = payment && storage.getInvoiceById(payment.invoiceId);
    if (invoice && payment) storage.recordInvoiceAudit(invoice, invoice, 'payment_removed', [{ field: 'payment', label: 'Removed payment', before: JSON.stringify(payment, null, 2), after: null }]);
    const payments = storage.getPayments().filter(p => p.id !== id);
    billingStorage.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, JSON.stringify(payments));
  },

  getPaymentsByInvoice: (invoiceId: string): InvoicePayment[] => {
    return storage.getPayments()
      .filter(p => p.invoiceId === invoiceId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  },

  getInvoiceAmountPaid: (invoiceId: string): number => {
    return storage.getPaymentsByInvoice(invoiceId)
      .reduce((sum, p) => sum + p.amount, 0);
  },

  computeInvoiceStatus: (amountPaid: number, grandTotal: number, isDraft: boolean): InvoiceStatus => {
    if (isDraft) return 'Draft';
    if (amountPaid <= 0) return 'Unpaid';
    if (amountPaid >= grandTotal) return 'Paid';
    return 'Partial Payment';
  },

  updateInvoiceAmountPaid: (invoiceId: string): void => {
    const invoices = storage.getInvoices();
    const idx = invoices.findIndex(i => i.id === invoiceId);
    if (idx === -1) return;
    const inv = invoices[idx];
    if (inv.status === 'Cancelled') return;
    const amountPaid = storage.getInvoiceAmountPaid(invoiceId);
    const status = storage.computeInvoiceStatus(amountPaid, inv.grandTotal, inv.status === 'Draft');
    storage.recordInvoiceAudit(inv, { ...inv, amountPaid, status }, 'payment_updated');
    invoices[idx] = { ...inv, amountPaid, status, updatedAt: new Date().toISOString() };
    billingStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
  },

  createStockMovement: (
    productId: string,
    movementType: StockMovementType,
    quantityChange: number,
    balanceAfter: number,
    referenceType?: string,
    referenceId?: string,
    notes?: string
  ): ProductStockMovement => {
    const movement: ProductStockMovement = {
      id: generateId(),
      productId,
      movementType,
      quantityChange,
      balanceAfter,
      referenceType,
      referenceId,
      notes,
      createdAt: new Date().toISOString(),
    };
    storage.saveProductStockMovement(movement);
    return movement;
  },

  // ─── Product Usage Tracking (Recently / Frequently Used) ─────────────────────

  getProductUsage: (): Record<string, { count: number; lastUsed: string }> => {
    try {
      const data = billingStorage.getItem(STORAGE_KEYS.PRODUCT_USAGE);
      return data ? JSON.parse(data) : {};
    } catch { return {}; }
  },

  recordProductUsage: (productName: string): void => {
    if (!productName.trim()) return;
    const key = productName.trim().toLowerCase();
    const usage = storage.getProductUsage();
    const existing = usage[key] || { count: 0, lastUsed: '' };
    usage[key] = {
      count: existing.count + 1,
      lastUsed: new Date().toISOString(),
    };
    billingStorage.setItem(STORAGE_KEYS.PRODUCT_USAGE, JSON.stringify(usage));
  },

  getRecentlyUsedProducts: (catalog: ProductCatalogItem[], limit = 10): ProductCatalogItem[] => {
    const usage = storage.getProductUsage();
    return Object.entries(usage)
      .sort((a, b) => new Date(b[1].lastUsed).getTime() - new Date(a[1].lastUsed).getTime())
      .slice(0, limit)
      .map(([key]) => catalog.find(c => c.name.trim().toLowerCase() === key))
      .filter((c): c is ProductCatalogItem => !!c);
  },

  getFrequentlyUsedProducts: (catalog: ProductCatalogItem[], limit = 10): ProductCatalogItem[] => {
    const usage = storage.getProductUsage();
    return Object.entries(usage)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, limit)
      .map(([key]) => catalog.find(c => c.name.trim().toLowerCase() === key))
      .filter((c): c is ProductCatalogItem => !!c);
  },
};

export const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

export const generateQuotationNumber = (): string => {
  const settings = storage.getNumberingSettings();
  const year = new Date().getFullYear();
  const existingNumbers = new Set(storage.getQuotations().map(q => q.quotationNumber));
  const build = (n: number): string => {
    const parts = [settings.quotationPrefix];
    if (settings.quotationIncludeYear) parts.push(String(year));
    parts.push(n.toString().padStart(3, '0'));
    return parts.join('-');
  };
  let num = settings.quotationNextNumber;
  let candidate = build(num);
  while (existingNumbers.has(candidate)) {
    num++;
    candidate = build(num);
  }
  return candidate;
};

export const generateInvoiceNumber = (): string => {
  const settings = storage.getNumberingSettings();
  const year = new Date().getFullYear();
  const existingNumbers = new Set(storage.getInvoices().map(i => i.invoiceNumber));
  const build = (n: number): string => {
    const parts = [settings.invoicePrefix];
    if (settings.invoiceIncludeYear) parts.push(String(year));
    parts.push(n.toString().padStart(3, '0'));
    return parts.join('-');
  };
  let num = settings.invoiceNextNumber;
  let candidate = build(num);
  while (existingNumbers.has(candidate)) {
    num++;
    candidate = build(num);
  }
  return candidate;
};

export const incrementQuotationNumber = (): void => {
  const settings = storage.getNumberingSettings();
  if (settings.quotationAutoIncrement) {
    settings.quotationNextNumber = settings.quotationNextNumber + 1;
    storage.saveNumberingSettings(settings);
  }
};

export const incrementInvoiceNumber = (): void => {
  const settings = storage.getNumberingSettings();
  if (settings.invoiceAutoIncrement) {
    settings.invoiceNextNumber = settings.invoiceNextNumber + 1;
    storage.saveNumberingSettings(settings);
  }
};

export const bulkMarkInvoicesPaid = (ids: string[]): void => {
  const invoices = storage.getInvoices();
  const now = new Date().toISOString();
  const today = now.split('T')[0];

  // Clear any existing payments for these invoices, then create one full-payment record each
  const eligibleIds = new Set(invoices.filter(i => ids.includes(i.id) && isActiveInvoice(i) && i.status !== 'Paid').map(i => i.id));
  const existingPayments = storage.getPayments().filter(p => !eligibleIds.has(p.invoiceId));
  const newPayments: InvoicePayment[] = [];

  const updated = invoices.map(inv => {
    if (!eligibleIds.has(inv.id)) return inv;
    newPayments.push({
      id: generateId(),
      invoiceId: inv.id,
      date: today,
      amount: inv.grandTotal,
      mode: 'cash',
      createdAt: now,
    });
    const paid = { ...inv, status: 'Paid' as InvoiceStatus, amountPaid: inv.grandTotal, updatedAt: now };
    storage.recordInvoiceAudit(inv, paid, 'payment_updated');
    return paid;
  });

  billingStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updated));
  billingStorage.setItem(STORAGE_KEYS.INVOICE_PAYMENTS, JSON.stringify([...newPayments, ...existingPayments]));
};

export const convertQuotationToInvoice = (quotation: Quotation): Invoice => {
  const invoiceNumber = generateInvoiceNumber();
  incrementInvoiceNumber();
  return {
    id: generateId(),
    invoiceNumber,
    date: new Date().toISOString().split('T')[0],
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    customer: { ...quotation.customer },
    shipTo: quotation.shipTo ? { ...quotation.shipTo } : undefined,
    products: quotation.products.map(p => ({ ...p })),
    totalAmount: quotation.totalAmount,
    totalCgst: quotation.totalCgst,
    totalSgst: quotation.totalSgst,
    roundOff: quotation.roundOff || 0,
    grandTotal: quotation.grandTotal,
    status: 'Unpaid',
    sourceQuotationId: quotation.id,
    sourceQuotationNumber: quotation.quotationNumber,
    selectedTemplateId: quotation.selectedTemplateId,
    productColumns: quotation.productColumns,
    gstMode: quotation.gstMode || 'inclusive',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

const getDefaultProducts = (): ProductCatalogItem[] => {
  const now = new Date().toISOString();
  return [
    // Solar Products
    { id: generateId(), name: 'Solar Panel 335W', sku: 'SP-335', category: 'Solar', unit: 'piece', purchasePrice: 10000, sellingPrice: 12000, gstPercent: 18, hsnSacCode: '8541', stockQuantity: 50, minStockAlert: 10, brand: 'Waaree', wattage: 335, industryType: 'solar', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'Solar Panel 550W', sku: 'SP-550', category: 'Solar', unit: 'piece', purchasePrice: 15000, sellingPrice: 18000, gstPercent: 18, hsnSacCode: '8541', stockQuantity: 30, minStockAlert: 5, brand: 'Waaree', wattage: 550, industryType: 'solar', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'Solar Inverter 3kW', sku: 'SI-3K', category: 'Solar', unit: 'piece', purchasePrice: 28000, sellingPrice: 35000, gstPercent: 18, hsnSacCode: '8504', stockQuantity: 10, minStockAlert: 3, brand: 'Luminous', industryType: 'solar', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'Solar Battery 150Ah', sku: 'SB-150', category: 'Solar', unit: 'piece', purchasePrice: 18000, sellingPrice: 22000, gstPercent: 18, hsnSacCode: '8507', stockQuantity: 15, minStockAlert: 5, brand: 'Exide', industryType: 'solar', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'DCDB Box', sku: 'DCDB-001', category: 'Solar', unit: 'piece', purchasePrice: 2500, sellingPrice: 3500, gstPercent: 18, hsnSacCode: '8537', stockQuantity: 20, minStockAlert: 5, industryType: 'solar', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'ACDB Box', sku: 'ACDB-001', category: 'Solar', unit: 'piece', purchasePrice: 3500, sellingPrice: 4500, gstPercent: 18, hsnSacCode: '8537', stockQuantity: 15, minStockAlert: 5, industryType: 'solar', createdAt: now, updatedAt: now },
    // Medical Products (Example)
    { id: generateId(), name: 'Paracetamol 500mg', sku: 'MED-P500', category: 'Medicine', unit: 'strip', purchasePrice: 15, sellingPrice: 20, gstPercent: 5, hsnSacCode: '3004', stockQuantity: 100, minStockAlert: 20, brand: 'Cipla', batchNumber: 'BTH001', expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], industryType: 'medical', createdAt: now, updatedAt: now },
    { id: generateId(), name: 'Azithromycin 500mg', sku: 'MED-A500', category: 'Medicine', unit: 'strip', purchasePrice: 50, sellingPrice: 65, gstPercent: 5, hsnSacCode: '3004', stockQuantity: 50, minStockAlert: 10, brand: 'Sun Pharma', batchNumber: 'BTH002', expiryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], industryType: 'medical', createdAt: now, updatedAt: now },
  ];
};

export const getDefaultProductColumns = (): TableColumn[] => [
  { id: 'col_sno', key: 'sno', label: '#', width: 8, visible: true, order: 0 },
  { id: 'col_name', key: 'name', label: 'Product Name', width: 35, visible: true, order: 1 },
  { id: 'col_hsn_sac', key: 'hsnSacCode', label: 'HSN/SAC', width: 12, visible: false, order: 2 },
  { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 10, visible: false, order: 3 },
  { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 14, visible: true, order: 4 },
  { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 12, visible: true, order: 5 },
  { id: 'col_amount', key: 'amount', label: 'Amount', width: 13, visible: true, order: 6 },
];

// ─── Industry-Specific Template Schemas ─────────────────────────────────────

// Solar Industry Schema
export const SOLAR_SCHEMA: TemplateSchema = {
  industry: 'solar',
  productColumns: [
    { id: 'col_sno', key: 'sno', label: '#', width: 6, visible: true, order: 0 },
    { id: 'col_name', key: 'name', label: 'Product Name', width: 30, visible: true, order: 1 },
    { id: 'col_wattage', key: 'wattage', label: 'Wattage', width: 10, visible: true, order: 2 },
    { id: 'col_hsn_sac', key: 'hsnSacCode', label: 'HSN/SAC', width: 10, visible: true, order: 3 },
    { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 8, visible: true, order: 4 },
    { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 8, visible: true, order: 5 },
    { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 12, visible: true, order: 6 },
    { id: 'col_amount', key: 'amount', label: 'Amount', width: 12, visible: true, order: 7 },
  ],
  productFields: [
    {
      id: 'fld_wattage',
      key: 'wattage',
      label: 'Wattage (W)',
      type: 'number',
      required: false,
      placeholder: 'e.g., 335',
      location: 'product',
      columnWidth: 10,
    },
    {
      id: 'fld_installation',
      key: 'installationCharge',
      label: 'Installation',
      type: 'number',
      required: false,
      placeholder: 'Installation charges',
      location: 'product',
    },
  ],
  customerFields: [],
  documentFields: [
    {
      id: 'fld_net_meter',
      key: 'netMeterCharge',
      label: 'Net Meter Charge',
      type: 'number',
      required: false,
      placeholder: 'Net metering charges',
      location: 'quotation',
    },
    {
      id: 'fld_site_survey',
      key: 'siteSurveyDate',
      label: 'Site Survey Date',
      type: 'date',
      required: false,
      location: 'quotation',
    },
  ],
  defaultGstMode: 'inclusive',
  features: {
    enableShipTo: true,
    enableInstallation: true,
  },
};

// Medical/Pharmacy Schema
export const MEDICAL_SCHEMA: TemplateSchema = {
  industry: 'medical',
  productColumns: [
    { id: 'col_sno', key: 'sno', label: '#', width: 6, visible: true, order: 0 },
    { id: 'col_name', key: 'name', label: 'Product Name', width: 28, visible: true, order: 1 },
    { id: 'col_batch', key: 'batchNumber', label: 'Batch No.', width: 12, visible: true, order: 2 },
    { id: 'col_expiry', key: 'expiryDate', label: 'Expiry', width: 10, visible: true, order: 3 },
    { id: 'col_mrp', key: 'mrp', label: 'MRP', width: 10, visible: true, order: 4 },
    { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 8, visible: true, order: 5 },
    { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 8, visible: true, order: 6 },
    { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 10, visible: true, order: 7 },
    { id: 'col_amount', key: 'amount', label: 'Amount', width: 10, visible: true, order: 8 },
  ],
  productFields: [
    {
      id: 'fld_batch',
      key: 'batchNumber',
      label: 'Batch Number',
      type: 'text',
      required: true,
      placeholder: 'Batch no.',
      location: 'product',
      columnWidth: 12,
    },
    {
      id: 'fld_expiry',
      key: 'expiryDate',
      label: 'Expiry Date',
      type: 'date',
      required: true,
      placeholder: 'MM/YYYY',
      location: 'product',
      columnWidth: 10,
    },
    {
      id: 'fld_mrp',
      key: 'mrp',
      label: 'MRP',
      type: 'number',
      required: true,
      placeholder: 'MRP',
      location: 'product',
      columnWidth: 10,
    },
  ],
  customerFields: [
    {
      id: 'fld_doctor',
      key: 'doctorName',
      label: 'Doctor Name',
      type: 'text',
      required: false,
      placeholder: 'Prescribing doctor',
      location: 'customer',
    },
    {
      id: 'fld_prescription',
      key: 'prescriptionId',
      label: 'Prescription No.',
      type: 'text',
      required: false,
      placeholder: 'Prescription ID',
      location: 'customer',
    },
  ],
  documentFields: [],
  defaultGstMode: 'inclusive',
  features: {
    enableBatchNumber: true,
    enableExpiryDate: true,
  },
};

// Automobile Schema
export const AUTOMOBILE_SCHEMA: TemplateSchema = {
  industry: 'automobile',
  productColumns: [
    { id: 'col_sno', key: 'sno', label: '#', width: 6, visible: true, order: 0 },
    { id: 'col_name', key: 'name', label: 'Part Name', width: 28, visible: true, order: 1 },
    { id: 'col_partnum', key: 'partNumber', label: 'Part No.', width: 12, visible: true, order: 2 },
    { id: 'col_vehicle', key: 'vehicleModel', label: 'Vehicle', width: 14, visible: true, order: 3 },
    { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 8, visible: true, order: 4 },
    { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 8, visible: true, order: 5 },
    { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 12, visible: true, order: 6 },
    { id: 'col_amount', key: 'amount', label: 'Amount', width: 12, visible: true, order: 7 },
  ],
  productFields: [
    {
      id: 'fld_partnum',
      key: 'partNumber',
      label: 'Part Number',
      type: 'text',
      required: false,
      placeholder: 'OEM part number',
      location: 'product',
      columnWidth: 12,
    },
    {
      id: 'fld_vehicle',
      key: 'vehicleModel',
      label: 'Vehicle Model',
      type: 'text',
      required: false,
      placeholder: 'e.g., Maruti Swift',
      location: 'product',
      columnWidth: 14,
    },
    {
      id: 'fld_engine',
      key: 'engineNumber',
      label: 'Engine Number',
      type: 'text',
      required: false,
      placeholder: 'Engine/chassis no.',
      location: 'product',
    },
    {
      id: 'fld_warranty_months',
      key: 'warrantyMonths',
      label: 'Warranty (months)',
      type: 'number',
      required: false,
      placeholder: 'Warranty period',
      location: 'product',
    },
  ],
  customerFields: [
    {
      id: 'fld_vehicle_reg',
      key: 'vehicleRegistration',
      label: 'Vehicle Reg. No.',
      type: 'text',
      required: false,
      placeholder: 'e.g., MH01AB1234',
      location: 'customer',
    },
  ],
  documentFields: [],
  defaultGstMode: 'inclusive',
  features: {
    enableWarranty: true,
  },
};

// Retail Schema
export const RETAIL_SCHEMA: TemplateSchema = {
  industry: 'retail',
  productColumns: [
    { id: 'col_sno', key: 'sno', label: '#', width: 6, visible: true, order: 0 },
    { id: 'col_name', key: 'name', label: 'Item', width: 35, visible: true, order: 1 },
    { id: 'col_hsn_sac', key: 'hsnSacCode', label: 'HSN', width: 10, visible: true, order: 2 },
    { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 8, visible: true, order: 3 },
    { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 10, visible: true, order: 4 },
    { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 12, visible: true, order: 5 },
    { id: 'col_discount', key: 'discount', label: 'Disc%', width: 8, visible: true, order: 6 },
    { id: 'col_amount', key: 'amount', label: 'Amount', width: 12, visible: true, order: 7 },
  ],
  productFields: [
    {
      id: 'fld_discount',
      key: 'discount',
      label: 'Discount %',
      type: 'number',
      required: false,
      defaultValue: 0,
      placeholder: 'Discount',
      location: 'product',
      columnWidth: 8,
      validation: { min: 0, max: 100 },
    },
  ],
  customerFields: [],
  documentFields: [],
  defaultGstMode: 'inclusive',
  features: {
    enableDiscount: true,
  },
};

// Services Schema
export const SERVICES_SCHEMA: TemplateSchema = {
  industry: 'services',
  productColumns: [
    { id: 'col_sno', key: 'sno', label: '#', width: 6, visible: true, order: 0 },
    { id: 'col_name', key: 'name', label: 'Service Description', width: 40, visible: true, order: 1 },
    { id: 'col_hsn_sac', key: 'hsnSacCode', label: 'HSN/SAC', width: 10, visible: true, order: 2 },
    { id: 'col_gst', key: 'gstPercent', label: 'GST%', width: 8, visible: true, order: 3 },
    { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 8, visible: true, order: 4 },
    { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 14, visible: true, order: 5 },
    { id: 'col_amount', key: 'amount', label: 'Amount', width: 14, visible: true, order: 6 },
  ],
  productFields: [],
  customerFields: [],
  documentFields: [],
  defaultGstMode: 'exclusive',
  features: {},
};

// General Default Schema
export const GENERAL_SCHEMA: TemplateSchema = {
  industry: 'general',
  productColumns: getDefaultProductColumns(),
  productFields: [],
  customerFields: [],
  documentFields: [],
  defaultGstMode: 'inclusive',
  features: {},
};

const getDefaultTemplates = (): QuotationTemplate[] => {
  const now = new Date().toISOString();
  const stdCols = getDefaultProductColumns();

  return [
    // A4 Template: Professional Corporate (Premium)
    {
      id: 'tpl_professional_corporate',
      name: 'Professional Corporate',
      description: 'Premium A4 invoice with elegant gold borders, decorative corners, and sophisticated styling.',
      category: 'professional',
      themeId: 'professional_corporate',
      isDefault: true,
      isPremium: true,
      createdAt: now,
      updatedAt: now,
      productColumns: stdCols,
      schema: GENERAL_SCHEMA,
      settings: {
        ...DEFAULT_TEMPLATE_SETTINGS,
        styleThemeId: 'pc_classic_premium',
        showBankDetails: true,
        showPaymentQr: true,
        showSignature: true,
        showTermsConditions: true,
        showWatermark: false,
      },
    },
    // A5 Template: Retail Quick Bill
    {
      id: 'tpl_a5_retail',
      name: 'A5 Retail Quick Bill',
      description: 'Compact A5 bill for medical stores, pharmacies, mobile shops, retail counters.',
      category: 'retail',
      themeId: 'a5_retail',
      isDefault: false,
      isPremium: false,
      createdAt: now,
      updatedAt: now,
      productColumns: RETAIL_SCHEMA.productColumns,
      schema: RETAIL_SCHEMA,
      settings: {
        ...DEFAULT_TEMPLATE_SETTINGS,
        styleThemeId: 'modern_green',
        showPhone: true,
        showGstin: true,
        showDiscount: true,
        showBankDetails: false,
        showSignature: false,
        showTermsConditions: false,
      },
    },
    // A5 Template: Wholesale Dealer Bill
    {
      id: 'tpl_a5_wholesale',
      name: 'A5 Wholesale Dealer Bill',
      description: 'Compact A5 bill for cement dealers, hardware wholesalers, distributors.',
      category: 'retail',
      themeId: 'a5_wholesale',
      isDefault: false,
      isPremium: false,
      createdAt: now,
      updatedAt: now,
      productColumns: stdCols,
      schema: GENERAL_SCHEMA,
      settings: {
        ...DEFAULT_TEMPLATE_SETTINGS,
        styleThemeId: 'clean_blue',
        showGstin: true,
        showVehicleNumber: true,
        showBankDetails: false,
        showSignature: true,
        showTermsConditions: false,
      },
    },
    // POS Template: Compact Bill
    {
      id: 'tpl_pos_compact',
      name: 'POS Compact Bill',
      description: 'Thermal printer compatible compact bill for POS checkout.',
      category: 'retail',
      themeId: 'pos_compact',
      isDefault: false,
      isPremium: false,
      createdAt: now,
      updatedAt: now,
      productColumns: [
        { id: 'col_sno', key: 'sno', label: '#', width: 8, visible: true, order: 0 },
        { id: 'col_name', key: 'name', label: 'Item', width: 40, visible: true, order: 1 },
        { id: 'col_qty_unit', key: 'quantityUnit', label: 'Qty/Unit', width: 15, visible: true, order: 2 },
        { id: 'col_rate', key: 'unitPrice', label: 'Rate', width: 18, visible: true, order: 3 },
        { id: 'col_amount', key: 'amount', label: 'Total', width: 19, visible: true, order: 4 },
      ],
      schema: RETAIL_SCHEMA,
      settings: {
        ...DEFAULT_TEMPLATE_SETTINGS,
        styleThemeId: 'black_white',
        showGstin: false,
        showDiscount: true,
        showTax: true,
        showBankDetails: false,
        showSignature: false,
        showTermsConditions: false,
        showTaxSummary: false,
      },
    },
  ];
};

// Round to 2 decimal places - fixes floating point precision issues
export const roundTo2 = (value: number): number => {
  return Math.round(value * 100) / 100;
};

// Calculate base amount (quantity * unitPrice) or return manual override
export const calculateProductAmount = (product: Product): number => {
  // If manual override is set, use that value
  if (product.isManualAmount && product.manualAmount !== undefined) {
    return roundTo2(product.manualAmount);
  }
  return roundTo2(product.quantity * product.unitPrice);
};

// Calculate grand total amount based on GST mode
// Inclusive: base amount is the final total (GST already included)
// Exclusive: base amount + GST = final total
export const calculateGrandTotalAmount = (products: Product[], gstMode: GstMode): number => {
  return roundTo2(products.reduce((sum, p) => {
    const baseAmount = calculateProductAmount(p);
    if (gstMode === 'inclusive' || p.gstPercent === 0) {
      return sum + baseAmount;
    } else {
      // Exclusive: add GST on top
      const gstAmount = roundTo2(baseAmount * (p.gstPercent / 100));
      return sum + baseAmount + gstAmount;
    }
  }, 0));
};

// Calculate taxable amount based on GST mode
// Inclusive: extract GST from price (Taxable = Amount / (1 + GST/100))
// Exclusive: the base amount IS the taxable amount
export const calculateTaxableAmount = (amount: number, gstPercent: number, gstMode: GstMode): number => {
  if (gstPercent === 0) return amount;
  if (gstMode === 'exclusive') return amount;
  // Inclusive mode: extract GST
  return roundTo2(amount / (1 + gstPercent / 100));
};

// Calculate GST amount based on mode
// Inclusive: GST = Amount - Taxable (extract from included)
// Exclusive: GST = Taxable * (GST/100) (add on top)
export const calculateGstAmount = (amount: number, gstPercent: number, gstMode: GstMode): number => {
  if (gstPercent === 0) return 0;
  if (gstMode === 'exclusive') {
    return roundTo2(amount * (gstPercent / 100));
  }
  // Inclusive mode: extract GST from amount
  const taxableAmount = calculateTaxableAmount(amount, gstPercent, gstMode);
  return roundTo2(amount - taxableAmount);
};

// Tax summary calculation - now supports both GST modes
export const calculateTaxSummary = (products: Product[], gstMode: GstMode = 'inclusive'): Map<string, { taxableAmount: number; cgstAmount: number; sgstAmount: number; cgstRate: number; sgstRate: number; hsnSacCode: string }> => {
  const summary = new Map<string, { taxableAmount: number; cgstAmount: number; sgstAmount: number; cgstRate: number; sgstRate: number; hsnSacCode: string }>();

  products.forEach(product => {
    // Use actual hsnSacCode or fallback to empty string (never show "undefined")
    const hsnSacCode = product.hsnSacCode || '';
    const key = `${hsnSacCode}_${product.gstPercent}`;
    const baseAmount = calculateProductAmount(product);
    const cgstRate = product.gstPercent / 2;
    const sgstRate = product.gstPercent / 2;

    const taxableAmount = calculateTaxableAmount(baseAmount, product.gstPercent, gstMode);
    const gstAmount = calculateGstAmount(baseAmount, product.gstPercent, gstMode);
    const cgstAmount = roundTo2(gstAmount / 2);
    const sgstAmount = roundTo2(gstAmount / 2);

    if (summary.has(key)) {
      const existing = summary.get(key)!;
      existing.taxableAmount = roundTo2(existing.taxableAmount + taxableAmount);
      existing.cgstAmount = roundTo2(existing.cgstAmount + cgstAmount);
      existing.sgstAmount = roundTo2(existing.sgstAmount + sgstAmount);
    } else {
      summary.set(key, {
        taxableAmount,
        cgstRate,
        sgstRate,
        cgstAmount,
        sgstAmount,
        hsnSacCode,
      });
    }
  });

  return summary;
};

export const calculateRoundOff = (rawTotal: number): { roundOff: number; roundedGrandTotal: number } => {
  const roundedGrandTotal = Math.round(rawTotal);
  const roundOff = roundTo2(roundedGrandTotal - rawTotal);
  return { roundOff, roundedGrandTotal };
};

// ─── Expiry and Stock Helper Functions ─────────────────────────────────────

// Calculate expiry status based on expiry date
export const getExpiryStatus = (expiryDate?: string): ExpiryStatus => {
  if (!expiryDate) return 'safe';

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);

  const diffTime = expiry.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return 'expired';
  if (diffDays <= 30) return 'expiring_soon';
  return 'safe';
};

// Get expiry status label
export const getExpiryStatusLabel = (status: ExpiryStatus): string => {
  switch (status) {
    case 'expired': return 'Expired';
    case 'expiring_soon': return 'Expiring Soon';
    default: return 'Safe';
  }
};

// Check if product is low stock
export const isLowStock = (product: ProductCatalogItem): boolean => {
  if (product.minStockAlert === undefined || product.minStockAlert === null) return false;
  return product.stockQuantity <= product.minStockAlert;
};

// Get days until expiry
export const getDaysUntilExpiry = (expiryDate?: string): number | null => {
  if (!expiryDate) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);

  const diffTime = expiry.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// Generate unique SKU
export const generateSku = (name: string): string => {
  const prefix = name.substring(0, 3).toUpperCase();
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${suffix}`;
};

// Get default unit based on industry type
export const getDefaultUnit = (industryType?: IndustryType): UnitType => {
  switch (industryType) {
    case 'medical': return 'strip';
    case 'solar': return 'piece';
    case 'automobile': return 'piece';
    case 'hardware': return 'piece';
    case 'cement': return 'bag';
    case 'services': return 'hour';
    default: return 'piece';
  }
};

export const numberToWords = (num: number): string => {
  if (num === 0) return 'Zero Rupees Only';

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertHundreds = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + convertHundreds(n % 100) : '');
  };

  const convertThousand = (n: number): string => {
    if (n < 1000) return convertHundreds(n);
    if (n < 100000) {
      const thousand = Math.floor(n / 1000);
      const remainder = n % 1000;
      return (thousand < 20 ? ones[thousand] : convertHundreds(thousand)) + ' Thousand' +
        (remainder !== 0 ? ' ' + convertHundreds(remainder) : '');
    }
    if (n < 10000000) {
      const lakh = Math.floor(n / 100000);
      const remainder = n % 100000;
      return (lakh < 20 ? ones[lakh] : convertHundreds(lakh)) + ' Lakh' +
        (remainder !== 0 ? ' ' + convertThousand(remainder) : '');
    }
    const crore = Math.floor(n / 10000000);
    const remainder = n % 10000000;
    return (crore < 20 ? ones[crore] : convertHundreds(crore)) + ' Crore' +
      (remainder !== 0 ? ' ' + convertThousand(remainder) : '');
  };

  const roundedNum = Math.round(num);
  return convertThousand(roundedNum) + ' Rupees Only';
};
