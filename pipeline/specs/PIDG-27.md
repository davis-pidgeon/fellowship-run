# PIDG-27: Holiday Wearables & Unlockable Infrastructure — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-27/holiday-wearables-santa-hat-santa-coat-rudolph-nose-and-festive-gear
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (new shared release branch off `main` once approved)

---

## 1. Goal & User-Visible Behavior
Introduce Fellowship Run's first **permanent unlockable seasonal wearables** alongside a clean, clutter-free **unlockable progression & reveal system** that scales to future seasonal events and non-event challenges:

### 1A. Christmas Unlockable Ladder (4 Universal Items Across All 11 Heroes)
Earned by logging distance during **December** (retroactively counting all activities logged from **Dec 1 onward** in the active calendar year). Once unlocked, each item is **owned permanently forever** (`user_unlocks`) and can be equipped by **all 11 Fellowship heroes**:
1. **1 mi in December** → **Rudolph's Red Nose** (`rudolph-nose`, `accessory` slot)
2. **12 mi in December** → **Santa's Hat** (`santa-hat`, `head` slot)
3. **25 mi in December** → **Santa's Coat** (`santa-coat`, `body` slot)
4. **50 mi in December** → **Candy Cane** (`candy-cane`, `weapon` slot)

Because `SLOT_Z` renders `mount → base → body → head → weapon → accessory`, **Santa's Coat + Santa's Hat + Candy Cane + Rudolph's Red Nose** layer cleanly together without conflict.

### 1B. Clutter-Free Inventory Split (`Gear Up` vs `Armory`)
- **Player Card → `Gear Up` (`Loadout.tsx`) — Active Wardrobe (Zero Clutter):**
  - Displays **owned gear** (free base items + permanently unlocked items, which stay equippable year-round forever) **plus** locked items belonging to the **currently active seasonal event** (`ACTIVE_EVENT`, i.e., `christmas`).
  - Locked active-event items render greyed out with a `🔒` badge, unlock hint (e.g., `Run 25 mi in December`), and live progress (e.g., `12.4 / 25 mi`), disabled from equipping until earned.
  - When `ACTIVE_EVENT` is retired after the holiday season, **unearned** seasonal items automatically drop out of `Gear Up`, while **already-unlocked** items remain in `Gear Up` permanently.
  - Non-event unlockables added in future releases do **not** appear in `Gear Up` until unlocked.
- **Backpack (`Your Journey`) → `Armory` (`Collection.tsx`) — Full Discovery Catalog / Trophy Case:**
  - Shows the full collectable catalog (owned + locked) so players can discover how to earn future non-event unlockables without cluttering `Gear Up`.
  - Adds compact filter pills (**All / Unlocked / Seasonal / Challenges**) + live progress bars/counters (`12.4 / 25 mi`) on locked progress items.
  - Supports an optional `secret?: boolean` metadata flag on `Collectable` (renders `???` until unlocked) and an off-season state (`Returns next December`) when a seasonal item is unearned and its event is inactive.

### 1C. Unlock Reveal Animation (Manual Sync + Auto-Sync + Retroactive Dec 1+)
- `UnlockReveal.tsx` already plays a full-screen silhouette-hold → golden glow/scale-in reveal modal.
- **Auto-Sync & Retroactive Fix (`seen_at` on `user_unlocks`):** Because Strava webhooks & nightly auto-sync (`PIDG-9`) import runs in the background—and because Dec 1+ miles already in `activities` qualify retroactively—unlocks will be evaluated on **both** `syncUserById()` and `GET /api/me` boot.
- Unseen unlocks (`seen_at IS NULL`) queue `UnlockReveal` automatically on app open (and after manual **Sync**), with a festive holiday glow/snow touch for `eventId === "christmas"` items, and mark `seen_at` via `POST /api/me?kind=unlock-seen` upon dismissal.

---

## 2. Scope & Non-Goals
### In Scope
- **Shared Catalog & Unlock Engine (`shared/collectables.ts`, `shared/unlocks.ts`):**
  - Add `month_distance` `UnlockRule` (`{ type: "month_distance"; month: number; miles: number }`) + optional `eventId?: AppEventId` and `secret?: boolean` on `Collectable`.
  - Evaluate `month_distance` by grouping `activities` by UTC `(year, month)` and taking the best single-year December total (so past Decembers never stack across years, while all runs logged from Dec 1 onward of the current December count retroactively). Also expose current-December progress for live `Gear Up` / `Armory` progress indicators.
  - Register `rudolph-nose`, `santa-hat`, `santa-coat`, and `candy-cane` in `ITEM_COLLECTABLES` (`tier: "unlockable"`, `eventId: "christmas"`) and add all 4 keys to `UNIVERSAL_ITEMS`.
- **1 Tiny Migration (`supabase/migrations/0011_unlock_seen.sql`):**
  - Add `seen_at timestamptz null` to `user_unlocks` and backfill all existing pre-`PIDG-27` rows (`update user_unlocks set seen_at = unlocked_at where seen_at is null`) so historical unlocks do not re-trigger modals.
- **API Endpoints (`api/_lib/syncUser.ts`, `api/me.ts` — 0 new `api/` files; 12/12 Hobby cap preserved):**
  - Extract/reuse an account-wide `evaluateAndPersistUnlocks(db, userId)` helper used by both `api/_lib/syncUser.ts` and `GET /api/me` (fellowship & global responses).
  - Return `unseenUnlocks: string[]` and `unlockProgress: Record<string, { current: number; target: number }>` (or `decemberMiles` / snapshot summary) in `GET /api/me`.
  - Add `POST /api/me?kind=unlock-seen` to stamp `seen_at = now()` for dismissed keys.
- **UI & Art Assets:**
  - `src/components/Loadout.tsx`, `src/components/ProfileDetail.tsx`, `src/components/Collection.tsx`, `src/components/Passport.tsx`, `src/components/UnlockReveal.tsx`, `src/pages/Dashboard.tsx`, `src/api-client.ts`, and `src/` CSS.
  - `48` real AI-generated PNG assets (`4` Armory icons + `44` pixel-locked `512×768` transparent overlays across all 11 heroes) following the strict **Visual Sign-Off Gate**.
  - Update `scripts/make-qa-md.py` to include the 4 universal holiday wearables in `docs/wearables-qa.md` and `docs/qa-previews/`.

### Out of Scope / Non-Goals
- Remaining non-seasonal universal weapon/head/accessory matrices (`PIDG-13`–`PIDG-16`).
- New `api/` serverless functions or Vercel crons (stays at **12/12** functions and **2/2** crons).
- Flat PNG sticker-stamping (`compose-overlays.py` remains banned).

---

## 3. Technical Design

### 3.1 `shared/collectables.ts` & `shared/unlocks.ts`
- Extend `UnlockRule`:
  ```ts
  | { type: "month_distance"; month: number; miles: number } // month: 1–12 (UTC)
  ```
- Extend `Collectable`:
  ```ts
  eventId?: AppEventId; // ties item to a seasonal event (e.g. "christmas")
  secret?: boolean;     // hides name/hint in Armory until unlocked
  ```
- Update `unlockHint(rule)`:
  - `month_distance`: e.g., `month === 12` → `` `Run ${rule.miles} mi in December` `` (or month-name lookup for any month 1–12).
- Update `UnlockSnapshot` & `buildSnapshot`:
  - Accept `runDate?: string` on `SnapshotInput.activities`.
  - Track `bestMilesByMonth: Map<number, number>` (max total miles within any single `YYYY-MM` UTC bucket) and `currentMonthMiles: Map<number, number>` (total miles in the current UTC year's matching month, using an injectable `now?: Date` defaulting to `new Date()` for deterministic unit tests).
  - `ruleSatisfied` for `month_distance`: `(s.bestMilesByMonth.get(rule.month) ?? 0) >= rule.miles`.
  - `unlockProgress` for `month_distance`: `{ current: s.currentMonthMiles.get(rule.month) ?? 0, target: rule.miles }`.
- Register the 4 holiday items in `ITEM_COLLECTABLES` (using a `seasonalItem(...)` helper or `tier: "unlockable"`, `eventId: "christmas"`):
  - `rudolph-nose` (`accessory`, `{ type: "month_distance", month: 12, miles: 1 }`)
  - `santa-hat` (`head`, `{ type: "month_distance", month: 12, miles: 12 }`)
  - `santa-coat` (`body`, `{ type: "month_distance", month: 12, miles: 25 }`)
  - `candy-cane` (`weapon`, `{ type: "month_distance", month: 12, miles: 50 }`)
- Add all 4 keys to `UNIVERSAL_ITEMS` so `isItemWearableBy(characterKey, key)` returns `true` for all 11 heroes (`loadout.ts` server validation continues to enforce `!isFreeCollectable(key) && !owned.has(key)` → rejects equipping locked items).

### 3.2 Database Migration (`supabase/migrations/0011_unlock_seen.sql`)
```sql
begin;

alter table user_unlocks
  add column if not exists seen_at timestamptz null;

-- Backfill historical unlocks so existing users don't get old reveal popups.
update user_unlocks
  set seen_at = unlocked_at
  where seen_at is null;

commit;
```
- **Stage (`plnfdfszuzomoumowasz`):** Apply autonomously during Stage build.
- **Prod (`qdwuzvztnzxtouowjmjx`):** Strictly gated on `@davispidgeon81`'s `pipeline:ship`.

### 3.3 Shared Server Unlock Helper & `/api/me` (`api/_lib/unlocks.ts`, `api/_lib/syncUser.ts`, `api/me.ts`)
- Extract the account-wide unlock evaluation from `api/_lib/syncUser.ts` into `api/_lib/unlocks.ts` (`evaluateUserUnlocks(db, userId, openedQuests)`):
  1. Queries `activities` (`distance_miles, sport_type, run_date, moving_seconds, athlete_count`), `weekly_awards`, and `user_unlocks` (`collectable_key, seen_at`).
  2. Builds `UnlockSnapshot` (passing `runDate`), computes `newlyUnlocked`, and upserts new rows into `user_unlocks` (`seen_at: null`).
  3. Returns `{ unlocks: string[], unseenUnlocks: string[], snapshot: UnlockSnapshot }` (plus precomputed `unlockProgress` map `{ [key]: { current, target } }` for locked progress items).
- **`api/_lib/syncUser.ts`:** Calls `evaluateUserUnlocks(...)` so `newlyUnlocked` is persisted with `seen_at = null`.
- **`api/me.ts`:**
  - `GET /api/me`: Calls `evaluateUserUnlocks(...)` once for the authenticated user (guaranteeing retroactive Dec 1+ runs and webhook-imported runs unlock immediately on next app load) and returns `unlocks`, `unseenUnlocks`, and `unlockProgress` on both fellowship and global responses.
  - `POST /api/me?kind=unlock-seen`: Validates `{ keys: string[] }`, sets `seen_at = new Date().toISOString()` on `user_unlocks` for `user_id = userId` and `collectable_key IN keys` where `seen_at IS NULL`, and returns `{ ok: true }`.

### 3.4 UI (`Loadout.tsx`, `Collection.tsx`, `UnlockReveal.tsx`, `Dashboard.tsx`, `Passport.tsx`, `ProfileDetail.tsx`)
- **`Dashboard.tsx`:**
  - Seed `reveals` from `me.unseenUnlocks` (deduped) so auto-synced or retroactive unlocks pop on app boot without waiting for a manual sync tap.
  - On `UnlockReveal` `onDone(key)`: remove `key` from `reveals` queue and call `api.markUnlocksSeen([key])` (optimistic + `refresh()` when queue empties or immediately).
- **`UnlockReveal.tsx`:**
  - Keep existing silhouette-hold → golden reveal choreography; when `c.eventId === "christmas"`, apply a subtle festive class (`.reveal-christmas`: warm holiday gold/crimson border glow + falling pixel snow accent) and display the unlock hint caption (e.g., `"Run 25 mi in December"`).
- **`Loadout.tsx` (`Gear Up`):**
  - Show `owned` items **plus** locked items where `c.eventId && isEventActive(c.eventId)`.
  - Render locked active-event cards with `.locked` styling, `🔒` badge, unlock hint, and live progress (`e.g. 12.4 / 25 mi`), `disabled`, while keeping owned items interactive.
  - Keep `coming-soon` status solely for owned non-universal signature items not wearable by the active hero.
- **`Collection.tsx` (`Armory` in `Passport.tsx`):**
  - Add filter pills (`All`, `Unlocked`, `Seasonal`, `Challenges`) when `kind === "item"`.
  - Locked items show `🔒`, unlock hint (or `"Returns next December"` when `c.eventId && !isEventActive(c.eventId)`, or `"???"` when `c.secret`), and compact progress text + mini progress bar when `unlockProgress[c.key]` is present.

---

## 4. Visual Sign-Off Plan (STRICT — Prototype Gate Before Batching)
- **Golden Standard & Zero Sticker-Stamping:** Every asset MUST preserve the ~28–34px Octopath/FF6 HD-2D chunky pixel grid, 2px vertical dark slit eyes (no sclera/nose/mouth), unmoved hip-level arms/hands (**strictly 2 hands total**), and real AI image-editing of each hero's `public/sprites/_orig/<hero>.png` extracted via `scripts/cutout-white-bg.py` + `scripts/extract-overlay-diff.py`.
- **Item-Specific Art Discipline:**
  - **`rudolph-nose` (`accessory`):** Small bright glowing crimson pixel nose dot positioned cleanly at the exact center-face nose coordinate without obscuring the 2px dark slit eyes (plus subtle warm red pixel highlight).
  - **`santa-hat` (`head`):** Classic red-and-white fur-trimmed Santa cap fitted snugly to each hero's head angle/hair/ears (replacing or sitting cleanly on the crown like `gandalf-hat`), keeping face/eyes/beards unobstructed.
  - **`santa-coat` (`body`):** Festive crimson fur-trimmed Santa coat with black leather belt + gold buckle tailored to each hero's race proportions (`hobbit` compact, `dwarf` parting cleanly below Gimli's beard, `man`/`elf`/`wizard` full frame), keeping both arms/hands strictly at hip level.
  - **`candy-cane` (`weapon`):** Red-and-white striped pixel candy cane staff/club gripped cleanly at a ~20–30° diagonal tilt through the unmoved viewer's-left low hanging fist (matching `gandalf-staff` / `gimli-axe` hand anchor).
- **Step 1 — Prototype Gate (`waiting_approval` before batching remaining 40 overlays):**
  1. Generate **4 Armory icons** (`rudolph-nose.png`, `santa-hat.png`, `santa-coat.png`, `candy-cane.png` in `public/collectables/icons/`).
  2. Generate **4 cross-race AI-edited overlay prototypes** (1 per item across 4 distinct races):
     - `frodo` + `rudolph-nose` (`hobbit`)
     - `gimli` + `santa-hat` (`dwarf` — verifies beard/brow clearance)
     - `eowyn` + `santa-coat` (`man` shieldmaiden — verifies hair & belt proportions)
     - `aragorn` + `candy-cane` (`man` ranger — verifies ~20–30° diagonal hand-grip anchor)
  3. Render crisp PNG comparison sheets (bare base vs single-item composite vs full 4-item stacked festive Frodo/hero check), upload directly to `PIDG-27` via `prepare_file_upload` + `upload_linear_image.py`, mark the gate `waiting_approval`, and wait for `@davispidgeon81`'s explicit visual sign-off.
- **Step 2 — Quota-Resilient Batching (Remaining 40 Overlays After Sign-Off):**
  - Generate the remaining `40` overlays (`10` heroes × `4` items) in atomic batches of `4–5` overlays per commit (~8–9 gens per 5-hour quota window), visually inspecting every composite before committing. On HTTP 429 (`RESOURCE_EXHAUSTED`), commit completed assets and record UTC `resumeAfter` in `pipeline/active/PIDG-27.json`.

---

## 5. Atomic Checkpointed Tasks (Post-Approval)
1. **`t1` — Shared Catalog, Month-Distance Rules & Migration:** Implement `month_distance`, `eventId`, `secret`, `COLLECTABLES` entries, `UNIVERSAL_ITEMS`, `supabase/migrations/0011_unlock_seen.sql`, and unit tests (`shared/collectables.test.ts`, `shared/unlocks.test.ts`). Verify `npm test` & commit.
2. **`t2` — Server Unlock Evaluation, `/api/me` Progress & `unlock-seen`:** Add `api/_lib/unlocks.ts`, wire `api/_lib/syncUser.ts` and `api/me.ts`, update `api/me.test.ts` & `api/loadout.test.ts`. Verify `npm test` & commit.
3. **`t3` — UI (`Gear Up`, `Armory`, `UnlockReveal`, `Dashboard`):** Update `src/api-client.ts`, `Loadout.tsx`, `Collection.tsx`, `Passport.tsx`, `ProfileDetail.tsx`, `UnlockReveal.tsx`, `Dashboard.tsx`, CSS, and component tests (`Loadout.test.tsx`, `Collection.test.tsx`, `UnlockReveal.test.tsx`). Verify `npm test` + `npm run build` & commit.
4. **`t4` — Visual Prototype Gate (`waiting_approval`):** Generate 4 Armory icons + 4 cross-race overlay prototypes, render comparison PNGs, upload to `PIDG-27`, and request `@davispidgeon81` visual sign-off.
5. **`t5`–`t12` — Remaining 40 Overlays (8 atomic batches of 5 overlays each, quota-resilient):** Generate, extract via `extract-overlay-diff.py`, composite-verify, and commit 5 overlays per batch across all remaining heroes (`frodo`, `sam`, `aragorn`, `legolas`, `gimli`, `gandalf`, `boromir`, `merry`, `pippin`, `arwen`, `eowyn`).
6. **`t13` — QA Matrix, Stage Migration & Preview Verification:** Update `scripts/make-qa-md.py`, apply `0011_unlock_seen.sql` to Stage (`plnfdfszuzomoumowasz`), run `npm test` + `npm run build`, push release branch, deploy & alias `https://fellowship-run-stage.vercel.app`, verify retroactive Dec 1+ unlocks & `UnlockReveal` + `Gear Up` + `Armory` on Stage, upload final QA PNG sheets to Linear, update `pipeline/CONTEXT.md`, and transition `PIDG-27` → `pipeline:ready-for-qa`.
7. **`t14` — Production Ship (`waiting_approval`, gated on `pipeline:ship`):** Run full checks, apply `0011_unlock_seen.sql` to Prod (`qdwuzvztnzxtouowjmjx`), merge release branch → `main`, verify `https://fellowship-run.vercel.app`, rotate `Next Release` milestone, move `PIDG-27` → `pipeline:released`.

---

## 6. Verification Plan & Stage QA Checklist
- **Automated Checks:** `npm test` (Vitest unit + component + API suites), `npm run build` (`tsc -b && vite build`), and `python scripts/make-qa-md.py` (`44/44` holiday overlays + `4/4` icons, `0` missing).
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage (`https://fellowship-run-stage.vercel.app`), sign in via Demo Login, and confirm any retroactive Dec 1+ miles automatically pop the festive **Unlock Reveal** modal on load.
  2. Open Player Card → **Gear Up**: confirm unlocked holiday items are equippable across multiple heroes (and stack **Santa's Hat + Rudolph's Red Nose + Santa's Coat + Candy Cane** cleanly), while any not-yet-earned holiday items appear greyed out with `🔒` and live December progress (`X / Y mi`).
  3. Open Backpack (**Your Journey**) → **Armory**: confirm filter pills (**All / Unlocked / Seasonal / Challenges**) and live progress indicators render cleanly without cluttering `Gear Up`.
  4. Verify dressed heroes render crisply on both the Player Card and the Leaflet Map.
