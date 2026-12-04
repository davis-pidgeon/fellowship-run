import { describe, it, expect, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { encrypt } from "./crypto.js";
import {
  handleRegisterStravaWebhooks,
  handleStravaWebhook,
  isRegisterWebhooksRequest,
  isStravaWebhookRequest,
} from "./stravaWebhook.js";
import { DEFAULT_STRAVA_CALLBACK_URL } from "./stravaSubscriptions.js";
import type { DbClient } from "./syncUser.js";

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
  return { res, statusSpy, jsonSpy, endSpy, setHeaderSpy };
}

const dummyDb = {} as DbClient;

describe("handleStravaWebhook GET verification", () => {
  it("echoes hub.challenge when hub.mode=subscribe and verify_token matches", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const req = {
      method: "GET",
      query: {
        kind: "webhook",
        "hub.mode": "subscribe",
        "hub.verify_token": "secret-verify-123",
        "hub.challenge": "challenge-xyz",
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { verifyToken: "secret-verify-123" });
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ "hub.challenge": "challenge-xyz" });
  });

  it("handles Strava appending ?hub.mode=subscribe directly onto ?kind=webhook", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const query = {
      kind: "webhook?hub.mode=subscribe",
      "hub.verify_token": "secret-verify-123",
      "hub.challenge": "challenge-double-q",
    };
    expect(isStravaWebhookRequest(query)).toBe(true);
    const req = { method: "GET", query } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { verifyToken: "secret-verify-123" });
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ "hub.challenge": "challenge-double-q" });
  });

  it("returns 403 when verify_token mismatches or hub.mode is wrong", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const req = {
      method: "GET",
      query: {
        "hub.mode": "subscribe",
        "hub.verify_token": "wrong-token",
        "hub.challenge": "challenge-xyz",
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { verifyToken: "secret-verify-123" });
    expect(statusSpy).toHaveBeenCalledWith(403);
    expect(jsonSpy).toHaveBeenCalledWith({ error: "forbidden" });
  });

  it("returns 500 when STRAVA_WEBHOOK_VERIFY_TOKEN is unconfigured", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const req = {
      method: "GET",
      query: {
        "hub.mode": "subscribe",
        "hub.verify_token": "",
        "hub.challenge": "challenge-xyz",
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { verifyToken: "" });
    expect(statusSpy).toHaveBeenCalledWith(500);
    expect(jsonSpy).toHaveBeenCalledWith({ error: "webhook_not_configured" });
  });
});

describe("handleStravaWebhook POST events", () => {
  it("syncs athlete on activity create and returns 200 with importedCount", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const syncByAthlete = vi.fn().mockResolvedValue({
      ok: true,
      userId: "u1",
      importedCount: 2,
      totalMiles: 12,
      fellowshipMiles: 30,
      newBadges: [],
      newlyUnlocked: [],
    });
    const req = {
      method: "POST",
      body: {
        object_type: "activity",
        object_id: 987654,
        aspect_type: "create",
        owner_id: 173757120,
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { syncByAthlete });
    expect(syncByAthlete).toHaveBeenCalledWith(dummyDb, 173757120, undefined);
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, synced: true, importedCount: 2 });
  });

  it("syncs athlete on activity update", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const syncByAthlete = vi.fn().mockResolvedValue({
      ok: true,
      userId: "u1",
      importedCount: 0,
      totalMiles: 10,
      fellowshipMiles: 25,
      newBadges: [],
      newlyUnlocked: [],
    });
    const req = {
      method: "POST",
      body: JSON.stringify({
        object_type: "activity",
        object_id: 987654,
        aspect_type: "update",
        owner_id: 173757120,
      }),
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { syncByAthlete });
    expect(syncByAthlete).toHaveBeenCalledWith(dummyDb, 173757120, undefined);
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, synced: true, importedCount: 0 });
  });

  it("ignores activity delete events with 200 without calling sync", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const syncByAthlete = vi.fn();
    const req = {
      method: "POST",
      body: {
        object_type: "activity",
        object_id: 987654,
        aspect_type: "delete",
        owner_id: 173757120,
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { syncByAthlete });
    expect(syncByAthlete).not.toHaveBeenCalled();
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, ignored: true, reason: "ignored_event" });
  });

  it("clears tokens on athlete deauthorization event", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const deauthorizeAthlete = vi.fn().mockResolvedValue(true);
    const req = {
      method: "POST",
      body: {
        object_type: "athlete",
        aspect_type: "update",
        owner_id: 173757120,
        updates: { authorized: "false" },
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { deauthorizeAthlete });
    expect(deauthorizeAthlete).toHaveBeenCalledWith(dummyDb, 173757120);
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, action: "deauthorized" });
  });

  it("returns 200 for unknown athlete IDs so Strava does not retry dead events", async () => {
    const { res, statusSpy, jsonSpy } = makeRes();
    const syncByAthlete = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      error: "unknown_athlete",
    });
    const req = {
      method: "POST",
      body: {
        object_type: "activity",
        aspect_type: "create",
        owner_id: 99999999,
      },
    } as unknown as VercelRequest;

    await handleStravaWebhook(req, res, dummyDb, { syncByAthlete });
    expect(statusSpy).toHaveBeenCalledWith(200);
    expect(jsonSpy).toHaveBeenCalledWith({ ok: true, ignored: true, reason: "unknown_athlete" });
  });

  it("returns 400 on malformed JSON payload and 405 on unsupported HTTP methods", async () => {
    const bad = makeRes();
    await handleStravaWebhook(
      { method: "POST", body: "{not-json" } as unknown as VercelRequest,
      bad.res,
      dummyDb
    );
    expect(bad.statusSpy).toHaveBeenCalledWith(400);

    const method = makeRes();
    await handleStravaWebhook({ method: "DELETE" } as unknown as VercelRequest, method.res, dummyDb);
    expect(method.statusSpy).toHaveBeenCalledWith(405);
  });
});

const TEST_ENC_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function makeFellowshipDb(
  rows: Array<{
    id: string;
    name: string;
    strava_client_id: string | null;
    strava_client_secret: string | null;
  }>
) {
  return {
    from: (table: string) => {
      if (table !== "fellowship") throw new Error(`Unexpected table ${table}`);
      return {
        select: async () => ({ data: rows, error: null }),
      };
    },
  } as unknown as DbClient;
}

describe("handleRegisterStravaWebhooks (Option B)", () => {
  it("matches kind=register-webhooks only", () => {
    expect(isRegisterWebhooksRequest({ kind: "register-webhooks" })).toBe(true);
    expect(isRegisterWebhooksRequest({ kind: "webhook" })).toBe(false);
    expect(isRegisterWebhooksRequest(undefined)).toBe(false);
  });

  it("enforces POST, configured token, timing-safe Bearer auth, and locked callbackUrl", async () => {
    const getRes = makeRes();
    await handleRegisterStravaWebhooks(
      { method: "GET", headers: {} } as unknown as VercelRequest,
      getRes.res,
      dummyDb,
      { verifyToken: "tok" }
    );
    expect(getRes.statusSpy).toHaveBeenCalledWith(405);
    expect(getRes.setHeaderSpy).toHaveBeenCalledWith("Cache-Control", "no-store");

    const unconfRes = makeRes();
    await handleRegisterStravaWebhooks(
      { method: "POST", headers: { authorization: "Bearer tok" } } as unknown as VercelRequest,
      unconfRes.res,
      dummyDb,
      { verifyToken: "" }
    );
    expect(unconfRes.statusSpy).toHaveBeenCalledWith(500);

    const unauthRes = makeRes();
    await handleRegisterStravaWebhooks(
      { method: "POST", headers: { authorization: "Bearer wrong" } } as unknown as VercelRequest,
      unauthRes.res,
      dummyDb,
      { verifyToken: "secret-verify" }
    );
    expect(unauthRes.statusSpy).toHaveBeenCalledWith(401);

    const badUrlRes = makeRes();
    await handleRegisterStravaWebhooks(
      {
        method: "POST",
        headers: { authorization: "Bearer secret-verify" },
        body: { callbackUrl: "https://evil.example/steal" },
      } as unknown as VercelRequest,
      badUrlRes.res,
      dummyDb,
      { verifyToken: "secret-verify", isProduction: true }
    );
    expect(badUrlRes.statusSpy).toHaveBeenCalledWith(400);
    expect(badUrlRes.jsonSpy).toHaveBeenCalledWith({ error: "invalid_callback_url" });
  });

  it("blocks live mutation in non-production unless dryRun=true", async () => {
    const blockedRes = makeRes();
    await handleRegisterStravaWebhooks(
      {
        method: "POST",
        headers: { authorization: "Bearer secret-verify" },
        body: {},
      } as unknown as VercelRequest,
      blockedRes.res,
      dummyDb,
      { verifyToken: "secret-verify", isProduction: false }
    );
    expect(blockedRes.statusSpy).toHaveBeenCalledWith(403);
    expect(blockedRes.jsonSpy).toHaveBeenCalledWith(
      expect.objectContaining({ error: "production_only" })
    );

    const db = makeFellowshipDb([
      {
        id: "f1",
        name: "Mordor Parking",
        strava_client_id: "235179",
        strava_client_secret: encrypt("super-secret-235179", TEST_ENC_KEY),
      },
    ]);
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      expect(u).toContain("https://www.strava.com/api/v3/push_subscriptions");
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const dryRes = makeRes();
    await handleRegisterStravaWebhooks(
      {
        method: "POST",
        headers: { authorization: "Bearer secret-verify" },
        body: { dryRun: true },
      } as unknown as VercelRequest,
      dryRes.res,
      db,
      {
        verifyToken: "secret-verify",
        encryptionKey: TEST_ENC_KEY,
        isProduction: false,
        fetchImpl,
      }
    );

    expect(dryRes.statusSpy).toHaveBeenCalledWith(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1); // GET list only, no POST
    const payload = dryRes.jsonSpy.mock.calls[0][0];
    expect(payload.dryRun).toBe(true);
    expect(payload.results).toEqual([
      {
        clientId: "235179",
        labels: ["fellowship:Mordor Parking"],
        status: "would_register",
        subscriptionId: undefined,
        callbackUrl: DEFAULT_STRAVA_CALLBACK_URL,
      },
    ]);
    expect(JSON.stringify(payload)).not.toContain("super-secret-235179");
  });

  it("registers missing custom apps in Production, skips already-registered apps, and redacts secrets on error", async () => {
    const db = makeFellowshipDb([
      {
        id: "f1",
        name: "Does Mordor have Parking?",
        strava_client_id: "235179",
        strava_client_secret: encrypt("secret-235179", TEST_ENC_KEY),
      },
      {
        id: "f2",
        name: "In Birmingham as it is in Heaven",
        strava_client_id: "292218",
        strava_client_secret: encrypt("secret-292218", TEST_ENC_KEY),
      },
      {
        id: "f3",
        name: "Corrupted Secret Fellowship",
        strava_client_id: "999999",
        strava_client_secret: "bad:cipher:text",
      },
    ]);

    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (!init?.method || init.method === "GET") {
        if (u.includes("client_id=262532")) {
          return new Response(
            JSON.stringify([{ id: 394259, callback_url: DEFAULT_STRAVA_CALLBACK_URL }]),
            { status: 200 }
          );
        }
        if (u.includes("client_id=235179")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (u.includes("client_id=292218")) {
          return new Response(
            "invalid client_secret=secret-292218 at https://www.strava.com/api/v3/push_subscriptions?client_secret=secret-292218",
            { status: 401 }
          );
        }
      }
      if (init?.method === "POST") {
        const body = init.body as URLSearchParams;
        expect(body.get("client_id")).toBe("235179");
        expect(body.get("client_secret")).toBe("secret-235179");
        expect(body.get("callback_url")).toBe(DEFAULT_STRAVA_CALLBACK_URL);
        expect(body.get("verify_token")).toBe("secret-verify");
        return new Response(JSON.stringify({ id: 500001 }), { status: 201 });
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const { res, statusSpy, jsonSpy } = makeRes();
    await handleRegisterStravaWebhooks(
      {
        method: "POST",
        headers: { authorization: "Bearer secret-verify" },
      } as unknown as VercelRequest,
      res,
      db,
      {
        verifyToken: "secret-verify",
        encryptionKey: TEST_ENC_KEY,
        defaultClientId: "262532",
        defaultClientSecret: "secret-default-262532",
        isProduction: true,
        fetchImpl,
      }
    );

    expect(statusSpy).toHaveBeenCalledWith(200);
    const body = jsonSpy.mock.calls[0][0];
    expect(body.ok).toBe(true);
    expect(body.discoveredCount).toBe(3);
    expect(body.decryptFailures).toHaveLength(1);
    expect(body.decryptFailures[0].clientId).toBe("999999");
    expect(body.results).toEqual([
      {
        clientId: "262532",
        labels: ["default-app"],
        status: "already_registered",
        subscriptionId: 394259,
        callbackUrl: DEFAULT_STRAVA_CALLBACK_URL,
      },
      {
        clientId: "235179",
        labels: ["fellowship:Does Mordor have Parking?"],
        status: "registered",
        subscriptionId: 500001,
        callbackUrl: DEFAULT_STRAVA_CALLBACK_URL,
      },
      {
        clientId: "292218",
        labels: ["fellowship:In Birmingham as it is in Heaven"],
        status: "error",
        error: expect.stringContaining("[REDACTED]"),
      },
    ]);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("secret-default-262532");
    expect(serialized).not.toContain("secret-235179");
    expect(serialized).not.toContain("secret-292218");
    expect(serialized).not.toContain("secret-verify");
  });
});
