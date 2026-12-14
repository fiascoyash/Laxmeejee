import { useEffect, useState } from 'react';
import { Lock, Timer, Users } from 'lucide-react';
import { findStation, loadBoard, rememberedSecret, rememberSecret, rushLevel, tariffGroups, unlockSession, type BoardStation, type Unlocked } from '@/lib/club-public';
import { formatClock, formatDuration, billedMinutes, playedMs, sessionTotal } from '@/lib/clubSessions';

const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
function useNow(ms = 1000) { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }

/** Rates brochure, live rush gauge and the table QR companion. Hidden until the owner applies docs/club-live-setup.sql and adds stations. */
const KIND_ICON: Record<string, string> = { snooker: '🎱', pool: '🎱', console: '🎮', turf: '⚽', board: '🎲', salon: '💇', carcare: '🚗', workspace: '📚', wellness: '💆', other: '⭐' };

export function LiveClub({ slug, table, onPick }: { slug: string; table: string; onPick?: (name: string) => void }) {
  const [board, setBoard] = useState<BoardStation[] | null>(null);
  const now = useNow();
  useEffect(() => {
    let live = true;
    const load = () => loadBoard(slug).then(b => { if (live) setBoard(b); });
    void load();
    const t = setInterval(load, 30000);
    return () => { live = false; clearInterval(t); };
  }, [slug]);
  if (!board || board.length === 0) return null;
  const rush = rushLevel(board);
  const mine = findStation(board, table);
  const tone = rush.label === 'Housefull' ? 'bg-red-500' : rush.label === 'Moderate' ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <section aria-label="Live availability and rates" className="mb-6 space-y-4">
      {mine && <TableCompanion slug={slug} station={mine} now={now} />}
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
      <div className="overflow-hidden rounded-2xl bg-background shadow-store-card">
        <div className="bg-store-deep px-4 py-4 text-store-deep-foreground">
          <p className="text-xs font-bold uppercase tracking-widest opacity-80">Rate card · दर सूची</p>
          <h2 className="text-2xl font-black">Rates & tariff</h2>
          <p className="text-sm opacity-80">Pay only for the time you play. All rates include GST.</p>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {tariffGroups(board).map(g => {
            const first = g.stations[0];
            const free = g.stations.filter(s => s.status === 'available').length;
            return (
              <article key={g.kind} className="rounded-2xl border border-border bg-store-surface p-4">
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
                <ul className="mt-3 divide-y divide-border text-sm">
                  {g.stations.map(s => (
                    <li key={s.station_id}>
                      <button type="button" onClick={() => onPick?.(s.name)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-left">
                        <span className="flex min-w-0 items-center gap-2">{s.image && <img src={s.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />}<span className="min-w-0"><span className="block truncate font-semibold text-foreground">{s.name}{s.title ? ` · ${s.title}` : ''}</span>{s.description && <span className="block text-xs text-muted-foreground line-clamp-2">{s.description}</span>}<span className={`text-xs ${s.status === 'available' ? 'text-emerald-600' : 'text-red-600'}`}>{s.status === 'available' ? '🟢 Available' : s.status === 'paused' ? '🟡 Paused' : '🔴 In use'}</span></span></span>
                        <span className="shrink-0 font-black">{money(s.rate_per_hour)}/hr</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function TableCompanion({ slug, station, now }: { slug: string; station: BoardStation; now: number }) {
  const [code, setCode] = useState('');
  const [data, setData] = useState<Unlocked | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const occupied = station.status !== 'available';
  const tryUnlock = async (secret: string, silent = false) => {
    setBusy(true);
    const r = await unlockSession(slug, station.station_id, secret);
    setBusy(false);
    if (r.ok) { setData(r.value); setMsg(''); rememberSecret(slug, station.station_id, r.value.state === 'ended' ? null : secret); return; }
    setData(null);
    if (silent) { rememberSecret(slug, station.station_id, null); return; }
    setMsg(r.reason === 'locked' ? 'Too many wrong tries. Please wait 10 minutes or ask the counter.' : r.reason === 'unavailable' ? 'Could not check right now. Please try again.' : 'That PIN or mobile number does not match this session.');
  };
  // Re-check the remembered code on load and whenever the station's status changes (e.g. settled at the counter).
  useEffect(() => {
    const saved = rememberedSecret(slug, station.station_id);
    if (saved) void tryUnlock(saved, true); else setData(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, station.station_id, station.status, station.started_at]);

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
        <p className="mt-3 text-xs opacity-80">Order snacks below — they’re sent to the counter for this table.</p>
        {t.total > 0 && <SplitBill total={t.total} dark />}
      </div>
    );
  }
  if (!occupied) return (
    <div className="rounded-2xl bg-background p-4 shadow-store-lift">
      <p className="text-sm font-bold text-emerald-600">🟢 {station.name} is available</p>
      <p className="mt-1 text-sm text-muted-foreground">{money(station.rate_per_hour)}/hr{station.min_minutes ? ` · minimum ${formatDuration(station.min_minutes)}` : ''}. Ask the counter to start your session — you’ll get a 4-digit PIN to follow your time and bill here.</p>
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
