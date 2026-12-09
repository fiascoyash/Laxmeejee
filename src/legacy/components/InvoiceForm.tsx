// @ts-nocheck -- original Hisaaboo code, type-checked loosely
import { Invoice, InvoiceStatus, Customer, Product, ProductCatalogItem, CompanyProfile, QuotationTemplate, TableColumn, GstMode, ShipTo, TemplateSchema } from '../types';
import { CustomerDetails } from './CustomerDetails';
import { ProductTable } from './ProductTable';
import { TermsEditor } from './TermsEditor';
import { canDeleteInvoice } from '../utils/invoiceLifecycle';
import { useState } from 'react';
import { Save, FileDown, Eye, Calendar, AlertCircle, Package, Trash2, PenTool, FileText, IndianRupee, Printer } from 'lucide-react';

interface Props {
  invoice: Invoice;
  allInvoices: Invoice[];
  catalog: ProductCatalogItem[];
  companyProfile: CompanyProfile;
  selectedTemplate: QuotationTemplate | undefined;
  onChange: (invoice: Invoice) => void;
  onSave: () => void;
  onExportPDF: (copies?: ('original' | 'transporter' | 'supplier')[]) => void;
  onPreview: () => void;
  onPrint: () => void;
  onCancel: () => void;
  onSaveNewProduct?: (item: ProductCatalogItem) => void;
  onRecordPayment?: (invoice: Invoice) => void;
  isExisting?: boolean;
  onFinalizeDraft?: () => void;
}

const STATUS_COLORS: Record<InvoiceStatus, string> = {
  'Draft': 'bg-slate-100 text-slate-700',
  'Unpaid': 'bg-red-100 text-red-700',
  'Partial Payment': 'bg-amber-100 text-amber-700',
  'Paid': 'bg-green-100 text-green-700',
  'Cancelled': 'bg-slate-200 text-slate-600',
};

export function InvoiceForm({
  invoice,
  allInvoices,
  catalog,
  companyProfile,
  selectedTemplate,
  onChange,
  onSave,
  onExportPDF,
  onPreview,
  onPrint,
  onCancel,
  onSaveNewProduct,
  onRecordPayment,
  isExisting = false,
  onFinalizeDraft,
}: Props) {
  const [copyMenu, setCopyMenu] = useState(false);
  const amountPaid = invoice.amountPaid || 0;
  const outstanding = Math.max(0, invoice.grandTotal - amountPaid);
  const update = (patch: Partial<Invoice>) => onChange({ ...invoice, ...patch });
  const updateCustomer = (customer: Customer) => update({ customer });
  const updateShipTo = (shipTo: ShipTo) => update({ shipTo });
  const updateProducts = (products: Product[]) => update({ products });
  const updateProductColumns = (productColumns: TableColumn[]) => update({ productColumns });
  const updateGstMode = (gstMode: GstMode) => update({ gstMode });

  const isDuplicateInvoiceNumber = !!invoice.invoiceNumber &&
    allInvoices.some(i => i.id !== invoice.id && i.invoiceNumber === invoice.invoiceNumber);

  if (invoice.status === 'Cancelled') return <div className="max-w-5xl mx-auto space-y-4">
    <h2 className="text-xl font-bold">Cancelled invoice {invoice.invoiceNumber}</h2>
    <div className="border rounded-lg bg-slate-50 p-4 space-y-2">
      <p>This invoice is read-only, excluded from sales and GST totals, and has no collectible balance.</p>
      <p><strong>Reason:</strong> {invoice.cancellation?.reason}</p>
      <p><strong>Cancelled:</strong> {invoice.cancellation?.cancelledAt ? new Date(invoice.cancellation.cancelledAt).toLocaleString() : '—'}</p>
      <p><strong>Stock:</strong> {invoice.cancellation?.restoreStock ? 'Restored' : 'Not restored'}</p>
      <p><strong>Received before cancellation:</strong> ₹{(invoice.cancellation?.receivedAmount || 0).toLocaleString('en-IN')} · {invoice.cancellation?.paymentResolution.replaceAll('_', ' ')}</p>
      <p>{invoice.cancellation?.paymentNote}</p>
      <p>Original invoice total: ₹{invoice.grandTotal.toLocaleString('en-IN')}. Original payment records are retained; Hisaaboo has not sent a refund.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      <button onClick={onPreview} className="px-4 py-2 border rounded-md">Preview cancelled invoice</button>
      <button onClick={() => onExportPDF(['original'])} className="px-4 py-2 border rounded-md">Export cancelled PDF</button>
      <button onClick={onCancel} className="px-4 py-2 border rounded-md">Back to invoices</button>
    </div>
  </div>;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            {invoice.sourceQuotationId ? 'Edit Invoice' : 'New Invoice'}
          </h2>
          <p className="text-sm text-slate-500">{invoice.invoiceNumber}</p>
          {invoice.sourceQuotationNumber && (
            <p className="text-xs text-amber-600 mt-1">
              <AlertCircle className="w-3 h-3 inline mr-1" />
              Converted from Quotation: {invoice.sourceQuotationNumber}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto items-center">
          {selectedTemplate && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-purple-50 border border-purple-200 rounded-md text-sm">
              <Package className="w-4 h-4 text-purple-600" />
              <span className="text-purple-700 font-medium">{selectedTemplate.name}</span>
            </div>
          )}
          <span
            className={`px-3 py-2 rounded-md text-sm font-semibold ${STATUS_COLORS[invoice.status]}`}
            title="Status is calculated automatically from recorded payments"
          >
            {invoice.status}
          </span>
          {invoice.status !== 'Draft' && outstanding > 0 && onRecordPayment && (
            <button
              onClick={() => onRecordPayment(invoice)}
              className="px-3 py-2 bg-emerald-600 text-white rounded-md text-sm font-medium hover:bg-emerald-700 transition-colors flex items-center gap-1.5"
              title="Receive Payment"
            >
              <IndianRupee className="w-4 h-4" />
              Receive Payment
            </button>
          )}
        </div>
      </div>

      {/* Payment summary (auto-calculated) */}
      {invoice.status !== 'Draft' && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-slate-50 rounded-lg p-3 text-center">
              <p className="text-xs text-slate-500 mb-1">Invoice Total</p>
              <p className="text-sm font-bold text-slate-800">₹{invoice.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="bg-emerald-50 rounded-lg p-3 text-center">
              <p className="text-xs text-emerald-600 mb-1">Received</p>
              <p className="text-sm font-bold text-emerald-700">₹{amountPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className={`rounded-lg p-3 text-center ${outstanding > 0 ? 'bg-red-50' : 'bg-emerald-50'}`}>
              <p className={`text-xs mb-1 ${outstanding > 0 ? 'text-red-600' : 'text-emerald-600'}`}>Outstanding</p>
              <p className={`text-sm font-bold ${outstanding > 0 ? 'text-red-700' : 'text-emerald-700'}`}>₹{outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
      )}

      {/* Invoice meta */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
              <Calendar className="w-4 h-4" /> Invoice Date
            </label>
            <input
              type="date"
              value={invoice.date}
              onChange={(e) => update({ date: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-emerald-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1">
              <Calendar className="w-4 h-4" /> Due Date
            </label>
            <input
              type="date"
              value={invoice.dueDate}
              onChange={(e) => update({ dueDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-emerald-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Invoice Number</label>
            <input
              type="text"
              value={invoice.invoiceNumber}
              readOnly={isExisting && !canDeleteInvoice(invoice, companyProfile.gstNumber || '')}
              title={isExisting && !canDeleteInvoice(invoice, companyProfile.gstNumber || '') ? 'Issued invoice number is locked' : undefined}
              onChange={(e) => update({ invoiceNumber: e.target.value })}
              className={`w-full px-3 py-2 border rounded-md focus:ring-2 font-mono ${
                isDuplicateInvoiceNumber
                  ? 'border-red-400 focus:ring-red-500 focus:border-red-500 bg-red-50 text-red-800'
                  : 'border-slate-300 focus:ring-emerald-500 focus:border-blue-500'
              }`}
            />
            {isDuplicateInvoiceNumber && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                Invoice Number already exists. Choose another number.
              </p>
            )}
          </div>
        </div>
      </div>

      <CustomerDetails customer={invoice.customer} onChange={updateCustomer} shipTo={invoice.shipTo} onShipToChange={updateShipTo} customFields={selectedTemplate?.schema?.customerFields || []} />

      {/* Product table (reusing ProductTable component) */}
      <ProductTable
        products={invoice.products}
        onChange={updateProducts}
        catalog={catalog}
        columns={invoice.productColumns}
        onColumnsChange={updateProductColumns}
        gstMode={invoice.gstMode || 'inclusive'}
        onGstModeChange={updateGstMode}
        templateSettings={selectedTemplate?.settings}
        schema={selectedTemplate?.schema}
        customFields={selectedTemplate?.schema?.productFields || []}
        onSaveNewProduct={onSaveNewProduct}
      />

      {/* Dynamic Fields based on Template Settings */}
      {selectedTemplate?.settings && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Additional Details</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Notes */}
            {selectedTemplate.settings.showNotes && (
              <div className="lg:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  value={invoice.notes || ''}
                  onChange={(e) => update({ notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-emerald-500 focus:border-blue-500"
                  rows={3}
                  placeholder="Additional notes for this invoice..."
                />
              </div>
            )}

            {/* Signature Upload */}
            {selectedTemplate.settings.showSignature && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Signature</label>
                <div className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 rounded-md hover:border-blue-400 transition-colors">
                  {invoice.signature ? (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <img
                        src={invoice.signature}
                        alt="Signature"
                        className="max-h-28 max-w-full object-contain"
                      />
                      <button
                        onClick={() => update({ signature: '' })}
                        className="absolute top-1 right-1 bg-red-100 text-red-600 p-1 rounded hover:bg-red-200"
                        type="button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex flex-col items-center justify-center text-slate-500 hover:text-blue-600">
                      <PenTool className="w-8 h-8 mb-2" />
                      <span className="text-sm">Upload Signature</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              update({ signature: ev.target?.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* QR Code Upload */}
            {selectedTemplate.settings.showPaymentQr && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Payment QR Code</label>
                <div className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 rounded-md hover:border-blue-400 transition-colors">
                  {invoice.paymentQr ? (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <img
                        src={invoice.paymentQr}
                        alt="Payment QR"
                        className="max-h-28 max-w-full object-contain"
                      />
                      <button
                        onClick={() => update({ paymentQr: '' })}
                        className="absolute top-1 right-1 bg-red-100 text-red-600 p-1 rounded hover:bg-red-200"
                        type="button"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex flex-col items-center justify-center text-slate-500 hover:text-blue-600">
                      <FileText className="w-8 h-8 mb-2" />
                      <span className="text-sm">Upload QR Code</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              update({ paymentQr: ev.target?.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Terms & Conditions */}
            {selectedTemplate.settings.showTermsConditions && (
              <div className="lg:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Terms & Conditions</label>
                <TermsEditor value={invoice.terms || ''} onChange={(v) => update({ terms: v })} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fallback Notes when no template settings */}
      {!selectedTemplate?.settings && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
          <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea
            value={invoice.notes || ''}
            onChange={(e) => update({ notes: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-emerald-500 focus:border-blue-500"
            rows={3}
            placeholder="Additional notes for this invoice..."
          />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 justify-end bg-white rounded-lg border border-slate-200 p-4 sticky bottom-4">
        <button
          onClick={onCancel}
          className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 transition-colors order-2 sm:order-1"
        >
          Cancel
        </button>
        <button
          onClick={onPreview}
          className="px-4 py-2 border border-purple-300 text-purple-700 rounded-md hover:bg-purple-50 transition-colors flex items-center justify-center gap-2 order-3 sm:order-2"
          title="Preview"
        >
          <Eye className="w-4 h-4" />
          Preview
        </button>
        <button
          onClick={onPrint}
          className="px-4 py-2 bg-sky-600 text-white rounded-md hover:bg-sky-700 transition-colors flex items-center justify-center gap-2 order-3.5 sm:order-2.5"
          title="Print (Ctrl+P)"
        >
          <Printer className="w-4 h-4" />
          Print
        </button>
<div className="relative order-1 sm:order-3 flex">
          <button
            onClick={() => onExportPDF(['original'])}
            className="flex-1 px-4 py-2 bg-green-600 text-white rounded-l-md hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
            title="Export PDF – Original for Recipient (Ctrl+E)"
          >
            <FileDown className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={() => setCopyMenu(v => !v)}
            className="px-2 py-2 bg-green-700 text-white rounded-r-md hover:bg-green-800 border-l border-green-500"
            aria-label="More PDF copy options"
            title="Choose copy (CGST Rule 48)"
          >▾</button>
          {copyMenu && (
            <div className="absolute bottom-full right-0 mb-1 w-64 bg-white border border-slate-200 rounded-lg shadow-lg z-20 py-1 text-sm">
              <div className="px-3 py-1.5 text-xs text-slate-500">Download copy (CGST Rule 48) — 1 file</div>
              {[
                [['original'], 'Original for Recipient'],
                [['transporter'], 'Duplicate for Transporter'],
                [['supplier'], 'Triplicate for Supplier'],
                [['original', 'transporter', 'supplier'], 'All 3 copies (one PDF)'],
              ].map(([c, label]) => (
                <button key={label} onClick={() => { setCopyMenu(false); onExportPDF(c); }}
                  className={`w-full text-left px-3 py-2 hover:bg-green-50 ${c.length > 1 ? 'font-semibold border-t border-slate-100' : ''}`}>{label}</button>
              ))}
            </div>
          )}
        </div>
        {isExisting && invoice.status === 'Draft' && onFinalizeDraft && (
          <button
            onClick={onFinalizeDraft}
            disabled={isDuplicateInvoiceNumber}
            className="px-4 py-2 border border-emerald-600 text-emerald-700 rounded-md hover:bg-emerald-50 transition-colors flex items-center justify-center gap-2 order-4 disabled:opacity-50"
            title="Mark this draft as Unpaid, Paid or record a payment"
          >
            Finalize Invoice
          </button>
        )}
        <button
          onClick={onSave}
          disabled={isDuplicateInvoiceNumber}
          className={`px-4 py-2 rounded-md flex items-center justify-center gap-2 order-4 transition-colors ${
            isDuplicateInvoiceNumber
              ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
          title={isDuplicateInvoiceNumber ? 'Fix duplicate invoice number to save' : 'Save (Ctrl+S)'}
        >
          <Save className="w-4 h-4" />
          {isExisting ? 'Save Changes' : 'Save Invoice'}
        </button>
      </div>
    </div>
  );
}
