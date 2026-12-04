import { describe, it, expect, vi } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleStravaWebhook, isStravaWebhookRequest } from "./stravaWebhook.js";
import type { DbClient } from "./syncUser.js";

function makeRes() {
  const jsonSpy = vi.fn();
  const endSpy = vi.fn();
  const statusSpy = vi.fn(() => ({ json: jsonSpy, end: endSpy }));
  const res = { status: statusSpy, end: endSpy } as unknown as VercelResponse;
  return { res, statusSpy, jsonSpy, endSpy };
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
