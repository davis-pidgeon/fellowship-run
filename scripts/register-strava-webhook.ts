/**
 * CLI helper to list, register, and delete Strava Push Webhook subscriptions
 * across the default Strava app (STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET) and
 * any custom fellowship Strava apps stored in Supabase (`fellowship.strava_client_id`).
 *
 * Usage:
 *   npx tsx scripts/register-strava-webhook.ts --list
 *   npx tsx scripts/register-strava-webhook.ts --register [--callback-url https://fellowship-run.vercel.app/api/strava-webhook] [--replace]
 *   npx tsx scripts/register-strava-webhook.ts --delete <subscriptionId> [--app-id <clientId>]
 *   npx tsx scripts/register-strava-webhook.ts --delete-all [--app-id <clientId>]
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_STRAVA_CALLBACK_URL,
  deleteSubscription,
  discoverStravaApps,
  listSubscriptions,
  registerStravaWebhooks,
} from "../api/_lib/stravaSubscriptions.js";
import type { DbClient } from "../api/_lib/syncUser.js";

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

function printHelp() {
  console.log(`Usage: npx tsx scripts/register-strava-webhook.ts <command> [options]

Commands:
  --list                     List active Strava webhook subscriptions (default)
  --register                 Register Strava webhook subscriptions for discovered apps
  --delete <id>              Delete a specific subscription ID
  --delete-all               Delete all subscriptions for targeted apps
  --help, -h                 Show this help message

Options:
  --callback-url <url>       Webhook callback URL (default: ${DEFAULT_STRAVA_CALLBACK_URL})
  --verify-token <token>     Verify token (default: process.env.STRAVA_WEBHOOK_VERIFY_TOKEN)
  --app-id <clientId>        Target only a single Strava client_id
  --replace                  Delete existing subscription if callback_url differs before registering`);
}

function parseArgs(argv: string[]) {
  let command: "list" | "register" | "delete" | "delete-all" | "help" = "list";
  let deleteId: number | undefined;
  let callbackUrl = DEFAULT_STRAVA_CALLBACK_URL;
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

  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const db: DbClient | null =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const discovered = await discoverStravaApps({
    db,
    filterAppId: opts.appId,
    defaultClientId: process.env.STRAVA_CLIENT_ID,
    defaultClientSecret: process.env.STRAVA_CLIENT_SECRET,
    encryptionKey: process.env.TOKEN_ENCRYPTION_KEY,
  });
  for (const w of discovered.warnings) {
    console.warn(`[warn] ${w}`);
  }

  const apps = discovered.apps;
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
    const results = await registerStravaWebhooks({
      apps,
      callbackUrl: opts.callbackUrl,
      verifyToken: opts.verifyToken,
      replace: opts.replace,
    });
    let hadError = false;
    for (const r of results) {
      const label = `App ${r.clientId} [${r.labels.join(", ")}]`;
      if (r.status === "already_registered") {
        console.log(`${label}: already registered (id=${r.subscriptionId}, url=${r.callbackUrl})`);
      } else if (r.status === "skipped_existing") {
        console.log(`${label}: skipping — already has subscription id=${r.subscriptionId} (${r.callbackUrl}); pass --replace to update`);
      } else if (r.status === "registered") {
        console.log(`${label}: registered subscription id=${r.subscriptionId} -> ${r.callbackUrl}`);
      } else if (r.status === "error") {
        hadError = true;
        console.error(`${label}: error — ${r.error}`);
      }
    }
    if (hadError) process.exitCode = 1;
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
