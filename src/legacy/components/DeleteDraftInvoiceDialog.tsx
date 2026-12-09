import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function DeleteDraftInvoiceDialog({ count, onClose, onConfirm }: {
  count: number; onClose: () => void; onConfirm: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirm = () => {
    if (busy) return;
    setBusy(true);
    try { onConfirm(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Draft deletion could not be completed.'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{count === 1 ? 'Delete draft invoice?' : `Delete ${count} draft invoices?`}</DialogTitle>
        <DialogDescription>Only drafts can be deleted. Issued invoices must be cancelled instead. Deletion permanently removes the selected drafts and their payment records. This cannot be undone.</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={busy} autoFocus>Keep drafts</Button>
        <Button variant="destructive" onClick={confirm} disabled={busy}>Delete {count === 1 ? 'draft' : 'drafts'}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}