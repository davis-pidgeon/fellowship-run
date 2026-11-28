/**
 * CLI helper to list, register, and delete Strava Push Webhook subscriptions
 * across the default Strava app (STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET) and
 * any custom fellowship Strava apps stored in Supabase (`fellowship.strava_client_id`).
 *
 * Usage:
 *   npx tsx scripts/register-strava-webhook.ts --list
 *   npx tsx scripts/register-strava-webhook.ts --register [--callback-url https://fellowship-run.vercel.app/api/sync?kind=webhook] [--replace]
 *   npx tsx scripts/register-strava-webhook.ts --delete <subscriptionId> [--app-id <clientId>]
 *   npx tsx scripts/register-strava-webhook.ts --delete-all [--app-id <clientId>]
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { decrypt } from "../api/_lib/crypto.js";

const STRAVA_PUSH_SUBS_URL = "https://www.strava.com/api/v3/push_subscriptions";
const DEFAULT_CALLBACK_URL = "https://fellowship-run.vercel.app/api/sync?kind=webhook";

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

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function loadLocalEnv() {
  const cwd = process.cwd();
  loadEnvFile(path.join(cwd, ".env.local"));
  loadEnvFile(path.join(cwd, ".env"));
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

async function discoverStravaApps(filterAppId?: string): Promise<StravaAppCredentials[]> {
  const apps = new Map<string, StravaAppCredentials>();

  const defaultId = process.env.STRAVA_CLIENT_ID ?? "";
  const defaultSecret = process.env.STRAVA_CLIENT_SECRET ?? "";
  if (defaultId && defaultSecret) {
    addApp(apps, defaultId, defaultSecret, "default-app");
  }

  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const encKey = process.env.TOKEN_ENCRYPTION_KEY ?? "";

  if (supabaseUrl && serviceKey && encKey) {
    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db
      .from("fellowship")
      .select("id, name, strava_client_id, strava_client_secret");
    if (error) {
      console.warn(`[warn] Could not query fellowship table: ${error.message}`);
    } else {
      for (const row of data ?? []) {
        if (!row.strava_client_id || !row.strava_client_secret) continue;
        try {
          const secret = decrypt(row.strava_client_secret, encKey);
          addApp(apps, row.strava_client_id, secret, `fellowship:${row.name}`);
        } catch (err) {
          console.warn(
            `[warn] Failed to decrypt strava_client_secret for fellowship "${row.name}": ${
              err instanceof Error ? err.message : String(err)
            }`
          );
        }
      }
    }
  } else {
    console.warn("[warn] Skipping fellowship DB lookup (missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or TOKEN_ENCRYPTION_KEY).");
  }

  const list = [...apps.values()];
  if (filterAppId) {
    return list.filter((a) => a.clientId === filterAppId);
  }
  return list;
}

async function listSubscriptions(app: StravaAppCredentials): Promise<StravaSubscription[]> {
  const url = new URL(STRAVA_PUSH_SUBS_URL);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("client_secret", app.clientSecret);
  const res = await fetch(url);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET push_subscriptions failed (${res.status}): ${text}`);
  }
  return JSON.parse(text) as StravaSubscription[];
}

async function createSubscription(
  app: StravaAppCredentials,
  callbackUrl: string,
  verifyToken: string
): Promise<{ id: number }> {
  const body = new URLSearchParams({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    callback_url: callbackUrl,
    verify_token: verifyToken,
  });
  const res = await fetch(STRAVA_PUSH_SUBS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`POST push_subscriptions failed (${res.status}): ${text}`);
  }
  return JSON.parse(text) as { id: number };
}

async function deleteSubscription(app: StravaAppCredentials, subscriptionId: number): Promise<void> {
  const url = new URL(`${STRAVA_PUSH_SUBS_URL}/${subscriptionId}`);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("client_secret", app.clientSecret);
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`DELETE push_subscriptions/${subscriptionId} failed (${res.status}): ${text}`);
  }
}

function printHelp() {
  console.log(`Usage: npx tsx scripts/register-strava-webhook.ts <command> [options]

Commands:
  --list                     List active Strava webhook subscriptions (default)
  --register                 Register Strava webhook subscriptions for discovered apps
  --delete <id>              Delete a specific subscription ID
  --delete-all               Delete all subscriptions for targeted apps
  --help, -h                 Show this help message

Options:
  --callback-url <url>       Webhook callback URL (default: ${DEFAULT_CALLBACK_URL})
  --verify-token <token>     Verify token (default: process.env.STRAVA_WEBHOOK_VERIFY_TOKEN)
  --app-id <clientId>        Target only a single Strava client_id
  --replace                  Delete existing subscription if callback_url differs before registering`);
}

function parseArgs(argv: string[]) {
  let command: "list" | "register" | "delete" | "delete-all" | "help" = "list";
  let deleteId: number | undefined;
  let callbackUrl = DEFAULT_CALLBACK_URL;
  let verifyToken = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN ?? "";
  let appId: string | undefined;
  let replace = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      command = "help";
    } else if (arg === "--list") {
      command = "list";
    } else if (arg === "--register") {
      command = "register";
    } else if (arg === "--delete-all") {
      command = "delete-all";
    } else if (arg === "--delete") {
      command = "delete";
      const next = Number(argv[++i]);
      if (!Number.isFinite(next) || next <= 0) {
        throw new Error("--delete requires a positive numeric subscription ID");
      }
      deleteId = next;
    } else if (arg === "--callback-url") {
      callbackUrl = argv[++i] ?? "";
    } else if (arg === "--verify-token") {
      verifyToken = argv[++i] ?? "";
    } else if (arg === "--app-id") {
      appId = argv[++i] ?? "";
    } else if (arg === "--replace") {
      replace = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { command, deleteId, callbackUrl, verifyToken: verifyToken.trim(), appId, replace };
}

async function main() {
  loadLocalEnv();
  const opts = parseArgs(process.argv.slice(2));
  if (opts.command === "help") {
    printHelp();
    return;
  }

  const apps = await discoverStravaApps(opts.appId);
  if (apps.length === 0) {
    throw new Error("No Strava apps found (check STRAVA_CLIENT_ID/STRAVA_CLIENT_SECRET or --app-id).");
  }

  if (opts.command === "list") {
    for (const app of apps) {
      const subs = await listSubscriptions(app);
      console.log(`App ${app.clientId} [${app.labels.join(", ")}]: ${subs.length} subscription(s)`);
      for (const s of subs) {
        console.log(`  - id=${s.id} callback_url=${s.callback_url} created_at=${s.created_at ?? "unknown"}`);
      }
    }
    return;
  }

  if (opts.command === "register") {
    if (!opts.verifyToken) {
      throw new Error("STRAVA_WEBHOOK_VERIFY_TOKEN is required (env or --verify-token).");
    }
    if (!/^https:\/\//i.test(opts.callbackUrl)) {
      throw new Error(`callback_url must be https:// (got: ${opts.callbackUrl})`);
    }
    for (const app of apps) {
      const label = `App ${app.clientId} [${app.labels.join(", ")}]`;
      const subs = await listSubscriptions(app);
      const exact = subs.find((s) => s.callback_url === opts.callbackUrl);
      if (exact) {
        console.log(`${label}: already registered (id=${exact.id}, url=${exact.callback_url})`);
        continue;
      }
      if (subs.length > 0) {
        if (!opts.replace) {
          console.log(
            `${label}: skipping — already has subscription id=${subs[0].id} (${subs[0].callback_url}); pass --replace to update`
          );
          continue;
        }
        for (const old of subs) {
          await deleteSubscription(app, old.id);
          console.log(`${label}: deleted previous subscription id=${old.id}`);
        }
      }
      const created = await createSubscription(app, opts.callbackUrl, opts.verifyToken);
      console.log(`${label}: registered subscription id=${created.id} -> ${opts.callbackUrl}`);
    }
    return;
  }

  if (opts.command === "delete") {
    let deleted = false;
    for (const app of apps) {
      const subs = await listSubscriptions(app);
      if (subs.some((s) => s.id === opts.deleteId)) {
        await deleteSubscription(app, opts.deleteId!);
        console.log(`App ${app.clientId} [${app.labels.join(", ")}]: deleted subscription id=${opts.deleteId}`);
        deleted = true;
      }
    }
    if (!deleted) {
      throw new Error(`Subscription id=${opts.deleteId} was not found under discovered Strava apps.`);
    }
    return;
  }

  if (opts.command === "delete-all") {
    for (const app of apps) {
      const subs = await listSubscriptions(app);
      for (const s of subs) {
        await deleteSubscription(app, s.id);
        console.log(`App ${app.clientId} [${app.labels.join(", ")}]: deleted subscription id=${s.id}`);
      }
      if (subs.length === 0) {
        console.log(`App ${app.clientId} [${app.labels.join(", ")}]: no subscriptions to delete`);
      }
    }
  }
}

main().catch((err) => {
  console.error(`[error] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
