import type { getServiceClient } from "./supabase.js";
import { COLLECTABLES } from "../../shared/collectables.js";
import {
  arcsCompleted,
  buildSnapshot,
  collectUnlockProgress,
  computeNewUnlocks,
  type UnlockSnapshot,
} from "../../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../../shared/group-run.js";

export type DbClient = ReturnType<typeof getServiceClient>;

export interface UnlockActivityRow {
  distance_miles: number | null;
  sport_type: string;
  run_date: string;
  moving_seconds: number | null;
  athlete_count: number | null;
}

export interface EvaluateUnlocksResult {
  unlocks: string[];
  unseenUnlocks: string[];
  newlyUnlocked: string[];
  unlockProgress: Record<string, { current: number; target: number }>;
  snapshot: UnlockSnapshot;
}

function extractOpenedQuestIds(openedQuests: unknown): string[] {
  const openedAll: string[] = [];
  if (openedQuests && typeof openedQuests === "object" && !Array.isArray(openedQuests)) {
    for (const v of Object.values(openedQuests as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        for (const id of v) {
          if (typeof id === "string") openedAll.push(id);
        }
      }
    }
  }
  return openedAll;
}

/**
 * Evaluates account-wide collectable unlocks across all fellowships,
 * persists newly satisfied unlocks with `seen_at = null`, and returns
 * owned keys, unseen unlock keys, and live unlock progress.
 */
export async function evaluateUserUnlocks(
  db: DbClient,
  userId: string,
  openedQuests: unknown,
  opts?: {
    lifetimeRows?: UnlockActivityRow[];
    weeklyScopes?: string[];
    now?: Date;
  }
): Promise<EvaluateUnlocksResult> {
  let lifetime = opts?.lifetimeRows;
  if (!lifetime) {
    const { data: lifetimeRows } = await db
      .from("activities")
      .select("distance_miles, sport_type, run_date, moving_seconds, athlete_count")
      .eq("user_id", userId);
    lifetime = (lifetimeRows ?? []) as UnlockActivityRow[];
  }

  let weeklyScopes = opts?.weeklyScopes;
  if (!weeklyScopes) {
    const { data: awardRows } = await db.from("weekly_awards").select("scope").eq("user_id", userId);
    weeklyScopes = [...new Set((awardRows ?? []).map((r: { scope: string }) => r.scope))];
  }

  const completedArcs = arcsCompleted(extractOpenedQuestIds(openedQuests));

  const mineTimed: TimedActivity[] = lifetime.map((r) => ({
    userId,
    sportType: r.sport_type,
    start: Date.parse(r.run_date),
    durationSec: r.moving_seconds ?? 0,
    athleteCount: r.athlete_count ?? 1,
  }));
  const groupRunCount = countGroupRuns(mineTimed, []).total;

  const snapshot = buildSnapshot({
    activities: lifetime.map((r) => ({
      distanceMiles: r.distance_miles ?? 0,
      sportType: r.sport_type,
      runDate: r.run_date,
    })),
    weeklyScopes,
    completedArcs,
    groupRunCount,
    now: opts?.now,
  });

  const { data: ownedRows } = await db
    .from("user_unlocks")
    .select("collectable_key, seen_at")
    .eq("user_id", userId);
  const rows = (ownedRows ?? []) as Array<{ collectable_key: string; seen_at?: string | null }>;
  const ownedKeys = rows.map((r) => r.collectable_key);
  const newlyUnlocked = computeNewUnlocks(snapshot, ownedKeys);

  if (newlyUnlocked.length > 0) {
    await db.from("user_unlocks").upsert(
      newlyUnlocked.map((collectableKey) => ({
        user_id: userId,
        collectable_key: collectableKey,
      })),
      { onConflict: "user_id,collectable_key", ignoreDuplicates: true }
    );
  }

  const unlocks = [...new Set([...ownedKeys, ...newlyUnlocked])];
  const unseenSet = new Set<string>(newlyUnlocked);
  for (const r of rows) {
    if (r.seen_at === null) unseenSet.add(r.collectable_key);
  }
  const unseenUnlocks = COLLECTABLES.map((c) => c.key).filter((k) => unseenSet.has(k));
  for (const k of unseenSet) {
    if (!unseenUnlocks.includes(k)) unseenUnlocks.push(k);
  }

  const unlockProgress = collectUnlockProgress(COLLECTABLES, snapshot);
  return { unlocks, unseenUnlocks, newlyUnlocked, unlockProgress, snapshot };
}

export async function markUnlocksSeen(
  db: DbClient,
  userId: string,
  keys: readonly string[]
): Promise<string[]> {
  const clean = [...new Set(keys.filter((k) => typeof k === "string" && k.trim().length > 0))];
  if (clean.length === 0) return [];
  const { error } = await db
    .from("user_unlocks")
    .update({ seen_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("collectable_key", clean)
    .is("seen_at", null);
  if (error) throw new Error(error.message);
  return clean;
}
