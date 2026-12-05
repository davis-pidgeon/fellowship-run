import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "../_lib/supabase.js";
import { getEnv } from "../_lib/env.js";
import { weekStart, weekStartsBetween, isCompletedWeek } from "../../shared/weeks.js";
import { computeWeekWinners, type FellowshipInput } from "../../shared/weekly.js";
import type { Fellowship, RunActivity } from "../../shared/types.js";
import { planWeeklyAwardPushes, sendPushToUsers } from "../_lib/push.js";
import {
  isEncryptedToken,
  syncUserById,
  type DbClient,
  type SyncUserOptions,
} from "../_lib/syncUser.js";

export interface AwardRow {
  week_start: string;
  scope: "global_pooled" | "global_percapita" | "member";
  fellowship_id: string;
  user_id: string | null;
  metric_value: number;
}

// Pure planner: for each completed week from the earliest activity forward that
// is not already recorded, compute winners and flatten to insertable rows.
export function planFinalization(args: {
  inputs: FellowshipInput[];
  earliestActivityDate: string | null;
  now: Date;
  recordedWeeks: Set<string>;
}): AwardRow[] {
  const { inputs, earliestActivityDate, now, recordedWeeks } = args;
  if (!earliestActivityDate) return [];
  const todayWeek = weekStart(now);
  const weeks = weekStartsBetween(earliestActivityDate, todayWeek)
    .filter((w) => isCompletedWeek(w, now) && !recordedWeeks.has(w));

  const rows: AwardRow[] = [];
  for (const w of weeks) {
    const winners = computeWeekWinners(inputs, w);
    if (winners.globalPooled) rows.push({ week_start: w, scope: "global_pooled", fellowship_id: winners.globalPooled.fellowshipId, user_id: null, metric_value: winners.globalPooled.value });
    if (winners.globalPerCapita) rows.push({ week_start: w, scope: "global_percapita", fellowship_id: winners.globalPerCapita.fellowshipId, user_id: null, metric_value: winners.globalPerCapita.value });
    for (const m of winners.members) rows.push({ week_start: w, scope: "member", fellowship_id: m.fellowshipId, user_id: m.userId, metric_value: m.value });
  }
  return rows;
}

// Load every fellowship + its members' activities into FellowshipInput[].
async function loadInputs(db: ReturnType<typeof getServiceClient>): Promise<{
  inputs: FellowshipInput[];
  earliest: string | null;
  fellowshipNames: Map<string, string>;
  membersByFellowship: Map<string, string[]>;
}> {
  const { data: fships } = await db.from("fellowship").select("id, name, start_date, allowed_activity_types, activity_multipliers");
  const { data: memberships } = await db.from("fellowship_members").select("user_id, fellowship_id");
  const { data: acts } = await db.from("activities").select("user_id, distance_miles, run_date, sport_type");

  const actsByUser = new Map<string, RunActivity[]>();
  let earliest: string | null = null;
  for (const a of acts ?? []) {
    const list = actsByUser.get(a.user_id) ?? [];
    list.push({ stravaActivityId: 0, distanceMiles: a.distance_miles ?? 0, runDate: a.run_date, name: "", sportType: a.sport_type });
    actsByUser.set(a.user_id, list);
    if (a.run_date && (earliest === null || a.run_date < earliest)) earliest = a.run_date;
  }
  const membersByF = new Map<string, string[]>();
  for (const m of memberships ?? []) {
    const list = membersByF.get(m.fellowship_id) ?? [];
    list.push(m.user_id);
    membersByF.set(m.fellowship_id, list);
  }
  const fellowshipNames = new Map<string, string>();
  const inputs: FellowshipInput[] = (fships ?? []).map((f) => {
    fellowshipNames.set(f.id, f.name);
    const fellowship: Fellowship = { id: f.id, name: f.name, startDate: f.start_date, allowedActivityTypes: f.allowed_activity_types, activityMultipliers: (f.activity_multipliers as Record<string, number>) ?? {} };
    const members = (membersByF.get(f.id) ?? []).map((uid) => ({ userId: uid, activities: actsByUser.get(uid) ?? [] }));
    return { fellowship, members };
  });
  return { inputs, earliest, fellowshipNames, membersByFellowship: membersByF };
}

export interface DailySyncFailure {
  userId: string;
  error: string;
}

export interface DailySyncSummary {
  ok: true;
  totalUsers: number;
  synced: number;
  skipped: number;
  newActivities: number;
  errors: number;
  failures: DailySyncFailure[];
}

export interface DailySyncOptions {
  syncUser?: typeof syncUserById;
  syncOptions?: SyncUserOptions;
  concurrency?: number;
}

/**
 * Iterates all connected Strava users (skipping demo/ghost/deauthorized accounts)
 * and runs `syncUserById` with bounded concurrency and per-user error isolation.
 */
export async function runDailySync(
  db: DbClient,
  options?: DailySyncOptions
): Promise<DailySyncSummary> {
  const { data: users, error } = await db
    .from("users")
    .select("id, strava_athlete_id, strava_access_token, strava_refresh_token");
  if (error) {
    throw new Error(`Failed to load users for daily sync: ${error.message}`);
  }

  const rows = (users ?? []) as Array<{
    id: string;
    strava_athlete_id: number | null;
    strava_access_token: unknown;
    strava_refresh_token: unknown;
  }>;

  const connected: string[] = [];
  let skipped = 0;

  for (const u of rows) {
    const athleteId = Number(u.strava_athlete_id);
    if (
      !Number.isFinite(athleteId) ||
      athleteId <= 0 ||
      !isEncryptedToken(u.strava_access_token) ||
      !isEncryptedToken(u.strava_refresh_token)
    ) {
      skipped++;
      continue;
    }
    connected.push(u.id);
  }

  const syncFn = options?.syncUser ?? syncUserById;
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 3, connected.length || 1));
  let synced = 0;
  let newActivities = 0;
  let errors = 0;
  const failures: DailySyncFailure[] = [];

  let cursor = 0;
  async function worker() {
    while (cursor < connected.length) {
      const idx = cursor++;
      const userId = connected[idx];
      try {
        const result = await syncFn(db, userId, options?.syncOptions);
        if (result.ok) {
          synced++;
          newActivities += result.importedCount;
        } else if (result.error === "no_strava_tokens") {
          skipped++;
        } else {
          errors++;
          failures.push({ userId, error: result.error });
          console.warn("[daily-sync] user sync failed", { userId, error: result.error });
        }
      } catch (err) {
        errors++;
        const message = err instanceof Error ? err.message : String(err);
        failures.push({ userId, error: message });
        console.error("[daily-sync] unexpected exception syncing user", { userId, error: message });
      }
    }
  }

  if (connected.length > 0) {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  return {
    ok: true,
    totalUsers: rows.length,
    synced,
    skipped,
    newActivities,
    errors,
    failures,
  };
}

export async function handleCronRequest(
  req: VercelRequest,
  res: VercelResponse,
  dbOverride?: DbClient,
  dailyOptions?: DailySyncOptions
) {
  // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`. Reject anything else.
  const secret = getEnv("CRON_SECRET");
  if (req.headers?.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }

  const kind = Array.isArray(req.query?.kind) ? req.query.kind[0] : req.query?.kind;
  if (kind === "daily-sync") {
    if (req.method !== "GET" && req.method !== "POST") {
      return res.status(405).end();
    }
    const db = dbOverride ?? getServiceClient();
    const summary = await runDailySync(db, dailyOptions);
    return res.status(200).json(summary);
  }

  const db = dbOverride ?? getServiceClient();
  const { inputs, earliest, fellowshipNames, membersByFellowship } = await loadInputs(db);
  const { data: recorded } = await db.from("weekly_awards").select("week_start");
  const recordedWeeks = new Set((recorded ?? []).map((r: { week_start: string }) => r.week_start));

  const rows = planFinalization({ inputs, earliestActivityDate: earliest, now: new Date(), recordedWeeks });
  if (rows.length) {
    const { error } = await db.from("weekly_awards").insert(rows);
    // 23505 = unique_violation: a concurrent run already recorded these weeks; safe to ignore
    // (the partial unique indexes are the backstop). Any other error should surface.
    if (error && error.code !== "23505") return res.status(500).json({ error: error.message });
    if (!error) {
      const pushTargets = planWeeklyAwardPushes(rows, fellowshipNames, membersByFellowship);
      if (pushTargets.length > 0) {
        await Promise.allSettled(
          pushTargets.map((t) => sendPushToUsers(db, t.userIds, t.payload, { urgency: t.urgency }))
        );
      }
    }
  }
  return res.status(200).json({ finalized: rows.length });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleCronRequest(req, res);
}
