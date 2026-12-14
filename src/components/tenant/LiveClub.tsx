import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, Lock, MessageCircle, Phone, Timer, Users, X } from 'lucide-react';
import { DEFAULT_BROCHURE, loadBrochure, type Brochure } from '@/lib/club-public';
import { findStation, loadBoard, rememberedSecret, rememberSecret, rushLevel, tariffGroups, unlockSession, whatsappLink, type BoardStation, type Unlocked } from '@/lib/club-public';
import { spotActivities, spotImages, formatClock, formatDuration, billedMinutes, playedMs, sessionTotal } from '@/lib/clubSessions';

const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
function useNow(ms = 1000) { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }

/** Rates brochure, live rush gauge and the table QR companion. Hidden until the owner applies docs/club-live-setup.sql and adds stations. */
const KIND_ICON: Record<string, string> = { snooker: '🎱', pool: '🎱', console: '🎮', turf: '⚽', board: '🎲', salon: '💇', carcare: '🚗', workspace: '📚', wellness: '💆', other: '⭐' };

/** The unlocked live session on this phone, so the cart can add to its tab instead of making a pickup order. */
export type LiveTab = { stationId: string; stationName: string; secret: string; customerName: string };

export function LiveClub({ slug, table, onPick, phone, shopName = 'there', onLive, refreshKey = 0 }: { slug: string; table: string; onPick?: (name: string) => void; phone?: string | null; shopName?: string; onLive?: (tab: LiveTab | null) => void; refreshKey?: number }) {
  const [board, setBoard] = useState<BoardStation[] | null>(null);
  const now = useNow();
  const [brochure, setBrochure] = useState<Brochure>(DEFAULT_BROCHURE);
  useEffect(() => { let live = true; void loadBrochure(slug).then(b => { if (live) setBrochure(b); }); return () => { live = false; }; }, [slug]);
  useEffect(() => {
    let live = true;
    const load = () => loadBoard(slug).then(b => { if (live) setBoard(b); });
    void load();
    const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [slug]);
  const mineId = board && table ? findStation(board, table)?.station_id : undefined;
  useEffect(() => { if (!mineId) onLive?.(null); }, [mineId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!board || board.length === 0) return null;
  const wa = (text: string) => whatsappLink(phone, `Hi ${shopName}, ${text}`);
  const tel = phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '';
  const rush = rushLevel(board);
  const mine = findStation(board, table);
  const tone = rush.label === 'Housefull' ? 'bg-red-500' : rush.label === 'Moderate' ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <section aria-label="Live availability and rates" className="mb-6 space-y-4">
      {mine && <TableCompanion slug={slug} station={mine} now={now} wa={wa} tel={tel} refreshKey={refreshKey} {...(onLive ? { onLive } : {})} />}
      <div className="rounded-2xl bg-background p-4 shadow-store-card">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0"><h2 className="text-lg font-black text-foreground">Live right now</h2><p className="text-sm text-muted-foreground">{rush.free} of {board.length} available · updates every 30 sec</p></div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white ${tone}`}>{rush.label}</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full ${tone}`} style={{ width: `${rush.pct}%` }} /></div>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {board.map(s => (
            <li key={s.station_id}><button type="button" onClick={() => onPick?.(s.name)} aria-label={`Open ${s.name}`} className={`w-full rounded-xl border p-3 text-left text-sm ${mine?.station_id === s.station_id ? 'border-store-deep ring-2 ring-store-deep' : 'border-border'}`}>
              <p className="truncate font-bold text-foreground">{KIND_ICON[s.kind]} {s.name}</p>
              {s.status === 'available'
                ? <p className="text-xs font-semibold text-emerald-600">🟢 Available now</p>
                : <p className="text-xs font-semibold text-red-600">{s.status === 'paused' ? '🟡 Paused' : '🔴 In use'}{s.started_at ? ` · ${formatDuration(Math.max(0, Math.floor((now - s.started_at) / 60000)))}` : ''}</p>}
            </button></li>
          ))}
        </ul>
      </div>
      {(wa('') || tel) && <ContactBar wa={wa} tel={tel} free={rush.free} />}
      <div className="overflow-hidden rounded-2xl bg-background shadow-store-card">
        <div className="bg-store-deep px-4 py-4 text-store-deep-foreground">
          <p className="text-xs font-bold uppercase tracking-widest opacity-80">Rate card</p>
          <h2 className="text-2xl font-black">{brochure.title}</h2>
          <p className="text-sm opacity-80">{brochure.subtitle}</p>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {tariffGroups(board).map(g => {
            const first = g.stations[0];
            const free = g.stations.filter(s => s.status === 'available').length;
            return (
              <article key={g.key} className="rounded-2xl border border-border bg-store-surface p-4">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-background text-2xl" aria-hidden>{KIND_ICON[g.kind]}</span>
                  <div className="min-w-0"><h3 className="truncate text-lg font-black text-foreground">{g.label}</h3><p className={`text-xs font-semibold ${free ? 'text-emerald-600' : 'text-red-600'}`}>{free ? `${free} of ${g.stations.length} free now` : 'All busy right now'}</p></div>
                  <div className="shrink-0 text-right"><p className="text-xs text-muted-foreground">from</p><p className="text-xl font-black text-foreground">{money(g.from)}<span className="text-xs font-semibold text-muted-foreground">/hr</span></p></div>
                </div>
                {first && <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
                  <span className="rounded-full bg-background px-2 py-1">½ hr {money(Math.round(g.from / 2))}</span>
                  {first.min_minutes > 0 && <span className="rounded-full bg-background px-2 py-1">Minimum {formatDuration(first.min_minutes)}</span>}
                  <span className="rounded-full bg-background px-2 py-1">{first.block_minutes > 1 ? `Billed per ${first.block_minutes} min` : 'Billed per minute'}</span>
                </div>}
                <ul className="mt-3 space-y-3 text-sm">
                  {g.stations.map(s => {
                    const ask = wa(`is ${s.name}${s.title ? ` (${s.title})` : ''} free? I'd like to book it.`);
                    return (
                    <li key={s.station_id} className="overflow-hidden rounded-xl border border-border bg-background">
                      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-3">
                      <SpotPhotos s={s} icon={KIND_ICON[s.kind] ?? "📍"} />
                      <button type="button" onClick={() => onPick?.(s.name)} aria-label={`Open ${s.name}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3 text-left">
                        <span className="min-w-0">
                          <span className="block truncate text-base font-black text-foreground">{s.name}</span>
                          {spotActivities(s).length > 0 && <span className="mt-1 flex flex-wrap gap-1" aria-label="Activities">{spotActivities(s).map(a => <span key={a} className="max-w-full truncate rounded-full bg-store-surface px-2 py-0.5 text-[11px] font-bold text-foreground">{a}</span>)}</span>}
                          {s.description && <span className="mt-1 block text-xs text-muted-foreground line-clamp-3">{s.description}</span>}
                          <span className={`mt-1 block text-xs font-semibold ${s.status === 'available' ? 'text-emerald-600' : 'text-red-600'}`}>{s.status === 'available' ? '🟢 Available now' : s.status === 'paused' ? '🟡 Paused' : `🔴 In use${s.started_at ? ` · ${formatDuration(Math.max(0, Math.floor((now - s.started_at) / 60000)))}` : ''}`}</span>
                        </span>
                        <span className="shrink-0 text-right"><span className="block text-lg font-black">{money(s.rate_per_hour)}</span><span className="text-xs text-muted-foreground">per hour</span></span>
                      </button>
                      </div>
                      {ask && <a href={ask} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 border-t border-border py-2 text-xs font-bold text-emerald-700 hover:bg-muted"><MessageCircle className="size-4" aria-hidden />{s.status === 'available' ? 'Reserve on WhatsApp' : 'Ask when it’s free'}</a>}
                    </li>
                  ); })}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function TableCompanion({ slug, station, now, wa, tel, refreshKey, onLive }: { slug: string; station: BoardStation; now: number; wa: (t: string) => string; tel: string; refreshKey: number; onLive?: (tab: LiveTab | null) => void }) {
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [data, setData] = useState<Unlocked | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const occupied = station.status !== 'available';
  const tryUnlock = async (secret: string, silent = false) => {
    setBusy(true);
    const r = await unlockSession(slug, station.station_id, secret);
    setBusy(false);
    if (r.ok) { setData(r.value); setMsg(''); setSecret(secret); rememberSecret(slug, station.station_id, r.value.state === 'ended' ? null : secret); return; }
    setData(null);
    if (silent) { rememberSecret(slug, station.station_id, null); return; }
    setMsg(r.reason === 'locked' ? 'Too many wrong tries. Please wait 10 minutes or ask the counter.' : r.reason === 'unavailable' ? 'Could not check right now. Please try again.' : 'That PIN or mobile number does not match this session.');
  };
  // Re-check the remembered code on load and whenever the station's status changes (e.g. settled at the counter).
  useEffect(() => {
    const saved = rememberedSecret(slug, station.station_id);
    if (saved) void tryUnlock(saved, true); else setData(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, station.station_id, station.status, station.started_at, refreshKey]);
  // While live, re-check every 20 sec so accepted add-ons show up on the bill.
  useEffect(() => {
    if (data?.state !== 'live' || !secret) return;
    const t = setInterval(() => void tryUnlock(secret, true), 20000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.state, secret]);
  useEffect(() => {
    onLive?.(data?.state === 'live' && secret ? { stationId: station.station_id, stationName: station.name, secret, customerName: data.session.customerName } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.state, secret, station.station_id]);

  if (data?.state === 'ended') {
    const s = data.session, end = s.endedAt ?? now, t = sessionTotal(data.station, s, end);
    return (
      <div role="status" className="rounded-2xl bg-background p-4 shadow-store-lift">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Session summary</p>
        <h2 className="text-xl font-black text-foreground">{data.station.name}</h2>
        <p className="text-sm text-muted-foreground">{new Date(s.startedAt).toLocaleTimeString('en-IN', { timeStyle: 'short' })} – {new Date(end).toLocaleTimeString('en-IN', { timeStyle: 'short' })}</p>
        <Lines station={data.station} s={s} at={end} />
        <p className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] text-lg font-black"><span>Total</span><span>{money(t.total)}</span></p>
        <p className="mt-1 text-xs text-muted-foreground">Please pay at the counter. Your final bill may include tax and round-off.</p>
        {t.total > 0 && <SplitBill total={t.total} />}
      </div>
    );
  }
  if (data?.state === 'live') {
    const s = data.session, ms = playedMs(s, now), t = sessionTotal(data.station, s, now);
    return (
      <div className="rounded-2xl bg-store-deep p-4 text-store-deep-foreground shadow-store-lift">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="truncate text-lg font-black">{data.station.name} · {s.customerName}</h2><span className="shrink-0 rounded-full bg-background/20 px-2 py-0.5 text-xs font-bold">{s.pausedAt !== undefined ? 'Paused' : 'Live'}</span></div>
        <p className="mt-2 font-mono text-4xl font-black tabular-nums" aria-label="Time played">{formatClock(ms)}</p>
        <p className="text-sm opacity-80">Billed {formatDuration(billedMinutes(data.station, ms))} @ {money(data.station.ratePerHour)}/hr</p>
        <div className="mt-3 rounded-xl bg-background p-3 text-foreground"><Lines station={data.station} s={s} at={now} />
          <p className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] font-black"><span>Running total</span><span>{money(t.total)}</span></p></div>
        {(s.requests?.length ?? 0) > 0 && <div className="mt-3 rounded-xl bg-background/15 p-3 text-sm"><p className="font-bold">⏳ Waiting for the counter</p>{s.requests!.flatMap(q => q.items).map((i, k) => <p key={k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 opacity-90"><span className="truncate">{i.qty} × {i.name}</span><span>{money(i.qty * i.price)}</span></p>)}<p className="mt-1 text-xs opacity-80">Added to your bill once the counter accepts.</p></div>}
        <p className="mt-3 text-xs opacity-80">Want snacks or drinks? Tap Add on items below — they go to the counter and onto this bill. No pickup code needed.</p>
        {t.total > 0 && <SplitBill total={t.total} dark />}
      </div>
    );
  }
  if (!occupied) return (
    <div className="rounded-2xl bg-background p-4 shadow-store-lift">
      <p className="text-sm font-bold text-emerald-600">🟢 {station.name} is available</p>
      <p className="mt-1 text-sm text-muted-foreground">{money(station.rate_per_hour)}/hr{station.min_minutes ? ` · minimum ${formatDuration(station.min_minutes)}` : ''}. Ask the counter to start your session — you’ll get a 4-digit PIN to follow your time and bill here.</p>
      <ContactBar wa={wa} tel={tel} free={1} station={station.name} inline />
    </div>
  );
  return (
    <form className="rounded-2xl bg-background p-4 shadow-store-lift" onSubmit={e => { e.preventDefault(); void tryUnlock(code); }}>
      <p className="flex items-center gap-2 text-sm font-bold text-red-600"><Lock className="size-4" aria-hidden />{station.name} is in use</p>
      {station.started_at && <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><Timer className="size-4" aria-hidden />Running for {formatDuration(Math.max(0, Math.floor((now - station.started_at) / 60000)))}</p>}
      <p className="mt-2 text-sm text-muted-foreground">Playing here? Enter your 4-digit PIN or mobile number to see your time and bill.</p>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 13))} inputMode="numeric" aria-label="PIN or mobile number" placeholder="PIN or mobile" className="h-11 min-w-0 rounded-xl border border-border bg-muted px-3 text-sm outline-hidden" />
        <button disabled={busy || (code.length !== 4 && code.length < 10)} className="shrink-0 rounded-xl bg-store-deep px-4 text-sm font-bold text-store-deep-foreground disabled:opacity-50">{busy ? 'Checking…' : 'Unlock'}</button>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm text-destructive">{msg}</p>}
      <ContactBar wa={wa} tel={tel} free={0} station={station.name} inline />
    </form>
  );
}

function Lines({ station, s, at }: { station: Unlocked['station']; s: Unlocked['session']; at: number }) {
  const t = sessionTotal(station, s, at);
  return (
    <ul className="mt-2 space-y-1 text-sm">
      <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><span className="truncate">Time · {formatDuration(billedMinutes(station, playedMs(s, at)))}</span><span>{money(t.time)}</span></li>
      {s.items.map(i => <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><span className="truncate">{i.qty} × {i.name}</span><span>{money(i.qty * i.price)}</span></li>)}
    </ul>
  );
}

function SplitBill({ total, dark }: { total: number; dark?: boolean }) {
  const [n, setN] = useState(2);
  return (
    <div className={`mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl p-2 text-sm ${dark ? 'bg-background/15' : 'bg-muted'}`}>
      <span className="flex min-w-0 items-center gap-1"><Users className="size-4 shrink-0" aria-hidden />Split between
        <select aria-label="Number of players" value={n} onChange={e => setN(Number(e.target.value))} className="rounded-md bg-background px-1 text-foreground">{[2,3,4,5,6].map(v => <option key={v}>{v}</option>)}</select></span>
      <span className="shrink-0 font-black">{money(Math.ceil((total / n) * 100) / 100)} each</span>
    </div>
  );
}

/** WhatsApp and call shortcuts so visitors can reserve, say they're coming, or ask a question. */
function ContactBar({ wa, tel, free, station, inline }: { wa: (t: string) => string; tel: string; free: number; station?: string; inline?: boolean }) {
  const ask = wa(station ? `I have a question about ${station}.` : 'I have a question about your rates and timings.');
  const coming = wa(station ? `is ${station} free? I'm on my way and will reach in about 15 minutes.` : "I saw a spot is free on your live page. I'm on my way and will reach in about 15 minutes — please hold one for me.");
  const btn = 'inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold';
  if (!ask && !tel) return null;
  return (
    <div className={inline ? 'mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3' : 'rounded-2xl bg-background p-4 shadow-store-card'}>
      {!inline && <MessageBox wa={wa} />}
      <div className={inline ? 'contents' : 'grid grid-cols-2 gap-2 sm:grid-cols-3'}>
        {coming && free > 0 && <a href={coming} target="_blank" rel="noopener noreferrer" className={`${btn} bg-store-deep text-store-deep-foreground`}>🚗 I'm on my way</a>}
        {ask && <a href={ask} target="_blank" rel="noopener noreferrer" className={`${btn} bg-emerald-600 text-white`}><MessageCircle className="size-4 shrink-0" aria-hidden /><span className="truncate">Ask on WhatsApp</span></a>}
        {tel && <a href={tel} className={`${btn} border border-border bg-background text-foreground`}><Phone className="size-4 shrink-0" aria-hidden />Call shop</a>}
      </div>
    </div>
  );
}

const STARTERS = ['📅 I’d like to book a slot', '⏰ What are your timings today?', '💬 I have a question about your rates'];
/** Visitor types their own message; it opens WhatsApp to the shop with that text. */
function MessageBox({ wa }: { wa: (t: string) => string }) {
  const [text, setText] = useState('');
  const link = text.trim() ? wa(text.trim()) : '';
  if (!wa('x')) return <p className="mb-3 text-sm font-bold text-foreground">Reserve or ask the shop</p>;
  return (
    <div className="mb-3 space-y-2">
      <p className="text-sm font-bold text-foreground">Send a message to the shop</p>
      <div className="flex flex-wrap gap-1.5">{STARTERS.map(s => <button key={s} type="button" onClick={() => setText(s.replace(/^\S+\s/, ''))} className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted">{s}</button>)}</div>
      <textarea aria-label="Your message" value={text} onChange={e => setText(e.target.value.slice(0, 500))} rows={3} placeholder="e.g. Is PC 1 free at 7 PM for 2 hours?" className="w-full rounded-xl border border-border bg-muted p-3 text-sm outline-hidden" />
      <a href={link || undefined} aria-disabled={!link} target="_blank" rel="noopener noreferrer" className={`flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white ${link ? '' : 'pointer-events-none opacity-50'}`}><MessageCircle className="size-4" aria-hidden />Send on WhatsApp</a>
    </div>
  );
}

/** Spot thumbnail; tapping it opens a swipeable slideshow when the spot has photos. */
function SpotPhotos({ s, icon }: { s: BoardStation; icon: string }) {
  const photos = spotImages(s);
  const [open, setOpen] = useState<number | null>(null);
  const [touchX, setTouchX] = useState<number | null>(null);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); if (e.key === 'ArrowRight') setOpen(i => i === null ? i : (i + 1) % photos.length); if (e.key === 'ArrowLeft') setOpen(i => i === null ? i : (i - 1 + photos.length) % photos.length); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [open, photos.length]);
  if (!photos.length) return <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-store-surface text-3xl" aria-hidden>{icon}</span>;
  const go = (d: number) => setOpen(i => i === null ? i : (i + d + photos.length) % photos.length);
  return <>
    <button type="button" onClick={() => setOpen(0)} aria-label={`View photos of ${s.name}`} className="relative size-20 shrink-0 overflow-hidden rounded-lg">
      <img src={photos[0]} alt={s.name} className="size-full object-cover" />
      {photos.length > 1 && <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white"><Images className="size-3" aria-hidden />{photos.length}</span>}
    </button>
    {open !== null && <div role="dialog" aria-modal="true" aria-label={`Photos of ${s.name}`} className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setOpen(null)}>
      <div className="relative w-full max-w-2xl" onClick={e => e.stopPropagation()} onTouchStart={e => setTouchX(e.touches[0]?.clientX ?? null)} onTouchEnd={e => { const x = e.changedTouches[0]?.clientX; if (touchX !== null && x !== undefined && Math.abs(x - touchX) > 40) go(x < touchX ? 1 : -1); setTouchX(null); }}>
        <img src={photos[open]} alt={`${s.name} photo ${open + 1} of ${photos.length}`} className="max-h-[75vh] w-full rounded-xl object-contain" />
        <p className="mt-2 text-center text-sm font-bold text-white">{s.name} · {open + 1} / {photos.length}</p>
        {photos.length > 1 && <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-2 text-black"><ChevronLeft className="size-5" /></button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-2 text-black"><ChevronRight className="size-5" /></button>
          <div className="mt-2 flex justify-center gap-1.5">{photos.map((_, i) => <button key={i} type="button" aria-label={`Show photo ${i + 1}`} onClick={() => setOpen(i)} className={`size-2 rounded-full ${i === open ? 'bg-white' : 'bg-white/40'}`} />)}</div>
        </>}
      </div>
      <button type="button" aria-label="Close photos" onClick={() => setOpen(null)} className="absolute right-4 top-4 rounded-full bg-white/80 p-2 text-black"><X className="size-5" /></button>
    </div>}
  </>;
}
