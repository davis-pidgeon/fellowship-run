import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./_lib/supabase.js";
import { readSessionUserId, sessionCookie } from "./_lib/http.js";
import { signSession } from "./_lib/session.js";
import { getEnv } from "./_lib/env.js";
import { verifyHandoffToken } from "./_lib/handoff.js";
import { handlePushEndpoint } from "./_lib/push.js";
import { getSantaDialogConfig } from "./_lib/santaDialog.js";
import { evaluateUserUnlocks, markUnlocksSeen } from "./_lib/unlocks.js";
import { mergeSeenReleaseIds } from "../shared/release-notes.js";
import { memberTotal, activitiesForFellowship, multiplierFor } from "../shared/fellowship-sync.js";
import type { Fellowship, RunActivity } from "../shared/types.js";
import { weekStart } from "../shared/weeks.js";
import { weekMiles, type FellowshipInput } from "../shared/weekly.js";
import { filterLoadoutForCharacter } from "../shared/collectables.js";

export interface RankingRow {
  id: string; name: string; pooledMiles: number; memberCount: number;
  weekPooled: number; weekPerCapita: number; isProgressLeader: boolean;
}

// Per-fellowship leaderboard rows for the global view: pooled all-time miles,
// this-week pooled + per-capita, and a single progress-leader flag on the
// highest-pooledMiles fellowship (only if it has any miles at all).
export function buildRankingRows(inputs: FellowshipInput[], currentWeekStartISO: string): RankingRow[] {
  const rows = inputs.map(({ fellowship, members }) => {
    const pooledMiles = members.reduce((s, m) => s + memberTotal(m.activities, fellowship), 0);
    const weekPooled = members.reduce((s, m) => s + weekMiles(m.activities, fellowship, currentWeekStartISO), 0);
    return {
      id: fellowship.id, name: fellowship.name, pooledMiles, memberCount: members.length,
      weekPooled, weekPerCapita: members.length ? weekPooled / members.length : 0, isProgressLeader: false,
    };
  });
  let leader: RankingRow | null = null;
  for (const r of rows) if (!leader || r.pooledMiles > leader.pooledMiles) leader = r;
  if (leader && leader.pooledMiles > 0) leader.isProgressLeader = true;
  return rows;
}

// Longest run of consecutive week-buckets (weeks identified by floor(epoch / 7 days)).
function maxWeekStreak(weeks: Set<number>): number {
  const arr = [...weeks].sort((a, b) => a - b);
  let best = 0, cur = 0, prev: number | null = null;
  for (const w of arr) { cur = prev !== null && w === prev + 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = w; }
  return best;
}

// Shared stat formulas used for both fellowship-member cards and global-view ghosts,
// so a ghost's card reads identically to a member's. `activities` must already be
// scoped to the fellowship in question (see activitiesForFellowship).
function computeStats(activities: RunActivity[], fellowship: Fellowship) {
  let runs = 0, longest = 0, scaledTotal = 0, sec = 0, secDist = 0;
  const weeks = new Set<number>();
  const typeCounts = new Map<string, number>();
  for (const a of activities) {
    runs++;
    const mult = multiplierFor(fellowship, a.sportType);
    const scaled = a.distanceMiles * mult;
    longest = Math.max(longest, scaled);
    scaledTotal += scaled;
    if (a.movingSeconds != null) { sec += a.movingSeconds; secDist += a.distanceMiles; } // pace: RAW distance
    const t = a.runDate ? new Date(a.runDate).getTime() : NaN;
    if (!isNaN(t)) weeks.add(Math.floor(t / (7 * 86400000)));
    typeCounts.set(a.sportType, (typeCounts.get(a.sportType) ?? 0) + 1);
  }
  let mostCommonActivity: string | null = null;
  let best = 0;
  for (const [type, count] of typeCounts) {
    if (count > best) { best = count; mostCommonActivity = type; }
  }
  return {
    runs, longestMiles: longest,
    avgMiles: runs ? scaledTotal / runs : 0,
    avgPaceSecPerMile: secDist > 0 ? sec / secDist : null,
    weekStreak: maxWeekStreak(weeks),
    mostCommonActivity,
  };
}

export async function handleClaimHandoff(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const secret = getEnv("SESSION_SECRET");
  const claimed = await verifyHandoffToken(token, secret);
  if (!claimed) return res.status(401).json({ error: "invalid_handoff" });

  const db = getServiceClient();
  const { data: user } = await db.from("users").select("id").eq("id", claimed.userId).maybeSingle();
  if (!user) return res.status(401).json({ error: "invalid_handoff" });

  const session = await signSession(user.id, secret);
  res.setHeader("Set-Cookie", sessionCookie(session));
  return res.status(200).json({ ok: true });
}

export function isPreviewLoginAllowed(): boolean {
  const env = process.env.VERCEL_ENV;
  if (env === "production") return false;
  return env === "preview" || process.env.ALLOW_PREVIEW_LOGIN === "1";
}

/**
 * Handles GET/POST /api/me?kind=preview-login for Stage Preview QA without Strava OAuth.
 * Strictly disabled in Production (returns 403 on POST and enabled: false on GET).
 */
export async function handlePreviewLogin(
  req: VercelRequest,
  res: VercelResponse,
  dbOverride?: ReturnType<typeof getServiceClient>
) {
  res.setHeader("Cache-Control", "no-store");
  const enabled = isPreviewLoginAllowed();

  if (req.method === "GET") {
    return res.status(200).json({ enabled });
  }
  if (req.method !== "POST") {
    return res.status(405).end();
  }
  if (!enabled) {
    return res.status(403).json({ error: "preview_login_disabled" });
  }

  const db = dbOverride ?? getServiceClient();
  const { data: memberships } = await db
    .from("fellowship_members")
    .select("user_id")
    .limit(20);
  const memberIds = [...new Set((memberships ?? []).map((m: { user_id: string }) => m.user_id))];
  if (memberIds.length === 0) {
    return res.status(404).json({ error: "no_demo_user" });
  }

  const { data: users } = await db
    .from("users")
    .select("id, display_name, is_admin")
    .in("id", memberIds)
    .order("is_admin", { ascending: false })
    .limit(1);
  const demoUser = users?.[0];
  if (!demoUser) {
    return res.status(404).json({ error: "no_demo_user" });
  }

  const session = await signSession(demoUser.id, getEnv("SESSION_SECRET"));
  res.setHeader("Set-Cookie", sessionCookie(session));
  return res.status(200).json({ ok: true, displayName: demoUser.display_name });
}

export async function handleReleaseSeen(
  req: VercelRequest,
  res: VercelResponse,
  userId: string,
  existingSeenIds: readonly string[] | null | undefined,
  db: ReturnType<typeof getServiceClient>
) {
  if (req.method !== "POST") return res.status(405).end();
  let body: Record<string, unknown> = {};
  if (typeof req.body === "string") {
    try {
      body = JSON.parse(req.body || "{}") as Record<string, unknown>;
    } catch {
      return res.status(400).json({ error: "invalid_payload" });
    }
  } else if (req.body && typeof req.body === "object") {
    body = req.body as Record<string, unknown>;
  }
  const requestedIds = Array.isArray(body.releaseIds)
    ? body.releaseIds.filter((id): id is string => typeof id === "string")
    : undefined;
  const seenReleaseIds = mergeSeenReleaseIds(existingSeenIds, requestedIds);
  const { error } = await db
    .from("users")
    .update({ seen_release_ids: seenReleaseIds })
    .eq("id", userId);
  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ seenReleaseIds });
}

export async function handleUnlockSeen(
  req: VercelRequest,
  res: VercelResponse,
  userId: string,
  db: ReturnType<typeof getServiceClient>
) {
  if (req.method !== "POST") return res.status(405).end();
  let body: Record<string, unknown> = {};
  if (typeof req.body === "string") {
    try {
      body = JSON.parse(req.body || "{}") as Record<string, unknown>;
    } catch {
      return res.status(400).json({ error: "invalid_payload" });
    }
  } else if (req.body && typeof req.body === "object") {
    body = req.body as Record<string, unknown>;
  }
  const keys = Array.isArray(body.keys)
    ? body.keys.filter((k): k is string => typeof k === "string")
    : [];
  try {
    const marked = await markUnlocksSeen(db, userId, keys);
    return res.status(200).json({ ok: true, keys: marked });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : "unknown_error" });
  }
}

export interface MeDeps {
  db?: ReturnType<typeof getServiceClient>;
  readSessionUserIdImpl?: typeof readSessionUserId;
}

export async function handleMe(
  req: VercelRequest,
  res: VercelResponse,
  deps: MeDeps = {}
) {
  if (req.query?.kind === "claim") return handleClaimHandoff(req, res);
  if (req.query?.kind === "preview-login") return handlePreviewLogin(req, res, deps.db);

  const userId = await (deps.readSessionUserIdImpl ?? readSessionUserId)(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });

  const slice = (col: unknown, fid: string): string[] => {
    const obj = (col && typeof col === "object" && !Array.isArray(col)) ? col as Record<string, unknown> : {};
    return Array.isArray(obj[fid]) ? (obj[fid] as string[]) : [];
  };

  const db = deps.db ?? getServiceClient();
  const { data: user } = await db
    .from("users")
    .select("id, display_name, avatar_url, chosen_character, color, is_admin, opened_quests, notified_achievements, equipped_items, push_enabled, release_push_enabled, seen_release_ids, strava_client_id")
    .eq("id", userId).maybeSingle();
  if (!user) return res.status(401).json({ error: "unauthenticated" });

  if (req.query?.kind === "push") {
    return handlePushEndpoint(req, res, user.id, Boolean(user.push_enabled), db, {
      currentReleasePushEnabled: Boolean(user.release_push_enabled),
    });
  }
  if (req.query?.kind === "release-seen") {
    return handleReleaseSeen(
      req,
      res,
      user.id,
      Array.isArray(user.seen_release_ids) ? (user.seen_release_ids as string[]) : [],
      db
    );
  }
  if (req.query?.kind === "unlock-seen") {
    return handleUnlockSeen(req, res, user.id, db);
  }
  if (req.query?.kind === "santa-dialog") {
    if (req.method !== "GET") return res.status(405).end();
    const santaConfig = await getSantaDialogConfig(db);
    return res.status(200).json(santaConfig);
  }

  const {
    unlocks: myUnlocks,
    unseenUnlocks,
    unlockProgress,
  } = await evaluateUserUnlocks(db, userId, user.opened_quests);
  const equippedOf = (u: { chosen_character?: string | null; equipped_items?: unknown }): Record<string, string> => {
    const raw = (u.equipped_items && typeof u.equipped_items === "object" && !Array.isArray(u.equipped_items))
      ? (u.equipped_items as Record<string, string>) : {};
    return filterLoadoutForCharacter(u.chosen_character, raw);
  };

  const { data: memberships } = await db
    .from("fellowship_members")
    .select("joined_at, fellowship:fellowship_id(id, name, start_date, allowed_activity_types, activity_multipliers)")
    .eq("user_id", userId).order("joined_at", { ascending: true });
  const myFellowships: Fellowship[] = (memberships ?? [])
    .map((m) => m.fellowship as unknown as { id: string; name: string; start_date: string; allowed_activity_types: string[]; activity_multipliers: unknown } | null)
    .filter((f): f is NonNullable<typeof f> => !!f)
    .map((f) => ({
      id: f.id, name: f.name, startDate: f.start_date, allowedActivityTypes: f.allowed_activity_types,
      activityMultipliers: (f.activity_multipliers as Record<string, number>) ?? {},
    }));
  if (myFellowships.length === 0) return res.status(500).json({ error: "no fellowship membership" });
  const fellowshipsSummary = myFellowships.map((f) => ({ id: f.id, name: f.name }));

  const view = req.query.view as string | undefined;

  if (view === "global") {
    const { data: allMemberships } = await db
      .from("fellowship_members")
      .select("user_id, fellowship:fellowship_id(id, name, start_date, allowed_activity_types, activity_multipliers)");
    const { data: allUsers } = await db.from("users").select("id, display_name, chosen_character, color, opened_quests, equipped_items");
    const usersById = new Map((allUsers ?? []).map((u) => [u.id, u]));

    const ghosts: {
      userId: string; fellowshipId: string; fellowshipName: string; displayName: string;
      chosenCharacter: string | null; color: string | null; totalMiles: number;
      stats: ReturnType<typeof computeStats>; openedQuests: string[]; equippedItems: Record<string, string>;
    }[] = [];
    const inputsByF = new Map<string, FellowshipInput>();
    for (const m of allMemberships ?? []) {
      const f = m.fellowship as unknown as { id: string; name: string; start_date: string; allowed_activity_types: string[]; activity_multipliers: unknown } | null;
      const u = usersById.get(m.user_id);
      if (!f || !u) continue;
      const fellowship: Fellowship = {
        id: f.id, name: f.name, startDate: f.start_date, allowedActivityTypes: f.allowed_activity_types,
        activityMultipliers: (f.activity_multipliers as Record<string, number>) ?? {},
      };
      const { data: acts } = await db
        .from("activities").select("distance_miles, moving_seconds, run_date, name, sport_type")
        .eq("user_id", u.id);
      const activities: RunActivity[] = (acts ?? []).map((a) => ({
        stravaActivityId: 0, distanceMiles: a.distance_miles ?? 0, runDate: a.run_date,
        name: a.name ?? "", sportType: a.sport_type, movingSeconds: a.moving_seconds ?? undefined,
      }));
      const scoped = activitiesForFellowship(activities, fellowship);
      ghosts.push({
        userId: u.id, fellowshipId: f.id, fellowshipName: f.name,
        displayName: u.display_name, chosenCharacter: u.chosen_character, color: u.color,
        totalMiles: memberTotal(activities, fellowship),
        stats: computeStats(scoped, fellowship),
        openedQuests: slice(u.opened_quests, f.id),
        equippedItems: equippedOf(u),
      });
      const existing = inputsByF.get(f.id) ?? { fellowship, members: [] };
      existing.members.push({ userId: u.id, activities });
      inputsByF.set(f.id, existing);
    }
    const rankings = buildRankingRows([...inputsByF.values()], weekStart(new Date()));
    const santaConfig = await getSantaDialogConfig(db);
    return res.status(200).json({
      user: {
        id: user.id, displayName: user.display_name, avatarUrl: user.avatar_url, chosenCharacter: user.chosen_character,
        color: user.color, equippedItems: equippedOf(user), pushEnabled: Boolean(user.push_enabled),
        releasePushEnabled: Boolean(user.release_push_enabled),
        seenReleaseIds: Array.isArray(user.seen_release_ids) ? (user.seen_release_ids as string[]) : [],
        stravaClientId: user.strava_client_id ?? null,
      },
      isAdmin: user.is_admin, fellowships: fellowshipsSummary, global: true, ghosts, rankings,
      unlocks: myUnlocks, unseenUnlocks, unlockProgress,
      santaDialog: santaConfig.categories,
    });
  }

  const requestedId = req.query.fellowshipId as string | undefined;
  const fellowship = myFellowships.find((f) => f.id === requestedId) ?? myFellowships[0];

  const { data: memberRows } = await db.from("fellowship_members").select("user_id").eq("fellowship_id", fellowship.id);
  const memberIds = (memberRows ?? []).map((m: { user_id: string }) => m.user_id);
  const { data: members } = await db
    .from("users").select("id, display_name, chosen_character, color, opened_quests, equipped_items")
    .in("id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"]);

  const { data: acts } = await db
    .from("activities").select("user_id, distance_miles, moving_seconds, run_date, name, sport_type")
    .in("user_id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"]);
  const activitiesByUser = new Map<string, RunActivity[]>();
  const rawByUser = new Map<string, { name: string; date: string }[]>();
  // Group raw rows by user first.
  type ActRow = NonNullable<typeof acts>[number];
  const rowsByUser = new Map<string, ActRow[]>();
  for (const a of acts ?? []) {
    const list = rowsByUser.get(a.user_id) ?? [];
    list.push(a);
    rowsByUser.set(a.user_id, list);
  }
  // Then compute stats/sayings from ONLY the activities that count for THIS fellowship.
  for (const [uid, rows] of rowsByUser) {
    const scoped = activitiesForFellowship(
      rows.map((a) => ({ stravaActivityId: 0, distanceMiles: a.distance_miles ?? 0,
        runDate: a.run_date, name: a.name ?? "", sportType: a.sport_type, movingSeconds: a.moving_seconds ?? undefined })),
      fellowship
    );
    activitiesByUser.set(uid, scoped);
    rawByUser.set(uid, scoped.map((a) => ({ name: a.name || "Untitled run", date: a.runDate })));
  }

  const thisWeek = weekStart(new Date());
  const memberList = (members ?? []).map((m) => {
    const memberActivities = activitiesByUser.get(m.id) ?? [];
    return {
      id: m.id, displayName: m.display_name, chosenCharacter: m.chosen_character, color: m.color,
      totalMiles: memberTotal(memberActivities, fellowship),
      thisWeekMiles: weekMiles(memberActivities, fellowship, thisWeek),
      openedQuests: slice(m.opened_quests, fellowship.id),
      stats: computeStats(memberActivities, fellowship),
      activities: (rawByUser.get(m.id) ?? []).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
      equippedItems: equippedOf(m),
    };
  });
  const fellowshipMiles = memberList.reduce((s, m) => s + m.totalMiles, 0);
  const me = memberList.find((m) => m.id === user.id);

  const { data: weeklyBadgeRows } = await db
    .from("weekly_awards")
    .select("week_start")
    .eq("scope", "member")
    .eq("fellowship_id", fellowship.id)
    .eq("user_id", user.id)
    .order("week_start", { ascending: false });
  const santaConfig = await getSantaDialogConfig(db);

  return res.status(200).json({
    user: {
      id: user.id, displayName: user.display_name, avatarUrl: user.avatar_url,
      chosenCharacter: user.chosen_character, color: user.color, totalMiles: me?.totalMiles ?? 0,
      equippedItems: equippedOf(user), pushEnabled: Boolean(user.push_enabled),
      releasePushEnabled: Boolean(user.release_push_enabled),
      seenReleaseIds: Array.isArray(user.seen_release_ids) ? (user.seen_release_ids as string[]) : [],
      stravaClientId: user.strava_client_id ?? null,
    },
    isAdmin: user.is_admin,
    fellowships: fellowshipsSummary,
    fellowship: { id: fellowship.id, name: fellowship.name },
    members: memberList,
    fellowshipMiles,
    openedQuests: slice(user.opened_quests, fellowship.id),
    notifiedAchievements: slice(user.notified_achievements, fellowship.id),
    weeklyBadges: weeklyBadgeRows ?? [],
    unlocks: myUnlocks,
    unseenUnlocks,
    unlockProgress,
    santaDialog: santaConfig.categories,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleMe(req, res);
}
