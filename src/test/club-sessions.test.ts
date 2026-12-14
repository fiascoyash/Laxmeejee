import { describe, it, expect } from "vitest";
import { billedMinutes, timeCharge, playedMs, pause, resume, sessionTotal, formatClock, type Station, type Session } from "@/lib/clubSessions";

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
