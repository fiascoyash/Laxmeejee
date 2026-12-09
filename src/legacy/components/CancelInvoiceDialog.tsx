import { useState } from 'react';
import type { Invoice } from '../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

type CancellationInput = Pick<NonNullable<Invoice['cancellation']>, 'reason' | 'restoreStock' | 'paymentResolution' | 'paymentNote'>;
export function CancelInvoiceDialog({ invoice, receivedAmount, onClose, onConfirm }: {
  invoice: Invoice; receivedAmount: number; onClose: () => void; onConfirm: (input: CancellationInput) => void;
}) {
  const [reason, setReason] = useState('');
  const [restoreStock, setRestoreStock] = useState(true);
  const [paymentResolution, setResolution] = useState<CancellationInput['paymentResolution']>(receivedAmount > 0 ? 'refund_pending' : 'none');
  const [paymentNote, setPaymentNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    try { onConfirm({ reason, restoreStock, paymentResolution, paymentNote }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Cancellation could not be saved.'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader><DialogTitle>Cancel invoice {invoice.invoiceNumber}</DialogTitle>
        <DialogDescription>The invoice number and payment history stay on record. This cannot be undone. Cancelled invoices are excluded from sales and GST totals.</DialogDescription></DialogHeader>
      <label className="grid gap-2 text-sm">Cancellation reason (required)
        <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={1000} className="border rounded-md p-2" rows={3} />
      </label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={restoreStock} onChange={e => setRestoreStock(e.target.checked)} /> Restore stock to inventory</label>
      <p className="text-xs text-muted-foreground">Uncheck if goods are damaged or will not return to saleable stock.</p>
      {receivedAmount > 0 && <>
        <p className="text-sm font-medium">Already received: ₹{receivedAmount.toLocaleString('en-IN')}</p>
        <label className="grid gap-2 text-sm">Payment resolution
          <select value={paymentResolution} onChange={e => setResolution(e.target.value as CancellationInput['paymentResolution'])} className="border rounded-md p-2">
            <option value="refund_pending">Refund pending</option><option value="refunded_externally">Refunded outside Hisaaboo</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm">Refund reference / note {paymentResolution === 'refunded_externally' ? '(required)' : '(optional)'}
          <input value={paymentNote} onChange={e => setPaymentNote(e.target.value)} maxLength={1000} className="border rounded-md p-2" />
        </label>
        <p className="text-xs text-muted-foreground">This records your decision only. Hisaaboo does not send or verify a refund.</p>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose} disabled={busy}>Keep invoice</Button><Button variant="destructive" onClick={confirm} disabled={busy || !reason.trim()}>Confirm cancellation</Button></div>
    </DialogContent>
  </Dialog>;
}