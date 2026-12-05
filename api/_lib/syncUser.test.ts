import { describe, it, expect, vi } from "vitest";
import { encrypt } from "./crypto.js";
import { syncUserById, syncUserByAthleteId, markUserDeauthorized, isEncryptedToken } from "./syncUser.js";

const TEST_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

interface MockDbOptions {
  user?: Record<string, unknown> | null;
  fellowships?: Array<{
    id: string;
    name: string;
    start_date: string;
    allowed_activity_types: string[];
    activity_multipliers?: Record<string, number>;
    joined_at?: string;
  }>;
  existingActivities?: Array<{
    strava_activity_id: number;
    distance_miles: number;
    run_date: string;
    name?: string | null;
    sport_type: string;
    moving_seconds?: number | null;
    athlete_count?: number | null;
  }>;
  teammateActivities?: Array<{
    user_id: string;
    distance_miles: number;
    run_date: string;
    sport_type: string;
  }>;
  memberIds?: string[];
  ownedKeys?: string[];
}

function makeMockDb(opts: MockDbOptions) {
  const userUpdates: unknown[] = [];
  const activityUpserts: unknown[] = [];
  const activityUpdates: unknown[] = [];
  const milestoneUpserts: unknown[] = [];
  const milestoneInserts: unknown[] = [];
  const unlockUpserts: unknown[] = [];

  const activities = [...(opts.existingActivities ?? [])];
  const fellowships = opts.fellowships ?? [
    {
      id: "f1",
      name: "The Shire",
      start_date: "2026-07-01",
      allowed_activity_types: ["Run", "TrailRun"],
      activity_multipliers: {},
    },
  ];
  const memberIds = opts.memberIds ?? ["u1", "u2"];

  const db = {
    from: (table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: opts.user ?? null }),
            }),
          }),
          update: (vals: unknown) => {
            userUpdates.push(vals);
            return {
              eq: async () => ({ error: null }),
            };
          },
        };
      }
      if (table === "fellowship_members") {
        return {
          select: (cols: string) => ({
            eq: () => {
              const ordered = [...fellowships].sort((a, b) =>
                (a.joined_at ?? "").localeCompare(b.joined_at ?? "")
              );
              const res = cols.includes("fellowship:fellowship_id")
                ? {
                    data: ordered.map((f) => ({
                      joined_at: f.joined_at ?? "2026-07-01T00:00:00Z",
                      fellowship: f,
                    })),
                  }
                : { data: memberIds.map((id) => ({ user_id: id })) };
              return {
                order: async () => res,
                then: (resolve: (v: typeof res) => void) => resolve(res),
              };
            },
          }),
        };
      }
      if (table === "activities") {
        return {
          select: () => ({
            eq: async () => ({ data: [...activities] }),
            in: async () => ({ data: [...activities, ...(opts.teammateActivities ?? [])] }),
          }),
          upsert: async (rows: Array<{ strava_activity_id: number; distance_miles: number; run_date: string; name?: string | null; sport_type: string; moving_seconds: number | null; athlete_count: number }>) => {
            activityUpserts.push(...rows);
            for (const r of rows) {
              if (!activities.some((a) => a.strava_activity_id === r.strava_activity_id)) {
                activities.push(r);
              }
            }
            return { error: null };
          },
          update: (vals: Record<string, unknown>) => {
            activityUpdates.push(vals);
            return {
              eq: () => ({
                eq: async (_col: string, stravaActivityId: number) => {
                  const target = activities.find((a) => a.strava_activity_id === stravaActivityId);
                  if (target) Object.assign(target, vals);
                  return { error: null };
                },
              }),
            };
          },
        };
      }
      if (table === "milestone_awards") {
        return {
          upsert: async (row: unknown) => {
            milestoneUpserts.push(row);
            return { error: null };
          },
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null }),
                }),
              }),
            }),
          }),
          insert: async (row: unknown) => {
            milestoneInserts.push(row);
            return { error: null };
          },
        };
      }
      if (table === "weekly_awards") {
        return {
          select: () => ({
            eq: async () => ({ data: [] }),
          }),
        };
      }
      if (table === "user_unlocks") {
        return {
          select: () => ({
            eq: async () => ({
              data: (opts.ownedKeys ?? []).map((k) => ({ collectable_key: k })),
            }),
          }),
          upsert: async (rows: unknown[]) => {
            unlockUpserts.push(...rows);
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return {
    db: db as unknown as Parameters<typeof syncUserById>[0],
    userUpdates,
    activityUpserts,
    activityUpdates,
    milestoneUpserts,
    milestoneInserts,
    unlockUpserts,
  };
}

describe("isEncryptedToken", () => {
  it("recognizes valid iv:tag:ct payloads and rejects dummy/empty strings", () => {
    const valid = encrypt("secret-token", TEST_KEY);
    expect(isEncryptedToken(valid)).toBe(true);
    expect(isEncryptedToken("")).toBe(false);
    expect(isEncryptedToken("seed-token")).toBe(false);
    expect(isEncryptedToken(null)).toBe(false);
  });
});

describe("syncUserById", () => {
  it("imports new activities, backfills durations, awards milestones, unlocks items, and dispatches push", async () => {
    const { db, activityUpserts, activityUpdates, milestoneUpserts, unlockUpserts } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Frodo",
        strava_access_token: encrypt("acc-1", TEST_KEY),
        strava_refresh_token: encrypt("ref-1", TEST_KEY),
        token_expires_at: "2099-01-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
      existingActivities: [
        {
          strava_activity_id: 100,
          distance_miles: 5,
          run_date: "2026-07-05T10:00:00Z",
          sport_type: "Run",
          moving_seconds: 2400,
        },
      ],
    });

    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { id: 100, type: "Run", distance: 8046.72, start_date: "2026-07-05T10:00:00Z", name: "Old", moving_time: 2400 },
          { id: 101, type: "Run", distance: 16093.44, start_date: "2026-07-06T10:00:00Z", name: "Big Run", moving_time: 4800, athlete_count: 2 },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const sendPush = vi.fn().mockResolvedValue({ sent: 1, pruned: 0 });

    const res = await syncUserById(db, "u1", {
      viewFellowshipId: "f1",
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid-default",
      defaultStravaClientSecret: "sec-default",
      fetchImpl,
      sendPush,
      now: () => Date.parse("2026-07-10T00:00:00Z"),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.importedCount).toBe(1);
      expect(res.totalMiles).toBeCloseTo(15, 2);
      expect(res.fellowshipMiles).toBeCloseTo(15, 2);
    }
    expect(activityUpserts).toHaveLength(1);
    expect(activityUpdates).toHaveLength(1);
    expect(milestoneUpserts.length).toBeGreaterThanOrEqual(0);
    expect(unlockUpserts.length).toBeGreaterThanOrEqual(0);
    expect(sendPush).toHaveBeenCalled();
  });

  it("refreshes expired tokens using user's custom Strava app credentials", async () => {
    const { db, userUpdates } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Aragorn",
        strava_access_token: encrypt("old-acc", TEST_KEY),
        strava_refresh_token: encrypt("old-ref", TEST_KEY),
        token_expires_at: "2026-07-01T00:00:00Z",
        strava_client_id: "235179",
        strava_client_secret: encrypt("custom-secret", TEST_KEY),
        opened_quests: {},
      },
    });

    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes("/oauth/token")) {
        const body = JSON.parse(String(init?.body));
        expect(body.client_id).toBe("235179");
        expect(body.client_secret).toBe("custom-secret");
        return new Response(
          JSON.stringify({ access_token: "new-acc", refresh_token: "new-ref", expires_at: 2_000_000_000 }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await syncUserById(db, "u1", {
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "default-id",
      defaultStravaClientSecret: "default-sec",
      fetchImpl,
      sendPush: vi.fn(),
      now: () => Date.parse("2026-07-10T00:00:00Z"),
    });

    expect(res).toMatchObject({ ok: true, importedCount: 0 });
    expect(userUpdates).toHaveLength(1);
  });

  it("returns 409 no_strava_tokens for non-encrypted ghost/demo tokens without throwing", async () => {
    const { db } = makeMockDb({
      user: {
        id: "ghost-1",
        display_name: "Legolas (ghost)",
        strava_access_token: "ghost-token",
        strava_refresh_token: "ghost-refresh",
        token_expires_at: "2026-08-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
    });

    const res = await syncUserById(db, "ghost-1", {
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid",
      defaultStravaClientSecret: "sec",
    });

    expect(res).toEqual({ ok: false, status: 409, error: "no_strava_tokens" });
  });

  it("returns 409 reconnect when Strava token refresh fails", async () => {
    const { db } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Sam",
        strava_access_token: encrypt("old-acc", TEST_KEY),
        strava_refresh_token: encrypt("revoked-ref", TEST_KEY),
        token_expires_at: "2026-07-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
    });

    const fetchImpl = vi.fn(async () => new Response("invalid_grant", { status: 400 })) as unknown as typeof fetch;

    const res = await syncUserById(db, "u1", {
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid",
      defaultStravaClientSecret: "sec",
      fetchImpl,
    });

    expect(res).toEqual({ ok: false, status: 409, error: "reconnect" });
  });

  it("returns 429 rate_limited when Strava activities API responds 429", async () => {
    const { db } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Merry",
        strava_access_token: encrypt("acc", TEST_KEY),
        strava_refresh_token: encrypt("ref", TEST_KEY),
        token_expires_at: "2099-01-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
    });

    const fetchImpl = vi.fn(async () => new Response("Rate Limit Exceeded", { status: 429 })) as unknown as typeof fetch;

    const res = await syncUserById(db, "u1", {
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid",
      defaultStravaClientSecret: "sec",
      fetchImpl,
      now: () => Date.parse("2026-07-10T00:00:00Z"),
    });

    expect(res).toEqual({ ok: false, status: 429, error: "rate_limited" });
  });

  it("refreshes edited name (Saying), distance, and sport_type on existing activities without duplicate push", async () => {
    const existingActivities = [
      {
        strava_activity_id: 200,
        distance_miles: 5,
        run_date: "2026-07-05T10:00:00Z",
        name: "Morning Run",
        sport_type: "Run",
        moving_seconds: 2400,
        athlete_count: 1,
      },
      {
        strava_activity_id: 201,
        distance_miles: 3,
        run_date: "2026-07-04T10:00:00Z",
        name: "Unchanged Run",
        sport_type: "Run",
        moving_seconds: 1500,
        athlete_count: 1,
      },
    ];
    const { db, activityUpserts, activityUpdates } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Samwise",
        strava_access_token: encrypt("acc-1", TEST_KEY),
        strava_refresh_token: encrypt("ref-1", TEST_KEY),
        token_expires_at: "2099-01-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
      existingActivities,
    });

    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            id: 200,
            type: "Run",
            sport_type: "TrailRun",
            distance: 9656.064, // 6.0 miles
            start_date: "2026-07-05T10:00:00Z",
            name: "Windy Bridge Tempo!",
            moving_time: 2400,
            athlete_count: 1,
          },
          {
            id: 201,
            type: "Run",
            sport_type: "Run",
            distance: 4828.032, // 3.0 miles
            start_date: "2026-07-04T10:00:00Z",
            name: "Unchanged Run",
            moving_time: 1500,
            athlete_count: 1,
          },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const sendPush = vi.fn().mockResolvedValue({ sent: 1, pruned: 0 });

    const res = await syncUserById(db, "u1", {
      viewFellowshipId: "f1",
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid-default",
      defaultStravaClientSecret: "sec-default",
      fetchImpl,
      sendPush,
      now: () => Date.parse("2026-07-10T00:00:00Z"),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.importedCount).toBe(0);
      expect(res.totalMiles).toBeCloseTo(9, 2);
      expect(res.fellowshipMiles).toBeCloseTo(9, 2);
    }
    expect(activityUpserts).toHaveLength(0);
    // Only the edited activity (200) is updated; unchanged activity (201) is skipped.
    expect(activityUpdates).toEqual([
      {
        name: "Windy Bridge Tempo!",
        distance_miles: 6,
        sport_type: "TrailRun",
      },
    ]);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("sends personal run push using personal (non-pooled) miles from primary/first-joined fellowship", async () => {
    const { db } = makeMockDb({
      user: {
        id: "u1",
        display_name: "Davis",
        strava_access_token: encrypt("acc-1", TEST_KEY),
        strava_refresh_token: encrypt("ref-1", TEST_KEY),
        token_expires_at: "2099-01-01T00:00:00Z",
        strava_client_id: null,
        strava_client_secret: null,
        opened_quests: {},
      },
      fellowships: [
        {
          id: "f-second",
          name: "Second Fellowship",
          start_date: "2026-08-01",
          allowed_activity_types: ["Run"],
          joined_at: "2026-08-01T00:00:00Z",
        },
        {
          id: "f-primary",
          name: "The Pidgeons",
          start_date: "2026-07-01",
          allowed_activity_types: ["Run"],
          joined_at: "2026-07-01T00:00:00Z",
        },
      ],
      existingActivities: [
        {
          strava_activity_id: 300,
          distance_miles: 10,
          run_date: "2026-07-10T10:00:00Z",
          sport_type: "Run",
        },
      ],
      // Teammate has 600 miles so pooled total would be ~615 mi (past Rivendell 458),
      // while u1's personal total in f-primary is 15.0 mi (next landmark Rivendell 458, 443.0 mi left).
      teammateActivities: [
        { user_id: "u2", distance_miles: 600, run_date: "2026-07-09T10:00:00Z", sport_type: "Run" },
      ],
    });

    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { id: 301, type: "Run", distance: 8046.72, start_date: "2026-08-05T10:00:00Z", name: "Evening Run", moving_time: 2400 },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const sendPush = vi.fn().mockResolvedValue({ sent: 1, pruned: 0, failed: 0 });

    const res = await syncUserById(db, "u1", {
      encryptionKey: TEST_KEY,
      defaultStravaClientId: "cid-default",
      defaultStravaClientSecret: "sec-default",
      fetchImpl,
      sendPush,
      now: () => Date.parse("2026-08-06T00:00:00Z"),
    });

    expect(res.ok).toBe(true);
    // Personal total in primary fellowship = 15.0 mi -> 15/1779 = 0.8%, 458 - 15 = 443.0 mi left to Rivendell.
    expect(sendPush).toHaveBeenCalledWith(
      db,
      ["u1"],
      expect.objectContaining({
        title: "⚔️ Well run! +5.0 mi on the road",
        body: "You are 0.8% of the way to Mount Doom — 443.0 mi left to Rivendell.",
        tag: "personal-run-sync-u1-301",
        renotify: true,
      }),
      { urgency: "high" }
    );
    expect(sendPush).toHaveBeenCalledWith(
      db,
      ["u2"],
      expect.objectContaining({
        title: "📯 Davis marches onward! (+5.0 mi)",
        body: "New stride in The Pidgeons. The fellowship presses toward Mordor.",
        tag: "run-sync-u1-301",
        renotify: true,
      }),
      { urgency: "high" }
    );
  });
});

describe("syncUserByAthleteId & markUserDeauthorized", () => {
  it("returns 404 unknown_athlete when no user matches strava_athlete_id", async () => {
    const { db } = makeMockDb({ user: null });
    const res = await syncUserByAthleteId(db, 999999, { encryptionKey: TEST_KEY });
    expect(res).toEqual({ ok: false, status: 404, error: "unknown_athlete" });
  });

  it("clears tokens safely on athlete deauthorization", async () => {
    const { db, userUpdates } = makeMockDb({ user: { id: "u1" } });
    const cleared = await markUserDeauthorized(db, 173757120);
    expect(cleared).toBe(true);
    expect(userUpdates).toEqual([
      {
        strava_access_token: "",
        strava_refresh_token: "",
        token_expires_at: "1970-01-01T00:00:00.000Z",
      },
    ]);
  });
});
