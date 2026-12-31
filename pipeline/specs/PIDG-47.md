# PIDG-47 — New Year's Edition (Replace Christmas Mode, Keep Snow, Add Fireworks)

## Status
- **Stage:** Spec Review (`pipeline:spec-review`)
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requested by:** `@davispidgeon81`
- **Target DB Migrations:** **None (`0` Stage / `0` Prod)**
- **New Vercel `api/` Functions:** **None (`12/12` Hobby limit preserved)**
- **Estimated Ship Path:** Can either ride `release/next-release` after `PIDG-15` (only 2 overlays left!) OR be fast-tracked onto a dedicated `hotfix/pidg-47-new-years` branch from `main` if desired for New Year's Eve / New Year's Day.

---

## 1. Goal & User-Visible Behavior
Transition Fellowship Run from **Christmas Edition** to **New Year's Edition** for the next couple of weeks while keeping winter snow on Middle-earth:

1. **Remove Santa & Christmas-only decorations:**
   - Remove the flying Santa sleigh + speech bubbles (`MapChristmasSantaLayer`).
   - Remove the red/green/gold/ice string lights along Middle-earth buildings (`CHRISTMAS_LIGHT_STRUCTURES` SVG layer).
   - Hide the **🎅 Santa Dialog** tab in `/admin` while Christmas is inactive (preserve `santa_dialog_settings` in Supabase untouched so next December's custom sayings are never lost).
   - Swap the frosty Christmas Ring marker (`fellowship-ring--christmas`) for a champagne-gold New Year's sparkle aura (`fellowship-ring--new-year`).
2. **Keep Middle-earth winter snow:**
   - Keep the pixel-accurate terrain, roof, and upper-crown tree-canopy snow accumulation layer (`zIndex: 145`) and map-locked falling pixel snowflakes (`zIndex: 660`) completely decoupled from Christmas lights/Santa.
   - `computeAdventSnowTarget(now)` already holds **100% (`25/25`)** coverage through December 31 and all of **January**, then clears cleanly on **February 1** (still toggleable anytime via **Settings → Events**).
3. **New Year's Eve Loading Screen:**
   - Replace the red/green/gold/ice bulb ring in `LoadingRing.tsx` with a **New Year's Eve pixel sparkler ring** (`pixel-ring--new-year`): champagne gold, warm ivory, midnight ice-blue, and silver twinkling pixels with a festive `🎆 New Year's Edition` badge (respects `Settings → Events` and `prefers-reduced-motion`).
4. **Pixel Fireworks Over Every City on the Map:**
   - Render crisp, retro pixel-art fireworks on a map-locked Leaflet `overlayPane` `<canvas>` (`1448×1086`, `zIndex: 675`, `pointer-events: none`) hovering above all **9** Middle-earth settlements/structures (reusing calibrated skyline anchors from `SANTA_TOUR_STOPS` so plaques, runners, and trail orbs stay unobstructed):
     - **Grand bursts:** Minas Tirith, Rivendell, The Black Gate
     - **Standard bursts:** Bag End (The Shire), Doors of Durin (Moria), Lothlórien
     - **Accent bursts:** Shire Hobbit Hole, Western Watchtower, Southern Stone Ruin
   - Staggered launch cadences so 1–3 cities fire gently at a time across the map with rising pixel rocket trails, radial flash peaks, and 3 burst styles (**Peony**, **Willow**, **Double Starburst**) in champagne gold, ivory, ice blue, emerald, and soft rose.
   - Pauses cleanly when `document.hidden`, switches to static sparkling blooms under `prefers-reduced-motion`, and toggles off instantly via **Settings → Events**.
5. **Retire Unowned Christmas Gear (Keep Everything Already Unlocked):**
   - **Earned in December:** Anyone who already unlocked `rudolph-nose`, `santa-hat`, `santa-coat`, or `candy-cane` keeps those rows permanently in `user_unlocks` and `users.equipped_items`, and can still view and wear them on all 11 heroes anytime.
   - **Not earned in December:** All 4 Christmas items become **retired / un-earnable** (`unlockClosed: true`):
     - `evaluateUnlocks` stops granting unowned Christmas items (cannot be unlocked in January or future Decembers unless manually re-opened later).
     - Hidden from **Gear Up** (`Loadout.tsx`, already filtered automatically by `!isEventActive("christmas")`).
     - Hidden from **Armory** (`Collection.tsx`) when unowned (replaces the misleading `"Returns next December"` message), while players who earned them still see them in **All**, **Unlocked**, and **Seasonal** with no lock badge.
6. **Settings → Events & What's New:**
   - `Settings → Events` displays the `🎆 New Year's Edition` badge and updated description (`"New Year's loading sparklers, winter snow across Middle-earth, and pixel fireworks over every city."`), controlling loading sparklers, winter snow, and fireworks together with zero new settings clutter.
   - Prepend a newest-first **What's New** / **Release Push** entry to `shared/release-notes.ts` + compressed mobile Stage screenshots in `public/releases/` before Stage QA.

---

## 2. Scope & Non-Goals
- **In Scope:**
  - Config-driven switch from `"christmas"` to `"new-year"` in `shared/events.ts`.
  - Decoupling snow canvas layers from Santa/building lights and sharing `attachMapCanvasOverlay`.
  - Procedural pixel-art fireworks canvas layer over Middle-earth's 9 cities/structures.
  - NYE pixel sparkler loading ring + gold-sparkle Fellowship Ring icon.
  - Hiding `/admin` Santa Dialog tab while Christmas is inactive (keeping backend/DB untouched).
  - Locking unowned Christmas items (`rudolph-nose`, `santa-hat`, `santa-coat`, `candy-cane`) out of unlock evaluation, Gear Up, and Armory while preserving owned items forever.
  - Unit & component tests across events, unlocks, loading ring, map overlays, Collection, Loadout, and Admin.
  - Stage deployment + `fellowship-run-stage.vercel.app` alias + What's New entry + Stage screenshots.
- **Non-Goals (Out of Scope):**
  - New New Year's wearable gear/sprites (none requested — can be a separate ticket later if desired).
  - Dropping `santa_dialog_settings` or any DB migrations (keep data safe for next holiday season).
  - Changing snow terrain mask artwork (`christmasTerrainMask.ts`).
  - Automatic calendar-based event switching (remains explicit config-driven `ACTIVE_EVENT` so Davis controls start/end dates).

---

## 3. Technical Design

### A. Event Config (`shared/events.ts`)
- Extend `AppEventId = "christmas" | "new-year"`.
- Add `winterSnow?: boolean` on `AppEvent` (true for both `"christmas"` and `"new-year"`), plus `hasWinterSnow(activeEvent = ACTIVE_EVENT): boolean`.
- Switch `ACTIVE_EVENT` to:
  ```ts
  export const ACTIVE_EVENT: AppEvent | null = {
    id: "new-year",
    name: "New Year's Edition",
    badge: "🎆 New Year's Edition",
    description: "Celebration loading sparklers, winter snow across Middle-earth, and pixel fireworks over every city.",
    winterSnow: true,
  };
  ```

### B. Christmas Wearable Retirement (`shared/collectables.ts`, `shared/unlocks.ts`, `src/components/Collection.tsx`)
- Add optional `retired?: boolean` flag to `Collectable` in `shared/collectables.ts` and set `retired: true` on `seasonalItem(...)` calls for `rudolph-nose`, `santa-hat`, `santa-coat`, and `candy-cane` (leave them in `UNIVERSAL_ITEMS` so owners keep full 11-hero wearability!).
- In `shared/unlocks.ts`:
  - `evaluateUnlocks`: skip any item where `c.retired === true` (already-owned rows in `user_unlocks` are untouched in `api/_lib/unlocks.ts` since `unlocks = [...new Set([...ownedKeys, ...newlyUnlocked])]`).
  - `collectUnlockProgress`: skip `c.retired === true` so retired items stop reporting progress bars.
- In `src/components/Collection.tsx`:
  - Filter out items where `!owned && c.retired === true` from `items` across `All`, `Seasonal`, and `Challenges` (owned items remain visible in `All`, `Unlocked`, and `Seasonal`).
  - Keep `Loadout.tsx` unchanged (it already hides unowned items when `!isEventActive(c.eventId, activeEvent)` and always shows owned items).
- In `src/components/UnlockReveal.tsx`:
  - Preserve `"christmas"` styling if an already-unlocked unseen December reveal pops up on first January visit, and keep fallback clean for future events.

### C. Shared Map Canvas Helper & Decoupled Winter Snow
- Extract `attachMapCanvasOverlay` from `src/components/MapChristmasOverlay.tsx` into `src/lib/mapCanvasOverlay.ts`.
- Split `MapChristmasLayer` cleanly into:
  - `MapSnowAccumulationLayer` (in `src/components/MapSnowOverlay.tsx`, `zIndex: 145`) — identical RLE quantile-normalized terrain/roof/tree-crown snow + `localStorage` checkpoints + `?snowFromDay=&snowDay=` QA overrides.
  - `MapSnowfallLayer` (`zIndex: 660`) — identical map-locked falling pixel snowflakes.
  - Keep `MapChristmasLightsLayer` and `MapChristmasSantaLayer` intact inside `MapChristmasOverlay.tsx` (unmounted when `!isEventActive("christmas")`, ready to reactivate cleanly next December).

### D. New Year's Fireworks Canvas (`src/lib/newYearMapData.ts`, `src/components/MapNewYearOverlay.tsx`)
- `NEW_YEAR_FIREWORK_SITES`: 9 sky-anchor entries derived above Middle-earth's 9 structures (`bag-end`, `shire-cottage`, `rivendell`, `moria-arch`, `lothlorien-pavilion`, `sw-tower`, `south-ruin`, `minas-tirith`, `black-gate`), each with `{ id, label, x, y, launchY, scale, periodMs, phaseOffsetMs, palette }`.
- Pure deterministic simulation helpers (`sampleFireworkFrame(sites, elapsedMs, reducedMotion)`) returning integer pixel rocket streaks + sparks so canvas rendering is trivially unit-testable with zero `Math.random()` flakiness inside tests.
- `MapNewYearFireworksLayer`: attaches a `1448×1086` `<canvas>` via `attachMapCanvasOverlay(map, bounds, canvas, 675)` (`data-testid="new-year-fireworks-canvas"`), runs `requestAnimationFrame` skipping hidden tabs, and renders crisp frozen blooms when `reducedMotion === true`.
- `MapView.tsx`:
  - Mount `MapSnowAccumulationLayer` + `MapSnowfallLayer` when `hasWinterSnow() && eventEffectsEnabled`.
  - Mount `MapNewYearFireworksLayer` when `isEventActive("new-year") && eventEffectsEnabled`.
  - Mount `MapChristmasLightsLayer` + `MapChristmasSantaLayer` only when `isEventActive("christmas") && eventEffectsEnabled`.
  - Use `fellowshipNewYearIcon` (`fellowship-ring--new-year`) when `isEventActive("new-year") && eventEffectsEnabled`.

### E. NYE Loading Ring, Admin Tab Gate & Styles
- `src/components/LoadingRing.tsx`:
  - Support `newYear = isEventActive("new-year") && eventEffectsEnabled` rendering `.pixel-ring--new-year` with alternating champagne-gold, ivory, ice-blue, and silver sparkler pixels + `.loading-event-badge` showing `🎆 New Year's Edition`.
  - Keep `.pixel-ring--christmas` branch intact for future December reuse.
- `src/pages/Admin.tsx`:
  - Conditionally include the `{ id: "santa-dialog", label: "🎅 Santa Dialog" }` tab only when `isEventActive("christmas")`. (No backend changes; `santa_dialog_settings` preserved.)
- `src/styles.css`:
  - Add `.pixel-ring--new-year`, `@keyframes pixel-ring-new-year`, `.fellowship-ring--new-year`, `.map-new-year-canvas`, and `prefers-reduced-motion` rules.

### F. Release Notes & Release Push Gate
- Add newest-first entry in `shared/release-notes.ts` (e.g., `2027-01-01-new-years-edition` or actual ship date) with `pushTitle`, `pushBody`, highlights, and 2 compressed Stage PNG screenshots (`public/releases/...-loading.png` and `...-fireworks.png`).

---

## 4. Visual Sign-Off & Default Choices (Confirm or Adjust)
Because fireworks and the loading ring are procedural pixel effects (no AI sprite sheets or batch asset generation), we can implement directly after approval and post crisp Stage PNG screenshots (NYE loading ring + map fireworks over Shire/Rivendell/Minas Tirith with snow) during Stage QA.

Defaults assumed below (let us know on review if you'd prefer a change):
1. **Unowned retired Christmas items:** Hidden from both **Gear Up** and **Armory** (no `"Returns next December"` tease); anyone who unlocked them in December keeps them permanently and can wear them on any hero.
2. **Snow duration:** Uses existing `computeAdventSnowTarget`, keeping **full `25/25` winter snow through January 31** (then clearing Feb 1), toggleable anytime via **Settings → Events**.
3. **December 31 cutoff:** Hard-retire unowned Christmas gear immediately when New Year's Edition deploys (`retired: true`). *(Alternative: keep granting Dec 2026 runs logged before `2026-12-31T23:59:59Z` for late Strava syncs while blocking Jan 2027+ runs.)*
4. **Ship order vs `PIDG-15`:** `PIDG-15` currently has **28/30** overlays done on `release/next-release` (paused on image quota until `14:10Z`, which has now passed). Recommendation: finish `PIDG-15` or let us know if you want `PIDG-47` fast-tracked on a separate `hotfix/pidg-47-new-years` branch straight off `main` for immediate NYE/Jan 1 shipping!

---

## 5. Verification Plan
1. **Unit & component tests (`npm test`):**
   - `shared/events.test.ts`: asserts `"new-year"` active, `"christmas"` inactive, `hasWinterSnow() === true`.
   - `shared/unlocks.test.ts`: asserts `retired: true` Christmas items are never returned by `evaluateUnlocks` or `collectUnlockProgress` even with 50+ December miles, while pre-existing `user_unlocks` rows remain preserved.
   - `src/components/Collection.test.tsx`: asserts unowned retired Christmas items are hidden in `All` & `Seasonal`, while owned Christmas items remain visible in `All`, `Unlocked`, & `Seasonal`.
   - `src/components/Loadout.test.tsx`: asserts owned Christmas items remain equippable across heroes while unowned Christmas items stay hidden.
   - `src/components/LoadingRing.test.tsx`: asserts `.pixel-ring--new-year` + `New Year's Edition` badge ON, classic gold ring OFF.
   - `src/components/MapView.test.tsx`: asserts snow accumulation (`zIndex: 145`), falling snow (`zIndex: 660`), fireworks (`zIndex: 675`), and `fellowship-ring--new-year` mount ON and unmount cleanly OFF; asserts Santa and Christmas building lights are NOT mounted.
   - `src/lib/newYearMapData.test.ts`: asserts all 9 cities have sky-anchored fireworks, deterministic spark sampling, and static blooms for `reducedMotion`.
   - `src/pages/Admin.test.tsx`: asserts `Santa Dialog` tab is hidden when Christmas is inactive.
   - `shared/release-notes.test.ts`: asserts new release note entry + PNG assets exist.
2. **Build check:** `npm run build` succeeds with zero TypeScript/Vite errors.
3. **Stage deploy & QA:**
   - Deploy Preview to Vercel and point `https://fellowship-run-stage.vercel.app` to it.
   - Verify via browser/screenshots:
     - NYE loading ring + badge.
     - Winter snow + falling snowflakes + NO Santa + NO building string lights.
     - Pixel fireworks launching/bursting above Shire, Rivendell, Minas Tirith, and Black Gate (no clipping over plaques).
     - `Settings → Events` toggles fireworks, snow, and loading ring together.
     - Owned December gear still equipped/equippable; unowned December gear absent from Gear Up and Armory.
     - `/admin` shows Fellowships & Release Push (no Santa Dialog tab).
     - **What's New** renders the New Year's Edition entry and screenshots cleanly.
