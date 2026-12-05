# PIDG-22: Fix Personal Run Web Push Reliability, APNs Urgency & Delivery Logging — Hotfix Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-22/fix-personal-run-web-push-reliability-apns-urgency-and-delivery
- **Follow-up To:** [PIDG-9](https://linear.app/the-pidgeons/issue/PIDG-9/auto-sync-with-strava) & [PIDG-7](https://linear.app/the-pidgeons/issue/PIDG-7/upgrade-fellowship-run-to-tier-1-standalone-pwa-app-like-experience)
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Branch / Release:** Standalone `hotfix/pidg-22-push-reliability` off `main` (ships solo without waiting for `PIDG-12` in `Next Release`)

---

## 1. Goal & User-Visible Behavior
Make every Strava run sync, teammate stride, milestone, and test push **reliably pop on iPhone/Android lock screens**, and make push delivery **observable and debuggable** in Vercel logs and Settings:

1. **Immediate High-Priority APNs Delivery (with Urgency Split Approved by `@davispidgeon81`):** Send time-sensitive alerts (**run syncs, milestones, and test pushes**) with `Urgency: high` (`apns-priority: 10`), keep **weekly awards** (and opt-in release announcements) at `Urgency: normal`, and pass per-call `vapidDetails` (removing shared mutable `setVapidDetails` state).
2. **Real Error Logging, Transient Retry & Better Test Push Feedback:**
   - Log structured APNs delivery results (`sent`, `pruned`, `failed`, redacted endpoint host, HTTP status code, and error message — never logging subscription keys or VAPID secrets) so Vercel runtime logs capture every push outcome.
   - Retry transient `429` / `5xx` / network failures once with a short backoff before giving up.
   - Make **Settings → Send Test Push** report real APNs failure status/message if `sent === 0` despite an active subscription row, rather than misleadingly claiming *"No active push subscription found"*.
3. **Fresh Banner Alerts (`renotify: true` + Unique Run Tags):**
   - Pass `renotify: true` in `public/sw.js` `showNotification(...)` and give each new run sync a distinct `tag` (e.g., incorporating the newest `stravaActivityId` or event suffix) so consecutive runs never get silently coalesced/replaced without alerting.
4. **Automatic Subscription Self-Healing (`pushsubscriptionchange` + Launch Sync):**
   - Handle `pushsubscriptionchange` in `public/sw.js` to re-subscribe and persist the refreshed endpoint to `POST /api/me?kind=push`.
   - On PWA boot (`src/lib/pushClient.ts`), when `me.user.pushEnabled === true` and `Notification.permission === "granted"`, silently verify `registration.pushManager.getSubscription()` (subscribing if missing and syncing to `/api/me?kind=push` once per session if endpoint/keys rotated across iOS updates).

---

## 2. Scope & Non-Goals
- **In Scope:**
  - `api/_lib/push.ts` & `api/_lib/push.test.ts`
  - `api/_lib/syncUser.ts` & `api/_lib/syncUser.test.ts` (passing newest activity ID as `syncEventKey` for unique run push tags + `urgency`)
  - `api/cron/finalize-weeks.ts` (passing `urgency: "normal"` for weekly award pushes)
  - `public/sw.js`
  - `src/lib/pushClient.ts` & `src/lib/pushClient.test.ts`
  - `src/App.tsx` or `src/pages/Dashboard.tsx` (triggering silent subscription self-heal when `me.user.pushEnabled` is true)
- **Out of Scope / Non-Goals:**
  - Zero new top-level files under `api/` (stays at **12 / 12** Vercel Hobby functions).
  - Zero new cron jobs (stays at **2 / 2**).
  - Zero database migrations (reuses `push_subscriptions` and `users.push_enabled` from `0008_push_notifications.sql`).
  - No art/sprite/visual assets touched.

---

## 3. Technical Design

### 3.1 `api/_lib/push.ts`
1. **Per-Call VAPID & Approved Urgency Split:**
   - Replace global `setVapidDetails(...)` in `defaultSender` with:
     `sendNotification(subscription, payload, { vapidDetails: vapid, urgency: options?.urgency ?? "normal" })`
   - Keeps concurrent `Promise.allSettled` sends across multiple fellowships isolated from shared global state.
   - `planSyncPushMessages` (personal run syncs, co-member run syncs, fellowship/user milestones) and **Send Test Push** explicitly pass `urgency: "high"` (`apns-priority: 10`), while `planWeeklyAwardPushes` (and future release alerts) use `urgency: "normal"`.
2. **Transient Retry + Structured Observability:**
   - Add a small helper `sendWithRetry(sender, sub, encoded, vapid)` that retries once (after ~250ms) on transient failures (`statusCode === 429`, `statusCode >= 500`, or network error without `statusCode`), never retrying `400`/`401`/`403`/`404`/`410`.
   - Log concise structured telemetry via `console.info` / `console.error` (e.g., `tag`, `targetCount`, `sent`, `pruned`, `failed`, endpoint origin host only, `statusCode`, and APNs body/code — **zero PII/secrets**).
   - Extend `sendPushToUsers` return value with `{ sent, pruned, failed, lastErrorStatus?, lastErrorMessage? }`.
3. **Accurate `Send Test Push` Errors (`handlePushEndpoint`):**
   - Check subscription count / `result.failed`:
     - If `subscriptionCount === 0` or `result.pruned > 0 && result.sent === 0`: return `400` *"No active push subscription found — toggle Push Notifications off and back on."*
     - If `result.failed > 0 && result.sent === 0`: return `502` with a clear diagnostic message including `lastErrorStatus` (e.g., *"Push service rejected delivery (HTTP 403/429) — toggle Push Notifications off and back on or try again."*).
4. **Unique Per-Run `tag` + `renotify` Flag:**
   - Include optional `renotify?: boolean` on `PushPayload` (`true` for run sync / milestone / test pushes) and pass optional `syncEventKey` (e.g., newest `stravaActivityId`) into `planSyncPushMessages` so `personal-run-sync-<userId>-<key>` and `run-sync-<userId>-<key>` never collide across runs.

### 3.2 `public/sw.js`
1. Pass `renotify: Boolean(data.renotify ?? true)` when `tag` is set in `self.registration.showNotification(title, options)`.
2. Add `self.addEventListener("pushsubscriptionchange", ...)` that re-subscribes using `event.oldSubscription?.options` (or existing registration subscription) and `fetch("/api/me?kind=push", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), enabled: true }) })`.

### 3.3 `src/lib/pushClient.ts` & Client Boot Resync
1. Export `syncExistingPushSubscription(vapidPublicKey?)` (idempotent, guarded to once per page session via module flag) that:
   - Returns early unless `getPushSupportState() === "supported"` and `Notification.permission === "granted"`.
   - Ensures `/sw.js` is ready, calls `registration.pushManager.getSubscription()` (subscribing if missing), and calls `api.savePushSubscription(sub.toJSON(), true)` if the browser subscription isn't synced in this session (swallowing transient network errors silently).
2. Invoke `syncExistingPushSubscription()` from `Dashboard` when `me?.user.pushEnabled === true`.

---

## 4. Atomic Tasks & Checkpointing Plan
1. **`t1` — Backend Push Urgency, Retry, Logging & Unique Run Tags (`api/_lib/push.ts`, `api/_lib/syncUser.ts`):**
   - Implement `urgency: "high"`, per-call `vapidDetails`, 1x transient retry, structured logging, `Send Test Push` error surfacing, and unique per-run tags.
   - Update/add unit tests in `api/_lib/push.test.ts` and `api/_lib/syncUser.test.ts`.
   - Run `npm test` + `npm run build` and commit.
2. **`t2` — Service Worker & Client Subscription Self-Heal (`public/sw.js`, `src/lib/pushClient.ts`, `src/pages/Dashboard.tsx`):**
   - Add `renotify` + `pushsubscriptionchange` in `public/sw.js`.
   - Add `syncExistingPushSubscription` + unit tests in `src/lib/pushClient.test.ts`, wired on `Dashboard` when `me.user.pushEnabled` is true.
   - Run `npm test` + `npm run build` and commit.
3. **`t3` — Stage Preview Verification (`hotfix/pidg-22-push-reliability`):**
   - Push `hotfix/pidg-22-push-reliability`, deploy/verify Vercel Preview (`POST /api/me?kind=preview-login` + `POST /api/me?kind=push { test: true }` / Playwright check of `/sw.js` & client resync, plus `vercel logs` verifying structured push telemetry appears!).
   - Move `PIDG-22` to `pipeline:ready-for-qa` and notify `@davispidgeon81` with a 30-second Stage QA checklist.
4. **`t4` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Merge `hotfix/pidg-22-push-reliability` into `main`, verify Vercel Production (`https://fellowship-run.vercel.app`), verify structured push logs via **Send Test Push** in Prod, and move `PIDG-22` to `pipeline:released`.

---

## 5. Verification Plan
- **Automated:** `npm test` (all Vitest suites including new retry, high-urgency options, test-push error surfacing, unique tag, and client resync tests) + `npm run build` (`tsc -b && vite build`), plus verify `api/` function count stays `12 / 12` and `vercel.json` crons stay `2 / 2`.
- **Stage Preview QA Checklist (for `@davispidgeon81`):**
  1. Open the Stage Preview URL in your Home Screen PWA (or desktop), tap **Preview Demo Sign-In** (note Preview uses Stage DB; or test real iPhone Home Screen banner immediately after Production ship).
  2. Verify `Send Test Push` succeeds cleanly and emits structured delivery telemetry in Vercel logs.
  3. After Production ship, verify both **Send Test Push** and your next Strava run sync deliver the `⚔️ Well run!` banner promptly and record clean `201` telemetry in `vercel logs`.
