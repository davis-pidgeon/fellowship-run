import { describe, it, expect } from "vitest";
import { overlaps, countGroupRuns, type TimedActivity } from "./group-run";

const t = (over: Partial<TimedActivity> = {}): TimedActivity => ({
  userId: "me", sportType: "Run", start: Date.parse("2026-08-01T08:00:00Z"), durationSec: 3600, athleteCount: 2, ...over,
});

describe("overlaps", () => {
  it("true when same sport and time windows intersect", () => {
    expect(overlaps(t(), t({ userId: "mate", start: Date.parse("2026-08-01T08:30:00Z") }))).toBe(true);
  });
  it("false for different sport types", () => {
    expect(overlaps(t(), t({ userId: "mate", sportType: "Ride" }))).toBe(false);
  });
  it("false when windows do not intersect", () => {
    expect(overlaps(t(), t({ userId: "mate", start: Date.parse("2026-08-01T20:00:00Z") }))).toBe(false);
  });
});

describe("countGroupRuns", () => {
  it("counts my activities with athleteCount > 1 as total", () => {
    const mine = [t(), t({ athleteCount: 1 }), t({ athleteCount: 3 })];
    expect(countGroupRuns(mine, []).total).toBe(2);
  });
  it("confirms the subset overlapping a fellowship-mate", () => {
    const mine = [t(), t({ start: Date.parse("2026-08-02T08:00:00Z") })];
    const others = [t({ userId: "mate", start: Date.parse("2026-08-01T08:15:00Z") })];
    const r = countGroupRuns(mine, others);
    expect(r.total).toBe(2);
    expect(r.confirmed).toBe(1);
  });
  it("never counts solo (athleteCount 1) even if it overlaps a mate", () => {
    const mine = [t({ athleteCount: 1 })];
    const others = [t({ userId: "mate" })];
    expect(countGroupRuns(mine, others)).toEqual({ total: 0, confirmed: 0 });
  });
});
