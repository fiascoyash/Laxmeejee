import { Button } from '@/components/ui/button';
import { itemsTotal, pricingUnit, spotActivities, timeCharge, type Station, type TabItem } from '@/lib/clubSessions';
import type { ProductCatalogItem } from '../../types';
export type CheckIn = { service: string; minutes: string; mode?: 'open' | 'planned'; quantities: Record<string, string> };
export const emptyCheckIn = (): CheckIn => ({ service: '', minutes: '', quantities: {} });
export function checkInItems(value: CheckIn, catalog: ProductCatalogItem[]): TabItem[] {
  return catalog.filter(p => Number(value.quantities[p.id]) > 0).map(p => ({ id: crypto.randomUUID(), productId: p.id, name: p.name, qty: Number(value.quantities[p.id]), price: p.priceIncludesGst === false ? Math.round(p.sellingPrice * (1 + p.gstPercent / 100) * 100) / 100 : p.sellingPrice, gstPercent: p.gstPercent }));
}
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
export function SessionStartFields({ station, catalog, value, onChange }: { station: Station; catalog: ProductCatalogItem[]; value: CheckIn; onChange: (v: CheckIn) => void }) {
  const products = [...catalog].sort((a,b) => Number((station.addonIds ?? []).includes(b.id)) - Number((station.addonIds ?? []).includes(a.id)));
  const items = checkInItems(value, catalog);
  const charge = timeCharge(station, Number(value.minutes || 0) * 60000);
  return <div className="space-y-4">
    <fieldset><legend className="text-sm font-medium">Choose activity or service</legend><div className="mt-2 flex flex-wrap gap-2">{spotActivities(station).map(a => <Button key={a} type="button" size="sm" variant={value.service === a ? 'default' : 'outline'} aria-pressed={value.service === a} onClick={() => onChange({ ...value, service: a })}>{a}</Button>)}</div><label className="mt-2 block text-sm">Selected service / custom service<input className={field} maxLength={80} placeholder="Choose above or type your service (optional)" value={value.service} onChange={e => onChange({ ...value, service: e.target.value })} /></label></fieldset>
    <label className="block text-sm">Duration<select className={field} value={value.mode === 'planned' && !value.minutes ? 'custom' : ['', '15','30','45','60','120'].includes(value.minutes) ? value.minutes : 'custom'} onChange={e => onChange({ ...value, mode: e.target.value ? 'planned' : 'open', minutes: e.target.value === 'custom' ? '90' : e.target.value })}><option value="">Open duration — running clock</option>{[15,30,45,60,120].map(n => <option key={n} value={n}>{n} minutes</option>)}<option value="custom">Custom duration</option></select></label>
    {(value.mode === 'planned' || value.minutes) && <label className="block text-sm">Planned minutes<input className={field} type="number" min="1" max="1440" step="1" required value={value.minutes} onChange={e => onChange({ ...value, minutes: e.target.value })} /></label>}
    <p className="text-xs text-slate-500">{station.pricingType === 'fixed' ? `₹${station.ratePerHour} / ${pricingUnit(station)} stays fixed while the timer runs.` : 'Charges update automatically using minimum time and billing blocks. Planned duration is a target; overtime continues at the same rate.'}</p>
    <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">Add items upfront (optional)</summary><div className="mt-2 max-h-48 space-y-2 overflow-y-auto">{products.length ? products.map(p => <label key={p.id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2 text-sm"><span>{p.name}{station.addonIds?.includes(p.id) ? ' · Spot add-on' : ''}</span><input className={field} aria-label={`Upfront quantity for ${p.name}`} placeholder="0" type="number" min="0" max="100" step="1" value={value.quantities[p.id] ?? ''} onChange={e => onChange({ ...value, quantities: { ...value.quantities, [p.id]: e.target.value } })} /></label>) : <p className="text-sm text-slate-500">Add products to your catalogue to offer upfront items.</p>}</div></details>
    <div className="rounded-xl bg-slate-50 p-3 text-sm" role="status"><p>{value.minutes ? 'Estimated service charge' : 'Starting service charge'}: ₹{charge.toFixed(2)}</p><p>Upfront add-ons: ₹{itemsTotal(items).toFixed(2)}</p><p className="font-bold">{value.minutes ? 'Estimated total' : 'Starting total'}: ₹{(charge + itemsTotal(items)).toFixed(2)}</p></div>
  </div>;
}
