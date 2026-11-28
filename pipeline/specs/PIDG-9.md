# PIDG-9: Auto Sync with Strava (Push Webhooks + Daily 9 PM ET Safety-Net Cron) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-9/auto-sync-with-strava
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (branch `running-080826`)

## 1. Goal (Plain English)
Automatically pull completed Strava runs and activities into **Fellowship Run** without requiring every runner to open the app and tap **Sync Strava** — combining **real-time Strava Push Webhooks** (near-instant sync when an activity finishes) with a **nightly 9:00 PM ET catch-up cron** across all connected runners, while sending **Web Push notifications** whenever new activities or milestones land.

## 2. Answering Your Multi-API Question ("Daisy-Chained Strava Apps")
- **Daily 9:00 PM ET Cron — Zero Limitations:** Every runner in `users` already stores their own `strava_client_id` + encrypted `strava_client_secret` (falling back to the default app). The nightly cron refreshes each runner's token against *their* assigned Strava app and syncs them — having multiple Strava apps actually **helps** here because each app has its own independent Strava API rate-limit quota.
- **Strava Push Webhooks — Works Cleanly Across Multiple Apps:** Strava registers webhook subscriptions per Strava app (`client_id` + `client_secret`), and **every Strava app can point to the exact same callback URL** (`https://fellowship-run.vercel.app/api/sync?kind=webhook`). When Strava sends an event with `owner_id` (the athlete's Strava ID), our handler looks up the runner by `strava_athlete_id` and syncs using *their* Strava app credentials. If any custom fellowship Strava app hasn't had its webhook subscription registered yet, the **9:00 PM ET daily cron** automatically catches those runners anyway.

## 3. User Experience / Behavior
1. **Real-Time Webhook Sync:**
   - When a runner finishes or updates an activity on Strava, Strava sends a lightweight webhook `POST` to Fellowship Run.
   - Fellowship Run matches `owner_id` to `users.strava_athlete_id`, syncs their activities, awards any newly crossed milestones or collectables, and sends **Web Push** alerts to opted-in fellowship members.
   - If a runner deletes or trims an activity? *(Non-goal for v1: keeps existing additive sync behavior; `create` and `update` events trigger a sync, and `deauthorized` events can clear/mark stale tokens cleanly if desired.)*
2. **Nightly 9:00 PM ET Catch-Up Sync:**
   - Runs automatically every night at **9:00 PM ET** (`0 2 * * *` UTC during EST; configurable in `vercel.json`).
   - Iterates through all connected Strava users, skips any demo/non-Strava test accounts, syncs new activities using each user's assigned Strava app, and dispatches **Web Push** notifications for any newly imported runs or crossed milestones.
3. **Manual "Sync Strava" Button:**
   - Continues working identically for instant on-demand syncs.

## 4. Scope & Non-Goals
- **In Scope:**
  - Extract shared, idempotent per-user sync engine (`api/_lib/syncUser.ts`) used by manual sync, webhook sync, and daily cron sync.
  - Strava webhook verification (`GET /api/sync?kind=webhook`) + event ingestion (`POST /api/sync?kind=webhook`).
  - Daily 9 PM ET all-runner sync (`GET /api/cron/finalize-weeks?kind=daily-sync`, protected by `Authorization: Bearer <CRON_SECRET>`).
  - Add second cron entry in `vercel.json` (`2 / 2` on Vercel Hobby).
  - Admin/CLI helper script `scripts/register-strava-webhook.ts` to register/list Strava webhook subscriptions for the default app and any custom fellowship Strava apps.
  - Unit tests for webhook challenge validation, event parsing/filtering, per-user sync extraction, and daily cron batch resilience (rate limits / revoked tokens).
- **Out of Scope / Non-Goals:**
  - Adding new top-level files under `api/` (must stay at **12 / 12** Vercel Hobby serverless functions).
  - Adding a 3rd cron job (Vercel Hobby caps at **2** crons).
  - Deleting previously imported activities on Strava `delete` events.
  - Database schema changes (none required — `users.strava_athlete_id`, `users.strava_client_id`, `users.strava_client_secret`, and `push_subscriptions` already exist).

## 5. Technical Plan & Atomic Tasks
> **Critical Platform Constraints (`pipeline/CONTEXT.md`):**
> - **Vercel Hobby 12-Function Cap:** Currently at **12 / 12** under `api/`. Route webhook calls through `api/sync.ts?kind=webhook` and daily sync cron through `api/cron/finalize-weeks.ts?kind=daily-sync` (0 new files in `api/`).
> - **Vercel Hobby 2-Cron Cap:** Currently at **1 / 2** (`finalize-weeks`). Adding `daily-sync` brings `vercel.json` to **2 / 2**.

1. **Task 1 (`t1`) — Extract Shared Per-User Sync Helper (`api/_lib/syncUser.ts`):**
   - Move the core per-user Strava token refresh, activity fetch/insert/backfill, milestone award calculation, collectable unlock evaluation, and Web Push dispatch out of `api/sync.ts` into `api/_lib/syncUser.ts`.
   - Keep `api/sync.ts` manual `POST` behavior 100% identical (including `409` reconnect / `429` rate_limited responses). Add unit tests. Commit.
2. **Task 2 (`t2`) — Strava Push Webhook Endpoint (`api/sync.ts?kind=webhook`):**
   - Handle `GET /api/sync?kind=webhook` (validate `hub.mode === "subscribe"` and `hub.verify_token === STRAVA_WEBHOOK_VERIFY_TOKEN`, return `{ "hub.challenge": ... }`).
   - Handle `POST /api/sync?kind=webhook` (only process `object_type === "activity"` with `aspect_type === "create" | "update"`, look up `users` by `strava_athlete_id = owner_id`, invoke `syncUserById`, and return `200` quickly). Ignore unknown `owner_id`s with `200` so Strava doesn't retry dead events. Add unit tests. Commit.
3. **Task 3 (`t3`) — Daily 9 PM ET Catch-Up Cron (`api/cron/finalize-weeks.ts?kind=daily-sync` + `vercel.json`):**
   - When `req.query.kind === "daily-sync"` (after validating `Authorization: Bearer <CRON_SECRET>`), fetch all connected Strava users, run `syncUserById` with bounded concurrency and per-user error isolation (a single `409`/`429` logs & continues without failing other runners), and return summary counts (`synced`, `newActivities`, `errors`).
   - Add `{ "path": "/api/cron/finalize-weeks?kind=daily-sync", "schedule": "0 2 * * *" }` to `vercel.json`. Add unit tests. Commit.
4. **Task 4 (`t4`) — Strava Webhook Registration Script (`scripts/register-strava-webhook.ts`) & Stage Verification:**
   - Add a small CLI script to view/create/delete Strava webhook subscriptions for the default app (`STRAVA_CLIENT_ID`/`STRAVA_CLIENT_SECRET`) and any custom fellowship apps (`fellowship.strava_client_id`).
   - Generate/set `STRAVA_WEBHOOK_VERIFY_TOKEN` in `.env.local` and Vercel Preview, verify all unit tests + `npm run build`, push to `running-080826`, and test webhook challenge + `POST` simulation + `?kind=daily-sync` on Stage Preview. Move `PIDG-9` to `pipeline:ready-for-qa`. Commit.
5. **Task 5 (`t5`) — Prod Promotion & Webhook Registration (Gated on `pipeline:ship`):**
   - Set `STRAVA_WEBHOOK_VERIFY_TOKEN` and `CRON_SECRET` on Vercel Production, deploy/merge `running-080826` → `main`, and run `scripts/register-strava-webhook.ts` against `https://fellowship-run.vercel.app/api/sync?kind=webhook` for all active Strava apps.

## 6. Verification & QA Checklist
- **Automated Tests & Build:** `npm test` + `npm run build`, plus `api/` function count stays at **12 / 12** and `vercel.json` crons stay at **2 / 2**.
- **Stage QA:**
  1. Trigger `GET /api/sync?kind=webhook&hub.mode=subscribe&hub.challenge=test&hub.verify_token=...` → returns `200 {"hub.challenge":"test"}`.
  2. Trigger `POST /api/cron/finalize-weeks?kind=daily-sync` (with `CRON_SECRET`) → syncs Stage runners cleanly and sends Web Push alerts for new runs.
- **Env Vars Required (Preview & Prod):**
  - `STRAVA_WEBHOOK_VERIFY_TOKEN` (new)
  - `CRON_SECRET` (already required by `finalize-weeks`; ensure present on Prod before shipping!)
