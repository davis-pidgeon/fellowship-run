import { describe, it, expect, vi, afterEach } from "vitest";
import { buildRankingRows, handlePreviewLogin, handleReleaseSeen, handleUnlockSeen, isPreviewLoginAllowed } from "./me.js";
import { evaluateUserUnlocks } from "./_lib/unlocks.js";
import { RELEASE_NOTES } from "../shared/release-notes.js";
import type { FellowshipInput } from "../shared/weekly.js";
import type { Fellowship, RunActivity } from "../shared/types.js";

const origVercelEnv = process.env.VERCEL_ENV;
const origAllowPreview = process.env.ALLOW_PREVIEW_LOGIN;
const origSessionSecret = process.env.SESSION_SECRET;

afterEach(() => {
  if (origVercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = origVercelEnv;
  if (origAllowPreview === undefined) delete process.env.ALLOW_PREVIEW_LOGIN;
  else process.env.ALLOW_PREVIEW_LOGIN = origAllowPreview;
  if (origSessionSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = origSessionSecret;
});

const f = (id: string): Fellowship => ({ id, name: id, startDate: "2026-01-01", allowedActivityTypes: ["Run"], activityMultipliers: {} });
const act = (miles: number, date: string): RunActivity => ({ stravaActivityId: Math.random(), distanceMiles: miles, runDate: date, name: "", sportType: "Run" });

describe("buildRankingRows", () => {
  it("aggregates totals, week miles, per-capita, and flags the progress leader", () => {
    const inputs: FellowshipInput[] = [
      { fellowship: f("big"), members: [
        { userId: "a", activities: [act(100, "2026-01-05T00:00:00Z"), act(10, "2026-07-21T00:00:00Z")] },
        { userId: "b", activities: [act(100, "2026-01-05T00:00:00Z")] },
      ] },
      { fellowship: f("small"), members: [
        { userId: "z", activities: [act(150, "2026-01-05T00:00:00Z"), act(40, "2026-07-22T00:00:00Z")] },
      ] },
    ];
    const rows = buildRankingRows(inputs, "2026-07-20");
    const big = rows.find((r) => r.id === "big")!;
    const small = rows.find((r) => r.id === "small")!;
    expect(big.pooledMiles).toBeCloseTo(210);
    expect(big.memberCount).toBe(2);
    expect(big.weekPooled).toBeCloseTo(10);
    expect(big.weekPerCapita).toBeCloseTo(5);
    expect(small.weekPerCapita).toBeCloseTo(40);
    expect(big.isProgressLeader).toBe(true); // 210 > 190
    expect(small.isProgressLeader).toBe(false);
  });
});

describe("handlePreviewLogin", () => {
  const makeMockDb = (users = [{ id: "u-demo", display_name: "Davis Pidgeon", is_admin: true }]) =>
    ({
      from: (table: string) => {
        if (table === "fellowship_members") {
          return {
            select: () => ({
              limit: async () => ({ data: users.map((u) => ({ user_id: u.id })) }),
            }),
          };
        }
        if (table === "users") {
          return {
            select: () => ({
              in: () => ({
                order: () => ({
                  limit: async () => ({ data: users }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    }) as unknown as Parameters<typeof handlePreviewLogin>[2];

  it("is strictly disabled in production (even if ALLOW_PREVIEW_LOGIN is set)", async () => {
    process.env.VERCEL_ENV = "production";
    process.env.ALLOW_PREVIEW_LOGIN = "1";
    expect(isPreviewLoginAllowed()).toBe(false);

    const getJson = vi.fn();
    const getRes = { setHeader: vi.fn(), status: vi.fn(() => ({ json: getJson })), end: vi.fn() } as unknown as Parameters<typeof handlePreviewLogin>[1];
    await handlePreviewLogin({ method: "GET" } as Parameters<typeof handlePreviewLogin>[0], getRes, makeMockDb());
    expect(getJson).toHaveBeenCalledWith({ enabled: false });

    const postJson = vi.fn();
    const postRes = { setHeader: vi.fn(), status: vi.fn(() => ({ json: postJson })), end: vi.fn() } as unknown as Parameters<typeof handlePreviewLogin>[1];
    await handlePreviewLogin({ method: "POST" } as Parameters<typeof handlePreviewLogin>[0], postRes, makeMockDb());
    expect(postRes.status).toHaveBeenCalledWith(403);
    expect(postJson).toHaveBeenCalledWith({ error: "preview_login_disabled" });
  });

  it("enables GET and signs session cookie on POST when VERCEL_ENV=preview", async () => {
    process.env.VERCEL_ENV = "preview";
    process.env.SESSION_SECRET = "test-secret-key-at-least-32-chars-long";
    expect(isPreviewLoginAllowed()).toBe(true);

    const setHeader = vi.fn();
    const postJson = vi.fn();
    const postRes = { setHeader, status: vi.fn(() => ({ json: postJson })), end: vi.fn() } as unknown as Parameters<typeof handlePreviewLogin>[1];
    await handlePreviewLogin({ method: "POST" } as Parameters<typeof handlePreviewLogin>[0], postRes, makeMockDb());
    expect(postRes.status).toHaveBeenCalledWith(200);
    expect(setHeader).toHaveBeenCalledWith("Set-Cookie", expect.stringContaining("fr_session="));
    expect(postJson).toHaveBeenCalledWith({ ok: true, displayName: "Davis Pidgeon" });
  });
});

describe("handleReleaseSeen", () => {
  it("marks requested or all current releases as seen and rejects non-POST", async () => {
    const updates: unknown[] = [];
    const db = {
      from: () => ({
        update: (vals: unknown) => {
          updates.push(vals);
          return { eq: async () => ({ error: null }) };
        },
      }),
    } as unknown as Parameters<typeof handleReleaseSeen>[4];

    const endSpy = vi.fn();
    const getRes = { status: vi.fn(() => ({ end: endSpy })), end: endSpy } as unknown as Parameters<typeof handleReleaseSeen>[1];
    await handleReleaseSeen({ method: "GET" } as Parameters<typeof handleReleaseSeen>[0], getRes, "u1", [], db);
    expect(getRes.status).toHaveBeenCalledWith(405);

    const postJson = vi.fn();
    const postRes = { status: vi.fn(() => ({ json: postJson })), end: vi.fn() } as unknown as Parameters<typeof handleReleaseSeen>[1];
    await handleReleaseSeen({ method: "POST", body: {} } as Parameters<typeof handleReleaseSeen>[0], postRes, "u1", ["2026-12-03-pwa-gear"], db);
    expect(postRes.status).toHaveBeenCalledWith(200);
    const expectedIds = RELEASE_NOTES.map((r) => r.id);
    expect(updates).toHaveLength(1);
    expect(postJson).toHaveBeenCalledWith({ seenReleaseIds: expect.arrayContaining(expectedIds) });
  });
});

describe("handleUnlockSeen & evaluateUserUnlocks", () => {
  it("evaluates retroactive December runs, persists new unlocks, and reports unseenUnlocks + progress", async () => {
    const unlockUpserts: unknown[] = [];
    const db = {
      from: (table: string) => {
        if (table === "activities") {
          return {
            select: () => ({
              eq: async () => ({
                data: [
                  { distance_miles: 10, sport_type: "Run", run_date: "2026-12-02T12:00:00Z", moving_seconds: 5000, athlete_count: 1 },
                  { distance_miles: 16, sport_type: "Run", run_date: "2026-12-08T12:00:00Z", moving_seconds: 8000, athlete_count: 1 },
                ],
              }),
            }),
          };
        }
        if (table === "weekly_awards") {
          return { select: () => ({ eq: async () => ({ data: [] }) }) };
        }
        if (table === "user_unlocks") {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ collectable_key: "rudolph-nose", seen_at: "2026-12-03T00:00:00Z" }],
              }),
            }),
            upsert: async (rows: unknown[]) => {
              unlockUpserts.push(...rows);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as Parameters<typeof evaluateUserUnlocks>[0];

    const res = await evaluateUserUnlocks(db, "u1", {}, { now: new Date("2026-12-10T12:00:00Z") });
    expect(res.newlyUnlocked).toEqual(["santa-hat", "santa-coat"]);
    expect(res.unlocks).toEqual(["rudolph-nose", "santa-hat", "santa-coat"]);
    expect(res.unseenUnlocks).toEqual(["santa-hat", "santa-coat"]);
    expect(res.unlockProgress["candy-cane"]).toEqual({ current: 26, target: 50 });
    expect(unlockUpserts).toEqual([
      { user_id: "u1", collectable_key: "santa-hat" },
      { user_id: "u1", collectable_key: "santa-coat" },
    ]);
  });

  it("marks unlock keys as seen on POST /api/me?kind=unlock-seen", async () => {
    const updates: unknown[] = [];
    const db = {
      from: () => ({
        update: (vals: unknown) => {
          updates.push(vals);
          return {
            eq: () => ({
              in: () => ({
                is: async () => ({ error: null }),
              }),
            }),
          };
        },
      }),
    } as unknown as Parameters<typeof handleUnlockSeen>[3];

    const postJson = vi.fn();
    const postRes = { status: vi.fn(() => ({ json: postJson })), end: vi.fn() } as unknown as Parameters<typeof handleUnlockSeen>[1];
    await handleUnlockSeen(
      { method: "POST", body: { keys: ["santa-hat", "rudolph-nose"] } } as Parameters<typeof handleUnlockSeen>[0],
      postRes,
      "u1",
      db
    );
    expect(postRes.status).toHaveBeenCalledWith(200);
    expect(updates).toHaveLength(1);
    expect(postJson).toHaveBeenCalledWith({ ok: true, keys: ["santa-hat", "rudolph-nose"] });
  });
});
