import { describe, it, expect } from "vitest";
import {
  ruleSatisfied, evaluateUnlocks, unlockProgress, collectUnlockProgress, arcsCompleted, buildSnapshot, computeNewUnlocks,
  type UnlockSnapshot,
} from "./unlocks";
import { COLLECTABLES, type Collectable } from "./collectables";
import { SIDE_QUESTS } from "./sidequests";

const snap = (over: Partial<UnlockSnapshot> = {}): UnlockSnapshot => ({
  lifetimeMiles: 0, longestRunMiles: 0, weeklyScopes: new Set(), distinctSportTypes: new Set(),
  milesBySportType: new Map(), completedArcs: new Set(), groupRunCount: 0,
  bestMilesByMonth: new Map(), currentMonthMiles: new Map(), ...over,
});

describe("ruleSatisfied", () => {
  it("distance: met at/above threshold", () => {
    expect(ruleSatisfied({ type: "distance", miles: 100 }, snap({ lifetimeMiles: 100 }))).toBe(true);
    expect(ruleSatisfied({ type: "distance", miles: 100 }, snap({ lifetimeMiles: 99 }))).toBe(false);
  });
  it("single_run: longest activity meets threshold", () => {
    expect(ruleSatisfied({ type: "single_run", miles: 13.1 }, snap({ longestRunMiles: 14 }))).toBe(true);
  });
  it("weekly_placement: holds the scope", () => {
    expect(ruleSatisfied({ type: "weekly_placement", scope: "member" }, snap({ weeklyScopes: new Set(["member"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "weekly_placement", scope: "global_pooled" }, snap({ weeklyScopes: new Set(["member"]) }))).toBe(false);
  });
  it("activity_type: presence, or miles when specified", () => {
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride" }, snap({ distinctSportTypes: new Set(["Ride"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride", miles: 20 }, snap({ milesBySportType: new Map([["Ride", 25]]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride", miles: 20 }, snap({ milesBySportType: new Map([["Ride", 5]]) }))).toBe(false);
  });
  it("activity_variety: distinct sport-type count", () => {
    expect(ruleSatisfied({ type: "activity_variety", count: 3 }, snap({ distinctSportTypes: new Set(["Run", "Ride", "Swim"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_variety", count: 3 }, snap({ distinctSportTypes: new Set(["Run", "Ride"]) }))).toBe(false);
  });
  it("quest_arc: arc completed", () => {
    expect(ruleSatisfied({ type: "quest_arc", arc: "dwarves" }, snap({ completedArcs: new Set(["dwarves"]) }))).toBe(true);
  });
  it("group_run: count threshold (default 1)", () => {
    expect(ruleSatisfied({ type: "group_run" }, snap({ groupRunCount: 1 }))).toBe(true);
    expect(ruleSatisfied({ type: "group_run", count: 3 }, snap({ groupRunCount: 2 }))).toBe(false);
  });
  it("month_distance: checks best single-year monthly total", () => {
    expect(ruleSatisfied({ type: "month_distance", month: 12, miles: 25 }, snap({ bestMilesByMonth: new Map([[12, 25]]) }))).toBe(true);
    expect(ruleSatisfied({ type: "month_distance", month: 12, miles: 25 }, snap({ bestMilesByMonth: new Map([[12, 24.9]]) }))).toBe(false);
  });
});

describe("evaluateUnlocks", () => {
  const cat: Collectable[] = [
    { key: "free-hero", kind: "character", name: "H", icon: "", unlock: { type: "free" } },
    { key: "far", kind: "item", name: "F", icon: "", slot: "weapon", tier: "unlockable", unlock: { type: "distance", miles: 500 } },
    { key: "near", kind: "item", name: "N", icon: "", slot: "head", tier: "unlockable", unlock: { type: "distance", miles: 50 } },
  ];
  it("returns only satisfied, non-free keys", () => {
    expect(evaluateUnlocks(cat, snap({ lifetimeMiles: 100 }))).toEqual(["near"]);
  });
});

describe("unlockProgress", () => {
  it("reports current/target for measurable rules", () => {
    expect(unlockProgress({ type: "distance", miles: 250 }, snap({ lifetimeMiles: 180 }))).toEqual({ current: 180, target: 250 });
  });
  it("reports current/target for month_distance using current year month total", () => {
    expect(unlockProgress({ type: "month_distance", month: 12, miles: 25 }, snap({
      bestMilesByMonth: new Map([[12, 30]]),
      currentMonthMiles: new Map([[12, 12.4]]),
    }))).toEqual({ current: 12.4, target: 25 });
  });
  it("collectUnlockProgress skips retired items while populating progress for active measurable rules", () => {
    const progress = collectUnlockProgress(COLLECTABLES, snap({ currentMonthMiles: new Map([[12, 14]]) }));
    expect(progress["santa-coat"]).toBeUndefined();
    expect(progress["candy-cane"]).toBeUndefined();

    const activeSample: Collectable[] = [
      { key: "active-winter", kind: "item", name: "Active", icon: "", slot: "body", tier: "unlockable", unlock: { type: "month_distance", month: 1, miles: 25 } },
      { key: "retired-item", kind: "item", name: "Retired", icon: "", slot: "body", tier: "unlockable", retired: true, unlock: { type: "month_distance", month: 1, miles: 50 } },
    ];
    expect(collectUnlockProgress(activeSample, snap({ currentMonthMiles: new Map([[1, 14]]) }))).toEqual({
      "active-winter": { current: 14, target: 25 },
    });
  });
  it("returns null for binary rules", () => {
    expect(unlockProgress({ type: "weekly_placement", scope: "member" }, snap())).toBeNull();
    expect(unlockProgress({ type: "free" }, snap())).toBeNull();
  });
});

describe("arcsCompleted", () => {
  it("returns an arc only when every quest in it is opened", () => {
    // 'general' arc has many quests; a single opened id must NOT complete it.
    expect(arcsCompleted(["general-1"])).not.toContain("general");
  });
  it("marks an arc complete when every quest in it is opened", () => {
    const arc = SIDE_QUESTS[0].arc;
    const ids = SIDE_QUESTS.filter((q) => q.arc === arc).map((q) => q.id);
    expect(arcsCompleted(ids)).toContain(arc);
  });
});

describe("buildSnapshot", () => {
  it("aggregates lifetime miles, longest, variety, per-type miles", () => {
    const s = buildSnapshot({
      activities: [
        { distanceMiles: 5, sportType: "Run" },
        { distanceMiles: 10, sportType: "Run" },
        { distanceMiles: 20, sportType: "Ride" },
      ],
      weeklyScopes: ["member"], completedArcs: ["elves"], groupRunCount: 2,
    });
    expect(s.lifetimeMiles).toBe(35);
    expect(s.longestRunMiles).toBe(20);
    expect(s.distinctSportTypes).toEqual(new Set(["Run", "Ride"]));
    expect(s.milesBySportType.get("Run")).toBe(15);
    expect(s.weeklyScopes.has("member")).toBe(true);
    expect(s.completedArcs.has("elves")).toBe(true);
    expect(s.groupRunCount).toBe(2);
  });

  it("buckets monthly totals per UTC year so past Decembers never stack with current December", () => {
    const s = buildSnapshot({
      activities: [
        { distanceMiles: 15, sportType: "Run", runDate: "2025-12-05T10:00:00Z" },
        { distanceMiles: 8, sportType: "Run", runDate: "2026-12-01T10:00:00Z" },
        { distanceMiles: 6, sportType: "Run", runDate: "2026-12-10T10:00:00Z" },
        { distanceMiles: 10, sportType: "Run", runDate: "2026-11-30T10:00:00Z" },
      ],
      weeklyScopes: [],
      completedArcs: [],
      groupRunCount: 0,
      now: new Date("2026-12-10T14:30:00Z"),
    });
    expect(s.currentMonthMiles.get(12)).toBe(14);
    expect(s.bestMilesByMonth.get(12)).toBe(15);
    expect(evaluateUnlocks(
      COLLECTABLES.map((c) => (c.eventId === "christmas" ? { ...c, retired: false } : c)),
      s
    )).toEqual(["santa-hat", "rudolph-nose"]);
  });

  it("skips retired Christmas items in computeNewUnlocks even with 50+ December miles", () => {
    const s = buildSnapshot({
      activities: [
        { distanceMiles: 25, sportType: "Run", runDate: "2026-12-02" },
        { distanceMiles: 25, sportType: "Run", runDate: "2026-12-09" },
      ],
      weeklyScopes: [],
      completedArcs: [],
      groupRunCount: 0,
      now: new Date("2026-12-10T14:30:00Z"),
    });
    expect(s.currentMonthMiles.get(12)).toBe(50);
    expect(computeNewUnlocks(s, [])).toEqual([]);
  });
});

describe("computeNewUnlocks", () => {
  it("excludes already-owned keys", () => {
    const s = buildSnapshot({ activities: [{ distanceMiles: 1000, sportType: "Run" }], weeklyScopes: [], completedArcs: [], groupRunCount: 0 });
    const all = computeNewUnlocks(s, []);
    const skipOne = computeNewUnlocks(s, all.slice(0, 1));
    expect(skipOne).toEqual(all.slice(1));
  });
});
