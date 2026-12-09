import type { CompanyProfile, Customer, Product, Quotation, TemplateSettings, Invoice } from '../types';
import { invoiceDocumentLabel } from '../utils/invoiceLifecycle';
import { UNIT_OPTIONS } from '../types';
import { calculateProductAmount, numberToWords } from '../utils/storage';
import { getComplianceItemsForDocument } from '../utils/complianceDisplay';

interface Props {
  company: CompanyProfile; customer: Customer; quotation: Quotation; products: Product[];
  settings: TemplateSettings; docType: 'invoice' | 'quotation'; docNumber: string; date: string;
  totalTaxable: number; totalCgst: number; totalSgst: number; roundOff: number; grandTotal: number;
  invoice?: Invoice;
  showGst: boolean; visible: (key: string) => boolean;
}
const money = (value: number) => value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function TechPosReceipt(p: Props) {
  const { company, customer, quotation, products, settings } = p;
  return <article className="tech-receipt" id="document-renderer-root">
    <header>
      {company.logo && <img className="tech-receipt-logo" src={company.logo} alt={company.companyName} />}
      <h1>{company.companyName || 'Company Name'}</h1>
      <p>{company.address}</p>
      {settings.showGstin && company.gstNumber && <p>GSTIN: {company.gstNumber}</p>}
      {getComplianceItemsForDocument(company, p.docType).map(item => <p key={item.label}>{item.label}: {item.value}</p>)}
      {settings.showPhone && company.phone && <p>{company.phone}</p>}
      <h2>{invoiceDocumentLabel(p.docType, p.invoice, company.gstNumber || '')}</h2>
      {p.docType === 'invoice' && <p>{p.invoice?.status === 'Draft' ? 'DRAFT - NOT VALID FOR PAYMENT' : p.invoice?.status === 'Cancelled' ? 'CANCELLED - NOT VALID FOR PAYMENT' : 'ORIGINAL FOR RECIPIENT'}</p>}
    </header>
    <section className="tech-receipt-meta">
      <div><span>{p.docType === 'invoice' ? 'Invoice No.' : 'Quotation No.'}</span><strong>{p.docNumber}</strong></div>
      <div><span>Date</span><strong>{p.date}</strong></div>
      <div><span>Bill to</span><strong>{customer.name || 'Walk-in customer'}</strong></div>
      {customer.billingAddress && <p>{customer.billingAddress}</p>}
      {customer.gstNumber && <p>GSTIN: {customer.gstNumber}</p>}
    </section>
    <section className="tech-receipt-items">
      <div className="tech-receipt-row"><strong>ITEM / QTY × RATE</strong><strong>AMOUNT</strong></div>
      {products.map(product => <div className="tech-receipt-item" key={product.id}>
        <div className="tech-receipt-row"><strong>{product.name}</strong><strong>{money(calculateProductAmount(product))}</strong></div>
        <p>{product.quantity}{p.visible('quantityUnit') ? ` ${UNIT_OPTIONS.find(unit => unit.value === product.unit)?.label || 'Pc'}` : ''} × {money(product.unitPrice)}
          {p.visible('discount') && (product.discount ?? 0) > 0 && ` · Disc ${product.discount}%`}</p>
        {p.visible('hsnSacCode') && product.hsnSacCode && <p>HSN: {product.hsnSacCode}{p.showGst ? ` · GST ${product.gstPercent}%` : ''}</p>}
        {p.visible('description') && product.description && <p>{product.description}</p>}
      </div>)}
    </section>
    <section className="tech-receipt-totals">
      <div><span>Sub Total</span><span>{money(p.totalTaxable)}</span></div>
      {p.showGst && <><div><span>CGST</span><span>{money(p.totalCgst)}</span></div><div><span>SGST</span><span>{money(p.totalSgst)}</span></div></>}
      {p.roundOff !== 0 && <div><span>Round Off</span><span>{money(p.roundOff)}</span></div>}
      <div className="tech-receipt-grand"><strong>TOTAL</strong><strong>Rs. {money(p.grandTotal)}</strong></div>
      <p>{numberToWords(p.grandTotal)}</p>
    </section>
    {settings.showNotes && <section><p>{quotation.notes || 'Thank you for your business!'}</p></section>}
    {settings.showBankDetails && <section><strong>Bank Details</strong><p>{company.bankName}</p><p>A/c: {company.bankAccount}</p><p>IFSC: {company.bankIfsc}</p></section>}
    {settings.showPaymentQr && quotation.paymentQr && <section className="tech-receipt-payment"><img src={quotation.paymentQr} alt="Payment QR code" /><p>Scan to Pay</p></section>}
    {settings.showSignature && <section className="tech-receipt-payment">{(quotation.signature || company.signature) && <img src={quotation.signature || company.signature} alt="Signature" />}<p>Authorised Signatory</p></section>}
    {settings.showTermsConditions && <section><p>{quotation.terms || 'Goods once sold will not be taken back or exchanged.'}</p></section>}
    <footer><strong>THANK YOU · VISIT AGAIN</strong>{settings.showHisaabooBranding !== false && <p>Hisaaboo</p>}</footer>
  </article>;
}