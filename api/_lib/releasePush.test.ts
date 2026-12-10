import { describe, it, expect, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { sendReleasePush, handleAdminReleasePush, handleSyncReleasePush } from "./releasePush.js";
import type { VapidConfig } from "./push.js";

const VAPID: VapidConfig = {
  publicKey: "pub-test",
  privateKey: "priv-test",
  subject: "mailto:test@example.com",
};

function makeRes() {
  const jsonSpy = vi.fn();
  const endSpy = vi.fn();
  const setHeaderSpy = vi.fn();
  const statusSpy = vi.fn(() => ({ json: jsonSpy, end: endSpy }));
  const res = {
    status: statusSpy,
    end: endSpy,
    setHeader: setHeaderSpy,
  } as unknown as VercelResponse;
  return { res, statusSpy, jsonSpy, endSpy };
}

function makeMockDb(opts: {
  dispatch?: { release_id: string; sent_at: string; recipient_count: number } | null;
  users?: { id: string; push_enabled: boolean; release_push_enabled: boolean }[];
  subs?: { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }[];
} = {}) {
  const dispatchUpserts: unknown[] = [];
  const users = opts.users ?? [];
  const subs = opts.subs ?? [];

  const db = {
    from: (table: string) => {
      if (table === "release_push_dispatches") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: opts.dispatch ?? null }),
            }),
          }),
          upsert: async (row: unknown) => {
            dispatchUpserts.push(row);
            return { error: null };
          },
        };
      }
      if (table === "users") {
        return {
          select: () => {
            const filters: Record<string, unknown> = {};
            const builder = {
              eq: (col: string, val: unknown) => {
                filters[col] = val;
                if ("push_enabled" in filters && "release_push_enabled" in filters) {
                  return Promise.resolve({
                    data: users
                      .filter((u) => u.push_enabled === filters.push_enabled && u.release_push_enabled === filters.release_push_enabled)
                      .map((u) => ({ id: u.id })),
                  });
                }
                return builder;
              },
              in: (_col: string, ids: string[]) => ({
                eq: async () => ({
                  data: users.filter((u) => ids.includes(u.id) && u.push_enabled).map((u) => ({ id: u.id })),
                }),
              }),
            };
            return builder;
          },
        };
      }
      if (table === "push_subscriptions") {
        return {
          select: () => ({
            in: async (_col: string, ids: string[]) => ({
              data: subs.filter((s) => ids.includes(s.user_id)),
            }),
          }),
          delete: () => ({
            in: async () => ({ error: null }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { db: db as unknown as Parameters<typeof sendReleasePush>[0], dispatchUpserts };
}

describe("sendReleasePush", () => {
  it("previews eligible opted-in count on dryRun without sending", async () => {
    const { db, dispatchUpserts } = makeMockDb({
      users: [
        { id: "u1", push_enabled: true, release_push_enabled: true },
        { id: "u2", push_enabled: true, release_push_enabled: false },
        { id: "u3", push_enabled: false, release_push_enabled: true },
      ],
    });
    const sender = vi.fn();
    const res = await sendReleasePush(db, { dryRun: true, vapid: VAPID, sender });
    expect(res.ok).toBe(true);
    expect(res.dryRun).toBe(true);
    expect(res.eligibleUserCount).toBe(1);
    expect(res.alreadySent).toBe(false);
    expect(sender).not.toHaveBeenCalled();
    expect(dispatchUpserts).toHaveLength(0);
  });

  it("sends deep-linked push only to users with both push_enabled & release_push_enabled and records dispatch", async () => {
    const { db, dispatchUpserts } = makeMockDb({
      users: [
        { id: "u1", push_enabled: true, release_push_enabled: true },
        { id: "u2", push_enabled: true, release_push_enabled: false },
      ],
      subs: [
        { id: "s1", user_id: "u1", endpoint: "https://push.example/1", p256dh: "k1", auth: "a1" },
        { id: "s2", user_id: "u2", endpoint: "https://push.example/2", p256dh: "k2", auth: "a2" },
      ],
    });
    const sender = vi.fn().mockResolvedValue(undefined);
    const res = await sendReleasePush(db, {
      releaseId: "2026-12-03-pwa-gear",
      sentByUserId: "admin-1",
      vapid: VAPID,
      sender,
    });
    expect(res.ok).toBe(true);
    expect(res.sent).toBe(1);
    expect(sender).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(sender.mock.calls[0][1] as string);
    expect(payload.url).toBe("/?whatsNew=1");
    expect(payload.tag).toBe("release-2026-12-03-pwa-gear");
    expect(dispatchUpserts).toHaveLength(1);
  });

  it("prevents duplicate sends once recorded in release_push_dispatches", async () => {
    const { db, dispatchUpserts } = makeMockDb({
      dispatch: { release_id: "2026-12-next-release", sent_at: "2026-12-05T05:00:00Z", recipient_count: 3 },
      users: [{ id: "u1", push_enabled: true, release_push_enabled: true }],
      subs: [{ id: "s1", user_id: "u1", endpoint: "https://push.example/1", p256dh: "k1", auth: "a1" }],
    });
    const sender = vi.fn();
    const res = await sendReleasePush(db, { vapid: VAPID, sender });
    expect(res.ok).toBe(true);
    expect(res.alreadySent).toBe(true);
    expect(res.sent).toBe(0);
    expect(sender).not.toHaveBeenCalled();
    expect(dispatchUpserts).toHaveLength(0);
  });
});

describe("handleAdminReleasePush & handleSyncReleasePush", () => {
  it("handles GET dry-run preview in admin endpoint", async () => {
    const { db } = makeMockDb({ users: [{ id: "u1", push_enabled: true, release_push_enabled: true }] });
    const { res, statusSpy, jsonSpy } = makeRes();
    const req = { method: "GET", query: { kind: "release-push" } } as unknown as VercelRequest;
    await handleAdminReleasePush(req, res, db, "admin-1");
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith(expect.objectContaining({ ok: true, dryRun: true, eligibleUserCount: 1 }));
  });

  it("rejects non-production live sends on /api/sync?kind=release-push and allows dryRun", async () => {
    const { db } = makeMockDb({ users: [{ id: "u1", push_enabled: true, release_push_enabled: true }] });

    const live = makeRes();
    await handleSyncReleasePush(
      { method: "POST", headers: { authorization: "Bearer cron-secret" }, body: {} } as unknown as VercelRequest,
      live.res,
      db,
      { cronSecret: "cron-secret", isProduction: false, vapid: VAPID }
    );
    expect(live.statusSpy).toHaveBeenCalledWith(403);

    const dry = makeRes();
    await handleSyncReleasePush(
      { method: "POST", headers: { authorization: "Bearer cron-secret" }, body: { dryRun: true } } as unknown as VercelRequest,
      dry.res,
      db,
      { cronSecret: "cron-secret", isProduction: false, vapid: VAPID }
    );
    expect(dry.statusSpy).toHaveBeenCalledWith(200);
    expect(dry.jsonSpy).toHaveBeenCalledWith(expect.objectContaining({ ok: true, dryRun: true, eligibleUserCount: 1 }));
  });
});
