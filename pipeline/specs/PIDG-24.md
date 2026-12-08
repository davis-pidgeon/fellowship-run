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
   - **Falling Pixel Snow + Faster Accumulating Snow Over Time:**
     - Lightweight viewport Canvas overlay above the map (`pointer-events: none`) rendering crisp `2×2` / `3×3` falling pixel snowflakes with gentle drift.
     - **Map-space Accumulating Snow (`L.svgOverlay` / pixel-locked to `1448×1086`):** Snow dusting and drifts settle and accumulate across Middle-earth roughly 2.5× faster (`~30s` full coverage, stepping every `400ms`), covering mountain peaks, forest canopies, rooftops/battlements, coastlines, and ornate map border corners while avoiding text plaques, compass, lava, and the yellow route corridor.
     - Honors `prefers-reduced-motion: reduce` (shows gentle static winter dusting & unmoving festive lights without continuous motion).
   - **Frosty Ring & Map-Locked Touring Santa Sleigh (Tappable Dialog):**
     - Soft icy-twinkle aura around the Fellowship Ring marker (`.fellowship-ring--christmas`).
     - **Map-space `L.svgOverlay` (`zIndex: 700`, `interactive: true`):** Santa's reindeer sleigh lives directly in `1448×1086` Middle-earth map coordinates (`86×26` map units), so panning/scrolling moves around him and zooming scales him proportionally with castles and runners (never screen-fixed).
     - Flies a continuous smooth closed Catmull-Rom tour visiting **all 9 structures on the map** (`Bag End → Shire Hobbit Hole → Rivendell → Doors of Durin → Lothlórien → Minas Tirith → The Black Gate → Southern Stone Ruin → Western Watchtower → Bag End`), automatically facing the direction of travel without landing yet.
     - **Interactive Tap Dialog (Session-Scoped):** Tapping Santa immediately stops his flight (`paused` while any dialog bubble is visible) and cycles through his 8 escalating lines (`"ho ho ho"`, `"merry Christmas"`, `"have you been a good boy"`, `"okay, calm down guy"`, `"seriously man I have a job to do"`, `"aren't you on a mission"`, `"dude leave me alone"`, then `"….."` on every subsequent tap) until the user next opens the app (in-memory session reset, not persisted in `localStorage`). Once the bubble auto-closes (`~3.4s`) or the user taps away on the map, Santa resumes flying smoothly from his exact stopped coordinates.
4. **Settings → Events Section (`src/components/Settings.tsx`):**
   - When `ACTIVE_EVENT` is non-null, render an **Events** section inside Settings showing the active event badge (`🎄 Christmas Edition`) and an **Event Effects** switch (`.settings-switch`).
   - Toggling **Event Effects** updates `LoadingRing`, map snowfall & accumulation, house/castle lights, frosty Ring, and Santa sleigh immediately without needing a page reload.
5. **What's New Entry (`shared/release-notes.ts`):**
   - Add highlights for Christmas Edition & the Events toggle in the `Next Release` entry with Stage QA screenshots in `public/releases/`.

---

## 2. Scope & Non-Goals

- **In Scope:**
  - `shared/events.ts` + `shared/events.test.ts`
  - `src/lib/eventMode.ts` + `src/lib/eventMode.test.ts`
  - `src/lib/christmasMapData.ts` + `src/lib/christmasMapData.test.ts`
  - `src/components/LoadingRing.tsx` + `src/components/LoadingRing.test.tsx` + `src/styles.css`
  - `src/components/MapChristmasOverlay.tsx` + `src/components/MapView.tsx` + `src/components/MapView.test.tsx`
  - `src/components/Settings.tsx` + `src/components/Settings.test.tsx`
  - `shared/release-notes.ts` + `shared/release-notes.test.ts` + Stage screenshots in `public/releases/`
  - Unit tests (`Vitest`) + `npm run build` + Stage Preview verification (`https://fellowship-run-stage.vercel.app`)
- **Out of Scope / Non-Goals:**
  - Zero AI image generation (no hero portrait edits or wearable Santa hats in `Gear Up` during quota cooldown; strictly respects the no-sticker-stamping rule)
  - Zero new `api/` serverless functions (stays strictly at `12/12` on Vercel Hobby)
  - Zero DB schema migrations required (instant pre-auth `LoadingRing` support via `localStorage`)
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

### 3.3 Building Lights, Snow Accumulation & Santa Tour Data (`src/lib/christmasMapData.ts`)
- Exports `CHRISTMAS_STRUCTURES`: verified map-space (`1448×1086`) bulb strings placed accurately on architectural roofs, spires, eaves, gables, arches, and battlements (never on route milestone circles).
- Exports `SNOW_ACCUMULATION_DRIFTS` (`SNOW_ACCUMULATION_DURATION_MS = 30_000`) sampled across mountain slopes, treetops, rooftops, coasts, and ornate borders (strictly excluding text labels, compass, route path, and Mount Doom lava).
- Exports `SANTA_TOUR_STOPS` (all 9 structures), `computeSantaPose(elapsedMs, reducedMotion)` (arc-length-parameterized closed centripetal Catmull-Rom tour with direction flipping), `SANTA_DIALOG_LINES` (8 escalating quotes), and `getSantaDialogLine(tapCount)`.

### 3.4 Map Effects (`src/components/MapChristmasOverlay.tsx` + `src/components/MapView.tsx`)
- Rendered only when `isEventActive("christmas") && eventEffectsEnabled`:
  - **Map-Space `L.svgOverlay` (`zIndex: 150`, `interactive: false`):** Renders twinkling building lights + progressive accumulating snow `<rect>` clusters gated by `accumulationProgress` (`0.06` -> `1` over `30s`, updating every `400ms`).
  - **Map-Space Santa `L.svgOverlay` (`zIndex: 700`, `interactive: true`):** Renders native-grid pixel Santa sleigh (`86×26` map units) inside Leaflet CRS.Simple coordinates so pan/scroll and zoom keep Santa's position and size strictly locked to the map, visiting all 9 structures continuously. Tapping Santa advances session dialog (`SANTA_DIALOG_LINES`), shows a map-tracked `.speech-bubble`, and freezes flight elapsed time while dialog is open.
  - **Viewport Falling Snow `<canvas>` (`pointer-events: none`):** Renders ~52 pixel-locked falling snowflakes (`2px`/`3px` squares) plus a gentle bottom border frost drift.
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
