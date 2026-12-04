import { decrypt } from "./crypto.js";
import type { DbClient } from "./syncUser.js";

export const STRAVA_PUSH_SUBS_URL = "https://www.strava.com/api/v3/push_subscriptions";
export const DEFAULT_STRAVA_CALLBACK_URL = "https://fellowship-run.vercel.app/api/strava-webhook";

export interface StravaAppCredentials {
  clientId: string;
  clientSecret: string;
  labels: string[];
}

export interface StravaSubscription {
  id: number;
  resource_state?: number;
  application_id?: number;
  callback_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface DecryptFailure {
  fellowshipId: string;
  fellowshipName: string;
  clientId: string;
  error: string;
}

export interface DiscoverStravaAppsOptions {
  db?: DbClient | null;
  filterAppId?: string;
  defaultClientId?: string;
  defaultClientSecret?: string;
  encryptionKey?: string;
}

export interface DiscoverStravaAppsResult {
  apps: StravaAppCredentials[];
  warnings: string[];
  decryptFailures: DecryptFailure[];
}

export type WebhookRegistrationStatus =
  | "already_registered"
  | "registered"
  | "would_register"
  | "would_replace"
  | "skipped_existing"
  | "error";

export interface WebhookRegistrationResult {
  clientId: string;
  labels: string[];
  status: WebhookRegistrationStatus;
  subscriptionId?: number;
  callbackUrl?: string;
  error?: string;
}

export interface RegisterWebhooksOptions {
  apps: StravaAppCredentials[];
  callbackUrl: string;
  verifyToken: string;
  replace?: boolean;
  dryRun?: boolean;
  fetchImpl?: typeof fetch;
}

export function sanitizeStravaError(err: unknown, secrets: Array<string | undefined> = []): string {
  let msg = err instanceof Error ? err.message : String(err);
  msg = msg.replace(/(client_secret=)[^&\s]+/gi, "$1[REDACTED]");
  msg = msg.replace(/(verify_token=)[^&\s]+/gi, "$1[REDACTED]");
  for (const s of secrets) {
    const trimmed = s?.trim();
    if (trimmed) {
      msg = msg.split(trimmed).join("[REDACTED]");
    }
  }
  return msg.slice(0, 300);
}

function addApp(
  map: Map<string, StravaAppCredentials>,
  clientId: string,
  clientSecret: string,
  label: string
) {
  const id = clientId.trim();
  const secret = clientSecret.trim();
  if (!id || !secret) return;
  const existing = map.get(id);
  if (existing) {
    if (!existing.labels.includes(label)) existing.labels.push(label);
    return;
  }
  map.set(id, { clientId: id, clientSecret: secret, labels: [label] });
}

export async function discoverStravaApps(
  options: DiscoverStravaAppsOptions
): Promise<DiscoverStravaAppsResult> {
  const apps = new Map<string, StravaAppCredentials>();
  const warnings: string[] = [];
  const decryptFailures: DecryptFailure[] = [];

  const defaultId = (options.defaultClientId ?? "").trim();
  const defaultSecret = (options.defaultClientSecret ?? "").trim();
  if (defaultId && defaultSecret) {
    addApp(apps, defaultId, defaultSecret, "default-app");
  }

  const db = options.db;
  const encKey = (options.encryptionKey ?? "").trim();

  if (db && encKey) {
    const { data, error } = await db
      .from("fellowship")
      .select("id, name, strava_client_id, strava_client_secret");
    if (error) {
      warnings.push(`Could not query fellowship table: ${sanitizeStravaError(error.message, [encKey])}`);
    } else {
      const rows = (data ?? []) as Array<{
        id: string;
        name: string;
        strava_client_id: string | null;
        strava_client_secret: string | null;
      }>;
      for (const row of rows) {
        if (!row.strava_client_id || !row.strava_client_secret) continue;
        try {
          const secret = decrypt(row.strava_client_secret, encKey);
          addApp(apps, row.strava_client_id, secret, `fellowship:${row.name}`);
        } catch (err) {
          const msg = sanitizeStravaError(err, [encKey]);
          warnings.push(`Failed to decrypt strava_client_secret for fellowship "${row.name}": ${msg}`);
          decryptFailures.push({
            fellowshipId: row.id,
            fellowshipName: row.name,
            clientId: row.strava_client_id,
            error: msg,
          });
        }
      }
    }
  } else {
    warnings.push("Skipping fellowship DB lookup (missing DB client or TOKEN_ENCRYPTION_KEY).");
  }

  let list = [...apps.values()];
  if (options.filterAppId) {
    list = list.filter((a) => a.clientId === options.filterAppId);
  }
  return { apps: list, warnings, decryptFailures };
}

export async function listSubscriptions(
  app: StravaAppCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<StravaSubscription[]> {
  const url = new URL(STRAVA_PUSH_SUBS_URL);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("client_secret", app.clientSecret);
  const res = await fetchImpl(url);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `GET push_subscriptions failed (${res.status}): ${sanitizeStravaError(text, [app.clientSecret])}`
    );
  }
  return JSON.parse(text) as StravaSubscription[];
}

export async function createSubscription(
  app: StravaAppCredentials,
  callbackUrl: string,
  verifyToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ id: number }> {
  const body = new URLSearchParams({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    callback_url: callbackUrl,
    verify_token: verifyToken,
  });
  const res = await fetchImpl(STRAVA_PUSH_SUBS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `POST push_subscriptions failed (${res.status}): ${sanitizeStravaError(text, [app.clientSecret, verifyToken])}`
    );
  }
  return JSON.parse(text) as { id: number };
}

export async function deleteSubscription(
  app: StravaAppCredentials,
  subscriptionId: number,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const url = new URL(`${STRAVA_PUSH_SUBS_URL}/${subscriptionId}`);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("client_secret", app.clientSecret);
  const res = await fetchImpl(url, { method: "DELETE" });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `DELETE push_subscriptions/${subscriptionId} failed (${res.status}): ${sanitizeStravaError(text, [app.clientSecret])}`
    );
  }
}

/**
 * Ensures Strava push webhook subscriptions exist for each discovered app without
 * mutating existing subscriptions pointing at `callbackUrl`, and supports dry-run mode.
 */
export async function registerStravaWebhooks(
  options: RegisterWebhooksOptions
): Promise<WebhookRegistrationResult[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const results: WebhookRegistrationResult[] = [];

  for (const app of options.apps) {
    try {
      const subs = await listSubscriptions(app, fetchImpl);
      const exact = subs.find((s) => s.callback_url === options.callbackUrl);
      if (exact) {
        results.push({
          clientId: app.clientId,
          labels: app.labels,
          status: "already_registered",
          subscriptionId: exact.id,
          callbackUrl: exact.callback_url,
        });
        continue;
      }

      if (subs.length > 0 && !options.replace) {
        results.push({
          clientId: app.clientId,
          labels: app.labels,
          status: "skipped_existing",
          subscriptionId: subs[0].id,
          callbackUrl: subs[0].callback_url,
        });
        continue;
      }

      if (options.dryRun) {
        results.push({
          clientId: app.clientId,
          labels: app.labels,
          status: subs.length > 0 ? "would_replace" : "would_register",
          subscriptionId: subs[0]?.id,
          callbackUrl: options.callbackUrl,
        });
        continue;
      }

      if (subs.length > 0 && options.replace) {
        for (const old of subs) {
          await deleteSubscription(app, old.id, fetchImpl);
        }
      }

      const created = await createSubscription(
        app,
        options.callbackUrl,
        options.verifyToken,
        fetchImpl
      );
      results.push({
        clientId: app.clientId,
        labels: app.labels,
        status: "registered",
        subscriptionId: created.id,
        callbackUrl: options.callbackUrl,
      });
    } catch (err) {
      results.push({
        clientId: app.clientId,
        labels: app.labels,
        status: "error",
        error: sanitizeStravaError(err, [app.clientSecret, options.verifyToken]),
      });
    }
  }

  return results;
}
