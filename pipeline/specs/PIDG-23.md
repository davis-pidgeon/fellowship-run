# PIDG-23: Correct Character Paths, Shire Starting Line & Proportional Milestone Pacing — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-23/correct-character-paths
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (branch `release/next-release`)

---

## 1. Root-Cause Diagnosis

Inspecting `shared/route.ts`, `src/components/MapView.tsx`, and `src/assets/map.png` (1448×1086) revealed **three distinct causes** behind the awkward starting path, disproportionate runner spacing, and misaligned map landmarks:

1. **Shire "Up-Then-Out" Roof Detour (`shared/route.ts`):**
   - `ROUTE[0]` (`The Shire`, `0 mi`) sat at Bag End's lower garden `(200, 352)`, while computer-vision tracing accidentally placed `ROUTE[1]` (`43 mi`) at `(213, 290)` and `ROUTE[2]` (`71 mi`) at `(235, 292)` — **62px straight UP onto Bag End's glowing green roof** — before dropping back down to the actual glowing yellow path at `(302, 334)`.
2. **Horizontal X-Stagger Distorting Progress (`src/components/MapView.tsx`):**
   - Every runner and trail was shifted purely along `+X` via `offsetX = (i - (count - 1) / 2) * STAGGER` (`STAGGER = 11`, up to `±22px` / `44px` span for 5 runners).
   - Because the Shire → Rivendell → Moria trail runs **eastward (`+X`)**, a runner in the leftmost lane (`-offsetX`) always appeared tens of miles behind an equal-mileage (or even lower-mileage!) runner in the rightmost lane (`+offsetX`).
3. **Uneven Intermediate Mileages & Off-Target Landmarks (`shared/route.ts`):**
   - Non-landmark waypoints had distorted mileages (`71 → 258 mi` crammed `187 miles` into `79px` right after the Shire, `920 → 1080 mi` crammed `160 miles` into `36px` after Lothlórien), causing runners to crawl in some segments and sprint 4–7× faster in others.
   - Several landmark coordinates sat off the drawn gates/trail:
     - **Rivendell (`458 mi`):** at `(477, 334)` (west approach) instead of the stone bridge & front archway `(528, 348)`.
     - **Mines of Moria (`800 mi`):** at `(693, 344)` (foothills) instead of the glowing blue Doors of Durin `(722, 345)`.
     - **Lothlórien (`920 mi`):** at `(848, 448)` (off-path inside trees) instead of the glowing trail at Lothlórien's southern terrace `(842, 474)`.
     - **Rauros Falls (`1309 mi`):** bounced sideways out to `(993, 510)` behind the `RAUROS FALLS` plaque instead of cresting the falls at `(926, 532)` and resuming cleanly at `(968, 578)`.
     - **Minas Tirith (`1500 mi`):** stopped at the back northwest wall `(969, 686)` instead of the central White City gate/citadel `(1038, 724)`.
     - **The Black Gate (`1650 mi`) → Mount Doom (`1779 mi`):** cut straight north through barren rock, missing the curved glowing yellow dotted trail `(1217, 616) → (1181, 502) → (1224, 394) → (1254, 300)` up to the Mount Doom crater `(1270, 140)`.

---

## 2. Goal & User-Visible Behavior

1. **Clean Eastward Start in The Shire (No "Up-Then-Out" Detour):**
   - **Option A (Recommended):** Start Mile `0` right at the first glowing trail orb outside Bag End's fence `(254, 330)` so runners begin immediately on the golden road without covering Bag End's door or climbing its roof.
   - **Option B (Alternative if preferred):** Start Mile `0` at Bag End's green door `(196, 342)` heading **straight east** `(230, 338) → (254, 330)` onto the glowing path.
2. **Proportional Lateral Fan-Out (Perpendicular Trail Stagger):**
   - Replace pure horizontal `offsetX` with a **perpendicular unit-normal offset** (`normal = (-ty, tx)`) along the trail tangent (`STAGGER = 8`), plus deterministic member ordering (`m.id`) so a runner's lane never flips randomly across refreshes.
   - On East–West segments (Shire → Rivendell → Moria), runners with identical mileage align **vertically** (`same X`, stacked cleanly across the road width); on North–South segments (Rauros → Minas Tirith, Black Gate → Mount Doom), they fan **horizontally** (`same Y`).
   - Result: **Visual progress along the road is strictly proportional to every runner's mileage** from Mile `0` onward, while `ClusterPicker` continues expanding overlapping taps cleanly.
3. **Accurate Landmarks & Arc-Length-Proportional Mileage Pacing:**
   - Keep all 8 canonical Tolkien landmark mileages unchanged (`0`, `458`, `800`, `920`, `1309`, `1500`, `1650`, `1779` — preserving `TOTAL_MILES = 1779`, Strava sync milestone triggers, achievements, push copy, and Passport postcards).
   - Re-trace all 68 waypoints onto the exact drawn glowing orbs and iconic landmark thresholds (`Rivendell 528,348`, `Moria 722,345`, `Lothlórien 842,474`, `Rauros 926,532`, `Minas Tirith 1038,724`, `Black Gate 1268,742`, `Mount Doom 1270,140`).
   - Compute every non-landmark waypoint's `cumulativeMiles` strictly proportionally to **cumulative Euclidean pixel arc length** within each landmark-to-landmark leg so characters move at a steady visual pace per mile and reach every landmark on the map at the exact mile it triggers!

---

## 3. Scope & Non-Goals

- **In Scope:**
  - `shared/route.ts` — Re-traced waypoints, exact landmark coordinates, and arc-length-proportional intermediate `cumulativeMiles`.
  - `shared/progress.ts` — Export `routeNormals(route)` and `positionForMilesOffset(miles, offset, route, normals?)` + `trailPointsForMiles(miles, offset, route, normals?)` while keeping `positionForMiles` and `percentComplete` backwards-compatible.
  - `src/components/MapView.tsx` — Switch `RunnerOverlay`, `Polyline` trails, `SpeechBubbleLayer`, and `selectable` (`clusterAt`) to perpendicular normal offsets with deterministic member lane sorting and `STAGGER = 8`.
  - Unit & component tests: `shared/route.test.ts`, `shared/progress.test.ts`, and `src/components/MapView.test.tsx` (new focused geometry/alignment tests).
- **Out of Scope / Non-Goals:**
  - Database migrations (none needed; `TOTAL_MILES = 1779` and all `landmarkId`s remain identical).
  - New `api/` serverless functions (stays strictly at `12/12`).
  - Editing `src/assets/map.png` art or altering landmark milestone thresholds (`458`, `800`, `920`, `1309`, `1500`, `1650`, `1779`).
  - Moving `SIDE_QUESTS` coordinates unless a test/visual check shows direct overlap (verify during Stage QA).

---

## 4. Technical Design

### 4.1 `shared/route.ts`
- Re-trace waypoints (`68` points under Option A, or `70` under Option B) from `map.png` (1448×1086).
- Intermediate `cumulativeMiles` between consecutive landmarks `(L_k, L_{k+1})` are computed by cumulative Euclidean polyline distance so `Δmiles / Δpx` is constant across every segment within a leg.
- Verify `ROUTE[0].cumulativeMiles === 0` (`shire`), `TOTAL_MILES === 1779` (`mount-doom`), and strictly increasing `cumulativeMiles`.

### 4.2 `shared/progress.ts`
- Keep `positionForMiles(miles, route)` unchanged on the center path (used by `GhostOverlay`, `fellowshipIcon` Ring marker, `CameraFollow`, and `FocusFlyer`).
- Add:
  - `routeNormals(route: Waypoint[]): { nx: number; ny: number }[]` — computes smoothed vertex normals (`(-dy, dx)` normalized from unit incoming + outgoing tangents) in map image pixel space.
  - `positionForMilesOffset(miles, offset, route, normals?)` — linearly interpolates between the offset endpoint coordinates `(p_i + n_i * offset)` and `(p_{i+1} + n_{i+1} * offset)` so runner sprites and trail endpoints always meet identically.
  - `trailPointsForMiles(miles, offset, route, normals?)` — returns the sequence of map `{ x, y }` coordinates from mile `0` up to `miles` along the perpendicular offset ribbon.

### 4.3 `src/components/MapView.tsx`
- Reduce `STAGGER` from `11` to `8` for cleaner road clustering.
- Memoize `orderedMembers = [...members].sort((a, b) => a.id.localeCompare(b.id))` and `normals = routeNormals(ROUTE_WAYPOINTS)` so runner lane assignment is deterministic across refreshes.
- Update `trailPoints`, `RunnerOverlay`, `SpeechBubbleLayer`, and `selectable` (`clusterAt`) to use `positionForMilesOffset` / `trailPointsForMiles` (converting `(x, y)` -> Leaflet `[latFor(y), x]`).

---

## 5. Visual Sign-Off Plan

- This change introduces **no new AI-generated pixel-art sprites or wearable overlays** (pure coordinate/path geometry on existing `src/assets/map.png`).
- **Spec-review visual proof:** Before/After Shire comparison (showing Option A vs Option B) and Full-Map milestone comparison PNGs uploaded directly to `PIDG-23` in Linear.
- **Stage QA verification:** After implementation, capture real browser/Playwright screenshots of The Shire start + full Middle-earth path + landmark checks on Stage Preview and upload them to Linear for `@davispidgeon81`'s QA sign-off before Production promotion.

---

## 6. Atomic Build Plan (Mode 3 Checkpoints)

1. **`t1` — Re-trace `shared/route.ts` & Add Perpendicular Offset Helpers (`shared/progress.ts`):**
   - Update `ROUTE` waypoints/landmarks/arc-length mileages; implement `routeNormals`, `positionForMilesOffset`, and `trailPointsForMiles`.
   - Expand `shared/route.test.ts` (including constant leg pacing / landmark coordinate invariants) and `shared/progress.test.ts` (equal-mile perpendicular alignment, horizontal/vertical normal direction, trail endpoint match).
   - Run `npm test` + `npm run build` and commit.
2. **`t2` — Wire Perpendicular Stagger & Deterministic Lanes in `src/components/MapView.tsx`:**
   - Replace `offsetX` with `positionForMilesOffset` / `trailPointsForMiles`, set `STAGGER = 8`, sort member lanes deterministically, and add `src/components/MapView.test.tsx` verifying two equal-mile runners share identical X on the Shire → Rivendell road and proportional placement relative to mileage.
   - Run `npm test` + `npm run build` and commit.
3. **`t3` — Stage Preview Verification & Visual QA Upload:**
   - Push `release/next-release`, verify Stage Preview (Shire start, equal-mile alignment, landmark hits at `458 / 800 / 920 / 1309 / 1500 / 1650 / 1779`, and side-quest overlap check), upload real Stage screenshots to Linear, update `pipeline/CONTEXT.md` if warranted, and move `PIDG-23` to `pipeline:ready-for-qa` (`@davispidgeon81`).
4. **`t4` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Ships with the `Next Release` train (`main` merge, Production verification, milestone rotation, `pipeline:released`).

---

## 7. Release Train Coordination

- **Milestone:** `Fellowship Run → Next Release` (`release/next-release`).
- **Queueing Note:** Per the **1-active-build-per-repo** rule (`pipeline/active/PIDG-12.json` is currently `pipeline:building` on `release/next-release`, paused on image-gen quota until `2026-12-09T23:06:05Z`), once approved `PIDG-23` enters `pipeline:approved` and starts after `PIDG-12` clears (or immediately onto `release/next-release` if `@davispidgeon81` explicitly requests fast-tracking while `PIDG-12` waits on quota).
