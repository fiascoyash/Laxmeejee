// @ts-nocheck -- legacy area, loosely typed
import { GST_SLABS } from '../utils/pricing';
import { useState } from 'react';
import { Trash2, Download, Percent, Tag, X, AlertTriangle } from 'lucide-react';
import { adjustPrice, applyToSelected, downloadCatalogCsv } from '../utils/catalogBulk';

type Dialog = null | 'delete' | 'gst' | 'category' | 'price' | 'deleteAll';
const GST = GST_SLABS;


export function CatalogBulkBar({ catalog, selected, categories, onSave, onClear }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [gst, setGst] = useState(18);
  const [category, setCategory] = useState('');
  const [field, setField] = useState('sellingPrice');
  const [mode, setMode] = useState('percent');
  const [amount, setAmount] = useState('');
  const count = selected.size;
  const close = () => { setDialog(null); setAmount(''); setCategory(''); };
  const commit = (next) => { onSave(next); onClear(); close(); };
  const selectedItems = () => catalog.filter(p => selected.has(p.id));
  const amt = Number(amount);
  const sample = selectedItems()[0];

  return (
    <>
      {count > 0 && (
        <div role="toolbar" aria-label="Bulk actions" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm">
          <span className="font-medium mr-2">{count} selected</span>
          <button onClick={() => setDialog('gst')} className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 flex items-center gap-1"><Percent className="w-3.5 h-3.5" />GST rate</button>
          <button onClick={() => setDialog('category')} className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 flex items-center gap-1"><Tag className="w-3.5 h-3.5" />Category</button>
          <button onClick={() => setDialog('price')} className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20">Adjust price</button>
          <button onClick={() => downloadCatalogCsv(selectedItems(), `products-selected-${new Date().toISOString().slice(0, 10)}.csv`)} className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 flex items-center gap-1"><Download className="w-3.5 h-3.5" />Export</button>
          <button onClick={() => setDialog('delete')} className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" />Delete</button>
          <button onClick={onClear} className="ml-auto p-1 rounded hover:bg-white/10" aria-label="Clear selection"><X className="w-4 h-4" /></button>
        </div>
      )}

      {dialog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={close}>
          <div role="dialog" aria-modal="true" className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
            {dialog === 'delete' && (<>
              <h4 className="font-semibold text-slate-800">Delete {count} product{count > 1 ? 's' : ''}?</h4>
              <p className="text-sm text-slate-600">This removes them from your catalogue. Past invoices are not changed.</p>
              <Actions onCancel={close} danger label="Delete" onOk={() => commit(catalog.filter(p => !selected.has(p.id)))} />
            </>)}
            {dialog === 'gst' && (<>
              <h4 className="font-semibold text-slate-800">Set GST rate for {count} products</h4>
              <div className="flex flex-wrap gap-2">{GST.map(r => (
                <button key={r} onClick={() => setGst(r)} className={`px-3 py-1.5 rounded border text-sm ${gst === r ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300'}`}>{r}%</button>
              ))}</div>
              <Actions onCancel={close} label="Apply" onOk={() => commit(applyToSelected(catalog, selected, () => ({ gstPercent: gst })))} />
            </>)}
            {dialog === 'category' && (<>
              <h4 className="font-semibold text-slate-800">Move {count} products to a category</h4>
              <label className="block text-sm text-slate-600">Category
                <input list="bulk-cats" value={category} onChange={e => setCategory(e.target.value)} placeholder="Pick or type a new category" className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md" />
              </label>
              <datalist id="bulk-cats">{categories.map(c => <option key={c} value={c} />)}</datalist>
              <Actions onCancel={close} label="Apply" disabled={!category.trim()} onOk={() => commit(applyToSelected(catalog, selected, () => ({ category: category.trim() })))} />
            </>)}
            {dialog === 'price' && (<>
              <h4 className="font-semibold text-slate-800">Adjust price for {count} products</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <select value={field} onChange={e => setField(e.target.value)} className="px-2 py-2 border border-slate-300 rounded-md">
                  <option value="sellingPrice">Selling price</option><option value="purchasePrice">Purchase price</option>
                </select>
                <select value={mode} onChange={e => setMode(e.target.value)} className="px-2 py-2 border border-slate-300 rounded-md">
                  <option value="percent">By %</option><option value="fixed">By ₹ amount</option>
                </select>
              </div>
              <label className="block text-sm text-slate-600">Change (use minus to lower, e.g. -5)
                <input type="number" value={amount} onChange={e => setAmount(e.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md" />
              </label>
              {sample && amount !== '' && Number.isFinite(amt) && (
                <p className="text-xs text-slate-500">Example: {sample.name} Rs. {sample[field] || 0} → Rs. {adjustPrice(sample[field], { field, mode, amount: amt })}</p>
              )}
              <Actions onCancel={close} label="Apply" disabled={amount === '' || !Number.isFinite(amt) || amt === 0}
                onOk={() => commit(applyToSelected(catalog, selected, p => ({ [field]: adjustPrice(p[field], { field, mode, amount: amt }) })))} />
            </>)}
          </div>
        </div>
      )}
    </>
  );
}

export function DeleteAllProducts({ catalog, onSave }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  if (catalog.length === 0) return null;
  const close = () => { setOpen(false); setTyped(''); };
  return (
    <>
      <button onClick={() => setOpen(true)} className="px-3 py-2 border border-red-300 text-red-700 rounded-md hover:bg-red-50 flex items-center gap-2 text-sm">
        <Trash2 className="w-4 h-4" />Delete All
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={close}>
          <div role="dialog" aria-modal="true" className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <h4 className="font-semibold text-red-700 flex items-center gap-2"><AlertTriangle className="w-5 h-5" />Delete all {catalog.length} products?</h4>
            <p className="text-sm text-slate-600">Your whole catalogue will be emptied. Export a CSV backup first if you may need it. Type <strong>DELETE</strong> to confirm.</p>
            <input aria-label="Type DELETE to confirm" value={typed} onChange={e => setTyped(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md" />
            <Actions onCancel={close} danger label="Delete everything" disabled={typed !== 'DELETE'} onOk={() => { onSave([]); close(); }} />
          </div>
        </div>
      )}
    </>
  );
}

function Actions({ onCancel, onOk, label, danger = false, disabled = false }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button onClick={onCancel} className="px-3 py-2 text-sm rounded-md border border-slate-300 hover:bg-slate-50">Cancel</button>
      <button onClick={onOk} disabled={disabled} className={`px-3 py-2 text-sm rounded-md text-white disabled:opacity-40 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>{label}</button>
    </div>
  );
}
