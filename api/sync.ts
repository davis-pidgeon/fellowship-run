import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readSessionUserId } from "./_lib/http.js";
import { getServiceClient } from "./_lib/supabase.js";
import { getEnv } from "./_lib/env.js";
import { decrypt, encrypt } from "./_lib/crypto.js";
import { refreshTokens, fetchRunsSince } from "./_lib/strava.js";
import {
  memberTotal, earliestStartDate, unionActivityTypes, newActivitiesOnly, computeFellowshipTotals,
} from "../shared/fellowship-sync.js";
import { crossedLandmarks } from "../shared/milestones.js";
import { ROUTE } from "../shared/route.js";
import type { Fellowship, RunActivity } from "../shared/types.js";
import { buildSnapshot, computeNewUnlocks, arcsCompleted } from "../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../shared/group-run.js";
import { planSyncPushMessages, sendPushToUsers } from "./_lib/push.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const userId = await readSessionUserId(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });
  const viewFellowshipId = req.query.fellowshipId as string | undefined;

  const db = getServiceClient();
  const key = getEnv("TOKEN_ENCRYPTION_KEY");

  const { data: user } = await db
    .from("users")
    .select("id, display_name, strava_access_token, strava_refresh_token, token_expires_at, strava_client_id, strava_client_secret")
    .eq("id", userId).single();
  if (!user) return res.status(401).json({ error: "unauthenticated" });

  const { data: memberships } = await db
    .from("fellowship_members")
    .select("fellowship:fellowship_id(id, name, start_date, allowed_activity_types, activity_multipliers)")
    .eq("user_id", userId);
  const fellowships: (Fellowship & { name: string })[] = (memberships ?? [])
    .map((m) => m.fellowship as unknown as { id: string; name: string; start_date: string; allowed_activity_types: string[]; activity_multipliers: unknown } | null)
    .filter((f): f is NonNullable<typeof f> => !!f)
    .map((f) => ({
      id: f.id,
      name: f.name,
      startDate: f.start_date,
      allowedActivityTypes: f.allowed_activity_types,
      activityMultipliers: (f.activity_multipliers as Record<string, number>) ?? {},
    }));
  if (fellowships.length === 0) return res.status(500).json({ error: "no fellowship membership" });

  const appClientId = user.strava_client_id ?? getEnv("STRAVA_CLIENT_ID");
  const appClientSecret = user.strava_client_secret
    ? decrypt(user.strava_client_secret, key)
    : getEnv("STRAVA_CLIENT_SECRET");

  let accessToken = decrypt(user.strava_access_token, key);
  const expiresMs = new Date(user.token_expires_at).getTime();
  if (Date.now() >= expiresMs - 60_000) {
    try {
      const refreshed = await refreshTokens(decrypt(user.strava_refresh_token, key), {
        clientId: appClientId, clientSecret: appClientSecret,
      });
      accessToken = refreshed.accessToken;
      await db.from("users").update({
        strava_access_token: encrypt(refreshed.accessToken, key),
        strava_refresh_token: encrypt(refreshed.refreshToken, key),
        token_expires_at: new Date(refreshed.expiresAt * 1000).toISOString(),
      }).eq("id", userId);
    } catch {
      return res.status(409).json({ error: "reconnect" });
    }
  }

  const afterEpoch = Math.floor(new Date(earliestStartDate(fellowships)).getTime() / 1000);
  const allowedTypes = new Set(unionActivityTypes(fellowships));
  let fetched;
  try {
    fetched = await fetchRunsSince(accessToken, afterEpoch, allowedTypes);
  } catch (e) {
    if (e instanceof Error && e.message.includes("rate limit")) return res.status(429).json({ error: "rate_limited" });
    return res.status(502).json({ error: "strava_unavailable" });
  }

  const { data: existingRows } = await db.from("activities").select("strava_activity_id").eq("user_id", userId);
  const existingIds = (existingRows ?? []).map((a: { strava_activity_id: number }) => a.strava_activity_id);
  const newActivities = newActivitiesOnly(fetched, existingIds);

  if (newActivities.length > 0) {
    await db.from("activities").insert(
      newActivities.map((a) => ({
        user_id: userId,
        strava_activity_id: a.stravaActivityId,
        distance_miles: a.distanceMiles,
        run_date: a.runDate,
        name: a.name,
        moving_seconds: a.movingSeconds ?? null,
        sport_type: a.sportType,
        athlete_count: a.athleteCount ?? 1,
      }))
    );
  }

  // Backfill duration on already-imported runs (parity with the old behavior).
  const existingSet = new Set(existingIds);
  for (const a of fetched) {
    if (existingSet.has(a.stravaActivityId) && a.movingSeconds != null) {
      await db.from("activities").update({ moving_seconds: a.movingSeconds, athlete_count: a.athleteCount ?? 1 })
        .eq("user_id", userId).eq("strava_activity_id", a.stravaActivityId);
    }
  }

  const { data: allActivityRows } = await db
    .from("activities").select("strava_activity_id, distance_miles, run_date, sport_type").eq("user_id", userId);
  const activitiesAfter: RunActivity[] = (allActivityRows ?? []).map((a) => ({
    stravaActivityId: a.strava_activity_id, distanceMiles: a.distance_miles,
    runDate: a.run_date, name: "", sportType: a.sport_type,
  }));
  const addedIds = new Set(newActivities.map((a) => a.stravaActivityId));
  const activitiesBefore = activitiesAfter.filter((a) => !addedIds.has(a.stravaActivityId));

  const perFellowship = computeFellowshipTotals(fellowships, activitiesBefore, activitiesAfter, ROUTE);

  const newBadges: { fellowshipId: string; fellowshipName: string; milestone: (typeof perFellowship)[number]["crossed"][number] }[] = [];
  const fellowshipRunsForPush: { fellowshipId: string; fellowshipName: string; addedMiles: number; memberIds: string[] }[] = [];
  const fellowshipMilestonesForPush: { fellowshipId: string; fellowshipName: string; landmarkName: string; memberIds: string[] }[] = [];
  const userMilestonesForPush: { fellowshipId: string; fellowshipName: string; landmarkName: string }[] = [];
  let responseTotalMiles = 0;
  let responseFellowshipMiles = 0;

  for (const result of perFellowship) {
    const fellowship = fellowships.find((f) => f.id === result.fellowshipId)!;
    if (fellowship.id === viewFellowshipId) responseTotalMiles = result.newTotalMiles;

    for (const m of result.crossed) {
      await db.from("milestone_awards").upsert(
        { scope: "user", user_id: userId, fellowship_id: fellowship.id, landmark_id: m.landmarkId },
        { onConflict: "scope,user_id,fellowship_id,landmark_id", ignoreDuplicates: true }
      );
      newBadges.push({ fellowshipId: fellowship.id, fellowshipName: fellowship.name, milestone: m });
      userMilestonesForPush.push({ fellowshipId: fellowship.id, fellowshipName: fellowship.name, landmarkName: m.name });
    }

    // Fellowship-wide pooled total and crossings.
    const { data: fellowshipMembers } = await db.from("fellowship_members").select("user_id").eq("fellowship_id", fellowship.id);
    const memberIds = (fellowshipMembers ?? []).map((m: { user_id: string }) => m.user_id);
    const { data: memberActivities } = await db
      .from("activities").select("user_id, distance_miles, run_date, sport_type").in("user_id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"]);
    const allMemberActivities: RunActivity[] = (memberActivities ?? []).map((a) => ({
      stravaActivityId: 0, distanceMiles: a.distance_miles, runDate: a.run_date, name: "", sportType: a.sport_type,
    }));
    const pooledAfter = memberTotal(allMemberActivities, fellowship);
    // The syncing user is always a member of every fellowship in this loop
    // (fellowships came from their own memberships), and this endpoint only
    // ever adds activities for that one user — so "before" is always the
    // pooled total minus exactly what this sync just added, filtered to
    // this fellowship's own type/date rules (matching pooledAfter above).
    const addedPooled = memberTotal(newActivities, fellowship);
    const pooledBefore = pooledAfter - addedPooled;
    if (fellowship.id === viewFellowshipId) responseFellowshipMiles = pooledAfter;
    fellowshipRunsForPush.push({ fellowshipId: fellowship.id, fellowshipName: fellowship.name, addedMiles: addedPooled, memberIds });

    for (const m of crossedLandmarks(pooledBefore, pooledAfter, ROUTE)) {
      const { data: existingAward } = await db
        .from("milestone_awards").select("id")
        .eq("scope", "fellowship").eq("fellowship_id", fellowship.id).eq("landmark_id", m.landmarkId).maybeSingle();
      if (!existingAward) {
        await db.from("milestone_awards").insert({ scope: "fellowship", user_id: null, fellowship_id: fellowship.id, landmark_id: m.landmarkId });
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
  // Lifetime activities for THIS user (raw miles, cross-fellowship).
  const { data: lifetimeRows } = await db
    .from("activities")
    .select("distance_miles, sport_type, run_date, moving_seconds, athlete_count")
    .eq("user_id", userId);
  const lifetime = lifetimeRows ?? [];

  // Weekly-award scopes this user holds.
  const { data: awardRows } = await db
    .from("weekly_awards").select("scope").eq("user_id", userId);
  const weeklyScopes = [...new Set((awardRows ?? []).map((r: { scope: string }) => r.scope))];

  // Completed quest arcs across every fellowship (opened_quests is per-fellowship jsonb).
  const { data: oqRow } = await db.from("users").select("opened_quests").eq("id", userId).single();
  const openedAll: string[] = [];
  const oq = oqRow?.opened_quests;
  if (oq && typeof oq === "object" && !Array.isArray(oq)) {
    for (const v of Object.values(oq as Record<string, unknown>)) if (Array.isArray(v)) openedAll.push(...(v as string[]));
  }
  const completedArcs = arcsCompleted(openedAll);

  // Group runs: my timed activities.
  const toTimed = (r: { user_id?: string; sport_type: string; run_date: string; moving_seconds: number | null; athlete_count: number | null }, uid: string): TimedActivity => ({
    userId: r.user_id ?? uid, sportType: r.sport_type, start: Date.parse(r.run_date),
    durationSec: r.moving_seconds ?? 0, athleteCount: r.athlete_count ?? 1,
  });
  const mineTimed = lifetime.map((r) => toTimed({ ...r, user_id: userId }, userId));
  // .total ignores the second arg (it counts athleteCount>1); pass [] to avoid fetching co-member activities.
  // TODO(plan2): confirmed group-runs would need co-member activities.
  const groupRunCount = countGroupRuns(mineTimed, []).total;

  const snapshot = buildSnapshot({
    activities: lifetime.map((r) => ({ distanceMiles: r.distance_miles, sportType: r.sport_type })),
    weeklyScopes, completedArcs: [...completedArcs], groupRunCount,
  });

  const { data: ownedRows } = await db.from("user_unlocks").select("collectable_key").eq("user_id", userId);
  const ownedKeys = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);
  const newlyUnlocked = computeNewUnlocks(snapshot, ownedKeys);
  if (newlyUnlocked.length > 0) {
    await db.from("user_unlocks").upsert(
      newlyUnlocked.map((key) => ({ user_id: userId, collectable_key: key })),
      { onConflict: "user_id,collectable_key", ignoreDuplicates: true }
    );
  }

  const pushTargets = planSyncPushMessages({
    syncerId: userId,
    syncerName: user.display_name ?? "A Fellowship member",
    newActivityCount: newActivities.length,
    fellowshipRuns: fellowshipRunsForPush,
    fellowshipMilestones: fellowshipMilestonesForPush,
    userMilestones: userMilestonesForPush,
  });
  if (pushTargets.length > 0) {
    await Promise.allSettled(pushTargets.map((t) => sendPushToUsers(db, t.userIds, t.payload)));
  }

  return res.status(200).json({
    importedCount: newActivities.length,
    totalMiles: responseTotalMiles,
    fellowshipMiles: responseFellowshipMiles,
    newBadges,
    newlyUnlocked,
  });
}
