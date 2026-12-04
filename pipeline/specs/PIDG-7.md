# PIDG-7: Upgrade Fellowship Run to Tier 1 Standalone PWA — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-7/upgrade-fellowship-run-to-tier-1-standalone-pwa-app-like-experience
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (branch `running-080826`, stacked with `PIDG-5`)

## 1. Goal (Plain English)
Upgrade **Fellowship Run** into a true **Tier 1 Standalone PWA** so adding it to an iPhone or Android Home Screen feels like a dedicated native app — full-screen with proper notch/home-bar safe areas, no accidental pinch-zoom or text highlighting on game UI, a smart **"Install App"** prompt when opened in a regular mobile browser, seamless **Strava OAuth** login handoff from iPhone standalone mode, and **per-user Web Push notifications** with a Settings toggle.

## 2. User Experience / Behavior
1. **Home Screen Install & Icons:**
   - Keeps the existing Home Screen app icon (`public/apple-touch-icon.png` 180×180 and `public/icon-512.png` 512×512) and generates the missing `public/icon-192.png` (192×192) from the existing icon so Android/Chrome installability criteria are 100% satisfied immediately (without waiting on the Dec 2 image-gen quota reset).
   - Updates `public/manifest.webmanifest` with `id: "/"`, `scope: "/"`, `orientation: "portrait"`, and `180x180`, `192x192`, and `512x512` icons (`any` + `maskable`).
   - Updates `index.html` with `viewport-fit=cover` so content flows cleanly into iPhone safe areas.
2. **In-Browser "Install App" Prompt (Nice-to-Have Included!):**
   - When the user visits the web app in a regular browser (`!matchMedia('(display-mode: standalone)').matches` and `!(navigator as any).standalone`):
     - **Android / Chrome / Desktop:** Captures `beforeinstallprompt` and shows a subtle, dismissible **"Install App"** button/pill that triggers the native browser install prompt in one tap.
     - **iPhone / iPad Safari:** Shows the same dismissible **"Install App"** button/pill, which opens a crisp 2-step guide (*Tap the Share icon → "Add to Home Screen"*) so anyone can install it without hunting through Safari menus.
     - Dismissal is remembered in `localStorage` so it stays out of the way once dismissed, and it automatically hides when running inside the installed Home Screen app.
3. **Native Mobile App Feel & Safe Areas:**
   - Adds `viewport-fit=cover` and consistent `env(safe-area-inset-top/bottom/left/right)` padding to map overlays, floating action buttons, bottom sheets, and modals (`src/styles.css`).
   - Prevents accidental text selection (`user-select: none` on buttons/tabs/map chrome while keeping inputs/text selectable), double-tap zoom quirks (`touch-action: manipulation`), and rubber-band overscroll bleed on fixed modals.
4. **iPhone Standalone Strava OAuth Handoff:**
   - On iOS standalone PWAs, tapping **Connect with Strava** / **Join with Strava** can open Safari outside the standalone app shell, leaving the session cookie inside Safari rather than the Home Screen app.
   - We add a clean **standalone OAuth handoff** flow:
     - When `/login` or `/join` launches Strava OAuth from standalone mode (flagged via OAuth `state` or `localStorage`), `/api/auth/strava-callback` completes login and renders a friendly **one-tap "Return to Fellowship Run" / session-transfer** fallback page when opened in Safari after an in-app launch, OR issues a short-lived one-time signed handoff token that the standalone PWA (or user returning to the app icon) can claim seamlessly without getting stuck in a Safari tab!
5. **Per-User Web Push Notifications (with Settings Toggle):**
   - Adds a **Notifications** section inside the **Settings** modal (`src/components/Settings.tsx`) where each user can **enable or disable** push notifications (requesting browser permission on toggle-on, registering the service worker, and saving/removing their subscription per user).
   - **Notification events included (Lord of the Rings style, approved by `@davispidgeon81`):**
     - **Personal Run Synced (`⚔️ Well run! +X.X mi on the road`):** Notifies the runner immediately when their run syncs (Strava webhook, manual sync, or daily catch-up) with their **personal** progress % toward Mount Doom and miles remaining to their next personal landmark (`You are X.X% of the way to Mount Doom — X.X mi left to <Landmark>.`, defaulting to primary/first-joined Fellowship if in multiple).
     - **Teammate Logged a Run (`📯 <Name> marches onward! (+X.X mi)`):** Notifies opted-in Fellowship teammates (`New stride in <Fellowship Name>. The fellowship presses toward Mordor.`).
     - **Fellowship Landmark Milestone (`🏰 <Fellowship Name> reached <Landmark>!`):** Notifies all opted-in members (`Open Fellowship Run to claim your milestone postcard.`).
     - **Personal Journey Milestone (`🗺️ You reached <Landmark>!`):** Notifies the runner (`Your personal road in <Fellowship Name> passes a new waystone.`).
     - **Weekly Awards (`👑 Strider of the Week!` / `🏆 <Fellowship Name> claims Fellowship Gold!`):** Dispatched on Mondays when `/api/cron/finalize-weeks` finalizes the week.
   - On iPhone, if Notifications are opened from Safari instead of the installed Home Screen app, the Settings toggle clearly explains: *"Install Fellowship Run to your Home Screen first to enable iPhone push notifications."*

## 3. Scope & Non-Goals
- **In Scope:** `manifest.webmanifest`, `public/icon-192.png`, `index.html` (`viewport-fit=cover`), mobile safe-area/touch CSS polish, web-only **"Install App"** button/guide, iPhone standalone Strava OAuth handoff, Service Worker (`public/sw.js`) for Web Push + app-shell registration, Supabase `push_subscriptions` + user preference migration (`0008_push_notifications.sql`), push toggle in `Settings.tsx`, and push dispatch in `/api/sync` + `/api/cron/finalize-weeks`.
- **Out of Scope / Non-Goals:** Generating a new Golden-Standard pixel-art app icon (deferred per `@davispidgeon81`), full offline gameplay/map tile caching, or adding new top-level files under `api/` (must stay within Vercel Hobby's **12-function limit**!).

## 4. Technical Plan & Atomic Tasks
> **Critical Platform Constraint (`pipeline/CONTEXT.md`):** Vercel Hobby caps `api/` at **12 serverless functions** (currently at **12/12**). Do **NOT** add new top-level files under `api/` — route push subscription CRUD through `/api/me?kind=push` (with optional `vercel.json` rewrite) and dispatch pushes inside existing `api/sync.ts` and `api/cron/finalize-weeks.ts`.

1. **Task 1 (`t1`) — Manifest, `192×192` Icon, `index.html` & Touch/Safe-Area Polish:**
   - Generate `public/icon-192.png` cleanly from `public/icon-512.png`, update `public/manifest.webmanifest` and `index.html` (`viewport-fit=cover`), and polish `src/styles.css` for safe-area insets + `touch-action: manipulation` + chrome `user-select: none`. Commit.
2. **Task 2 (`t2`) — Web-Only "Install App" Button & iOS Safari Guide (`InstallPrompt.tsx`):**
   - Detect standalone vs. browser mode (`useInstallPrompt` hook + `InstallPrompt` UI), wire `beforeinstallprompt` for Chromium/Android and a 2-step Share → Add to Home Screen modal for iOS Safari, with unit tests. Commit.
3. **Task 3 (`t3`) — iPhone Standalone Strava OAuth Handoff:**
   - Update `src/api-client.ts`, `src/pages/Login.tsx`, `src/pages/Join.tsx`, and `api/auth/strava-callback.ts` (plus `api/me.ts` claim endpoint if needed) so standalone iOS users who authorize Strava in Safari get a clean handoff back into their Home Screen app session. Add unit tests. Commit.
4. **Task 4 (`t4`) — Supabase Migration & Web Push Backend (0 New Serverless Functions):**
   - Add `supabase/migrations/0008_push_notifications.sql` (`push_subscriptions` table + `users.push_enabled` boolean, RLS enabled).
   - Install `web-push` (`@types/web-push`), add `api/_lib/push.ts`, extend `api/me.ts` to handle `GET/POST/DELETE /api/me?kind=push` (save/remove subscription & toggle `push_enabled`), and trigger push sends from `api/sync.ts` (new runs & milestones) and `api/cron/finalize-weeks.ts` (weekly winners). Add unit tests. Commit.
5. **Task 5 (`t5`) — Service Worker (`public/sw.js`) & Settings Notification Toggle:**
   - Add `public/sw.js` (`push` + `notificationclick` handlers opening the app cleanly).
   - Add client Web Push registration + Settings toggle in `src/components/Settings.tsx` (including iOS non-standalone helper text & graceful unsupported-browser state). Add unit tests. Commit.
6. **Task 6 (`t6`) — Full Verification & Stage QA Prep:**
   - Run `npm test` and `npm run build`, apply `0008_push_notifications.sql` to Stage Supabase (`plnfdfszuzomoumowasz`), generate VAPID keys in `.env.local` (and set remote Vercel Preview/Prod VAPID vars if `vercel login` is active, otherwise document the exact var names from `.env.local` for Vercel dashboard entry), verify `vercel dev` / Stage preview, and move `PIDG-7` to `pipeline:ready-for-qa`.
7. **Task 7 (`t7`) — Prod Promotion (Gated on `pipeline:ship`):**
   - Apply `0008_push_notifications.sql` to Prod (`qdwuzvztnzxtouowjmjx`), configure Prod VAPID env vars (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), `vercel --prod`, merge release branch into `main`, move to `pipeline:released`.

## 5. QA & Rollout Plan
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage URL in iPhone Safari (not installed) → confirm the **"Install App"** button appears and explains *Share → Add to Home Screen*.
  2. Add to iPhone Home Screen → confirm existing icon renders crisply with `"Fellowship Run"` label and launches full-screen without Safari address bar.
  3. Test Strava login from the Home Screen app → confirm clean handoff back into the standalone session.
  4. Open **Settings** inside the Home Screen app → toggle **Push Notifications ON** → accept iOS prompt → sync a test run or trigger notification and confirm push arrives & tapping opens the app; toggle **OFF** and confirm notifications stop.
- **Required Env Vars for Push (Stage & Prod):**
  - `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (e.g., `mailto:davispidgeon81@gmail.com`).
  - **Setup note:** The pipeline can generate and write these locally to `.env.local`, and can run `vercel env add` for Preview & Production once `vercel login` has an active CLI session on this machine (otherwise they can be pasted into Vercel Project Settings → Environment Variables from `.env.local`).

---

## Agent Handoff & Context
- **Repo:** `/Users/courtneyeaglepidgeon/Claude Code/Running`
- **Branch & Stacking Decision (Confirmed by `@davispidgeon81`):** Build `PIDG-7` directly on **`running-080826`** alongside `PIDG-5` (and attach to `Next Release`) so both ship together. Even if `PIDG-5` is paused in `pipeline:building` waiting on its Dec 2 image-gen quota reset (`pipeline/active/PIDG-5.json`), **`PIDG-7` may build immediately once approved** — keep `pipeline/active/PIDG-5.json` intact (do not overwrite or clear it) and do not touch `PIDG-5`'s sprite/art assets. Once `PIDG-7` reaches `pipeline:ready-for-qa`, remember the `Next Release` safety check: Prod ship stays gated until both `PIDG-5` and `PIDG-7` are ready and `@davispidgeon81` approves `pipeline:ship`.
- **Vercel 12-Function Cap:** Currently 12 files in `api/` (excluding `_lib` and `*.test.ts`). Do NOT add new `.ts` files in `api/`. Put push helpers in `api/_lib/push.ts` and handle subscription/preference endpoints via `api/me.ts` (`req.query.kind === "push"`).
- **Stage Supabase:** `plnfdfszuzomoumowasz` (`fellowship-run-test`); **Prod Supabase:** `qdwuzvztnzxtouowjmjx` (`fellowship-run`).
