import { useEffect, useRef, useState } from 'react';
import { Activity, Clock, Plus, Pause, Play, ShoppingBag, Square, RefreshCw, Settings2, Receipt, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { playChime } from '@/components/tenant/orderAlerts';
import { readBrochure, saveBrochure } from '@/lib/club-records';
import { clubRepository, type ClubRecord, type ClubRepository, type StationRecord, type FinishedSession } from '@/lib/club-records';
import { KIND_LABEL, formatClock, formatDuration, playedMs, pause, resume, sessionTotal, billedMinutes, newPin, type Station, type StationKind, type TabItem, type TabRequest } from '@/lib/clubSessions';
import type { ProductCatalogItem } from '../../types';
import { StationQrDialog } from './StationQrDialog';
import { SessionStartFields, emptyCheckIn, checkInItems } from './SessionStartFields';
import { pricingUnit, remainingMs } from '@/lib/clubSessions';
import { SpotForm } from './SpotForm';

const money = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const initialStation = (): Station => ({ id: crypto.randomUUID(), name: '', kind: 'other', ratePerHour: 0, minMinutes: 0, blockMinutes: 1, gstPercent: 0 });
type Action = { kind: 'start' | 'items' | 'end' | 'rates'; record: ClubRecord };
export function LiveSessions({ businessId, shopSlug, shopName, shopAccent, catalog, setup = false, repository = clubRepository, onInvoice, onAddProducts }: {
  shopAccent?: string | null | undefined;
  businessId?: string | undefined; shopSlug?: string | undefined; shopName?: string | undefined; catalog: ProductCatalogItem[]; setup?: boolean; repository?: ClubRepository;
  onInvoice: (station: Station, session: FinishedSession) => void;
  onAddProducts?: (items: ProductCatalogItem[]) => void;
}) {
  const [records, setRecords] = useState<ClubRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const revision = useRef(0);
  const mounted = useRef(true);
  const [now, setNow] = useState(Date.now());
  const [action, setAction] = useState<Action | null>(null);
  const [station, setStation] = useState<Station | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [checkIn, setCheckIn] = useState(emptyCheckIn);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemGst, setItemGst] = useState('0');
  const [productId, setProductId] = useState('');
  const [review, setReview] = useState<{ station: Station; session: FinishedSession } | null>(null);
  const [qrFor, setQrFor] = useState<Station | null>(null);
  const [filter, setFilter] = useState<'all' | 'available' | 'active' | 'paused'>('all');
  const [brochure, setBrochure] = useState({ title: '', subtitle: '', statusTitle: '' });
  const [brochureMsg, setBrochureMsg] = useState('');
  useEffect(() => { if (setup && businessId) void readBrochure(businessId).then(b => { if (b) setBrochure({ title: b.title ?? '', subtitle: b.subtitle ?? '', statusTitle: b.statusTitle ?? '' }); }); }, [setup, businessId]);
  async function submitBrochure(e: React.FormEvent) {
    e.preventDefault(); if (!businessId) return;
    setBrochureMsg('Saving…');
    try { await saveBrochure(businessId, { title: brochure.title.trim(), subtitle: brochure.subtitle.trim(), statusTitle: brochure.statusTitle.trim() }); setBrochureMsg('Saved. Your shop page shows it within a minute.'); }
    catch (err) { setBrochureMsg(err instanceof Error ? err.message : 'Could not save.'); }
  }
  // Ring the counter when a customer sends a new add-on request from their spot.
  const seenRequests = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(records.flatMap(r => (r.data.active?.requests ?? []).map(q => q.id)));
    const prev = seenRequests.current;
    if (prev && !setup && [...ids].some(id => !prev.has(id))) playChime();
    if (!loading) seenRequests.current = ids;
  }, [records, loading, setup]);
  const expired = useRef(new Set<string>());
  useEffect(() => {
    for (const r of records) { const s = r.data.active; if (s && s.pausedAt === undefined && remainingMs(s, now) !== null && remainingMs(s, now)! <= 0 && !expired.current.has(s.id)) { expired.current.add(s.id); if (!setup) playChime(); } }
  }, [records, now, setup]);
  async function reload() {
    if (!businessId || writing.current) return;
    const version = revision.current;
    try { const rows = await repository.read(businessId); if (mounted.current && !writing.current && version === revision.current) { setRecords(rows); setError(''); } }
    catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not load sessions.'); }
    finally { if (mounted.current) setLoading(false); }
  }
  useEffect(() => {
    mounted.current = true;
    setRecords([]); setLoading(!!businessId);
    void reload();
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => void reload(), 15000);
    return () => { mounted.current = false; clearInterval(timer); clearInterval(refresh); };
  }, [businessId, repository]);
  async function save(data: StationRecord, previous?: ClubRecord) {
    if (!businessId || writing.current) return false;
    writing.current = true; revision.current += 1; setBusy(true); setError('');
    try {
      const row = previous ? await repository.update(businessId, previous, data) : await repository.create(businessId, data);
      if (mounted.current) setRecords(old => [...old.filter(r => r.record_id !== row.record_id), row]);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the session.'); return false; }
    finally { writing.current = false; setBusy(false); }
  }
  function open(kind: Action['kind'], record: ClubRecord) {
    setAction({ kind, record }); setCheckIn(emptyCheckIn()); setError(''); setName(''); setPhone('');
    setItemName(''); setItemPrice(''); setItemQty('1'); setProductId(''); setItemGst('0');
    if (kind === 'rates') setStation({ ...record.data.station });
  }
  async function submitStation(station: Station, newProducts: ProductCatalogItem[]) {
    if (!station.name.trim() || !Number.isFinite(station.ratePerHour) || station.ratePerHour <= 0 || station.minMinutes < 0 || !Number.isInteger(station.minMinutes) || !Number.isInteger(station.blockMinutes) || station.blockMinutes < 1 || station.gstPercent < 0 || station.gstPercent > 100) {
      setError('Enter a spot name, a positive rate and valid whole-minute billing rules.'); return;
    }
    if (action?.record.data.active) { setError('End the active session before changing its rate.'); return; }
    const prior = action?.kind === 'rates' ? action.record : undefined;
    if (await save({ station, history: prior?.data.history ?? [] }, prior)) { if (newProducts.length) onAddProducts?.(newProducts); setStation(null); setAction(null); }
  }
  async function deleteStation() {
    const prior = action?.kind === 'rates' ? action.record : undefined;
    if (!prior || !businessId || !repository.remove || writing.current) return;
    if (prior.data.active) { setError('End the active session before deleting this spot.'); return; }
    writing.current = true; revision.current += 1; setBusy(true); setError('');
    try {
      await repository.remove(businessId, prior);
      if (mounted.current) { setRecords(old => old.filter(r => r.record_id !== prior.record_id)); setStation(null); setAction(null); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete the spot.'); }
    finally { writing.current = false; setBusy(false); }
  }
  /** Accept moves a customer's table request onto the running tab; decline drops it. */
  async function answerRequest(record: ClubRecord, req: TabRequest, accept: boolean) {
    const s = record.data.active; if (!s) return;
    const gstOf = (id: string) => catalog.find(p => p.id === id)?.gstPercent ?? 0;
    const added: TabItem[] = accept ? req.items.map(i => ({ id: crypto.randomUUID(), name: i.name, qty: i.qty, price: i.price, gstPercent: gstOf(i.productId), productId: i.productId })) : [];
    await save({ ...record.data, active: { ...s, items: [...s.items, ...added], requests: (s.requests ?? []).filter(q => q.id !== req.id) } }, record);
  }
  async function submitAction(e: React.FormEvent) {
    e.preventDefault(); if (!action) return;
    const { record, kind } = action;
    const data = record.data;
    if (kind === 'start') {
      if (data.active) { setError('This spot is already occupied.'); return; }
      if ((checkIn.mode === 'planned' || checkIn.minutes) && (!Number.isInteger(Number(checkIn.minutes)) || Number(checkIn.minutes) < 1 || Number(checkIn.minutes) > 1440)) { setError('Choose a planned duration between 1 and 1440 minutes.'); return; }
      if (!name.trim() || (phone && !/^(?:\+91[ -]?)?[6-9]\d{9}$/.test(phone.trim()))) { setError('Enter a customer name and a valid mobile number, or leave mobile blank.'); return; }
      if (await save({ ...data, active: { id: crypto.randomUUID(), stationId: data.station.id, customerName: name.trim(), phone: phone.trim(), pin: newPin(), startedAt: Date.now(), pausedMs: 0, items: checkInItems(checkIn, catalog), ...(checkIn.service.trim() ? { service: checkIn.service.trim() } : {}), ...(checkIn.minutes ? { plannedMinutes: Number(checkIn.minutes) } : {}) } }, record)) setAction(null);
    } else if (kind === 'items' && data.active) {
      if (!itemName.trim() || !Number.isFinite(Number(itemPrice)) || Number(itemPrice) < 0 || !itemPrice || !Number.isFinite(Number(itemQty)) || Number(itemQty) <= 0 || !Number.isFinite(Number(itemGst)) || Number(itemGst) < 0 || Number(itemGst) > 100) { setError('Enter an item name, price and a positive quantity.'); return; }
      const item: TabItem = { id: crypto.randomUUID(), name: itemName.trim(), price: Number(itemPrice), qty: Number(itemQty), gstPercent: Number(itemGst), ...(productId ? { productId } : {}) };
      if (await save({ ...data, active: { ...data.active, items: [...data.active.items, item] } }, record)) setAction(null);
    } else if (kind === 'end' && data.active) {
      const endedAt = Date.now();
      const session: FinishedSession = { ...data.active, endedAt, invoiceId: crypto.randomUUID(), stationSnapshot: { ...data.station } };
      if (await save({ station: data.station, history: [...data.history, session] }, record)) { setAction(null); setReview({ station: data.station, session }); }
    }
  }
  const active = records.filter(r => r.data.active);
  const paused = active.filter(r => r.data.active?.pausedAt !== undefined);
  const available = records.length - active.length;
  const total = active.reduce((sum, r) => sum + sessionTotal(r.data.station, r.data.active!, now).total, 0);
  const shown = records.filter(r => filter === 'all' || (filter === 'available' ? !r.data.active : filter === 'paused' ? r.data.active?.pausedAt !== undefined : !!r.data.active)).sort((a,b) => a.data.station.name.localeCompare(b.data.station.name, undefined, { numeric: true }));
  const history = records.flatMap(r => r.data.history.map(session => ({ station: session.stationSnapshot, session }))).sort((a,b) => b.session.endedAt - a.session.endedAt);
  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="mb-1 flex items-center gap-2 text-sm font-medium text-emerald-700"><Activity className="h-4 w-4" />Activity & sessions</div><h2 className="text-2xl font-bold text-slate-900">{setup ? 'Stations & rates' : 'Live sessions'}</h2><p className="mt-1 text-sm text-slate-500">Tables, consoles, courts, chairs — one place to run your day.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void reload()} disabled={busy || !businessId}><RefreshCw className="h-4 w-4" />Refresh</Button><Button onClick={() => { setAction(null); setStation(initialStation()); setError(''); }} disabled={busy || !businessId || loading}><Plus className="h-4 w-4" />Add spot</Button></div>
    </div>
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Tap the QR icon on any spot to print its standee. Customers scan it to see their live time and bill; your shop page shows rates and live availability. Rates and add-on prices include GST where applicable.</div>
    {setup && businessId && <form onSubmit={submitBrochure} className="space-y-3 rounded-2xl border bg-white p-4"><div><h3 className="font-semibold text-slate-900">Shop page rate card heading</h3><p className="text-xs text-slate-500">Name this section your way, e.g. "Game Rates", "Service Menu", "Wash Packages".</p></div><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Heading<input className={field} maxLength={60} value={brochure.title} onChange={e => setBrochure({ ...brochure, title: e.target.value })} placeholder="Services & rates" /></label><label className="block text-sm">Line below heading<input className={field} maxLength={140} value={brochure.subtitle} onChange={e => setBrochure({ ...brochure, subtitle: e.target.value })} placeholder="Transparent pricing with no hidden charges. All rates include GST." /></label></div><label className="block text-sm">Live status heading<input className={field} maxLength={60} value={brochure.statusTitle} placeholder="Live shop status" onChange={e => setBrochure({ ...brochure, statusTitle: e.target.value })} /></label><div className="flex items-center gap-3"><Button type="submit" size="sm">Save heading</Button>{brochureMsg && <p role="status" className="text-xs text-slate-600">{brochureMsg}</p>}</div></form>}
    {!businessId && <p role="alert" className="rounded-xl border p-4">Open this page inside your signed-in shop to manage sessions.</p>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Available', available], ['In session', active.length], ['Paused', paused.length], ['Running tabs', money(total)]].map(([label,value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 truncate text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">{value}</p></div>)}</div>
    {!setup && <div className="flex flex-wrap gap-2" aria-label="Filter spots">{(['all','available','active','paused'] as const).map(f => <Button key={f} size="sm" variant={filter === f ? 'default' : 'outline'} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'All spots' : f === 'active' ? 'In session' : f.charAt(0).toUpperCase()+f.slice(1)}</Button>)}</div>}
    {loading ? <p role="status">Loading your spots…</p> : records.length === 0 ? <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white px-5 py-12 text-center"><Activity className="mx-auto mb-4 h-10 w-10 text-emerald-600" /><h3 className="text-lg font-semibold">Your floor starts here</h3><p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Add your first table, console, court or service spot. Set your own rate, minimum time and billing block.</p><Button className="mt-5" disabled={!businessId} onClick={() => setStation(initialStation())}><Plus className="h-4 w-4" />Add your first spot</Button></div> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map(record => {
      const { station: st, active: s } = record.data;
      const isPaused = s?.pausedAt !== undefined;
      const cost = s ? sessionTotal(st, s, now) : null;
      return <article key={record.record_id} className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${!s ? 'border-emerald-200' : isPaused ? 'border-amber-300' : 'border-rose-200'}`}>
        <div className={`flex items-center justify-between gap-2 px-4 py-2 text-xs font-semibold ${!s ? 'bg-emerald-50 text-emerald-700' : isPaused ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-700'}`}><span>{!s ? '● Available' : isPaused ? '● Paused' : '● In session'}</span><span>{st.category || KIND_LABEL[st.kind]}</span></div>
        <div className="space-y-4 p-4"><div className="flex items-start justify-between gap-2"><div className="flex min-w-0 gap-3">{st.image && <img src={st.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />}<div className="min-w-0"><h3 className="truncate text-lg font-bold text-slate-900">{st.name}</h3>{st.title && <p className="truncate text-sm font-medium text-slate-700">{st.title}</p>}<p className="text-sm text-slate-500">{money(st.ratePerHour)}/{pricingUnit(st)}</p></div></div><div className="flex shrink-0"><Button size="icon" variant="ghost" aria-label={`QR standee for ${st.name}`} onClick={() => setQrFor(st)}><QrCode className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label={`Edit rates for ${st.name}`} disabled={busy || !!s} onClick={() => open('rates', record)}><Settings2 className="h-4 w-4" /></Button></div></div>
        <p className="text-xs text-slate-500">{st.pricingType === 'fixed' ? 'Flat service fee' : `${st.minMinutes ? `${st.minMinutes} min minimum · ` : ''}${st.blockMinutes === 1 ? 'Per-minute billing' : `${st.blockMinutes} min billing blocks`}`} · GST {st.gstPercent}% included</p>
        {s && !setup && (s.requests?.length ?? 0) > 0 && <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" role="status">{s.requests!.map(q => <div key={q.id}><p className="font-semibold text-amber-900">🔔 Table request · {new Date(q.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>{q.items.map((i, k) => <p key={k} className="flex justify-between gap-2"><span>{i.qty} × {i.name}</span><span>{money(i.qty * i.price)}</span></p>)}<div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void answerRequest(record, q, true)}>Accept & add to bill</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => void answerRequest(record, q, false)}>Decline</Button></div></div>)}</div>}
        {s && !setup ? <><div className="rounded-xl bg-slate-50 p-3"><p className="font-medium text-slate-900">{s.customerName}{s.service ? ` · ${s.service}` : ''}</p>{remainingMs(s, now) !== null && <p className="mt-1 text-sm font-semibold">{remainingMs(s, now)! > 0 ? `${formatClock(remainingMs(s, now)!)} remaining` : `Overtime · ${formatClock(-remainingMs(s, now)!)}`}</p>}<p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">{formatClock(playedMs(s, now))}</p><p className="mt-1 text-xs text-slate-500">Started {new Date(s.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {st.pricingType === 'fixed' ? 'Flat service fee' : `${formatDuration(billedMinutes(st, playedMs(s, now)))} billed`}</p></div><div className="space-y-1 text-sm"><p className="flex justify-between"><span>{st.pricingType === 'fixed' ? 'Service charge' : 'Time charge'}</span><span>{money(cost!.time)}</span></p><p className="flex justify-between"><span>Add-ons ({s.items.length})</span><span>{money(cost!.items)}</span></p><p className="flex justify-between border-t pt-2 font-bold"><span>Running total</span><span>{money(cost!.total)}</span></p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => void save({ ...record.data, active: isPaused ? resume(s, Date.now()) : pause(s, Date.now()) }, record)}>{isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}{isPaused ? 'Resume' : 'Pause'}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => open('items', record)}><ShoppingBag className="h-3 w-3" />Add items</Button><Button size="sm" disabled={busy} onClick={() => open('end', record)}><Square className="h-3 w-3" />End & review</Button></div></> : !s ? <Button className="w-full" variant="outline" disabled={busy} onClick={() => open('start', record)}><Play className="h-4 w-4" />Start session</Button> : <p className="text-sm text-amber-700">Rate locked during active session.</p>}
        </div></article>;
    })}</div>}
    {history.length > 0 && <section className="rounded-2xl border bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" />Ended sessions</h3><p className="mb-3 text-xs text-slate-500">Ending a session does not mark it paid. Review or reopen its draft bill to collect payment.</p><div className="max-h-80 space-y-2 overflow-y-auto">{history.map(({ station: st, session: s }) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-3 text-sm"><div><p className="font-medium">{st.name} · {s.customerName}</p><p className="text-xs text-slate-500">{new Date(s.endedAt).toLocaleString('en-IN')} · {formatClock(playedMs(s,s.endedAt))}</p></div><Button size="sm" variant="outline" onClick={() => setReview({ station: st, session: s })}>Review {money(sessionTotal(st,s,s.endedAt).total)}</Button></div>)}</div></section>}
    <Dialog open={!!station} onOpenChange={v => { if (!v && !busy) { setStation(null); setAction(null); } }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{action?.kind === 'rates' ? 'Edit spot & rates' : 'Add a spot'}</DialogTitle><DialogDescription>Name it your way, set your price, add a photo and add-ons. This appears on your shop page brochure.</DialogDescription></DialogHeader>{station && <SpotForm key={station.id} initial={station} catalog={catalog} busy={busy} error={error} onSubmit={(st, np) => void submitStation(st, np)} {...(action?.kind === 'rates' && repository.remove ? { onDelete: () => void deleteStation() } : {})} />}</DialogContent></Dialog>
    <Dialog open={!!action && action.kind !== 'rates'} onOpenChange={v => { if (!v && !busy) setAction(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{action?.kind === 'start' ? 'Start session' : action?.kind === 'items' ? 'Add to running tab' : 'End this session?'} · {action?.record.data.station.name}</DialogTitle><DialogDescription>{action?.kind === 'end' ? 'The clock stops and this spot becomes available after the save is confirmed. Payment is collected separately.' : 'Changes are confirmed in your shop records before the counter updates.'}</DialogDescription></DialogHeader><form onSubmit={submitAction} className="space-y-4">{action?.kind === 'start' && <><label className="block text-sm">Customer name<input className={field} required maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label><label className="block text-sm">Mobile (optional)<input className={field} type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></label><SessionStartFields station={action.record.data.station} catalog={catalog} value={checkIn} onChange={setCheckIn} /></>}{action?.kind === 'items' && <><label className="block text-sm">Choose from your catalogue<select className={field} value={productId} onChange={e => { const p = catalog.find(p => p.id === e.target.value); setProductId(e.target.value); if (p) { setItemName(p.name); setItemPrice(String(p.priceIncludesGst === false ? Math.round(p.sellingPrice * (1 + p.gstPercent/100) * 100)/100 : p.sellingPrice)); setItemGst(String(p.gstPercent)); } }}><option value="">Custom item</option>{(() => { const ids = action.record.data.station.addonIds ?? []; const mine = catalog.filter(p => ids.includes(p.id)); const rest = catalog.filter(p => !ids.includes(p.id)); return <>{mine.length > 0 && <optgroup label="Add-ons for this spot">{mine.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}<optgroup label={mine.length ? "Other catalogue items" : "Catalogue"}>{rest.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup></>; })()}</select></label><label className="block text-sm">Item name<input className={field} value={itemName} required maxLength={120} onChange={e => setItemName(e.target.value)} /></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm">Price each (₹, GST included)<input className={field} type="number" min="0" step="0.01" required value={itemPrice} onChange={e => setItemPrice(e.target.value)} /></label><label className="block text-sm">Quantity<input className={field} type="number" min="0.01" step="0.01" required value={itemQty} onChange={e => setItemQty(e.target.value)} /></label></div><label className="block text-sm">GST included (%)<input className={field} type="number" min="0" max="100" step="0.01" value={itemGst} onChange={e => setItemGst(e.target.value)} /></label><p className="text-xs text-slate-500">Items are added to the tab only. Inventory changes through the normal invoice workflow.</p></>}{action?.kind === 'end' && action.record.data.active && <p className="rounded-xl bg-slate-50 p-4 font-semibold">Current total: {money(sessionTotal(action.record.data.station, action.record.data.active, now).total)}</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setAction(null)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : action?.kind === 'start' ? 'Start clock' : action?.kind === 'items' ? 'Add item' : 'Confirm end session'}</Button></div></form></DialogContent></Dialog>
    <StationQrDialog station={qrFor} stations={records.map(r => r.data.station)} accent={shopAccent} {...(shopSlug ? { slug: shopSlug } : {})} {...(shopName ? { shopName } : {})} onClose={() => setQrFor(null)} />
    <Dialog open={!!review} onOpenChange={v => { if (!v) setReview(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Session summary</DialogTitle><DialogDescription>Time stopped. This is a session summary, not a payment receipt.</DialogDescription></DialogHeader>{review && <div className="space-y-4"><p className="font-semibold">{review.station.name} · {review.session.customerName}</p><p className="text-sm text-slate-500">{new Date(review.session.startedAt).toLocaleTimeString()} – {new Date(review.session.endedAt).toLocaleTimeString()} · Played {formatClock(playedMs(review.session, review.session.endedAt))}</p><p className="flex justify-between text-sm"><span>{review.session.service || (review.station.pricingType === 'fixed' ? 'Service' : 'Time')} ({formatClock(playedMs(review.session, review.session.endedAt))})</span><span>{money(sessionTotal(review.station, review.session, review.session.endedAt).time)}</span></p>{review.session.items.map(i => <p key={i.id} className="flex justify-between gap-2 text-sm"><span>{i.name} × {i.qty}</span><span>{money(i.price*i.qty)}</span></p>)}<p className="flex justify-between border-t pt-3 font-bold"><span>Total (GST included)</span><span>{money(sessionTotal(review.station, review.session, review.session.endedAt).total)}</span></p><Button onClick={() => { onInvoice(review.station, review.session); setReview(null); }}><Receipt className="h-4 w-4" />Open draft bill</Button></div>}</DialogContent></Dialog>
  </div>;
}
