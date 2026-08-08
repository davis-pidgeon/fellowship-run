import { COLLECTABLES, type Collectable, type UnlockRule } from "./collectables.js";
import { SIDE_QUESTS } from "./sidequests.js";

export interface UnlockSnapshot {
  lifetimeMiles: number;
  longestRunMiles: number;
  weeklyScopes: Set<string>;
  distinctSportTypes: Set<string>;
  milesBySportType: Map<string, number>;
  completedArcs: Set<string>;
  groupRunCount: number;
}

export function ruleSatisfied(rule: UnlockRule, s: UnlockSnapshot): boolean {
  switch (rule.type) {
    case "free": return true;
    case "distance": return s.lifetimeMiles >= rule.miles;
    case "single_run": return s.longestRunMiles >= rule.miles;
    case "weekly_placement": return s.weeklyScopes.has(rule.scope);
    case "activity_type":
      return rule.miles == null
        ? s.distinctSportTypes.has(rule.sportType)
        : (s.milesBySportType.get(rule.sportType) ?? 0) >= rule.miles;
    case "activity_variety": return s.distinctSportTypes.size >= rule.count;
    case "quest_arc": return s.completedArcs.has(rule.arc);
    case "group_run": return s.groupRunCount >= (rule.count ?? 1);
  }
}

// Satisfied collectables that are actually earned (skip the free tier — those
// need no ownership row).
export function evaluateUnlocks(catalog: Collectable[], s: UnlockSnapshot): string[] {
  return catalog
    .filter((c) => c.unlock.type !== "free" && ruleSatisfied(c.unlock, s))
    .map((c) => c.key);
}

export function unlockProgress(rule: UnlockRule, s: UnlockSnapshot): { current: number; target: number } | null {
  switch (rule.type) {
    case "distance": return { current: s.lifetimeMiles, target: rule.miles };
    case "single_run": return { current: s.longestRunMiles, target: rule.miles };
    case "activity_variety": return { current: s.distinctSportTypes.size, target: rule.count };
    case "group_run": return { current: s.groupRunCount, target: rule.count ?? 1 };
    case "activity_type":
      return rule.miles == null ? null : { current: s.milesBySportType.get(rule.sportType) ?? 0, target: rule.miles };
    default: return null; // free, weekly_placement, quest_arc — binary
  }
}

// An arc is complete when every side-quest in it has been opened.
export function arcsCompleted(openedQuestIds: string[]): string[] {
  const opened = new Set(openedQuestIds);
  const byArc = new Map<string, string[]>();
  for (const q of SIDE_QUESTS) {
    const list = byArc.get(q.arc) ?? [];
    list.push(q.id);
    byArc.set(q.arc, list);
  }
  const done: string[] = [];
  for (const [arc, ids] of byArc) {
    if (ids.length > 0 && ids.every((id) => opened.has(id))) done.push(arc);
  }
  return done;
}

export interface SnapshotInput {
  activities: { distanceMiles: number; sportType: string }[];
  weeklyScopes: string[];
  completedArcs: string[];
  groupRunCount: number;
}

export function buildSnapshot(input: SnapshotInput): UnlockSnapshot {
  let lifetimeMiles = 0, longestRunMiles = 0;
  const distinctSportTypes = new Set<string>();
  const milesBySportType = new Map<string, number>();
  for (const a of input.activities) {
    lifetimeMiles += a.distanceMiles;
    if (a.distanceMiles > longestRunMiles) longestRunMiles = a.distanceMiles;
    distinctSportTypes.add(a.sportType);
    milesBySportType.set(a.sportType, (milesBySportType.get(a.sportType) ?? 0) + a.distanceMiles);
  }
  return {
    lifetimeMiles, longestRunMiles, distinctSportTypes, milesBySportType,
    weeklyScopes: new Set(input.weeklyScopes),
    completedArcs: new Set(input.completedArcs),
    groupRunCount: input.groupRunCount,
  };
}

export function computeNewUnlocks(s: UnlockSnapshot, ownedKeys: string[]): string[] {
  const owned = new Set(ownedKeys);
  return evaluateUnlocks(COLLECTABLES, s).filter((k) => !owned.has(k));
}
