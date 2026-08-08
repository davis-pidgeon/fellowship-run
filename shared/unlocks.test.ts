import { describe, it, expect } from "vitest";
import {
  ruleSatisfied, evaluateUnlocks, unlockProgress, arcsCompleted, buildSnapshot, computeNewUnlocks,
  type UnlockSnapshot,
} from "./unlocks";
import type { Collectable } from "./collectables";
import { SIDE_QUESTS } from "./sidequests";

const snap = (over: Partial<UnlockSnapshot> = {}): UnlockSnapshot => ({
  lifetimeMiles: 0, longestRunMiles: 0, weeklyScopes: new Set(), distinctSportTypes: new Set(),
  milesBySportType: new Map(), completedArcs: new Set(), groupRunCount: 0, ...over,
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
});

describe("computeNewUnlocks", () => {
  it("excludes already-owned keys", () => {
    const s = buildSnapshot({ activities: [{ distanceMiles: 1000, sportType: "Run" }], weeklyScopes: [], completedArcs: [], groupRunCount: 0 });
    const all = computeNewUnlocks(s, []);
    const skipOne = computeNewUnlocks(s, all.slice(0, 1));
    expect(skipOne).toEqual(all.slice(1));
  });
});
