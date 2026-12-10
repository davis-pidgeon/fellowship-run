# PIDG-24: Christmas Edition & Reusable Event Mode — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-24/christmas-edition
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81` (Approved Option A with building lights + accumulating snow revisions)
- **Target Train:** `Fellowship Run → Next Release` (`release/next-release`)

---

## 1. Goal & User-Visible Behavior

Add a lightweight, **$0 / zero image-gen quota** **Christmas Edition** powered by a reusable **Event** system so future seasonal or special events can reuse the exact same architecture and Settings toggle:

1. **Reusable Event Config (`shared/events.ts`):**
   - Defines `ACTIVE_EVENT` (currently `{ id: "christmas", name: "Christmas Edition", badge: "🎄 Christmas Edition", description: "Festive loading lights, falling & accumulating map snow, holiday-lit houses & castles, and flying Santa sleigh." }`, or `null` when no event is active).
   - Driven explicitly by config (not locked to December dates) so future events (e.g., Halloween, Fellowship Anniversary) can be swapped in or retired cleanly.
   - Event preference is stored in `localStorage` (`fellowship_event_effects`, default `"on"` while `ACTIVE_EVENT` is active) and exposed through a shared reactive helper (`src/lib/eventMode.ts`) so **every** screen—including the initial pre-auth loading spinner—respects it immediately with zero API latency.
2. **Christmas Lights Loading Icon (`src/components/LoadingRing.tsx` + `src/styles.css`):**
   - When the Christmas event is enabled, the 12 spinning gold pixel squares in `LoadingRing` become chasing **red, green, gold, and icy-blue pixel Christmas lights** with a gentle glow and compact `"🎄 Christmas Edition"` tag.
   - When Event Effects are toggled off (or no event is active), `LoadingRing` renders the classic gold ring unchanged.
3. **Middle-earth Map Holiday Effects (`src/components/MapView.tsx` + `src/components/MapChristmasOverlay.tsx`):**
   - **Holiday Lights on Houses, Castles & Structures (NO Milestone Circles):**
     - No circular light rings on route milestone waypoints (`shire`, `rivendell`, `lothlorien`, `minas-tirith`).
     - Instead, crisp pixel Christmas bulbs twinkle directly along the roofs, eaves, spires, battlements, and archways of the **map artwork's houses, Hobbit holes, castles, towers, and ruins**:
       - **Bag End** (curved green roof brow, timber door lintel, picket fence) & **Upper Shire Hobbit Hole**
       - **Rivendell Castle** (all four blue-roofed spires/eaves, central gable, wing roof, stone bridge)
       - **Doors of Durin (Moria Arch)** (carved stone arch frame)
       - **Lothlórien Elven Pavilion & Terrace Balustrade**
       - **Southwest Stone Watchtower** (crenellated parapet) & **South-Center Stone Ruin/Cottage** (gable roof & lintel)
       - **Minas Tirith** (white citadel spire & curved castle tiers)
       - **The Black Gate** (twin Mordor towers, gatehouse gable & battlements)
   - **Advent Dec 1 → Dec 25 Checkpointed Snow Progression (`1/25` per day over `30s` catch-up):**
     - **Daily Calendar Target:** From **December 1 through December 25**, target map snow coverage increases by **`1/25` (`4%`) each day** (`Dec 1 = 1/25`, `Dec 8 = 8/25`, ..., `Dec 25+ / Jan = 25/25 = 100%` full coverage until the season ends; `0` prior to Dec 1). Terrain thresholds are quantile-normalized after organic peak-distance sorting so each `1/25` daily step adds an exact, visible `4%` layer radiating from mountain peaks → slopes → forests → valleys/lowlands while keeping water, Mordor/Mount Doom, plaques, and the golden route clear.
     - **Per-User Checkpoint & `30s` Catch-Up:** Each user's last-seen snow coverage fraction (`fellowship_snow_checkpoint_v1:<seasonKey>:<userId>`) is saved locally. Reopening the app on the same day immediately displays the checkpointed coverage. Opening on a later day (e.g., 1 day later for `+1/25`, or 7 days later for `+7/25`, or first open of the season from `0`) starts from the user's previous checkpoint and slowly settles the new snow up to today's target over **`30 seconds`** (`SNOW_ACCUMULATION_DURATION_MS = 30_000`), saving incremental progress along the way and automatically catching up if midnight crosses while open.
     - **Non-Destructive Stage QA Preview Overrides:** Optional URL parameters (`?snowDay=25` or `?snowFromDay=1&snowDay=8`) allow testing multi-day catch-up or Christmas Day full coverage on Stage without altering the user's persisted checkpoint.
   - **Falling Pixel Snow:** Map-locked falling pixel snowflakes drift smoothly across Middle-earth (`overlayPane` `<canvas>`, `zIndex: 660`).
   - Honors `prefers-reduced-motion: reduce` (renders today's seasonal target fraction statically without motion).
   - **Frosty Ring & Map-Locked Touring Santa Sleigh (Tappable Dialog):**
     - Soft icy-twinkle aura around the Fellowship Ring marker (`.fellowship-ring--christmas`).
     - **Map-space `L.svgOverlay` (`zIndex: 700`, `interactive: true`):** Santa's reindeer sleigh lives directly in `1448×1086` Middle-earth map coordinates (`86×26` map units), so panning/scrolling moves around him and zooming scales him proportionally with castles and runners (never screen-fixed).
     - Flies a continuous smooth closed Catmull-Rom tour visiting **all 9 structures on the map** (`Bag End → Shire Hobbit Hole → Rivendell → Doors of Durin → Lothlórien → Minas Tirith → The Black Gate → Southern Stone Ruin → Western Watchtower → Bag End`), automatically facing the direction of travel without landing yet.
     - **Interactive Tap Dialog (Categorized Escalation, Randomness & Cooldown + Admin Editor):**
       - Santa dialog lines live in 4 escalating categories: **Happy / Merry** (`happy`), **Polite** (`polite`), **Annoyed** (`annoyed`), and **Done With You** (`done`), editable per-category from a dedicated **Santa Dialog** tab in `/admin` (persisted in Supabase `santa_dialog_settings`, with built-in funny defaults).
       - Santa starts in **Happy / Merry** for the first `3` taps, then escalates one category every `3` taps (`happy -> polite -> annoyed -> done`). Each tap picks a random line from the active category (avoiding immediate back-to-back repeats when multiple lines exist).
       - Over idle time (`15s` per category step), Santa cools down **one category at a time** back toward **Happy / Merry** (`done -> annoyed -> polite -> happy`). Once the bubble auto-closes (`~3.4s`) or the user taps away on the map, Santa resumes flying smoothly from his exact stopped coordinates.
4. **Settings → Events Section (`src/components/Settings.tsx`):**
   - When `ACTIVE_EVENT` is non-null, render an **Events** section inside Settings showing the active event badge (`🎄 Christmas Edition`) and an **Event Effects** switch (`.settings-switch`).
   - Toggling **Event Effects** updates `LoadingRing`, map snowfall & accumulation, house/castle lights, frosty Ring, and Santa sleigh immediately without needing a page reload.
5. **What's New Entry (`shared/release-notes.ts`):**
   - Add highlights for Christmas Edition & the Events toggle in the `Next Release` entry with Stage QA screenshots in `public/releases/`.

---

## 2. Scope & Non-Goals

- **In Scope:**
  - `shared/events.ts` + `shared/events.test.ts`
  - `shared/santa-dialog.ts` + `shared/santa-dialog.test.ts`
  - `supabase/migrations/0010_santa_dialog.sql`
  - `api/_lib/santaDialog.ts` + `api/_lib/santaDialog.test.ts` + `api/me.ts` + `api/admin/members.ts`
  - `src/lib/eventMode.ts` + `src/lib/eventMode.test.ts`
  - `src/lib/christmasMapData.ts` + `src/lib/christmasMapData.test.ts`
  - `src/components/LoadingRing.tsx` + `src/components/LoadingRing.test.tsx` + `src/styles.css`
  - `src/components/MapChristmasOverlay.tsx` + `src/components/MapView.tsx` + `src/components/MapView.test.tsx`
  - `src/components/Settings.tsx` + `src/components/Settings.test.tsx`
  - `src/pages/Admin.tsx` + `src/pages/Admin.test.tsx` + `src/components/AdminSantaDialogPanel.tsx` + `src/components/AdminSantaDialogPanel.test.tsx`
  - `shared/release-notes.ts` + `shared/release-notes.test.ts` + Stage screenshots in `public/releases/`
  - Unit tests (`Vitest`) + `npm run build` + Stage Preview verification (`https://fellowship-run-stage.vercel.app`)
- **Out of Scope / Non-Goals:**
  - Zero AI image generation (no hero portrait edits or wearable Santa hats in `Gear Up` during quota cooldown; strictly respects the no-sticker-stamping rule)
  - Zero new `api/` serverless functions (stays strictly at `12/12` on Vercel Hobby)
  - No changes to route coordinates, mileage math, or `1/7` character sprites

---

## 3. Technical Design

### 3.1 Event Registry (`shared/events.ts`)
- Export `AppEventId = "christmas"` (extensible union) and `AppEvent` interface (`id`, `name`, `badge`, `description`).
- Export `ACTIVE_EVENT: AppEvent | null` (set to Christmas Edition for this release).
- Export pure `isEventActive(eventId, activeEvent = ACTIVE_EVENT): boolean`.

### 3.2 Client Event Preference (`src/lib/eventMode.ts`)
- Reads/writes `localStorage` key `fellowship_event_effects` (`"1"` / `"0"`, defaulting to `"1"` when unset, safely guarded when `localStorage` is unavailable in Node/SSR).
- Uses `useSyncExternalStore` (with `CustomEvent("fellowship:event-effects-change")` on write + `storage` listener) so `LoadingRing`, `MapView`, and `Settings` update synchronously across the whole app when toggled.
- Exports `useReducedMotion()` helper listening to `window.matchMedia("(prefers-reduced-motion: reduce)")`.

### 3.3 Building Lights, Advent Checkpointed Snow & Santa Tour Data (`src/lib/christmasMapData.ts`)
- Exports `CHRISTMAS_STRUCTURES`: verified map-space (`1448×1086`) bulb strings placed accurately on architectural roofs, spires, eaves, gables, arches, and battlements (never on route milestone circles).
- Exports `getSnowTerrainCells()`, `visibleSnowCells(progress)`, `SNOW_ACCUMULATION_DURATION_MS = 30_000`, `computeAdventSnowTarget(now)`, `getAdventSeasonKey(now)`, and `computeSnowCatchUpProgress(startFraction, targetFraction, elapsedMs, reducedMotion)`. After sorting terrain cells by peak distance & coarse noise, thresholds are quantile-normalized `(i + 1) / cells.length` so each `1/25` Advent day adds a consistent `4%` layer of Middle-earth.
- Exports `SNOW_CHECKPOINT_KEY_PREFIX` / `getSnowCheckpoint(seasonKey, userId)` / `setSnowCheckpoint(seasonKey, fraction, userId)` / `readSnowPreviewOverride(search)` in `src/lib/eventMode.ts` for per-user, per-season local persistence and non-destructive Stage QA previews (`?snowDay=` / `?snowFromDay=`).
- Exports `SANTA_TOUR_STOPS` (all 9 structures), `computeSantaPose(elapsedMs, reducedMotion)` (arc-length-parameterized closed centripetal Catmull-Rom tour with direction flipping), `SANTA_DIALOG_LINES` (8 escalating quotes), and `getSantaDialogLine(tapCount)`.

### 3.4 Map Effects (`src/components/MapChristmasOverlay.tsx` + `src/components/MapView.tsx`)
- Rendered only when `isEventActive("christmas") && eventEffectsEnabled`:
  - **Map-Locked Terrain Snow Accumulation Canvas (`zIndex: 145`):** Renders immediately from the user's checkpointed fraction (`startFraction`, or `0` on first visit of the season) and, when today's Advent target (`targetFraction`) is higher, smoothly fills the delta (`startFraction -> targetFraction`) over `30s` (`SNOW_ACCUMULATION_DURATION_MS`), persisting incremental checkpoints (`localStorage`) and automatically advancing if midnight rolls over while open.
  - **Map-Space `L.svgOverlay` (`zIndex: 150`, `interactive: false`):** Renders twinkling building lights on all 9 structures.
  - **Map-Locked Falling Snow `<canvas>` (`zIndex: 660`, `pointer-events: none`):** Renders `320` map-space falling pixel snowflakes.
  - **Map-Space Santa `L.svgOverlay` (`zIndex: 700`, `interactive: false` stage + interactive group):** Renders native-grid pixel Santa sleigh (`86×26` map units) inside Leaflet CRS.Simple coordinates visiting all 9 structures continuously even during zoom, with tap-to-pause 8-step session dialog.
  - **Frosty Ring Aura:** Applies `.fellowship-ring--christmas` cool icy-blue/gold shimmer when Christmas mode is active.

---

## 4. Verification Plan

1. **Automated Tests (`npm test`):**
   - `shared/events.test.ts`, `src/lib/eventMode.test.ts`, `src/lib/christmasMapData.test.ts`, `src/components/LoadingRing.test.tsx`, `src/components/Settings.test.tsx`, `src/components/MapView.test.tsx`, `shared/release-notes.test.ts`.
2. **Production Build (`npm run build`):** TypeScript + Vite bundle passes cleanly with 0 errors and `12/12` `api/` functions unchanged.
3. **Stage QA (`https://fellowship-run-stage.vercel.app`):**
   - Verify loading ring shows Christmas lights on initial load.
   - Verify houses/castles/towers/ruins have twinkling Christmas lights and NO circular rings appear on milestones.
   - Verify snow falls and slowly accumulates around the map over time.
   - Verify flying Santa sleigh & frosty Ring render smoothly without blocking runner/quest taps.
   - Verify toggling **Event Effects** OFF in Settings immediately disables all festive effects and persists across reload, then toggling ON restores them.
