import { describe, it, expect, vi } from "vitest";
import {
  validatePushSubscription,
  sendPushToUsers,
  planSyncPushMessages,
  planWeeklyAwardPushes,
  handlePushEndpoint,
  type VapidConfig,
} from "./push.js";

const VAPID: VapidConfig = {
  publicKey: "pub-test",
  privateKey: "priv-test",
  subject: "mailto:test@example.com",
};

function makeMockDb(opts: {
  enabledUserIds?: string[];
  subs?: { id: string; user_id?: string; endpoint: string; p256dh: string; auth: string }[];
} = {}) {
  const deletedIds: string[] = [];
  const upserts: unknown[] = [];
  const userUpdates: unknown[] = [];
  const subs = opts.subs ?? [];
  const enabledSet = new Set(opts.enabledUserIds ?? []);

  const db = {
    from: (table: string) => {
      if (table === "users") {
        return {
          select: () => ({
            in: (_col: string, ids: string[]) => ({
              eq: async () => ({
                data: ids.filter((id) => enabledSet.has(id)).map((id) => ({ id })),
              }),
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
      if (table === "push_subscriptions") {
        return {
          select: () => ({
            in: async (_col: string, _ids: string[]) => ({ data: subs }),
            eq: async () => ({ data: subs }),
          }),
          upsert: async (row: unknown) => {
            upserts.push(row);
            return { error: null };
          },
          delete: () => ({
            in: async (_col: string, ids: string[]) => {
              deletedIds.push(...ids);
              return { error: null };
            },
            eq: () => ({
              eq: async () => ({ error: null }),
              then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { db: db as unknown as Parameters<typeof sendPushToUsers>[0], deletedIds, upserts, userUpdates };
}

describe("validatePushSubscription", () => {
  it("accepts valid https Web Push subscriptions and rejects malformed ones", () => {
    expect(
      validatePushSubscription({
        endpoint: "https://web.push.apple.com/Q123",
        keys: { p256dh: "key1", auth: "auth1" },
      })
    ).toEqual({
      endpoint: "https://web.push.apple.com/Q123",
      keys: { p256dh: "key1", auth: "auth1" },
    });
    expect(validatePushSubscription({ endpoint: "ftp://bad", keys: { p256dh: "k", auth: "a" } })).toBeNull();
    expect(validatePushSubscription({ endpoint: "https://ok", keys: { p256dh: "" } })).toBeNull();
  });
});

describe("sendPushToUsers", () => {
  it("sends only to opted-in users and prunes 410 expired subscriptions", async () => {
    const { db, deletedIds } = makeMockDb({
      enabledUserIds: ["u1"],
      subs: [
        { id: "sub-ok", endpoint: "https://push.example/1", p256dh: "k1", auth: "a1" },
        { id: "sub-gone", endpoint: "https://push.example/2", p256dh: "k2", auth: "a2" },
      ],
    });
    const sender = vi.fn(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith("/2")) {
        throw Object.assign(new Error("Gone"), { statusCode: 410 });
      }
    });

    const result = await sendPushToUsers(
      db,
      ["u1", "u2"],
      { title: "Test", body: "Hello" },
      { vapid: VAPID, sender }
    );
    expect(result).toEqual({ sent: 1, pruned: 1 });
    expect(sender).toHaveBeenCalledTimes(2);
    expect(deletedIds).toEqual(["sub-gone"]);
  });

  it("no-ops cleanly when VAPID config is missing", async () => {
    const { db } = makeMockDb({ enabledUserIds: ["u1"] });
    const sender = vi.fn();
    const res = await sendPushToUsers(db, ["u1"], { title: "Hi", body: "There" }, { vapid: null, sender });
    expect(res).toEqual({ sent: 0, pruned: 0 });
    expect(sender).not.toHaveBeenCalled();
  });
});

describe("handlePushEndpoint", () => {
  it("saves subscription and enables push on POST", async () => {
    const { db, upserts, userUpdates } = makeMockDb({
      subs: [{ id: "s1", endpoint: "https://push.example/1", p256dh: "k", auth: "a" }],
    });
    const jsonSpy = vi.fn();
    const res = { status: vi.fn(() => ({ json: jsonSpy })), end: vi.fn() } as unknown as Parameters<typeof handlePushEndpoint>[1];
    const req = {
      method: "POST",
      headers: { "user-agent": "TestAgent" },
      body: {
        enabled: true,
        subscription: { endpoint: "https://push.example/1", keys: { p256dh: "k", auth: "a" } },
      },
    } as unknown as Parameters<typeof handlePushEndpoint>[0];

    await handlePushEndpoint(req, res, "u1", false, db);
    expect(upserts).toHaveLength(1);
    expect(userUpdates).toEqual([{ push_enabled: true }]);
    expect(jsonSpy).toHaveBeenCalledWith({ enabled: true, subscriptionCount: 1 });
  });

  it("sends a test push notification on POST { test: true }", async () => {
    const { db } = makeMockDb({
      enabledUserIds: ["u1"],
      subs: [{ id: "s1", endpoint: "https://push.example/1", p256dh: "k", auth: "a" }],
    });
    const sender = vi.fn().mockResolvedValue(undefined);
    const jsonSpy = vi.fn();
    const statusSpy = vi.fn(() => ({ json: jsonSpy }));
    const res = { status: statusSpy, end: vi.fn() } as unknown as Parameters<typeof handlePushEndpoint>[1];
    const req = {
      method: "POST",
      headers: {},
      body: { test: true },
    } as unknown as Parameters<typeof handlePushEndpoint>[0];

    await handlePushEndpoint(req, res, "u1", true, db, { vapid: VAPID, sender });
    expect(sender).toHaveBeenCalledTimes(1);
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, sent: 1, pruned: 0 });
  });

  it("returns 400 on POST { test: true } when user has no active subscription", async () => {
    const { db } = makeMockDb({ enabledUserIds: [], subs: [] });
    const sender = vi.fn();
    const jsonSpy = vi.fn();
    const statusSpy = vi.fn(() => ({ json: jsonSpy }));
    const res = { status: statusSpy, end: vi.fn() } as unknown as Parameters<typeof handlePushEndpoint>[1];
    const req = {
      method: "POST",
      headers: {},
      body: { test: true },
    } as unknown as Parameters<typeof handlePushEndpoint>[0];

    await handlePushEndpoint(req, res, "u1", false, db, { vapid: VAPID, sender });
    expect(sender).not.toHaveBeenCalled();
    expect(statusSpy).toHaveBeenCalledWith(400);
  });
});

describe("push notification planners", () => {
  it("plans run-sync pushes for co-members (deduped) and milestone pushes", () => {
    const targets = planSyncPushMessages({
      syncerId: "u1",
      syncerName: "Aragorn",
      newActivityCount: 2,
      fellowshipRuns: [
        { fellowshipId: "f1", fellowshipName: "Fellowship A", addedMiles: 6.5, memberIds: ["u1", "u2", "u3"] },
        { fellowshipId: "f2", fellowshipName: "Fellowship B", addedMiles: 6.5, memberIds: ["u1", "u2"] },
      ],
      fellowshipMilestones: [
        { fellowshipId: "f1", fellowshipName: "Fellowship A", landmarkName: "Rivendell", memberIds: ["u1", "u2", "u3"] },
      ],
      userMilestones: [
        { fellowshipId: "f1", fellowshipName: "Fellowship A", landmarkName: "Bree" },
      ],
    });
    expect(targets).toHaveLength(3);
    expect(targets[0].userIds).toEqual(["u2", "u3"]);
    expect(targets[0].payload.title).toBe("Aragorn logged 2 runs!");
    expect(targets[1].payload.title).toBe("Fellowship A reached Rivendell!");
    expect(targets[2].userIds).toEqual(["u1"]);
  });

  it("plans weekly award pushes for member and global winners", () => {
    const targets = planWeeklyAwardPushes(
      [
        { week_start: "2026-07-13", scope: "member", fellowship_id: "f1", user_id: "u1", metric_value: 24.5 },
        { week_start: "2026-07-13", scope: "global_pooled", fellowship_id: "f1", user_id: null, metric_value: 102 },
      ],
      new Map([["f1", "The Shire"]]),
      new Map([["f1", ["u1", "u2"]]])
    );
    expect(targets).toHaveLength(2);
    expect(targets[0].userIds).toEqual(["u1"]);
    expect(targets[0].payload.title).toBe("Member of the Week!");
    expect(targets[1].userIds).toEqual(["u1", "u2"]);
    expect(targets[1].payload.title).toBe("The Shire won Weekly Fellowship Gold!");
  });
});
