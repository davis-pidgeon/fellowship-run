import { getServiceClient } from "./supabase.js";
import { getEnv } from "./env.js";
import { decrypt, encrypt } from "./crypto.js";
import { refreshTokens, fetchRunsSince } from "./strava.js";
import {
  memberTotal,
  earliestStartDate,
  unionActivityTypes,
  newActivitiesOnly,
  computeFellowshipTotals,
} from "../../shared/fellowship-sync.js";
import { crossedLandmarks } from "../../shared/milestones.js";
import { ROUTE } from "../../shared/route.js";
import type { Fellowship, FellowshipBadge, RunActivity } from "../../shared/types.js";
import { buildSnapshot, computeNewUnlocks, arcsCompleted } from "../../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../../shared/group-run.js";
import { planSyncPushMessages, sendPushToUsers } from "./push.js";

export type DbClient = ReturnType<typeof getServiceClient>;

export interface SyncUserOptions {
  viewFellowshipId?: string;
  encryptionKey?: string;
  defaultStravaClientId?: string;
  defaultStravaClientSecret?: string;
  fetchImpl?: typeof fetch;
  sendPush?: typeof sendPushToUsers;
  now?: () => number;
}

export type SyncUserErrorCode =
  | "unauthenticated"
  | "no_fellowship_membership"
  | "no_strava_tokens"
  | "reconnect"
  | "rate_limited"
  | "strava_unavailable"
  | "missing_strava_credentials";

export type SyncUserResult =
  | {
      ok: true;
      userId: string;
      importedCount: number;
      totalMiles: number;
      fellowshipMiles: number;
      newBadges: FellowshipBadge[];
      newlyUnlocked: string[];
    }
  | {
      ok: false;
      status: 401 | 409 | 429 | 500 | 502;
      error: SyncUserErrorCode;
    };

export type AthleteSyncResult =
  | SyncUserResult
  | {
      ok: false;
      status: 404;
      error: "unknown_athlete";
    };

const ENCRYPTED_TOKEN_RE = /^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/i;

export function isEncryptedToken(value: unknown): value is string {
  return typeof value === "string" && ENCRYPTED_TOKEN_RE.test(value.trim());
}

interface ExistingActivityRow {
  strava_activity_id: number;
  name?: string | null;
  distance_miles?: number | null;
  sport_type?: string | null;
  moving_seconds?: number | null;
  athlete_count?: number | null;
}

function diffExistingActivity(prev: ExistingActivityRow, next: RunActivity): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (prev.name !== next.name) patch.name = next.name;
  if (typeof prev.distance_miles !== "number" || Math.abs(prev.distance_miles - next.distanceMiles) > 1e-6) {
    patch.distance_miles = next.distanceMiles;
  }
  if (prev.sport_type !== next.sportType) patch.sport_type = next.sportType;
  if (next.movingSeconds != null && prev.moving_seconds !== next.movingSeconds) {
    patch.moving_seconds = next.movingSeconds;
  }
  const nextAthleteCount = next.athleteCount ?? 1;
  if (prev.athlete_count !== nextAthleteCount) {
    patch.athlete_count = nextAthleteCount;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Runs a full idempotent Strava sync for a single user:
 * refreshes tokens if near expiry, imports new activities, backfills durations,
 * evaluates user & fellowship milestones, computes collectable unlocks,
 * and dispatches Web Push notifications.
 */
export async function syncUserById(
  db: DbClient,
  userId: string,
  options?: SyncUserOptions
): Promise<SyncUserResult> {
  const key = options?.encryptionKey ?? getEnv("TOKEN_ENCRYPTION_KEY");

  const { data: user } = await db
    .from("users")
    .select(
      "id, display_name, strava_access_token, strava_refresh_token, token_expires_at, strava_client_id, strava_client_secret, opened_quests"
    )
    .eq("id", userId)
    .maybeSingle();
  if (!user) return { ok: false, status: 401, error: "unauthenticated" };

  const { data: memberships } = await db
    .from("fellowship_members")
    .select("joined_at, fellowship:fellowship_id(id, name, start_date, allowed_activity_types, activity_multipliers)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: true });
  const fellowships: (Fellowship & { name: string })[] = (memberships ?? [])
    .map(
      (m) =>
        m.fellowship as unknown as {
          id: string;
          name: string;
          start_date: string;
          allowed_activity_types: string[];
          activity_multipliers: unknown;
        } | null
    )
    .filter((f): f is NonNullable<typeof f> => !!f)
    .map((f) => ({
      id: f.id,
      name: f.name,
      startDate: f.start_date,
      allowedActivityTypes: f.allowed_activity_types,
      activityMultipliers: (f.activity_multipliers as Record<string, number>) ?? {},
    }));
  if (fellowships.length === 0) {
    return { ok: false, status: 500, error: "no_fellowship_membership" };
  }

  if (!isEncryptedToken(user.strava_access_token) || !isEncryptedToken(user.strava_refresh_token)) {
    return { ok: false, status: 409, error: "no_strava_tokens" };
  }

  let accessToken: string;
  let refreshToken: string;
  try {
    accessToken = decrypt(user.strava_access_token, key);
    refreshToken = decrypt(user.strava_refresh_token, key);
  } catch {
    return { ok: false, status: 409, error: "no_strava_tokens" };
  }

  let appClientId = user.strava_client_id ?? options?.defaultStravaClientId ?? process.env.STRAVA_CLIENT_ID ?? "";
  let appClientSecret = options?.defaultStravaClientSecret ?? process.env.STRAVA_CLIENT_SECRET ?? "";
  if (user.strava_client_secret) {
    try {
      appClientSecret = decrypt(user.strava_client_secret, key);
    } catch {
      return { ok: false, status: 409, error: "reconnect" };
    }
  }
  if (!appClientId || !appClientSecret) {
    return { ok: false, status: 500, error: "missing_strava_credentials" };
  }

  const nowMs = options?.now ? options.now() : Date.now();
  const expiresMs = new Date(user.token_expires_at).getTime();
  if (!Number.isFinite(expiresMs) || nowMs >= expiresMs - 60_000) {
    try {
      const refreshed = await refreshTokens(refreshToken, {
        clientId: appClientId,
        clientSecret: appClientSecret,
        fetchImpl: options?.fetchImpl,
      });
      accessToken = refreshed.accessToken;
      await db
        .from("users")
        .update({
          strava_access_token: encrypt(refreshed.accessToken, key),
          strava_refresh_token: encrypt(refreshed.refreshToken, key),
          token_expires_at: new Date(refreshed.expiresAt * 1000).toISOString(),
        })
        .eq("id", userId);
    } catch {
      return { ok: false, status: 409, error: "reconnect" };
    }
  }

  const afterEpoch = Math.floor(new Date(earliestStartDate(fellowships)).getTime() / 1000);
  const allowedTypes = new Set(unionActivityTypes(fellowships));
  let fetched: RunActivity[];
  try {
    fetched = await fetchRunsSince(accessToken, afterEpoch, allowedTypes, options?.fetchImpl);
  } catch (e) {
    if (e instanceof Error && e.message.includes("rate limit")) {
      return { ok: false, status: 429, error: "rate_limited" };
    }
    return { ok: false, status: 502, error: "strava_unavailable" };
  }

  const { data: existingRows } = await db
    .from("activities")
    .select("strava_activity_id, name, distance_miles, sport_type, moving_seconds, athlete_count")
    .eq("user_id", userId);
  const existingList = (existingRows ?? []) as ExistingActivityRow[];
  const existingById = new Map(existingList.map((a) => [a.strava_activity_id, a]));
  const newActivities = newActivitiesOnly(fetched, [...existingById.keys()]);

  if (newActivities.length > 0) {
    await db.from("activities").upsert(
      newActivities.map((a) => ({
        user_id: userId,
        strava_activity_id: a.stravaActivityId,
        distance_miles: a.distanceMiles,
        run_date: a.runDate,
        name: a.name,
        moving_seconds: a.movingSeconds ?? null,
        sport_type: a.sportType,
        athlete_count: a.athleteCount ?? 1,
      })),
      { onConflict: "strava_activity_id", ignoreDuplicates: true }
    );
  }

  // Refresh changed metadata/metrics (e.g. edited Strava title/Saying, cropped distance, sport type, duration, athlete_count).
  for (const a of fetched) {
    const prev = existingById.get(a.stravaActivityId);
    if (!prev) continue;
    const patch = diffExistingActivity(prev, a);
    if (!patch) continue;
    await db
      .from("activities")
      .update(patch)
      .eq("user_id", userId)
      .eq("strava_activity_id", a.stravaActivityId);
  }

  const { data: allActivityRows } = await db
    .from("activities")
    .select("strava_activity_id, distance_miles, run_date, sport_type")
    .eq("user_id", userId);
  const activitiesAfter: RunActivity[] = (allActivityRows ?? []).map((a) => ({
    stravaActivityId: a.strava_activity_id,
    distanceMiles: a.distance_miles,
    runDate: a.run_date,
    name: "",
    sportType: a.sport_type,
  }));
  const addedIds = new Set(newActivities.map((a) => a.stravaActivityId));
  const activitiesBefore = activitiesAfter.filter((a) => !addedIds.has(a.stravaActivityId));

  const perFellowship = computeFellowshipTotals(fellowships, activitiesBefore, activitiesAfter, ROUTE);

  const newBadges: FellowshipBadge[] = [];
  const personalRunsForPush: {
    fellowshipId: string;
    addedMiles: number;
    totalMiles: number;
  }[] = [];
  const fellowshipRunsForPush: {
    fellowshipId: string;
    fellowshipName: string;
    addedMiles: number;
    memberIds: string[];
  }[] = [];
  const fellowshipMilestonesForPush: {
    fellowshipId: string;
    fellowshipName: string;
    landmarkName: string;
    memberIds: string[];
  }[] = [];
  const userMilestonesForPush: {
    fellowshipId: string;
    fellowshipName: string;
    landmarkName: string;
  }[] = [];
  let responseTotalMiles = 0;
  let responseFellowshipMiles = 0;

  for (const result of perFellowship) {
    const fellowship = fellowships.find((f) => f.id === result.fellowshipId)!;
    if (fellowship.id === options?.viewFellowshipId) responseTotalMiles = result.newTotalMiles;

    for (const m of result.crossed) {
      await db.from("milestone_awards").upsert(
        { scope: "user", user_id: userId, fellowship_id: fellowship.id, landmark_id: m.landmarkId },
        { onConflict: "scope,user_id,fellowship_id,landmark_id", ignoreDuplicates: true }
      );
      newBadges.push({ fellowshipId: fellowship.id, fellowshipName: fellowship.name, milestone: m });
      userMilestonesForPush.push({
        fellowshipId: fellowship.id,
        fellowshipName: fellowship.name,
        landmarkName: m.name,
      });
    }

    // Fellowship-wide pooled total and crossings.
    const { data: fellowshipMembers } = await db
      .from("fellowship_members")
      .select("user_id")
      .eq("fellowship_id", fellowship.id);
    const memberIds = (fellowshipMembers ?? []).map((m: { user_id: string }) => m.user_id);
    const { data: memberActivities } = await db
      .from("activities")
      .select("user_id, distance_miles, run_date, sport_type")
      .in("user_id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"]);
    const allMemberActivities: RunActivity[] = (memberActivities ?? []).map((a) => ({
      stravaActivityId: 0,
      distanceMiles: a.distance_miles,
      runDate: a.run_date,
      name: "",
      sportType: a.sport_type,
    }));
    const pooledAfter = memberTotal(allMemberActivities, fellowship);
    const addedForSyncer = memberTotal(newActivities, fellowship);
    const pooledBefore = pooledAfter - addedForSyncer;
    if (fellowship.id === options?.viewFellowshipId) responseFellowshipMiles = pooledAfter;
    personalRunsForPush.push({
      fellowshipId: fellowship.id,
      addedMiles: addedForSyncer,
      totalMiles: result.newTotalMiles,
    });
    fellowshipRunsForPush.push({
      fellowshipId: fellowship.id,
      fellowshipName: fellowship.name,
      addedMiles: addedForSyncer,
      memberIds,
    });

    for (const m of crossedLandmarks(pooledBefore, pooledAfter, ROUTE)) {
      const { data: existingAward } = await db
        .from("milestone_awards")
        .select("id")
        .eq("scope", "fellowship")
        .eq("fellowship_id", fellowship.id)
        .eq("landmark_id", m.landmarkId)
        .maybeSingle();
      if (!existingAward) {
        await db.from("milestone_awards").insert({
          scope: "fellowship",
          user_id: null,
          fellowship_id: fellowship.id,
          landmark_id: m.landmarkId,
        });
        newBadges.push({ fellowshipId: fellowship.id, fellowshipName: fellowship.name, milestone: m });
        fellowshipMilestonesForPush.push({
          fellowshipId: fellowship.id,
          fellowshipName: fellowship.name,
          landmarkName: m.name,
          memberIds,
        });
      }
    }
  }

  // ---- Account-wide unlock evaluation (all fellowships) ----
  const { data: lifetimeRows } = await db
    .from("activities")
    .select("distance_miles, sport_type, run_date, moving_seconds, athlete_count")
    .eq("user_id", userId);
  const lifetime = lifetimeRows ?? [];

  const { data: awardRows } = await db.from("weekly_awards").select("scope").eq("user_id", userId);
  const weeklyScopes = [...new Set((awardRows ?? []).map((r: { scope: string }) => r.scope))];

  const openedAll: string[] = [];
  const oq = user.opened_quests;
  if (oq && typeof oq === "object" && !Array.isArray(oq)) {
    for (const v of Object.values(oq as Record<string, unknown>)) {
      if (Array.isArray(v)) openedAll.push(...(v as string[]));
    }
  }
  const completedArcs = arcsCompleted(openedAll);

  const toTimed = (
    r: {
      user_id?: string;
      sport_type: string;
      run_date: string;
      moving_seconds: number | null;
      athlete_count: number | null;
    },
    uid: string
  ): TimedActivity => ({
    userId: r.user_id ?? uid,
    sportType: r.sport_type,
    start: Date.parse(r.run_date),
    durationSec: r.moving_seconds ?? 0,
    athleteCount: r.athlete_count ?? 1,
  });
  const mineTimed = lifetime.map((r) => toTimed({ ...r, user_id: userId }, userId));
  const groupRunCount = countGroupRuns(mineTimed, []).total;

  const snapshot = buildSnapshot({
    activities: lifetime.map((r) => ({ distanceMiles: r.distance_miles, sportType: r.sport_type })),
    weeklyScopes,
    completedArcs: [...completedArcs],
    groupRunCount,
  });

  const { data: ownedRows } = await db.from("user_unlocks").select("collectable_key").eq("user_id", userId);
  const ownedKeys = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);
  const newlyUnlocked = computeNewUnlocks(snapshot, ownedKeys);
  if (newlyUnlocked.length > 0) {
    await db.from("user_unlocks").upsert(
      newlyUnlocked.map((collectableKey) => ({ user_id: userId, collectable_key: collectableKey })),
      { onConflict: "user_id,collectable_key", ignoreDuplicates: true }
    );
  }

  const primaryPersonalRun =
    (options?.viewFellowshipId
      ? personalRunsForPush.find((r) => r.fellowshipId === options.viewFellowshipId && r.addedMiles > 0)
      : undefined) ??
    personalRunsForPush.find((r) => r.addedMiles > 0) ??
    null;

  const latestActivityId =
    newActivities.length > 0
      ? newActivities.reduce((best, cur) => {
          const bestTs = Date.parse(best.runDate);
          const curTs = Date.parse(cur.runDate);
          if (Number.isFinite(curTs) && (!Number.isFinite(bestTs) || curTs > bestTs)) return cur;
          if (curTs === bestTs && cur.stravaActivityId > best.stravaActivityId) return cur;
          return best;
        }).stravaActivityId
      : undefined;

  const pushTargets = planSyncPushMessages({
    syncerId: userId,
    syncerName: user.display_name ?? "A Fellowship member",
    newActivityCount: newActivities.length,
    syncEventKey: latestActivityId,
    personalRun: primaryPersonalRun
      ? { addedMiles: primaryPersonalRun.addedMiles, totalMiles: primaryPersonalRun.totalMiles }
      : null,
    fellowshipRuns: fellowshipRunsForPush,
    fellowshipMilestones: fellowshipMilestonesForPush,
    userMilestones: userMilestonesForPush,
  });
  if (pushTargets.length > 0) {
    const pushSender = options?.sendPush ?? sendPushToUsers;
    await Promise.allSettled(
      pushTargets.map((t) => pushSender(db, t.userIds, t.payload, { urgency: t.urgency }))
    );
  }

  return {
    ok: true,
    userId,
    importedCount: newActivities.length,
    totalMiles: responseTotalMiles,
    fellowshipMiles: responseFellowshipMiles,
    newBadges,
    newlyUnlocked,
  };
}

/**
 * Resolves a Strava athlete ID to an internal user and runs `syncUserById`.
 */
export async function syncUserByAthleteId(
  db: DbClient,
  stravaAthleteId: number,
  options?: SyncUserOptions
): Promise<AthleteSyncResult> {
  const { data: user } = await db
    .from("users")
    .select("id")
    .eq("strava_athlete_id", stravaAthleteId)
    .maybeSingle();
  if (!user) return { ok: false, status: 404, error: "unknown_athlete" };
  return syncUserById(db, user.id, options);
}

/**
 * Clears stored Strava tokens when an athlete deauthorizes the app on Strava.
 * Uses empty strings because token columns are NOT NULL in schema.
 */
export async function markUserDeauthorized(db: DbClient, stravaAthleteId: number): Promise<boolean> {
  const { data: user } = await db
    .from("users")
    .select("id")
    .eq("strava_athlete_id", stravaAthleteId)
    .maybeSingle();
  if (!user) return false;
  await db
    .from("users")
    .update({
      strava_access_token: "",
      strava_refresh_token: "",
      token_expires_at: new Date(0).toISOString(),
    })
    .eq("id", user.id);
  return true;
}
