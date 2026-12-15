/** Customer-facing Live Sessions: public station board (tariff + free/busy) and PIN/phone unlock. Both use owner-applied RPCs in docs/club-live-setup.sql. */
import { supabase } from '@/integrations/supabase/client';
import { KIND_LABEL, type Session, type Station, type StationKind } from './clubSessions';

export type BoardStation = { pricing_type?: 'hourly' | 'fixed'; price_unit?: string; station_id: string; name: string; kind: StationKind; rate_per_hour: number; min_minutes: number; block_minutes: number; status: 'available' | 'busy' | 'paused'; started_at: number | null; category?: string | null; title?: string | null; description?: string | null; image?: string | null; activities?: string[] | null; images?: string[] | null };
export type Unlocked = { state: 'live' | 'ended'; station: Station; session: Session & { endedAt?: number } };
export type UnlockResult = { ok: true; value: Unlocked } | { ok: false; reason: 'wrong' | 'locked' | 'invalid' | 'unavailable' };

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
const rpc = supabase.rpc.bind(supabase) as unknown as Rpc;

/** Returns null when the owner has not applied the setup script yet, so the page hides the section. */
export async function loadBoard(slug: string): Promise<BoardStation[] | null> {
  const { data, error } = await rpc('public_station_board', { _slug: slug });
  if (error || !Array.isArray(data)) return null;
  return (data as BoardStation[]).map(s => ({ ...s, kind: (s.kind in KIND_LABEL ? s.kind : 'other') as StationKind, rate_per_hour: Number(s.rate_per_hour) || 0, started_at: s.started_at == null ? null : Number(s.started_at) }));
}

export type RequestResult = { ok: true } | { ok: false; reason: 'wrong' | 'locked' | 'invalid' | 'ended' | 'busy' | 'unavailable' };
/** Sends cart items to the counter as a pending add-on for the unlocked live session. Prices are set by the shop, not the phone. */
export async function requestTabItems(slug: string, stationId: string, secret: string, items: { product_id: string; qty: number }[]): Promise<RequestResult> {
  const { data, error } = await rpc('request_station_items', { _slug: slug, _station_id: stationId, _secret: secret, _items: items });
  if (error) return { ok: false, reason: 'unavailable' };
  const d = data as { ok?: boolean; reason?: string } | null;
  if (d?.ok) return { ok: true };
  const r = d?.reason;
  return { ok: false, reason: r === 'wrong' || r === 'locked' || r === 'ended' || r === 'busy' ? r : 'invalid' };
}

/** Indian mobile → wa.me number (adds 91 to a 10-digit number); empty when unusable. */
export function whatsappNumber(phone: string | null | undefined): string {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith('91')) return d;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return '';
}
export const whatsappLink = (phone: string | null | undefined, text: string) => { const n = whatsappNumber(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : ''; };

export async function unlockSession(slug: string, stationId: string, secret: string): Promise<UnlockResult> {
  const { data, error } = await rpc('unlock_station_session', { _slug: slug, _station_id: stationId, _secret: secret });
  if (error) return { ok: false, reason: 'unavailable' };
  const d = data as { ok: boolean; reason?: 'wrong' | 'locked' | 'invalid'; state?: 'live' | 'ended'; station?: Station; session?: Unlocked['session'] };
  if (!d?.ok || !d.station || !d.session || !d.state) return { ok: false, reason: (d?.reason as 'wrong' | 'locked' | 'invalid') ?? 'invalid' };
  return { ok: true, value: { state: d.state, station: d.station, session: { ...d.session, items: d.session.items ?? [], requests: d.session.requests ?? [], pausedMs: d.session.pausedMs ?? 0 } } };
}

export type Brochure = { title: string; subtitle: string; statusTitle?: string };
export const DEFAULT_BROCHURE: Brochure = { title: 'Services & rates', subtitle: 'Transparent pricing with no hidden charges. All rates include GST.' };
/** Shop's own rate-card heading; defaults when the owner has not set one or the setup script is missing. */
export async function loadBrochure(slug: string): Promise<Brochure> {
  const { data, error } = await rpc('public_club_brochure', { _slug: slug });
  const d = (error ? null : data) as Partial<Brochure> | null;
  return { title: d?.title?.trim() || DEFAULT_BROCHURE.title, subtitle: d?.subtitle?.trim() || DEFAULT_BROCHURE.subtitle, statusTitle: d?.statusTitle?.trim() || 'Live shop status' };
}

/** Rush level from how many stations are in use. */
export function rushLevel(board: BoardStation[]): { inUse: number; free: number; pct: number; label: 'Calm' | 'Moderate' | 'Housefull' } {
  const inUse = board.filter(s => s.status !== 'available').length;
  const pct = board.length ? Math.round((inUse / board.length) * 100) : 0;
  return { inUse, free: board.length - inUse, pct, label: pct >= 80 ? 'Housefull' : pct >= 40 ? 'Moderate' : 'Calm' };
}

/** Tariff grouped by kind for the rates brochure. */
export function tariffGroups(board: BoardStation[]) {
  const m = new Map<string, BoardStation[]>();
  const labelOf = (s: BoardStation) => s.category?.trim() || KIND_LABEL[s.kind];
  for (const s of board) { const k = labelOf(s).toLowerCase(); m.set(k, [...(m.get(k) ?? []), s]); }
  return [...m.entries()].map(([key, list]) => ({ key, kind: list[0]!.kind, label: labelOf(list[0]!), stations: list, from: Math.min(...list.map(s => s.rate_per_hour)) }));
}

/** QR ?table= value to station: case-insensitive name match. */
export function findStation(board: BoardStation[], table: string) {
  const t = table.trim().toLowerCase();
  return t ? board.find(s => s.name.trim().toLowerCase() === t) : undefined;
}

const KEY = 'hisaaboo_club_unlock';
/** The unlock code is remembered in this browser only, so a rescan skips the PIN. */
export function rememberedSecret(slug: string, stationId: string): string {
  try { return (JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, string>)[`${slug}/${stationId}`] ?? ''; } catch { return ''; }
}
export function rememberSecret(slug: string, stationId: string, secret: string | null) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, string>;
    if (secret) all[`${slug}/${stationId}`] = secret; else delete all[`${slug}/${stationId}`];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}
