import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { INVOICE_AUDIT_LABELS, type InvoiceAuditEntry } from '../utils/invoiceAudit';

export function InvoiceAuditLogModal({ entries, invoiceId, invoiceNumber, onClose }: {
  entries: InvoiceAuditEntry[]; invoiceId?: string; invoiceNumber?: string; onClose: () => void;
}) {
  const [selection, setSelection] = useState(invoiceId ?? 'all');
  const options = new Map(entries.map(entry => [entry.invoiceId, entry.invoiceNumber]));
  const visible = entries.filter(entry => selection === 'all' || entry.invoiceId === selection);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="sm:max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden">
      <DialogHeader>
        <DialogTitle>Invoice audit log{invoiceNumber ? `: ${invoiceNumber}` : ''}</DialogTitle>
        <DialogDescription>Read-only history. Changes cannot be deleted or restored here. New corrections create new entries.</DialogDescription>
      </DialogHeader>
      <p className="text-xs text-muted-foreground">Tracking starts with this update; earlier edits cannot be recovered. Times use this device’s clock. Editor identity is not recorded. Browser storage is not tamper-proof.</p>
      {!invoiceId && <label className="text-sm">Invoice
        <select aria-label="Audit invoice" className="ml-2 rounded-md border bg-background p-2 max-w-full" value={selection} onChange={e => setSelection(e.target.value)}>
          <option value="all">All invoices (including deleted drafts)</option>
          {[...options].map(([id, number]) => <option key={id} value={id}>{number}</option>)}
        </select>
      </label>}
      <div className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-2">
        {!visible.length && <p className="text-sm text-muted-foreground py-6">No recorded changes yet. Your next saved change will appear here.</p>}
        {[...visible].reverse().map(entry => <article key={entry.id} className="rounded-lg border bg-card p-4 space-y-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-start">
            <div className="min-w-0"><h3 className="font-semibold">{INVOICE_AUDIT_LABELS[entry.event]}</h3><p className="text-xs text-muted-foreground break-all">{entry.invoiceNumber} · {entry.changes.length} field changes</p></div>
            <time className="text-xs text-muted-foreground" dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleString('en-IN')}</time>
          </div>
          {entry.changes.map((change, index) => <div key={`${change.field}-${index}`} className="border-t pt-2 text-sm">
            <p className="font-medium break-words">{change.label}</p>
            <div className="grid sm:grid-cols-2 gap-2 mt-1">
              <div className="bg-muted rounded p-2 min-w-0"><span className="text-xs text-muted-foreground">Before</span><p className="whitespace-pre-wrap break-words">{change.before ?? 'Not set / not present'}</p></div>
              <div className="bg-muted rounded p-2 min-w-0"><span className="text-xs text-muted-foreground">After</span><p className="whitespace-pre-wrap break-words">{change.after ?? 'Cleared / removed'}</p></div>
            </div>
          </div>)}
        </article>)}
      </div>
    </DialogContent>
  </Dialog>;
}
