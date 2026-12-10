import { timingSafeEqual } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./supabase.js";
import { getVapidConfig, sendPushToUsers, type PushSenderFn, type VapidConfig } from "./push.js";
import { getLatestRelease, getReleaseById, type ReleaseNoteEntry } from "../../shared/release-notes.js";

type DbClient = ReturnType<typeof getServiceClient>;

export interface ReleasePushOptions {
  releaseId?: string;
  dryRun?: boolean;
  force?: boolean;
  sentByUserId?: string | null;
  vapid?: VapidConfig | null;
  sender?: PushSenderFn;
  entries?: readonly ReleaseNoteEntry[];
}

export interface ReleasePushResult {
  ok: boolean;
  status?: number;
  error?: string;
  releaseId?: string;
  title?: string;
  body?: string;
  dryRun?: boolean;
  alreadySent?: boolean;
  sentAt?: string | null;
  recipientCount?: number;
  eligibleUserCount?: number;
  sent?: number;
  pruned?: number;
}

function readKind(query: VercelRequest["query"] | undefined): string {
  const raw = query?.kind;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return "";
}

export function isReleasePushRequest(query: VercelRequest["query"] | undefined): boolean {
  return readKind(query) === "release-push";
}

function readBearerToken(headers: VercelRequest["headers"] | undefined): string | null {
  const raw = Array.isArray(headers?.authorization)
    ? headers.authorization[0]
    : headers?.authorization;
  if (typeof raw !== "string") return null;
  const match = raw.trim().match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

function timingSafeTokenEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (rawBody == null || rawBody === "") return {};
  let parsed: unknown = rawBody;
  if (typeof rawBody === "string") {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
}

/**
 * Queries opted-in users (`push_enabled && release_push_enabled`) and dispatches
 * an idempotent release push notification (or returns a dry-run preview).
 */
export async function sendReleasePush(
  db: DbClient,
  options: ReleasePushOptions = {}
): Promise<ReleasePushResult> {
  const entries = options.entries;
  const release = options.releaseId
    ? getReleaseById(options.releaseId, entries)
    : getLatestRelease(entries);
  if (!release) {
    return { ok: false, status: 404, error: "unknown_release" };
  }

  const { data: dispatch } = await db
    .from("release_push_dispatches")
    .select("release_id, sent_at, recipient_count")
    .eq("release_id", release.id)
    .maybeSingle();

  const { data: eligibleUsers } = await db
    .from("users")
    .select("id")
    .eq("push_enabled", true)
    .eq("release_push_enabled", true);

  const eligibleUserIds = (eligibleUsers ?? []).map((u: { id: string }) => u.id);
  const alreadySent = Boolean(dispatch);
  const baseInfo = {
    releaseId: release.id,
    title: release.pushTitle,
    body: release.pushBody,
    eligibleUserCount: eligibleUserIds.length,
    alreadySent,
    sentAt: (dispatch as { sent_at?: string } | null)?.sent_at ?? null,
    recipientCount: (dispatch as { recipient_count?: number } | null)?.recipient_count ?? 0,
  };

  if (options.dryRun) {
    return { ok: true, dryRun: true, ...baseInfo };
  }

  if (alreadySent && !options.force) {
    return { ok: true, dryRun: false, ...baseInfo, sent: 0, pruned: 0 };
  }

  const vapid = options.vapid !== undefined ? options.vapid : getVapidConfig();
  if (!vapid) {
    return { ok: false, status: 400, error: "Push VAPID keys are not configured on this environment." };
  }

  const result = await sendPushToUsers(
    db,
    eligibleUserIds,
    {
      title: release.pushTitle,
      body: release.pushBody,
      url: "/?whatsNew=1",
      tag: `release-${release.id}`,
    },
    { vapid, sender: options.sender }
  );

  const sentAt = new Date().toISOString();
  const { error: recordErr } = await db.from("release_push_dispatches").upsert(
    {
      release_id: release.id,
      sent_at: sentAt,
      recipient_count: result.sent,
      sent_by_user_id: options.sentByUserId ?? null,
    },
    { onConflict: "release_id" }
  );
  if (recordErr) {
    return { ok: false, status: 500, error: recordErr.message };
  }

  return {
    ok: true,
    dryRun: false,
    releaseId: release.id,
    title: release.pushTitle,
    body: release.pushBody,
    eligibleUserCount: eligibleUserIds.length,
    alreadySent: false,
    sentAt,
    recipientCount: result.sent,
    sent: result.sent,
    pruned: result.pruned,
  };
}

export async function handleAdminReleasePush(
  req: VercelRequest,
  res: VercelResponse,
  db: DbClient,
  adminUserId: string,
  options?: { vapid?: VapidConfig | null; sender?: PushSenderFn }
) {
  if (req.method === "GET") {
    const releaseId = typeof req.query?.releaseId === "string" ? req.query.releaseId.trim() || undefined : undefined;
    const result = await sendReleasePush(db, { releaseId, dryRun: true });
    return res.status(result.status ?? (result.ok ? 200 : 400)).json(result);
  }

  if (req.method === "POST") {
    const body = parseBody(req.body);
    if (!body) return res.status(400).json({ error: "invalid_payload" });
    const releaseId = typeof body.releaseId === "string" && body.releaseId.trim() ? body.releaseId.trim() : undefined;
    const dryRun = Boolean(body.dryRun);
    const force = Boolean(body.force);
    const result = await sendReleasePush(db, {
      releaseId,
      dryRun,
      force,
      sentByUserId: adminUserId,
      vapid: options?.vapid,
      sender: options?.sender,
    });
    return res.status(result.status ?? (result.ok ? 200 : 400)).json(result);
  }

  return res.status(405).end();
}

export async function handleSyncReleasePush(
  req: VercelRequest,
  res: VercelResponse,
  dbOverride?: DbClient,
  options?: {
    cronSecret?: string;
    verifyToken?: string;
    isProduction?: boolean;
    vapid?: VapidConfig | null;
    sender?: PushSenderFn;
  }
) {
  res.setHeader?.("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();

  const validSecrets = [
    options?.cronSecret ?? process.env.CRON_SECRET,
    options?.verifyToken ?? process.env.STRAVA_WEBHOOK_VERIFY_TOKEN,
  ]
    .map((s) => (s ?? "").trim())
    .filter(Boolean);

  if (validSecrets.length === 0) {
    return res.status(500).json({ error: "release_push_not_configured" });
  }

  const provided = readBearerToken(req.headers);
  if (!provided || !validSecrets.some((expected) => timingSafeTokenEqual(provided, expected))) {
    return res.status(401).json({ error: "unauthorized" });
  }

  const body = parseBody(req.body);
  if (!body) return res.status(400).json({ error: "invalid_payload" });
  const releaseId = typeof body.releaseId === "string" && body.releaseId.trim() ? body.releaseId.trim() : undefined;
  const dryRun = Boolean(body.dryRun);
  const force = Boolean(body.force);

  const isProduction = options?.isProduction ?? process.env.VERCEL_ENV === "production";
  if (!dryRun && !isProduction) {
    return res.status(403).json({
      error: "production_only",
      message: "Live release push dispatch only runs in Production; pass { dryRun: true } on non-production environments.",
    });
  }

  const db = dbOverride ?? getServiceClient();
  const result = await sendReleasePush(db, {
    releaseId,
    dryRun,
    force,
    vapid: options?.vapid,
    sender: options?.sender,
  });
  return res.status(result.status ?? (result.ok ? 200 : 400)).json(result);
}
