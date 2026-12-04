import { timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./supabase.js";
import {
  syncUserByAthleteId,
  markUserDeauthorized,
  type DbClient,
  type SyncUserOptions,
} from "./syncUser.js";

export interface StravaWebhookEvent {
  object_type: string;
  object_id?: number;
  aspect_type: string;
  owner_id: number;
  subscription_id?: number;
  event_time?: number;
  updates?: Record<string, unknown>;
}

export interface StravaWebhookOptions {
  verifyToken?: string;
  syncByAthlete?: typeof syncUserByAthleteId;
  deauthorizeAthlete?: typeof markUserDeauthorized;
  syncOptions?: SyncUserOptions;
}

function readKind(query: VercelRequest["query"] | undefined): string {
  const raw = query?.kind;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return "";
}

/**
 * Matches `/api/sync?kind=webhook` as well as Strava's `?hub.mode=...`
 * query-string concatenation onto a callback URL that already has `?kind=webhook`.
 */
export function isStravaWebhookRequest(query: VercelRequest["query"] | undefined): boolean {
  const kind = readKind(query);
  return kind === "webhook" || kind.startsWith("webhook?");
}

function readQueryParam(
  query: VercelRequest["query"] | undefined,
  key: string
): string | undefined {
  const val = query?.[key];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  const kind = readKind(query);
  const qIdx = kind.indexOf("?");
  if (qIdx >= 0) {
    const extra = new URLSearchParams(kind.slice(qIdx + 1)).get(key);
    if (extra !== null) return extra;
  }
  return undefined;
}

function timingSafeTokenEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function parseWebhookBody(rawBody: unknown): StravaWebhookEvent | null {
  let parsed: unknown = rawBody;
  if (typeof rawBody === "string") {
    try {
      parsed = JSON.parse(rawBody || "{}");
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const objectType = typeof obj.object_type === "string" ? obj.object_type.trim() : "";
  const aspectType = typeof obj.aspect_type === "string" ? obj.aspect_type.trim() : "";
  const ownerId = Number(obj.owner_id);
  if (!objectType || !aspectType || !Number.isFinite(ownerId) || ownerId <= 0) {
    return null;
  }
  const updates =
    obj.updates && typeof obj.updates === "object" && !Array.isArray(obj.updates)
      ? (obj.updates as Record<string, unknown>)
      : undefined;
  return {
    object_type: objectType,
    object_id: typeof obj.object_id === "number" ? obj.object_id : undefined,
    aspect_type: aspectType,
    owner_id: ownerId,
    subscription_id: typeof obj.subscription_id === "number" ? obj.subscription_id : undefined,
    event_time: typeof obj.event_time === "number" ? obj.event_time : undefined,
    updates,
  };
}

/**
 * Handles Strava Push Webhook verification (GET) and event ingestion (POST)
 * mounted at `/api/sync?kind=webhook` to stay within Vercel Hobby's 12-function cap.
 */
export async function handleStravaWebhook(
  req: VercelRequest,
  res: VercelResponse,
  dbOverride?: DbClient,
  options?: StravaWebhookOptions
) {
  if (req.method === "GET") {
    const expectedToken = (options?.verifyToken ?? process.env.STRAVA_WEBHOOK_VERIFY_TOKEN ?? "").trim();
    if (!expectedToken) {
      return res.status(500).json({ error: "webhook_not_configured" });
    }
    const mode = readQueryParam(req.query, "hub.mode");
    const providedToken = readQueryParam(req.query, "hub.verify_token") ?? "";
    const challenge = readQueryParam(req.query, "hub.challenge");
    if (mode !== "subscribe" || !challenge || !timingSafeTokenEqual(providedToken, expectedToken)) {
      return res.status(403).json({ error: "forbidden" });
    }
    return res.status(200).json({ "hub.challenge": challenge });
  }

  if (req.method === "POST") {
    const event = parseWebhookBody(req.body);
    if (!event) {
      return res.status(400).json({ error: "invalid_payload" });
    }

    if (
      event.object_type === "athlete" &&
      event.aspect_type === "update" &&
      String(event.updates?.authorized) === "false"
    ) {
      const db = dbOverride ?? getServiceClient();
      const deauthorize = options?.deauthorizeAthlete ?? markUserDeauthorized;
      await deauthorize(db, event.owner_id);
      return res.status(200).json({ ok: true, action: "deauthorized" });
    }

    if (
      event.object_type !== "activity" ||
      (event.aspect_type !== "create" && event.aspect_type !== "update")
    ) {
      return res.status(200).json({ ok: true, ignored: true, reason: "ignored_event" });
    }

    const db = dbOverride ?? getServiceClient();
    const syncByAthlete = options?.syncByAthlete ?? syncUserByAthleteId;
    const result = await syncByAthlete(db, event.owner_id, options?.syncOptions);

    if (result.ok) {
      return res.status(200).json({
        ok: true,
        synced: true,
        importedCount: result.importedCount,
      });
    }
    if (result.error === "unknown_athlete") {
      return res.status(200).json({ ok: true, ignored: true, reason: "unknown_athlete" });
    }
    console.warn("[strava-webhook] sync skipped", {
      ownerId: event.owner_id,
      error: result.error,
    });
    return res.status(200).json({ ok: true, synced: false, reason: result.error });
  }

  return res.status(405).end();
}
