import { useState } from 'react';
import { ImagePlus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KIND_LABEL, MAX_SPOT_PHOTOS, spotActivities, spotImages, type Station, type StationKind } from '@/lib/clubSessions';
import type { ProductCatalogItem } from '../../types';

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const NUMS = [['Price per hour (₹)', 'ratePerHour', '0.01'], ['Minimum minutes', 'minMinutes', '1'], ['Billing block (minutes)', 'blockMinutes', '1'], ['GST included (%)', 'gstPercent', '0.01']] as const;
type NumKey = typeof NUMS[number][1];

/** Shrinks a photo to a small JPEG data URL so it fits inside the spot record. */
async function thumbnail(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, 480 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  } finally { URL.revokeObjectURL(url); }
}

export function SpotForm({ initial, catalog, busy, error, onSubmit, onDelete }: {
  initial: Station; catalog: ProductCatalogItem[]; busy: boolean; error: string; onDelete?: () => void;
  onSubmit: (station: Station, newProducts: ProductCatalogItem[]) => void;
}) {
  const [spot, setSpot] = useState<Station>(initial);
  // Numbers are edited as text so backspace can fully clear a field.
  const [nums, setNums] = useState<Record<NumKey, string>>(() => ({
    ratePerHour: initial.ratePerHour ? String(initial.ratePerHour) : '', minMinutes: initial.minMinutes ? String(initial.minMinutes) : '',
    blockMinutes: String(initial.blockMinutes || 1), gstPercent: initial.gstPercent ? String(initial.gstPercent) : '',
  }));
  const [addons, setAddons] = useState<string[]>(initial.addonIds ?? []);
  const [fresh, setFresh] = useState<ProductCatalogItem[]>([]);
  const [newName, setNewName] = useState(''); const [newPrice, setNewPrice] = useState('');
  const [localError, setLocalError] = useState('');
  const [acts, setActs] = useState<string[]>(() => spotActivities(initial));
  const [actText, setActText] = useState('');
  const [photos, setPhotos] = useState<string[]>(() => spotImages(initial));
  function addActivity() {
    const v = actText.trim().slice(0, 60);
    if (v && !acts.some(a => a.toLowerCase() === v.toLowerCase()) && acts.length < 20) setActs([...acts, v]);
    setActText('');
  }
  const [confirmDelete, setConfirmDelete] = useState(false);

  function addNew() {
    const price = Number(newPrice);
    if (!newName.trim() || !Number.isFinite(price) || price <= 0) { setLocalError('Enter an add-on name and a price above 0.'); return; }
    const p: ProductCatalogItem = { id: crypto.randomUUID(), name: newName.trim(), category: 'Add-ons', unit: 'piece', purchasePrice: 0, sellingPrice: price, gstPercent: 0, priceIncludesGst: true, hsnSacCode: '', stockQuantity: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setFresh(f => [...f, p]); setAddons(a => [...a, p.id]); setNewName(''); setNewPrice(''); setLocalError('');
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = (k: NumKey) => nums[k].trim() === '' ? 0 : Number(nums[k]);
    const activities = actText.trim() && !acts.includes(actText.trim()) ? [...acts, actText.trim().slice(0, 60)] : acts;
    onSubmit({ ...spot, name: spot.name.trim(), activities: activities.length ? activities : undefined, title: activities.join(' · ').slice(0, 80) || undefined,
      images: photos.length ? photos : undefined, image: photos[0], category: spot.category?.trim() || undefined, description: spot.description?.trim() || undefined,
      ratePerHour: n('ratePerHour'), minMinutes: n('minMinutes'), blockMinutes: n('blockMinutes'), gstPercent: n('gstPercent'), addonIds: addons }, fresh);
  }
  const all = [...catalog, ...fresh];
  return <form onSubmit={submit} className="space-y-4">
    <label className="block text-sm">Spot name<input className={field} required maxLength={80} value={spot.name} onChange={e => setSpot({ ...spot, name: e.target.value })} placeholder="e.g. Table 1, PC 1, Chair 1, Washing Tunnel 1" /></label>
    <div className="text-sm"><label htmlFor="spot-activity">Activities or services</label>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2"><input id="spot-activity" className={field} maxLength={60} value={actText} onChange={e => setActText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addActivity(); } }} placeholder="e.g. GTA VI, FIFA 24, Haircut, Foam Wash" /><Button type="button" variant="outline" onClick={addActivity} disabled={!actText.trim()}><Plus className="mr-1 h-4 w-4" />Add</Button></div>
      <span className="mt-1 block text-xs text-slate-500">Add each game or service one by one. They show as badges on your shop page.</span>
      {acts.length > 0 && <ul aria-label="Added activities" className="mt-2 flex flex-wrap gap-1.5">{acts.map(a => <li key={a} className="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-xs font-medium text-slate-800"><span className="truncate">{a}</span><button type="button" aria-label={`Remove ${a}`} onClick={() => setActs(acts.filter(x => x !== a))} className="rounded-full p-0.5 hover:bg-slate-200"><X className="h-3 w-3" /></button></li>)}</ul>}
    </div>
    <label className="block text-sm">Category<select className={field} value={spot.kind} onChange={e => setSpot({ ...spot, kind: e.target.value as StationKind })}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
    <label className="block text-sm">Custom category (optional)<input className={field} maxLength={60} value={spot.category ?? ''} onChange={e => setSpot({ ...spot, category: e.target.value })} placeholder="e.g. VR Lounge, Foam Wash, Study Pod" /><span className="mt-1 block text-xs text-slate-500">Shown on your shop page instead of the category above.</span></label>
    <div className="text-sm"><p>Photos <span className="text-xs text-slate-500">({photos.length}/{MAX_SPOT_PHOTOS}, shown as a slideshow)</span></p>
      <div className="mt-1 flex flex-wrap gap-2">
        {photos.map((src, i) => <div key={i} className="relative"><img src={src} alt={`Spot photo ${i + 1}`} className="size-16 rounded-lg object-cover" /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((_, k) => k !== i))} className="absolute -right-2 -top-2 rounded-full bg-white p-0.5 shadow"><X className="h-3 w-3" /></button></div>)}
        {photos.length < MAX_SPOT_PHOTOS && <label className="grid size-16 cursor-pointer place-items-center rounded-lg border border-dashed border-slate-300 text-slate-400 hover:bg-slate-50" aria-label="Add photos"><ImagePlus className="h-5 w-5" /><input type="file" accept="image/*" multiple className="sr-only" onChange={async e => { const files = Array.from(e.target.files ?? []).slice(0, MAX_SPOT_PHOTOS - photos.length); e.target.value = ''; try { const out = await Promise.all(files.map(thumbnail)); setPhotos(p => [...p, ...out].slice(0, MAX_SPOT_PHOTOS)); } catch { setLocalError('That photo could not be read.'); } }} /></label>}
      </div>
    </div>
    <label className="block text-sm">Description<textarea className={field} rows={2} maxLength={240} value={spot.description ?? ''} onChange={e => setSpot({ ...spot, description: e.target.value })} placeholder="e.g. 65-inch 4K TV, 2 controllers, AC room" /></label>
    <label className="block text-sm">Pricing model<select className={field} value={spot.pricingType ?? 'hourly'} onChange={e => setSpot({ ...spot, pricingType: e.target.value as 'hourly' | 'fixed' })}><option value="hourly">Hourly rate — automatic time billing</option><option value="fixed">Fixed / flat fee — per service</option></select></label>
    {spot.pricingType === 'fixed' && <label className="block text-sm">Price unit<input className={field} maxLength={30} value={spot.priceUnit ?? ''} placeholder="service, wash, haircut, session" onChange={e => setSpot({ ...spot, priceUnit: e.target.value })} /><span className="text-xs text-slate-500">One flat charge. The clock tracks duration without increasing the service fee.</span></label>}
    <div className="grid grid-cols-2 gap-3">{NUMS.filter(([, key]) => spot.pricingType !== 'fixed' || (key !== 'minMinutes' && key !== 'blockMinutes')).map(([label, key, step]) => <label key={key} className="block text-sm">{key === 'ratePerHour' && spot.pricingType === 'fixed' ? 'Fixed fee (₹)' : label}<input className={field} type="number" inputMode="decimal" min="0" step={step} max={key === 'gstPercent' ? 100 : undefined} required={key === 'ratePerHour' || key === 'blockMinutes'} placeholder="0" value={nums[key]} onFocus={e => e.target.select()} onChange={e => setNums({ ...nums, [key]: e.target.value })} /></label>)}</div>
    <fieldset className="space-y-2 rounded-xl border p-3"><legend className="px-1 text-sm font-semibold">Add-ons for this spot</legend>
      <p className="text-xs text-slate-500">Drinks, snacks or extras offered here. New ones are also added to your product catalogue.</p>
      {all.length > 0 && <div className="max-h-40 space-y-1 overflow-y-auto">{all.map(p => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={addons.includes(p.id)} onChange={e => setAddons(a => e.target.checked ? [...a, p.id] : a.filter(x => x !== p.id))} /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="text-slate-500">₹{p.sellingPrice}</span></label>)}</div>}
      <div className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2"><input className={field} aria-label="New add-on name" placeholder="New add-on, e.g. Red Bull" value={newName} onChange={e => setNewName(e.target.value)} /><input className={field} aria-label="New add-on price" type="number" min="0" step="0.01" placeholder="₹" value={newPrice} onChange={e => setNewPrice(e.target.value)} /><Button type="button" variant="outline" size="icon" aria-label="Add new add-on" onClick={addNew}><Plus className="h-4 w-4" /></Button></div>
    </fieldset>
    {(localError || error) && <p role="alert" className="text-sm text-red-700">{localError || error}</p>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save spot'}</Button>
      {onDelete && !confirmDelete && <Button type="button" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete spot</Button>}
    </div>
    {onDelete && confirmDelete && <div role="alertdialog" aria-label="Confirm delete spot" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <p className="font-semibold">Delete {initial.name}?</p>
      <p className="mt-1 text-xs">It disappears from Live Sessions and your shop page. Past session history for this spot is removed from the list too, and its printed QR stops working.</p>
      <div className="mt-2 flex gap-2"><Button type="button" size="sm" className="bg-red-600 text-white hover:bg-red-700" disabled={busy} onClick={onDelete}>{busy ? 'Deleting…' : 'Yes, delete'}</Button><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep it</Button></div>
    </div>}
  </form>;
}
