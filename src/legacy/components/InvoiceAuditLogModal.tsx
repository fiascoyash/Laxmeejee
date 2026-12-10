import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { INVOICE_AUDIT_LABELS, type InvoiceAuditChange, type InvoiceAuditEntry } from '../utils/invoiceAudit';

const MONEY_FIELDS = /(unitPrice|grandTotal|totalAmount|totalCgst|totalSgst|roundOff|amountPaid|amount)$/;
const money = (field: string, value: string) => MONEY_FIELDS.test(field) && value !== '' && !Number.isNaN(Number(value))
  ? `₹${Number(value).toLocaleString('en-IN')}` : value;

function paymentLine(raw: string | null, verb: string) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as { amount?: number; mode?: string; reference?: string; notes?: string };
    return [`${verb} ₹${Number(p.amount ?? 0).toLocaleString('en-IN')}`, p.mode && p.mode.replace(/_/g, ' '),
      p.reference && `Ref: ${p.reference}`, p.notes].filter(Boolean).join(' · ');
  } catch { return `${verb} ${raw}`; }
}

/** Turns raw field diffs into short plain sentences, describing only what changed. */
export function describeChanges(changes: InvoiceAuditChange[]): string[] {
  const addedOrRemovedItems = new Map<string, 'added' | 'removed'>();
  for (const c of changes) if (c.field.endsWith('.__present')) {
    if (c.before === null) addedOrRemovedItems.set(c.field.replace('.__present', ''), 'added');
    else if (c.after === null) addedOrRemovedItems.set(c.field.replace('.__present', ''), 'removed');
  }
  const lines: string[] = [];
  for (const c of changes) {
    if (c.field === 'payment') { const l = paymentLine(c.after ?? c.before, c.after ? 'Received' : 'Removed payment of'); if (l) lines.push(l); continue; }
    if (c.field.endsWith('.__position')) continue;
    if (c.field.endsWith('.__present')) {
      const kind = addedOrRemovedItems.get(c.field.replace('.__present', ''));
      if (kind) lines.push(`${kind === 'added' ? 'Added item' : 'Removed item'} ${c.after ?? c.before}`);
      continue;
    }
    const itemKey = [...addedOrRemovedItems.keys()].find(k => c.field.startsWith(`${k}.`));
    if (itemKey) continue; // whole item added/removed: one line is enough
    const label = c.label.replace(/^Item \d+: /, '').replace(' / ', ' – ');
    const before = c.before === null ? null : money(c.field, c.before);
    const after = c.after === null ? null : money(c.field, c.after);
    if (before === null) lines.push(`Set ${label} to ${after}`);
    else if (after === null) lines.push(`Cleared ${label} (was ${before})`);
    else lines.push(`Changed ${label} from ${before} to ${after}`);
  }
  return lines;
}

export function InvoiceAuditLogModal({ entries, invoiceId, invoiceNumber, onClose }: {
  entries: InvoiceAuditEntry[]; invoiceId?: string; invoiceNumber?: string; onClose: () => void;
}) {
  const [selection, setSelection] = useState(invoiceId ?? 'all');
  const options = new Map(entries.map(entry => [entry.invoiceId, entry.invoiceNumber]));
  const visible = entries.filter(entry => selection === 'all' || entry.invoiceId === selection);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="sm:max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
      <DialogHeader>
        <DialogTitle>Invoice history{invoiceNumber ? `: ${invoiceNumber}` : ''}</DialogTitle>
        <DialogDescription>Everything done on this bill, newest first. Entries cannot be deleted.</DialogDescription>
      </DialogHeader>
      {!invoiceId && <label className="text-sm">Invoice
        <select aria-label="Audit invoice" className="ml-2 rounded-md border bg-background p-2 max-w-full" value={selection} onChange={e => setSelection(e.target.value)}>
          <option value="all">All invoices (including deleted drafts)</option>
          {[...options].map(([id, number]) => <option key={id} value={id}>{number}</option>)}
        </select>
      </label>}
      <ol className="flex-1 overflow-y-auto min-h-0 pr-2 border-l ml-2">
        {!visible.length && <li className="text-sm text-muted-foreground py-6 pl-4">No recorded changes yet.</li>}
        {[...visible].reverse().map(entry => {
          const lines = entry.event === 'created' ? [] : describeChanges(entry.changes);
          return <li key={entry.id} className="relative pl-5 pb-5">
            <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-baseline">
              <p className="font-medium text-sm truncate">{INVOICE_AUDIT_LABELS[entry.event]}{!invoiceId && <span className="text-muted-foreground font-normal"> · {entry.invoiceNumber}</span>}</p>
              <time className="text-xs text-muted-foreground shrink-0" dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time>
            </div>
            {lines.length > 0 && <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
              {lines.map((line, i) => <li key={i} className="break-words">• {line}</li>)}
            </ul>}
          </li>;
        })}
      </ol>
      <p className="text-[11px] text-muted-foreground">History starts from this update and is stored on this device.</p>
    </DialogContent>
  </Dialog>;
}
