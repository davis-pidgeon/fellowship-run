# PIDG-21: Add Release Notes ("What's New" Inbox & Opt-In Release Push) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-21/add-release-notes
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (branch `release/next-release`, paired with `PIDG-12`)

---

## 1. Goal & User-Visible Behavior

Give Fellowship Run players a clean, non-intrusive way to discover new features and visual updates without cluttering the map HUD:

1. **Unread Badge on Gear Button (Option A):**
   - When the signed-in user has not yet seen the latest published release in `shared/release-notes.ts`, a small warm-gold glowing dot/badge appears on the existing **Gear** button (`src/components/Settings.tsx`) on the map HUD.
   - No extra floating button is added to the map HUD (keeping mobile screens clean alongside Globe, Gear, and Backpack).
2. **"What's New" Inbox Inside Settings:**
   - Opening **Settings** shows a highlighted **"📜 What's New"** card near the top (with an `"UNSEEN"` pill / count if unread releases exist, or `"All caught up"` when read).
   - Tapping **"What's New"** opens a scrollable Release Notes feed inside Settings (or sub-view) listing releases newest-first:
     - Release title, date/version tag, and plain-English summary
     - Crisp bulleted highlights
     - **Tap-to-enlarge screenshots** (reusing `src/components/Lightbox.tsx` with a dedicated `kind: "screenshot"` presentation so UI captures render sharp and readable on mobile instead of forced `200px` pixelated badge sizing).
   - Opening the **What's New** view marks all currently published release IDs as seen via `POST /api/me?kind=release-seen` (persisted in Supabase `users.seen_release_ids` so seen state syncs across Safari and the installed Home Screen PWA) and clears the Gear badge immediately (optimistic UI + server sync).
3. **Opt-In Release Push Sub-Toggle (Defaulted OFF):**
   - Inside **Settings → Notifications** (visible when browser push is supported and main **Push Notifications** are ON), add a separate sub-toggle:
     - **Title:** `Release notes & new features`
     - **Description:** `Occasional alerts with screenshots when major updates ship.`
     - **Default:** **OFF** (`false`) for all existing and new users — users can opt in whenever they like.
   - Users only receive release push notifications if **both** `push_enabled = true` AND `release_push_enabled = true`.
   - Tapping a Release Push Notification (`url: "/?whatsNew=1"`) launches the app and opens **Settings → What's New** directly (stripping `?whatsNew=1` from the URL cleanly).
4. **Code-Backed Authoring + Retroactive Catch-Up Entries:**
   - Release notes live in `shared/release-notes.ts` with compressed PNG screenshots under `public/releases/`, requiring **0 new serverless functions** (staying strictly at `12/12` on Vercel Hobby).
   - Seed retroactive entries for our recent major ships so friends can catch up immediately, plus the upcoming `Next Release` entry (`PIDG-12` Universal Cloaks & Armor + `PIDG-21` What's New Inbox):
     - `2026-12-03` — **Collectables, Gear Up & Standalone App** (`PIDG-5`, `PIDG-7`, `PIDG-9`: wearable pixel-art gear, Home Screen PWA + push notifications, automatic Strava sync)
     - `2026-12-xx` (`next-release`) — **Universal Cloaks & Armor + What's New** (`PIDG-12`, `PIDG-21`)
5. **Safe Release Push Dispatch (Idempotent):**
   - **Admin UI (`/admin`):** Add an `AdminReleasePushPanel` section showing the latest release title/body, opted-in subscriber count (`dryRun` preview), whether it has already been dispatched, and a **"Send Release Push"** button (`POST /api/admin/members?kind=release-push`).
   - **Automated Post-Ship Dispatch:** Expose the same shared idempotent dispatcher (`api/_lib/releasePush.ts`) on `POST /api/sync?kind=release-push` (Bearer `CRON_SECRET` / `STRAVA_WEBHOOK_VERIFY_TOKEN`, live send restricted to `VERCEL_ENV === "production"`, `{ dryRun: true }` safe on Preview/Stage) so after `pipeline:ship` deploys Production, the pipeline can dispatch once cleanly (recorded in `release_push_dispatches` so a release ID can never be double-sent accidentally).

---

## 2. Scope & Non-Goals

- **In Scope:**
  - `supabase/migrations/0009_release_notes.sql` (`users.seen_release_ids`, `users.release_push_enabled`, `release_push_dispatches` idempotency table)
  - `shared/release-notes.ts` (typed catalog + pure unread/helper functions + unit tests)
  - Compressed PNG screenshots in `public/releases/`
  - `api/_lib/push.ts`, `api/_lib/releasePush.ts`, `api/me.ts`, `api/admin/members.ts`, `api/sync.ts` (0 new `api/` files!)
  - `src/api-client.ts`, `src/pages/Dashboard.tsx` (`/?whatsNew=1` deep-link), `src/components/Settings.tsx` (Gear badge + What's New card/feed + `releasePushEnabled` sub-toggle), `src/components/Lightbox.tsx` (screenshot mode), `src/components/AdminReleasePushPanel.tsx`, `src/pages/Admin.tsx`, `src/styles.css`
  - Unit tests (`Vitest`) + `npm run build` + Stage Preview verification
- **Out of Scope / Non-Goals:**
  - Adding any new top-level file under `api/` (must remain `12/12`)
  - Adding an admin CMS / WYSIWYG editor or Supabase Storage upload UI for release notes
  - Floating HUD pill or 4th HUD button (Option A only, per `@davispidgeon81`)
  - Enabling release pushes by default (strictly defaulted OFF, per `@davispidgeon81`)

---

## 3. Technical Design

### 3.1 Database Migration (`supabase/migrations/0009_release_notes.sql`)
- `users`:
  - `seen_release_ids text[] not null default '{}'`
  - `release_push_enabled boolean not null default false`
- `release_push_dispatches` (service-role only, RLS enabled with no policies, matching house pattern):
  - `release_id text primary key`
  - `sent_at timestamptz not null default now()`
  - `recipient_count integer not null default 0`
  - `sent_by_user_id uuid references users(id) on delete set null`
- Applied autonomously to **Stage** (`plnfdfszuzomoumowasz`) during build/QA, and strictly gated on `pipeline:ship` for **Prod** (`qdwuzvztnzxtouowjmjx`).

### 3.2 Shared Catalog (`shared/release-notes.ts`)
- Defines `ReleaseNoteEntry`:
  - `id: string` (stable slug, e.g. `"2026-12-03-pwa-gear"`, `"2026-12-next-release"`)
  - `date: string` (`YYYY-MM-DD`)
  - `title: string`
  - `summary: string`
  - `highlights: string[]`
  - `screenshots?: { src: string; alt: string; caption?: string }[]`
  - `pushTitle: string`
  - `pushBody: string`
- Exports pure helpers:
  - `getLatestRelease(entries?)`
  - `getUnreadReleaseIds(seenIds, entries?)`
  - `hasUnreadReleases(seenIds, entries?)`

### 3.3 Backend API (0 New Serverless Functions — `12/12` Preserved)
- **`api/me.ts`:**
  - Include `seenReleaseIds: user.seen_release_ids ?? []` and `releasePushEnabled: Boolean(user.release_push_enabled)` on `user` in both default and `?view=global` responses.
  - Add `POST /api/me?kind=release-seen`: validates `{ releaseIds?: string[] }` (or marks all current `RELEASE_NOTES` IDs if omitted), unions with existing `users.seen_release_ids`, updates `users`, returns `{ seenReleaseIds }`.
- **`api/_lib/push.ts`:**
  - Extend `handlePushEndpoint` (`GET/POST/DELETE /api/me?kind=push`):
    - `GET` returns `{ enabled, releasePushEnabled, subscriptionCount }`.
    - `POST` accepts optional `releasePushEnabled?: boolean` (updating `users.release_push_enabled` without requiring a new subscription payload when toggling just the sub-preference) and returns `{ enabled, releasePushEnabled, subscriptionCount }`.
  - Add `sendReleasePush(db, releaseId, options)`:
    - Looks up `releaseId` in `shared/release-notes.ts` (defaults to latest release).
    - Checks `release_push_dispatches` for `release_id` (returns `{ alreadySent: true }` unless `dryRun` or `force`).
    - Queries users where `push_enabled = true` AND `release_push_enabled = true`.
    - When `dryRun: true`, returns `{ dryRun: true, releaseId, eligibleUserCount, alreadySent }`.
    - Otherwise inserts/records into `release_push_dispatches` and calls `sendPushToUsers(db, eligibleUserIds, { title, body, url: "/?whatsNew=1", tag: \`release-\${release.id}\` })`.
- **`api/admin/members.ts` & `api/sync.ts`:**
  - `GET/POST /api/admin/members?kind=release-push`: admin-only (`requireAdminUserId`) status/preview (`GET` or `POST { dryRun: true }`) and live send (`POST { releaseId? }`) for `/admin`.
  - `POST /api/sync?kind=release-push`: Bearer `CRON_SECRET` or `STRAVA_WEBHOOK_VERIFY_TOKEN` automation endpoint; live dispatch restricted to `VERCEL_ENV === "production"` (`{ dryRun: true }` safe on Preview/Stage).

### 3.4 Frontend (`src/`)
- **`src/components/Settings.tsx`:**
  - Accepts optional `initialTab?: "settings" | "whats-new"` or `openWhatsNewSignal` / URL `?whatsNew=1` integration from `Dashboard.tsx`.
  - Renders unread glowing dot on `.gear-btn` when `hasUnreadReleases(me.user.seenReleaseIds)` is `true` (plus accessible `aria-label` indicator).
  - Top of Settings modal: **"📜 What's New"** card with unread pill when unseen; clicking opens the What's New feed view inside the modal (with a `← Back to Settings` button) and calls `api.markReleasesSeen(...)` + optimistic local state + `refresh()`.
  - Each release card shows date badge, title, summary, bulleted highlights, and horizontal/grid thumbnail strip of screenshots (`<img>` with `loading="lazy"`). Clicking any screenshot opens `Lightbox` with `kind: "screenshot"`.
  - Inside **Notifications** section (when `pushSupport === "supported" && pushEnabled`): renders the **"Release notes & new features"** switch (`aria-checked={releasePushEnabled}`), persisted via `POST /api/me?kind=push` with `{ releasePushEnabled: next }`.
- **`src/components/Lightbox.tsx` & `src/styles.css`:**
  - Add optional `kind?: "pixel" | "screenshot"` on `LightboxContent`; when `"screenshot"`, style `.lightbox.lightbox-wide` and `.lightbox-img.screenshot` with natural aspect ratio, smooth scaling, and up to `92vw` / `72vh` viewport fit.
- **`src/pages/Dashboard.tsx`:**
  - Detect `?whatsNew=1` on mount, pass signal to `Settings` to open directly to the What's New view, and clear `whatsNew` from `window.location.search` via `window.history.replaceState`.
- **`src/pages/Admin.tsx` + `src/components/AdminReleasePushPanel.tsx`:**
  - Displays latest release push copy, opted-in recipient count, dispatch status (`Sent` / `Not sent yet`), and **"Send Release Push"** button with confirmation.

---

## 4. Visual Sign-Off Plan

- This feature introduces **no new AI-generated pixel-art sprites or wearable overlays** (reusing existing Gear icon + real UI screenshots).
- During Stage QA, crisp PNG screenshots of the updated **Gear badge**, **What's New feed**, **Lightbox screenshot view**, and **Settings sub-toggle** (plus the `public/releases/*.png` assets used inside the feed) will be captured and uploaded directly to Linear for `@davispidgeon81`'s visual sign-off before Production promotion.

---

## 5. Atomic Build Plan (Mode 3 Checkpoints)

1. **`t1` — Migration & Shared Release Notes Catalog:**
   - Add `supabase/migrations/0009_release_notes.sql` and `shared/release-notes.ts` + `shared/release-notes.test.ts`. Verify `npm test` + `npm run build`. Commit.
2. **`t2` — Backend Endpoints & Push Sub-Toggle (`0` New `api/` Files):**
   - Update `api/_lib/push.ts`, `api/_lib/releasePush.ts`, `api/me.ts`, `api/admin/members.ts`, `api/sync.ts`, and API unit tests (`api/me.test.ts`, `api/push.test.ts`). Verify `npm test` + `npm run build`. Commit.
3. **`t3` — Gear Badge, What's New Feed, Lightbox Screenshot Mode & Settings Sub-Toggle:**
   - Update `src/api-client.ts`, `src/lib/pushClient.ts`, `src/components/Settings.tsx`, `src/components/Lightbox.tsx`, `src/pages/Dashboard.tsx`, `src/styles.css`, and `src/components/Settings.test.tsx`. Verify `npm test` + `npm run build`. Commit.
4. **`t4` — Admin Release Push Panel & Initial Release Screenshots:**
   - Add `src/components/AdminReleasePushPanel.tsx`, wire into `src/pages/Admin.tsx`, capture & compress real app screenshots into `public/releases/`, and populate `shared/release-notes.ts` entries. Verify `npm test` + `npm run build`. Commit.
5. **`t5` — Stage Migration & Stage Preview Verification:**
   - Apply `0009_release_notes.sql` to Stage Supabase (`plnfdfszuzomoumowasz`), push `release/next-release`, verify Stage Preview (Gear badge, What's New feed, Lightbox zoom, `?whatsNew=1` deep-link, release push sub-toggle defaulted OFF, `/admin` dry-run), upload QA PNG screenshots to Linear, and move `PIDG-21` to `pipeline:ready-for-qa` (`@davispidgeon81`).
6. **`t6` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Ships together with `PIDG-12` on `Next Release`: apply `0009_release_notes.sql` to Prod (`qdwuzvztnzxtouowjmjx`), merge `release/next-release` into `main`, verify Production deployment, dispatch release push once (only to users who opted into `release_push_enabled`), rotate `Next Release` milestone, and mark `PIDG-21` `pipeline:released`.

---

## 6. Release Train Coordination

- **Milestone:** `Next Release` (paired with `PIDG-12`).
- **Queueing Note:** Per our strict **1-active-build-per-repo** rule (`pipeline/active/PIDG-12.json` is currently `pipeline:building` on `release/next-release`, paused on image-gen quota until `2026-12-09T23:06:05Z`), once you approve `PIDG-21`, it will sit in `pipeline:approved` and begin building right after `PIDG-12` reaches `pipeline:ready-for-qa` — unless you explicitly ask us to stack `PIDG-21` onto `release/next-release` immediately while `PIDG-12` waits on quota (just like we did with `PIDG-7` + `PIDG-5`).
