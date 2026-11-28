import { describe, it, expect, vi, afterEach } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { planFinalization, runDailySync, handleCronRequest } from "./finalize-weeks.js";
import { encrypt } from "../_lib/crypto.js";
import type { DbClient } from "../_lib/syncUser.js";
import type { FellowshipInput } from "../../shared/weekly.js";
import type { Fellowship, RunActivity } from "../../shared/types.js";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const origCronSecret = process.env.CRON_SECRET;

afterEach(() => {
  if (origCronSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = origCronSecret;
});

const f: Fellowship = { id: "f1", name: "F1", startDate: "2026-07-01", allowedActivityTypes: ["Run"], activityMultipliers: {} };
const act = (miles: number, date: string): RunActivity => ({ stravaActivityId: Math.random(), distanceMiles: miles, runDate: date, name: "", sportType: "Run" });

describe("planFinalization", () => {
  const inputs: FellowshipInput[] = [
    { fellowship: f, members: [
      { userId: "a", activities: [act(10, "2026-07-08T10:00:00Z"), act(30, "2026-07-15T10:00:00Z")] },
    ] },
  ];

  it("emits rows for each completed, unrecorded week", () => {
    // now = 2026-07-20 (Mon). Completed weeks: w/o 07-06 and 07-13. 07-20 is in progress.
    const rows = planFinalization({ inputs, earliestActivityDate: "2026-07-08", now: new Date("2026-07-20T00:00:00Z"), recordedWeeks: new Set() });
    const weeks = [...new Set(rows.map((r) => r.week_start))].sort();
    expect(weeks).toEqual(["2026-07-06", "2026-07-13"]);
    // each finalized week with miles yields 3 rows: pooled, percapita, member
    const wk13 = rows.filter((r) => r.week_start === "2026-07-13");
    expect(wk13.map((r) => r.scope).sort()).toEqual(["global_percapita", "global_pooled", "member"]);
    expect(wk13.find((r) => r.scope === "member")).toMatchObject({ fellowship_id: "f1", user_id: "a", metric_value: 30 });
  });

  it("skips weeks already recorded (idempotent)", () => {
    const rows = planFinalization({ inputs, earliestActivityDate: "2026-07-08", now: new Date("2026-07-20T00:00:00Z"), recordedWeeks: new Set(["2026-07-06", "2026-07-13"]) });
    expect(rows).toEqual([]);
  });

  it("emits nothing when there is no activity history", () => {
    expect(planFinalization({ inputs, earliestActivityDate: null, now: new Date("2026-07-20T00:00:00Z"), recordedWeeks: new Set() })).toEqual([]);
  });
});

function makeUsersDb(
  users: Array<{
    id: string;
    strava_athlete_id: number | null;
    strava_access_token: unknown;
    strava_refresh_token: unknown;
  }>
): DbClient {
  return {
    from: (table: string) => {
      if (table === "users") {
        return {
          select: async () => ({ data: users, error: null }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as DbClient;
}

function makeRes() {
  const jsonSpy = vi.fn();
  const endSpy = vi.fn();
  const statusSpy = vi.fn(() => ({ json: jsonSpy, end: endSpy }));
  const res = { status: statusSpy, end: endSpy } as unknown as VercelResponse;
  return { res, statusSpy, jsonSpy, endSpy };
}

describe("runDailySync", () => {
  it("skips demo/non-Strava/deauthorized accounts and syncs connected runners", async () => {
    const validAcc = encrypt("acc", TEST_KEY);
    const validRef = encrypt("ref", TEST_KEY);
    const db = makeUsersDb([
      { id: "demo-seed", strava_athlete_id: 1, strava_access_token: "seed-token", strava_refresh_token: "seed-refresh" },
      { id: "deauth", strava_athlete_id: 222, strava_access_token: "", strava_refresh_token: "" },
      { id: "no-athlete", strava_athlete_id: null, strava_access_token: validAcc, strava_refresh_token: validRef },
      { id: "runner-1", strava_athlete_id: 1001, strava_access_token: validAcc, strava_refresh_token: validRef },
      { id: "runner-2", strava_athlete_id: 1002, strava_access_token: validAcc, strava_refresh_token: validRef },
    ]);

    const syncUser = vi.fn(async (_db: DbClient, userId: string) => ({
      ok: true as const,
      userId,
      importedCount: userId === "runner-1" ? 2 : 1,
      totalMiles: 10,
      fellowshipMiles: 20,
      newBadges: [],
      newlyUnlocked: [],
    }));

    const summary = await runDailySync(db, { syncUser });
    expect(syncUser).toHaveBeenCalledTimes(2);
    expect(syncUser).toHaveBeenCalledWith(db, "runner-1", undefined);
    expect(syncUser).toHaveBeenCalledWith(db, "runner-2", undefined);
    expect(summary).toEqual({
      ok: true,
      totalUsers: 5,
      synced: 2,
      skipped: 3,
      newActivities: 3,
      errors: 0,
      failures: [],
    });
  });

  it("isolates per-user errors (reconnect, rate_limited, thrown errors) without aborting other runners", async () => {
    const validAcc = encrypt("acc", TEST_KEY);
    const validRef = encrypt("ref", TEST_KEY);
    const db = makeUsersDb([
      { id: "bad-token", strava_athlete_id: 1, strava_access_token: validAcc, strava_refresh_token: validRef },
      { id: "rate-hit", strava_athlete_id: 2, strava_access_token: validAcc, strava_refresh_token: validRef },
      { id: "boom", strava_athlete_id: 3, strava_access_token: validAcc, strava_refresh_token: validRef },
      { id: "healthy", strava_athlete_id: 4, strava_access_token: validAcc, strava_refresh_token: validRef },
    ]);

    const syncUser = vi.fn(async (_db: DbClient, userId: string) => {
      if (userId === "bad-token") return { ok: false as const, status: 409 as const, error: "reconnect" as const };
      if (userId === "rate-hit") return { ok: false as const, status: 429 as const, error: "rate_limited" as const };
      if (userId === "boom") throw new Error("network reset");
      return {
        ok: true as const,
        userId,
        importedCount: 4,
        totalMiles: 20,
        fellowshipMiles: 40,
        newBadges: [],
        newlyUnlocked: [],
      };
    });

    const summary = await runDailySync(db, { syncUser, concurrency: 2 });
    expect(summary.synced).toBe(1);
    expect(summary.newActivities).toBe(4);
    expect(summary.errors).toBe(3);
    expect(summary.failures).toEqual(
      expect.arrayContaining([
        { userId: "bad-token", error: "reconnect" },
        { userId: "rate-hit", error: "rate_limited" },
        { userId: "boom", error: "network reset" },
      ])
    );
  });

  it("enforces bounded concurrency across users", async () => {
    const validAcc = encrypt("acc", TEST_KEY);
    const validRef = encrypt("ref", TEST_KEY);
    const db = makeUsersDb(
      Array.from({ length: 6 }, (_, i) => ({
        id: `u-${i}`,
        strava_athlete_id: 100 + i,
        strava_access_token: validAcc,
        strava_refresh_token: validRef,
      }))
    );

    let inFlight = 0;
    let maxInFlight = 0;
    const syncUser = vi.fn(async (_db: DbClient, userId: string) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      return {
        ok: true as const,
        userId,
        importedCount: 0,
        totalMiles: 0,
        fellowshipMiles: 0,
        newBadges: [],
        newlyUnlocked: [],
      };
    });

    const summary = await runDailySync(db, { syncUser, concurrency: 2 });
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(summary.synced).toBe(6);
  });
});

describe("handleCronRequest ?kind=daily-sync", () => {
  it("requires valid Bearer CRON_SECRET and allows GET/POST while rejecting other methods", async () => {
    process.env.CRON_SECRET = "super-cron-secret";
    const db = makeUsersDb([]);

    const unauth = makeRes();
    await handleCronRequest(
      { method: "GET", query: { kind: "daily-sync" }, headers: { authorization: "Bearer wrong" } } as unknown as VercelRequest,
      unauth.res,
      db
    );
    expect(unauth.statusSpy).toHaveBeenCalledWith(401);

    const badMethod = makeRes();
    await handleCronRequest(
      { method: "DELETE", query: { kind: "daily-sync" }, headers: { authorization: "Bearer super-cron-secret" } } as unknown as VercelRequest,
      badMethod.res,
      db
    );
    expect(badMethod.statusSpy).toHaveBeenCalledWith(405);

    const okGet = makeRes();
    await handleCronRequest(
      { method: "GET", query: { kind: "daily-sync" }, headers: { authorization: "Bearer super-cron-secret" } } as unknown as VercelRequest,
      okGet.res,
      db
    );
    expect(okGet.statusSpy).toHaveBeenCalledWith(200);
    expect(okGet.jsonSpy).toHaveBeenCalledWith(expect.objectContaining({ ok: true, synced: 0 }));

    const okPost = makeRes();
    await handleCronRequest(
      { method: "POST", query: { kind: "daily-sync" }, headers: { authorization: "Bearer super-cron-secret" } } as unknown as VercelRequest,
      okPost.res,
      db
    );
    expect(okPost.statusSpy).toHaveBeenCalledWith(200);
  });
});
