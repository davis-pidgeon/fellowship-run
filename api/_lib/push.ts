import type { VercelRequest, VercelResponse } from "@vercel/node";
import { sendNotification } from "web-push";
import type { getServiceClient } from "./supabase.js";
import { nextLandmark } from "../../shared/milestones.js";
import { percentComplete } from "../../shared/progress.js";
import { ROUTE } from "../../shared/route.js";

type DbClient = ReturnType<typeof getServiceClient>;

export type PushUrgency = "very-low" | "low" | "normal" | "high";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  renotify?: boolean;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface WeeklyAwardPushRow {
  week_start: string;
  scope: "global_pooled" | "global_percapita" | "member";
  fellowship_id: string;
  user_id: string | null;
  metric_value: number;
}

export interface PushMessageTarget {
  userIds: string[];
  payload: PushPayload;
  urgency?: PushUrgency;
}

export interface SendPushResult {
  sent: number;
  pruned: number;
  failed: number;
  lastErrorStatus?: number;
  lastErrorMessage?: string;
}

export function getVapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:davispidgeon81@gmail.com";
  return { publicKey, privateKey, subject };
}

export function validatePushSubscription(raw: unknown): PushSubscriptionInput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === "string" ? obj.endpoint.trim() : "";
  const keys = obj.keys && typeof obj.keys === "object" ? (obj.keys as Record<string, unknown>) : null;
  const p256dh = typeof keys?.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys?.auth === "string" ? keys.auth.trim() : "";
  if (!endpoint || !p256dh || !auth) return null;
  if (!/^https?:\/\//i.test(endpoint)) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/**
 * Handles GET / POST / DELETE /api/me?kind=push for per-user Web Push preferences
 * and browser subscription storage (consolidated into api/me.ts for Vercel's 12-function cap).
 */
export async function handlePushEndpoint(
  req: VercelRequest,
  res: VercelResponse,
  userId: string,
  currentPushEnabled: boolean,
  db: DbClient,
  options?: {
    vapid?: VapidConfig | null;
    sender?: PushSenderFn;
    currentReleasePushEnabled?: boolean;
  }
) {
  const currentReleasePushEnabled = Boolean(options?.currentReleasePushEnabled);

  if (req.method === "GET") {
    const { data: subs } = await db.from("push_subscriptions").select("id").eq("user_id", userId);
    return res.status(200).json({
      enabled: currentPushEnabled,
      releasePushEnabled: currentReleasePushEnabled,
      subscriptionCount: (subs ?? []).length,
    });
  }

  if (req.method === "POST") {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});

    if (body?.test === true) {
      const vapid = options?.vapid !== undefined ? options.vapid : getVapidConfig();
      if (!vapid) {
        return res.status(400).json({ error: "Push VAPID keys are not configured on this environment." });
      }
      const result = await sendPushToUsers(
        db,
        [userId],
        {
          title: "Fellowship Run Test Push",
          body: "Web Push notifications are working on this device!",
          url: "/",
          tag: `test-push-${Date.now()}`,
          renotify: true,
        },
        { vapid, sender: options?.sender, urgency: "high" }
      );
      if (result.sent === 0) {
        if (result.failed > 0) {
          const statusNote = result.lastErrorStatus ? `HTTP ${result.lastErrorStatus}` : "network error";
          return res.status(502).json({
            error: `Push service rejected delivery (${statusNote}) — toggle Push Notifications off and back on or try again.`,
          });
        }
        return res.status(400).json({
          error: "No active push subscription found — toggle Push Notifications off and back on.",
        });
      }
      return res.status(200).json({ ok: true, sent: result.sent, pruned: result.pruned });
    }

    const hasEnabled = typeof body?.enabled === "boolean";
    const hasReleasePref = typeof body?.releasePushEnabled === "boolean";
    const enabled = hasEnabled
      ? body.enabled
      : body?.subscription !== undefined
        ? true
        : currentPushEnabled;
    const releasePushEnabled = hasReleasePref
      ? body.releasePushEnabled
      : currentReleasePushEnabled;

    if (body?.subscription !== undefined) {
      const sub = validatePushSubscription(body.subscription);
      if (!sub) return res.status(400).json({ error: "invalid subscription" });
      const uaHeader = req.headers?.["user-agent"];
      const userAgent = Array.isArray(uaHeader) ? uaHeader[0] : uaHeader ?? null;
      const { error: upsertErr } = await db.from("push_subscriptions").upsert(
        {
          user_id: userId,
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          user_agent: userAgent,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
      );
      if (upsertErr) return res.status(500).json({ error: upsertErr.message });
    }

    const userPatch: { push_enabled?: boolean; release_push_enabled?: boolean } = {};
    if (hasEnabled || body?.subscription !== undefined) {
      userPatch.push_enabled = enabled;
    }
    if (hasReleasePref) {
      userPatch.release_push_enabled = releasePushEnabled;
    }
    if (Object.keys(userPatch).length > 0) {
      const { error: userErr } = await db
        .from("users")
        .update(userPatch)
        .eq("id", userId);
      if (userErr) return res.status(500).json({ error: userErr.message });
    }

    const { data: subs } = await db.from("push_subscriptions").select("id").eq("user_id", userId);
    return res.status(200).json({
      enabled,
      releasePushEnabled,
      subscriptionCount: (subs ?? []).length,
    });
  }

  if (req.method === "DELETE") {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});
    const endpoint =
      typeof body?.endpoint === "string"
        ? body.endpoint.trim()
        : typeof req.query?.endpoint === "string"
          ? req.query.endpoint.trim()
          : "";

    if (endpoint) {
      await db.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
    } else {
      await db.from("push_subscriptions").delete().eq("user_id", userId);
    }
    await db.from("users").update({ push_enabled: false }).eq("id", userId);

    const { data: subs } = await db.from("push_subscriptions").select("id").eq("user_id", userId);
    return res.status(200).json({
      enabled: false,
      releasePushEnabled: currentReleasePushEnabled,
      subscriptionCount: (subs ?? []).length,
    });
  }

  return res.status(405).end();
}

export type PushSenderFn = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
  vapid: VapidConfig,
  options?: { urgency?: PushUrgency }
) => Promise<unknown>;

const DEFAULT_RETRY_DELAY_MS = 250;
const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const defaultSender: PushSenderFn = async (subscription, payload, vapid, options) => {
  return sendNotification(subscription, payload, {
    vapidDetails: {
      subject: vapid.subject,
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
    },
    urgency: options?.urgency ?? "normal",
  });
};

function redactEndpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host || "unknown";
  } catch {
    return "invalid";
  }
}

function extractPushError(err: unknown): { statusCode?: number; message: string } {
  if (err && typeof err === "object") {
    const rec = err as { statusCode?: unknown; body?: unknown; message?: unknown };
    const statusCode = typeof rec.statusCode === "number" ? rec.statusCode : undefined;
    const bodyStr = typeof rec.body === "string" ? rec.body.trim() : "";
    const msgStr = typeof rec.message === "string" ? rec.message.trim() : "";
    const combined =
      bodyStr && msgStr && !msgStr.includes(bodyStr)
        ? `${msgStr} (${bodyStr.slice(0, 120)})`
        : msgStr || bodyStr || "Push delivery failed";
    return { statusCode, message: combined.slice(0, 200) };
  }
  return { message: typeof err === "string" ? err.slice(0, 200) : "Push delivery failed" };
}

function isTransientPushError(statusCode: number | undefined): boolean {
  return statusCode === undefined || statusCode === 429 || statusCode >= 500;
}

async function sendWithRetry(
  sender: PushSenderFn,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  encoded: string,
  vapid: VapidConfig,
  urgency: PushUrgency,
  sleep: (ms: number) => Promise<void>,
  retryDelayMs: number
): Promise<unknown> {
  try {
    return await sender(subscription, encoded, vapid, { urgency });
  } catch (firstErr: unknown) {
    const first = extractPushError(firstErr);
    if (!isTransientPushError(first.statusCode)) {
      throw firstErr;
    }
    if (retryDelayMs > 0) {
      await sleep(retryDelayMs);
    }
    return sender(subscription, encoded, vapid, { urgency });
  }
}

/**
 * Sends a Web Push notification to all active subscriptions of opted-in users in `userIds`.
 * Automatically prunes 404/410 expired subscriptions, retries transient 429/5xx/network errors once,
 * logs redacted APNs telemetry, and never throws on delivery errors.
 */
export async function sendPushToUsers(
  db: DbClient,
  userIds: string[],
  payload: PushPayload,
  options?: {
    vapid?: VapidConfig | null;
    sender?: PushSenderFn;
    urgency?: PushUrgency;
    sleep?: (ms: number) => Promise<void>;
    retryDelayMs?: number;
  }
): Promise<SendPushResult> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return { sent: 0, pruned: 0, failed: 0 };

  const vapid = options?.vapid !== undefined ? options.vapid : getVapidConfig();
  if (!vapid) return { sent: 0, pruned: 0, failed: 0 };
  const sender = options?.sender ?? defaultSender;
  const urgency: PushUrgency = options?.urgency ?? "normal";
  const sleep = options?.sleep ?? defaultSleep;
  const retryDelayMs = options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const { data: enabledUsers } = await db
    .from("users")
    .select("id")
    .in("id", uniqueIds)
    .eq("push_enabled", true);
  const enabledIds = (enabledUsers ?? []).map((u: { id: string }) => u.id);
  if (enabledIds.length === 0) return { sent: 0, pruned: 0, failed: 0 };

  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", enabledIds);
  const rows = (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
  if (rows.length === 0) {
    console.info("[push] skipped: no active subscriptions", {
      tag: payload.tag ?? null,
      urgency,
      enabledUserCount: enabledIds.length,
    });
    return { sent: 0, pruned: 0, failed: 0 };
  }

  const encoded = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  let lastErrorStatus: number | undefined;
  let lastErrorMessage: string | undefined;
  const expiredIds: string[] = [];
  const successStatuses = new Set<number>();

  await Promise.all(
    rows.map(async (sub) => {
      try {
        const res = await sendWithRetry(
          sender,
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          encoded,
          vapid,
          urgency,
          sleep,
          retryDelayMs
        );
        sent++;
        if (res && typeof res === "object" && "statusCode" in res) {
          const code = (res as { statusCode?: unknown }).statusCode;
          if (typeof code === "number") successStatuses.add(code);
        }
      } catch (err: unknown) {
        const { statusCode, message } = extractPushError(err);
        const host = redactEndpointHost(sub.endpoint);
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
          console.info("[push] pruned expired subscription", {
            tag: payload.tag ?? null,
            urgency,
            host,
            statusCode,
          });
        } else {
          failed++;
          lastErrorStatus = statusCode;
          lastErrorMessage = message;
          console.error("[push] delivery failed", {
            tag: payload.tag ?? null,
            urgency,
            host,
            statusCode: statusCode ?? null,
            error: message,
          });
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await db.from("push_subscriptions").delete().in("id", expiredIds);
  }

  console.info("[push] dispatch", {
    tag: payload.tag ?? null,
    urgency,
    targetCount: rows.length,
    sent,
    pruned: expiredIds.length,
    failed,
    hosts: [...new Set(rows.map((r) => redactEndpointHost(r.endpoint)))],
    ...(successStatuses.size > 0 ? { statuses: [...successStatuses] } : {}),
  });

  return {
    sent,
    pruned: expiredIds.length,
    failed,
    ...(lastErrorStatus !== undefined ? { lastErrorStatus } : {}),
    ...(lastErrorMessage !== undefined ? { lastErrorMessage } : {}),
  };
}

/**
 * Pure planner for run-synced and landmark-milestone Web Push notifications.
 */
export function planSyncPushMessages(args: {
  syncerId: string;
  syncerName: string;
  newActivityCount: number;
  syncEventKey?: string | number;
  personalRun?: { addedMiles: number; totalMiles: number } | null;
  fellowshipRuns: { fellowshipId: string; fellowshipName: string; addedMiles: number; memberIds: string[] }[];
  fellowshipMilestones: { fellowshipId: string; fellowshipName: string; landmarkName: string; memberIds: string[] }[];
  userMilestones: { fellowshipId: string; fellowshipName: string; landmarkName: string }[];
}): PushMessageTarget[] {
  const messages: PushMessageTarget[] = [];
  const keySuffix =
    args.syncEventKey != null && String(args.syncEventKey).trim() !== ""
      ? `-${String(args.syncEventKey).trim()}`
      : "";

  if (args.newActivityCount > 0) {
    if (args.personalRun && args.personalRun.addedMiles > 0) {
      const pct = percentComplete(args.personalRun.totalMiles, ROUTE);
      const next = nextLandmark(args.personalRun.totalMiles, ROUTE);
      const body = next
        ? `You are ${pct.toFixed(1)}% of the way to Mount Doom — ${next.milesAway.toFixed(1)} mi left to ${next.name}.`
        : "You have reached Mount Doom — 100.0% of the quest complete!";
      messages.push({
        userIds: [args.syncerId],
        urgency: "high",
        payload: {
          title: `⚔️ Well run! +${args.personalRun.addedMiles.toFixed(1)} mi on the road`,
          body,
          url: "/",
          tag: `personal-run-sync-${args.syncerId}${keySuffix}`,
          renotify: true,
        },
      });
    }

    // Deduplicate co-members across multiple shared fellowships so they get one clean alert per sync.
    const coMemberRun = new Map<string, { fellowshipName: string; addedMiles: number }>();
    for (const f of args.fellowshipRuns) {
      if (f.addedMiles <= 0) continue;
      for (const uid of f.memberIds) {
        if (uid !== args.syncerId && !coMemberRun.has(uid)) {
          coMemberRun.set(uid, { fellowshipName: f.fellowshipName, addedMiles: f.addedMiles });
        }
      }
    }
    // Group recipients who share the same message payload.
    const byKey = new Map<string, { userIds: string[]; fellowshipName: string; addedMiles: number }>();
    for (const [uid, info] of coMemberRun) {
      const k = `${info.fellowshipName}::${info.addedMiles.toFixed(1)}`;
      const entry = byKey.get(k) ?? { userIds: [], ...info };
      entry.userIds.push(uid);
      byKey.set(k, entry);
    }
    for (const group of byKey.values()) {
      messages.push({
        userIds: group.userIds,
        urgency: "high",
        payload: {
          title: `📯 ${args.syncerName} marches onward! (+${group.addedMiles.toFixed(1)} mi)`,
          body: `New stride in ${group.fellowshipName}. The fellowship presses toward Mordor.`,
          url: "/",
          tag: `run-sync-${args.syncerId}${keySuffix}`,
          renotify: true,
        },
      });
    }
  }

  for (const fm of args.fellowshipMilestones) {
    messages.push({
      userIds: fm.memberIds,
      urgency: "high",
      payload: {
        title: `🏰 ${fm.fellowshipName} reached ${fm.landmarkName}!`,
        body: "Open Fellowship Run to claim your milestone postcard.",
        url: "/",
        tag: `milestone-f-${fm.fellowshipId}-${fm.landmarkName}`,
        renotify: true,
      },
    });
  }

  for (const um of args.userMilestones) {
    messages.push({
      userIds: [args.syncerId],
      urgency: "high",
      payload: {
        title: `🗺️ You reached ${um.landmarkName}!`,
        body: `Your personal road in ${um.fellowshipName} passes a new waystone.`,
        url: "/",
        tag: `milestone-u-${um.fellowshipId}-${um.landmarkName}`,
        renotify: true,
      },
    });
  }

  return messages;
}

/**
 * Pure planner for weekly award Web Push notifications emitted by /api/cron/finalize-weeks.
 */
export function planWeeklyAwardPushes(
  rows: WeeklyAwardPushRow[],
  fellowshipNames: Map<string, string>,
  membersByFellowship: Map<string, string[]>
): PushMessageTarget[] {
  const messages: PushMessageTarget[] = [];
  for (const r of rows) {
    const fName = fellowshipNames.get(r.fellowship_id) ?? "Your Fellowship";
    if (r.scope === "member" && r.user_id) {
      messages.push({
        userIds: [r.user_id],
        urgency: "normal",
        payload: {
          title: "👑 Strider of the Week!",
          body: `You led ${fName} with ${r.metric_value.toFixed(1)} mi (week of ${r.week_start}).`,
          url: "/",
          tag: `weekly-member-${r.week_start}-${r.fellowship_id}`,
        },
      });
    } else if (r.scope === "global_pooled" || r.scope === "global_percapita") {
      const members = membersByFellowship.get(r.fellowship_id) ?? [];
      if (members.length === 0) continue;
      const category = r.scope === "global_pooled" ? "Most Pooled Miles" : "Most Miles Per Runner";
      messages.push({
        userIds: members,
        urgency: "normal",
        payload: {
          title: `🏆 ${fName} claims Fellowship Gold!`,
          body: `First in ${category} (${r.metric_value.toFixed(1)} mi, week of ${r.week_start}).`,
          url: "/",
          tag: `weekly-${r.scope}-${r.week_start}-${r.fellowship_id}`,
        },
      });
    }
  }
  return messages;
}
