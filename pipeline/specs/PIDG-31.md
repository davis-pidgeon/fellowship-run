# PIDG-31: Add `2026-12-17` What's New Release Notes & Release Push Entry — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-31/add-2026-12-17-whats-new-release-notes-and-release-push-entry
- **Related Issue:** https://linear.app/the-pidgeons/issue/PIDG-27/holiday-wearables-santa-hat-santa-coat-rudolph-nose-and-festive-gear
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (branch `release/next-release`, off `main`)

---

## 1. Goal & User-Visible Behavior

Make the `2026-12-17` release train (`PIDG-27`, `PIDG-28`, `PIDG-29`) visible in **Settings → What's New** and selectable in **`/admin` → Release Push**, and codify the release-notes requirement across Fellowship Run's pipeline documentation so every future release includes it before shipping:

1. **New `2026-12-17` Entry in `shared/release-notes.ts`:**
   - Prepend a newest-first `ReleaseNoteEntry` (`id: "2026-12-17-holiday-wearables-hud"`, `date: "2026-12-17"`):
     - **Title:** `Holiday Wearables & Compact Compass HUD`
     - **Summary:** `Unlock festive holiday gear as you log December miles, enjoy a sleek circular Compass HUD on the map, and sign in seamlessly across custom Fellowships.`
     - **Highlights:**
       - `Holiday Wearables & Unlock Reveals: Earn Rudolph's Red Nose (1 mi), Santa's Hat (12 mi), Santa's Coat (25 mi), and Candy Cane (50 mi) across all 11 heroes with December progress tracking in Gear Up and Armory filters.`
       - `Compact Compass HUD: A 64 × 64 px Gold-Bezel Compass Ring keeps your map uncluttered while cycling between You and Team progress—tap it to expand or tap the map to collapse.`
       - `Fellowship-Aware Strava Login: Pick your Fellowship right on the login screen so custom-app runners connect cleanly without hitting Strava's athlete cap.`
     - **Push Copy (for `/admin` → Release Push):**
       - `pushTitle`: `🎅 Holiday Wearables & Compass HUD!`
       - `pushBody`: `Unlock Rudolph's Nose, Santa's Hat & Coat, and Candy Cane with December miles, plus a new circular map HUD!`
2. **Compressed Screenshots in `public/releases/`:**
   - Capture and compress 2 real Stage UI screenshots (rendered cleanly on mobile viewport, no fake mockups):
     - `/releases/2026-12-17-holiday-wearables.png` — Festive hero wearing Holiday Wearables / Gear Up & Armory holiday progress
     - `/releases/2026-12-17-compass-hud.png` — Map view showing the compact `64 × 64 px` Gold-Bezel Compass HUD on holiday-lit Middle-earth
3. **Unread Badge & `/admin` → Release Push Readiness:**
   - Because `2026-12-17-holiday-wearables-hud` is a new entry in `RELEASE_NOTES[0]`, existing users automatically see the unread gold dot on **Settings** and can open **What's New** to inspect highlights & tap-to-enlarge screenshots.
   - In **`/admin` → Release Push** (`src/components/AdminReleasePushPanel.tsx`), `2026-12-17 — Holiday Wearables & Compact Compass HUD` becomes the default first item in the **Release** dropdown so `@davispidgeon81` can click **Send Release Push** immediately after Production deploy.
4. **Pipeline Checklist Enforcement Going Forward:**
   - `release-pipeline` skill (`SKILL.md`) has already been updated in Mode 3 and Mode 4 so every future `fellowship-run` release train adds its `shared/release-notes.ts` + `public/releases/` entry before `pipeline:ready-for-qa` and verifies **Release Push** readiness on Production ship.
   - This ticket also updates `fellowship-run/docs/dev-workflow.md` and `fellowship-run/pipeline/CONTEXT.md` so the repo-local pipeline docs explicitly record the **Release Notes & Release Push Gate**.

---

## 2. Scope & Non-Goals

- **In Scope:**
  - `shared/release-notes.ts` (prepend `2026-12-17-holiday-wearables-hud` entry)
  - `public/releases/2026-12-17-holiday-wearables.png` and `public/releases/2026-12-17-compass-hud.png`
  - `shared/release-notes.test.ts` (verify `2026-12-17-holiday-wearables-hud` is `getLatestRelease()`, newest-first ordering, and screenshot paths exist)
  - `docs/dev-workflow.md` & `pipeline/CONTEXT.md` (add explicit pre-QA **Release Notes & Release Push** step to the repo workflow)
  - Stage Preview verification + Playwright mobile screenshots uploaded to Linear for visual sign-off
- **Out of Scope / Non-Goals:**
  - **0 DB migrations** (`users.seen_release_ids`, `users.release_push_enabled`, and `release_push_dispatches` from `0009_release_notes.sql` already support arbitrary release IDs)
  - **0 new `api/` functions** (stays strictly at `12/12` Vercel Hobby limit)
  - Automatically blasting the push notification during deploy without `@davispidgeon81` triggering it from `/admin` (or explicitly requesting automated dispatch on ship)
  - Modifying `AdminReleasePushPanel.tsx`, `Settings.tsx`, or push dispatch backend logic (no code changes needed there)

---

## 3. Technical Design

- **`shared/release-notes.ts`:**
  - Prepend `2026-12-17-holiday-wearables-hud` at index `0` of `RELEASE_NOTES`.
  - Existing helpers (`getLatestRelease`, `getUnreadReleaseIds`, `hasUnreadReleases`, `mergeSeenReleaseIds`) and `AdminReleasePushPanel` (`RELEASE_NOTES[0]?.id`) automatically pick it up.
- **`public/releases/`:**
  - Capture real mobile-sized PNG screenshots from Stage (`https://fellowship-run-stage.vercel.app`) via Playwright, optimize/compress them to keep bundle/asset weight small, and reference them in `screenshots`.
- **Pipeline Docs (`docs/dev-workflow.md` & `pipeline/CONTEXT.md`):**
  - Document under the per-change pipeline & deployment constraints that every `fellowship-run` release train must add its `shared/release-notes.ts` entry and `public/releases/*.png` screenshots before Stage QA so `/admin` → **Release Push** works immediately upon Production promotion.

---

## 4. Visual Sign-Off Plan

- **No AI pixel-art sprites or wearable overlays** are created in this ticket (purely UI screenshots of shipped `PIDG-27` and `PIDG-28` features).
- During Stage QA (`t2`), we will capture and upload PNG previews to Linear showing:
  1. Both `public/releases/2026-12-17-*.png` screenshots
  2. **Settings → What's New** displaying the new `2026-12-17` entry on Stage
  3. **`/admin` → Release Push** showing `2026-12-17 — Holiday Wearables & Compact Compass HUD` selected in the **Release** dropdown

---

## 5. Atomic Build Plan (Mode 3 Checkpoints)

1. **`t1` — Add `2026-12-17` Release Entry, Screenshots, Tests & Repo Checklist:**
   - Capture & compress `public/releases/2026-12-17-holiday-wearables.png` and `public/releases/2026-12-17-compass-hud.png` from the live app.
   - Prepend `2026-12-17-holiday-wearables-hud` to `shared/release-notes.ts` and add assertions in `shared/release-notes.test.ts`.
   - Update `docs/dev-workflow.md` and `pipeline/CONTEXT.md` with the mandatory pre-QA `What's New` + `Release Push` gate.
   - Run `npm test` and `npm run build`. Commit atomically on `release/next-release`.
2. **`t2` — Stage Preview Deploy & Visual QA Verification:**
   - Push `release/next-release`, point `fellowship-run-stage.vercel.app` to the Stage Preview deployment.
   - Verify **Settings → What's New** unread dot + feed + Lightbox zoom, and verify **`/admin` → Release Push** lists `2026-12-17 — Holiday Wearables & Compact Compass HUD` with dry-run subscriber count.
   - Upload Stage QA PNG screenshots to `PIDG-31` and transition `pipeline:building` → `pipeline:ready-for-qa` (`@davispidgeon81`).
3. **`t3` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Run `npm test` + `npm run build`, merge `release/next-release` into `main`, push to GitHub, verify Production (`https://fellowship-run.vercel.app`), rotate `Next Release` milestone, and mark `PIDG-31` `pipeline:released`. Once live, `@davispidgeon81` can immediately send the push from `/admin` → **Release Push** (or ask Gemini to trigger it).
