import { describe, it, expect } from "vitest";
import { billedMinutes, timeCharge, playedMs, pause, resume, sessionTotal, formatClock, remainingMs, settleLines, type Station, type Session } from "@/lib/clubSessions";

const st: Station = { id: "t1", name: "Table 1", kind: "snooker", ratePerHour: 200, minMinutes: 30, blockMinutes: 15, gstPercent: 18 };
const base: Session = { id: "s", stationId: "t1", customerName: "Rahul", phone: "", pin: "1234", startedAt: 0, pausedMs: 0, items: [] };
const min = 60000;

describe("club session billing", () => {
  it("charges the minimum time for short games", () => {
    expect(billedMinutes(st, 10 * min)).toBe(30);
    expect(timeCharge(st, 10 * min)).toBe(100);
  });
  it("rounds up to the billing block", () => {
    expect(billedMinutes(st, 61 * min)).toBe(75);
    expect(timeCharge(st, 75 * min)).toBe(250);
  });
  it("per-minute billing when block is 1", () => {
    expect(timeCharge({ ...st, minMinutes: 0, blockMinutes: 1 }, 85 * min)).toBe(283.33);
  });
  it("paused time is not charged", () => {
    const p = pause(base, 20 * min);
    expect(playedMs(p, 50 * min)).toBe(20 * min);
    const r = resume(p, 50 * min);
    expect(playedMs(r, 60 * min)).toBe(30 * min);
  });
  it("adds refreshments to the time charge", () => {
    const s = { ...base, items: [{ id: "a", name: "Red Bull", qty: 2, price: 125, gstPercent: 18 }] };
    expect(sessionTotal(st, s, 75 * min)).toEqual({ time: 250, items: 250, total: 500 });
  });
  it("a pause at timestamp zero remains paused until resumed", () => {
    const p = pause(base, 0);
    expect(pause(p, 10 * min).pausedAt).toBe(0);
    expect(resume(p, 10 * min).pausedMs).toBe(10 * min);
  });
  it("formats the clock", () => { expect(formatClock(3723000)).toBe("01:02:03"); });
});

describe('universal pricing', () => {
  it('automatically charges hourly sessions at ₹120/hour', () => {
    const hourly = { ...st, ratePerHour: 120, minMinutes: 0, blockMinutes: 1 };
    expect([15,30,75].map(n => timeCharge(hourly, n * min))).toEqual([30,60,150]);
  });
  it('keeps a ₹350 wash flat regardless of elapsed time and adds upfront items once', () => {
    const wash = { ...st, pricingType: 'fixed' as const, priceUnit: 'wash', ratePerHour: 350 };
    const s = { ...base, items: [{ id: 'x', name: 'Polish', qty: 2, price: 50, gstPercent: 0 }] };
    expect(sessionTotal(wash, s, 25 * min)).toEqual({ time: 350, items: 100, total: 450 });
    expect(sessionTotal(wash, s, 125 * min).total).toBe(450);
  });
});

describe('planned duration and invoice labels', () => {
  it('excludes pauses from countdown and continues hourly billing into overtime', () => {
    const s = { ...base, plannedMinutes: 30, pausedMs: 10 * min };
    expect(remainingMs(s, 25 * min)).toBe(15 * min);
    expect(remainingMs(s, 45 * min)).toBe(-5 * min);
    expect(timeCharge({ ...st, ratePerHour: 120, minMinutes: 0, blockMinutes: 1 }, playedMs(s,45 * min))).toBe(70);
  });
  it('includes chosen service and flat unit on the invoice without altering add-ons', () => {
    const lines = settleLines({ ...st, pricingType: 'fixed', priceUnit: 'wash', ratePerHour: 350 }, { ...base, service: 'Foam wash', items: [{ id: 'p', name: 'Polish', qty: 2, price: 50, gstPercent: 0 }] }, 25 * min);
    expect(lines[0]).toMatchObject({ name: 'Table 1 — Foam wash — ₹350/wash', price: 350, qty: 1 });
    expect(lines[1]).toMatchObject({ name: 'Polish', price: 50, qty: 2 });
  });
});
