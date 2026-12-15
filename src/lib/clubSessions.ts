/** Club & Sessions: stations (tables, consoles, courts, chairs) with timed sessions. Browser-local, timestamp-based so reloads never change the clock. */

export type StationKind = "snooker" | "pool" | "console" | "turf" | "board" | "salon" | "carcare" | "workspace" | "wellness" | "other";
export type Station = {
  id: string; name: string; kind: StationKind;
  pricingType?: "hourly" | "fixed";
  priceUnit?: string;
  ratePerHour: number;      // ₹ per hour
  minMinutes: number;       // minimum billed time
  blockMinutes: number;     // bill in blocks of N minutes (1 = per minute)
  gstPercent: number;
  category?: string | undefined;        // merchant's own category label, e.g. "VR Lounge"
  title?: string | undefined;           // merchant's own activity/service name, e.g. "GTA VI on PS5"
  description?: string | undefined;     // short highlights shown on the shop brochure
  image?: string | undefined;           // small JPEG data URL thumbnail (first of images)
  activities?: string[] | undefined;    // games/services offered at this spot, shown as badges
  images?: string[] | undefined;        // up to 5 JPEG data URL photos, shown as a slideshow
  addonIds?: string[];      // catalogue products offered as add-ons for this spot
};
export type TabItem = { id: string; name: string; qty: number; price: number; gstPercent: number; productId?: string };
/** A customer's add-on request from the table QR, priced by the shop; waits for the counter to accept. */
export type TabRequest = { id: string; at: number; items: { productId: string; name: string; qty: number; price: number }[] };
export type Session = {
  id: string; stationId: string; customerName: string; phone: string; pin: string;
  startedAt: number; pausedAt?: number; pausedMs: number; items: TabItem[];
  service?: string;
  plannedMinutes?: number;
  requests?: TabRequest[];  // pending customer add-on requests (not billed until accepted)
};
export type ClubState = { stations: Station[]; sessions: Session[] };

export const KIND_LABEL: Record<StationKind, string> = {
  snooker: "Snooker", pool: "Pool", console: "PS5 / Console", turf: "Turf / Court", board: "Board games", salon: "Salon / Spa", carcare: "Car wash / Care", workspace: "Library / Workspace", wellness: "Wellness / Therapy", other: "Other service",
};

const KEY = "hisaaboo_club_v1";
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Minutes actually played (pauses excluded). */
export function playedMs(s: Session, now: number): number {
  const end = s.pausedAt ?? now;
  return Math.max(0, end - s.startedAt - s.pausedMs);
}

/** Minutes charged: at least the minimum, rounded up to the billing block. */
export function billedMinutes(st: Pick<Station, "minMinutes" | "blockMinutes">, ms: number): number {
  const mins = Math.ceil(ms / 60000);
  const block = Math.max(1, Math.floor(st.blockMinutes) || 1);
  return Math.max(Math.max(0, st.minMinutes), Math.ceil(mins / block) * block);
}

export function timeCharge(st: Station, ms: number): number {
  return st.pricingType === "fixed" ? r2(st.ratePerHour) : r2((st.ratePerHour * billedMinutes(st, ms)) / 60);
}

export function itemsTotal(items: TabItem[]): number {
  return r2(items.reduce((a, i) => a + i.qty * i.price, 0));
}

export function sessionTotal(st: Station, s: Session, now: number) {
  const time = timeCharge(st, playedMs(s, now));
  const items = itemsTotal(s.items);
  return { time, items, total: r2(time + items) };
}

export function formatClock(ms: number): string {
  const t = Math.floor(ms / 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60), m = mins % 60;
  return [h ? `${h} hr` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}

export function pause(s: Session, now: number): Session { return s.pausedAt !== undefined ? s : { ...s, pausedAt: now }; }
export function resume(s: Session, now: number): Session {
  if (s.pausedAt === undefined) return s;
  const { pausedAt, ...rest } = s;
  return { ...rest, pausedMs: s.pausedMs + Math.max(0, now - pausedAt) };
}

export function newPin(rand: () => number = Math.random): string {
  return String(Math.floor(rand() * 10000)).padStart(4, "0");
}

/** Invoice lines for settling: one timed line plus every tab item. */
export function settleLines(st: Station, s: Session, now: number) {
  const mins = billedMinutes(st, playedMs(s, now));
  const timeLine = {
    name: `${st.name}${s.service ? ` — ${s.service}` : ""} — ${st.pricingType === "fixed" ? `₹${st.ratePerHour}/${pricingUnit(st)}` : `${formatDuration(mins)} @ ₹${st.ratePerHour}/hr`}`,
    qty: 1, price: timeCharge(st, playedMs(s, now)), gstPercent: st.gstPercent, unit: "Nos",
  };
  return [timeLine, ...s.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, gstPercent: i.gstPercent, product_id: i.productId }))];
}

export function loadClub(): ClubState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && Array.isArray(v.stations) && Array.isArray(v.sessions)) return v as ClubState;
  } catch { /* ignore */ }
  return { stations: [], sessions: [] };
}
export function saveClub(s: ClubState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export const MAX_SPOT_PHOTOS = 5;
/** Photos for a spot, falling back to the single legacy photo. */
export function spotImages(s: { images?: string[] | null | undefined; image?: string | null | undefined }): string[] {
  return s.images?.length ? s.images : s.image ? [s.image] : [];
}
/** Activities for a spot, falling back to the single legacy title. */
export function spotActivities(s: { activities?: string[] | null | undefined; title?: string | null | undefined }): string[] {
  return s.activities?.length ? s.activities : s.title ? [s.title] : [];
}

/** Legacy spots remain hourly; planned duration is a target, never a billing cap. */
export function pricingUnit(st: Pick<Station, "pricingType" | "priceUnit">): string { return st.pricingType === "fixed" ? st.priceUnit?.trim() || "service" : "hour"; }
export function remainingMs(s: Session, now: number): number | null { return s.plannedMinutes ? s.plannedMinutes * 60000 - playedMs(s, now) : null; }
