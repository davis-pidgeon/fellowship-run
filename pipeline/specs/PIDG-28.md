# PIDG-28: Minimal Circular Floating HUD (Option B — 54px Gold-Bezel Compass Ring) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-28/minimize-the-floating-menu
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Design Selection:** **Option B — Gold-Bezel Compass Ring (`54 × 54 px`)**, approved by `@davispidgeon81` (*"Build option B!"*)
- **Target Release Track:** **`Next Release`** (`release/next-release`) alongside `PIDG-27` (confirmed by `@davispidgeon81`: *"Build it int the current release with PIDG-27"*)

---

## 1. Goal & User-Visible Behavior

Shrink the collapsed floating HUD (`StatsPanel`) on the Fellowship map down from the current `264 × 158 px` card to a **`54 × 54 px` Gold-Bezel Compass Ring** (~93% less map area covered, matching the existing `52 px` Leaf brooch and `58 px` Gear/Globe HUD icons):

1. **Collapsed State (`54 × 54 px` Gold-Bezel Compass Ring):**
   - Renders as a compact dark translucent circle (`rgba(30, 22, 14, 0.88)`) with Fellowship Run's `2px solid #8a6b42` antique gold border and subtle **N / E / S / W** bezel ticks at 12, 3, 6, and 9 o'clock.
   - **No outer protruding `⤢` badge** — the entire `54 × 54 px` circle is the tap target (`role="button"` / `<button>`), comfortably above Apple's `44 px` minimum touch target.
   - **Circular Progress Arc:** Draws a curved SVG track (`#4a3a26`) and clockwise progress arc starting from **12 o'clock**, proportionate to the active filter percentage (`0%–100%`), colored with:
     - the user's runner color (`me.user.color ?? DEFAULT_COLOR`) when the **`Me`** filter is active, or
     - Fellowship crimson (`#c0392b`) when the **`Fellowship`** filter is active.
   - **Centered Readout:** Displays the active filter's percentage (e.g. `9.5%`) and a colored status dot + micro-label (**`• You`** or **`• Team`**) inside the ring.
   - **Hidden While Collapsed:** Both **Sync with Strava** and the **Fellowship switcher** dropdown (plus the `↻` page reload button, mileage/landmark copy, and leaderboard) are hidden while collapsed so the map stays unobstructed.
2. **Active Filter Sync & Persistence (`localStorage`):**
   - Toggling **`Me`** vs **`Fellowship`** inside the expanded menu updates the active percentage, clockwise progress arc, ring color, and `• You` / `• Team` micro-label when collapsed.
   - The selected filter (`"me"` or `"fellowship"`) persists in `localStorage` (`fellowship_stats_lens`) across sessions and page reloads (`↻`), defaulting safely to `"me"`.
3. **Expanded Menu (`264 px` Full Card):**
   - Tapping the `54 × 54 px` ring expands the full `.stats-panel` card in the top-right safe-area corner.
   - Houses:
     - Top bar: **`↻` page reload** button (left) and **`▾` collapse** button (right)
     - **Fellowship switcher** `<select>` (when `fellowships.length > 1`)
     - Dual headline (`You X%` / `Fellowship Y%`) + horizontal progress bar
     - **`Me` / `Fellowship`** filter toggle
     - Mileage progress + next landmark line
     - **`This week` / `All-time`** toggle + clickable leaderboard rows
     - **`⟳ Sync Strava`** button (moved inside the expanded menu)
   - Tapping **`▾`**, panning/zooming the map, or **tapping directly on the map** collapses the menu back to the `54 × 54 px` circle.
4. **Global Fellowships Card Unchanged:**
   - `GlobalRankingPanel` (`view === "global"`) keeps its existing compact summary card when collapsed (since global standings do not map to a single 0–100% ring).

---

## 2. Scope & Non-Goals

- **In Scope:**
  - `src/components/StatsPanel.tsx` & `src/components/StatsPanel.test.tsx`
  - `src/components/MapView.tsx` (collapse expanded panel on map tap `click` in `NavWatcher`, in addition to `dragstart` and `zoomstart`)
  - `src/styles.css` (scoped `.stats-panel--hud` collapsed circular orb + compass ring styles, leaving `GlobalRankingPanel`'s `.stats-panel.is-collapsed` intact)
- **Out of Scope / Non-Goals:**
  - Zero new `api/` serverless functions (stays strictly at **12 / 12** Vercel Hobby cap).
  - Zero new cron jobs (stays strictly at **2 / 2**).
  - Zero database migrations (client-only `localStorage` persistence).
  - Zero changes to `GlobalRankingPanel.tsx` collapsed layout.
  - Zero AI-generated pixel-art sprites or wearable overlays.

---

## 3. Technical Design

### 3.1 `src/components/StatsPanel.tsx`
1. **Persisted Lens Store (`STATS_LENS_STORAGE_KEY = "fellowship_stats_lens"`):**
   - Add safe `readStoredLens()` / `writeStoredLens(lens)` helpers wrapped in `try/catch` (returning `"me"` unless `localStorage.getItem(STATS_LENS_STORAGE_KEY)` is strictly `"fellowship"`), matching the repo's `eventMode.ts` / `StravaConnectButton.tsx` pattern.
   - Clicking **`Me`** or **`Fellowship`** updates React state and calls `writeStoredLens(nextLens)`.
2. **Dual Collapsed / Expanded Rendering inside `.stats-panel.stats-panel--hud`:**
   - Apply modifier class `.stats-panel--hud` (alongside `.is-collapsed` when collapsed) so `GlobalRankingPanel`'s `.stats-panel.is-collapsed` CSS remains untouched.
   - **When `collapsed === true`:**
     - Render a single `<button type="button" className="hud-compass-orb" onClick={() => setCollapsed(false)} aria-expanded={false} aria-label={...}>` so the entire `54 × 54 px` circle is cleanly focusable/tappable with zero nested interactive buttons.
     - Inside `.hud-compass-orb`, render:
       - An SVG (`viewBox="0 0 54 54"`, `width="54"`, `height="54"`, `aria-hidden="true"`):
         - Four crisp N/E/S/W compass tick `<line>`s (`#b5905a`) at 12, 3, 6, 9 o'clock just inside the gold bezel.
         - Background ring `<circle cx="27" cy="27" r="21" />` (`stroke="#4a3a26"`, `strokeWidth="3.2"`).
         - Progress arc `<circle cx="27" cy="27" r="21" />` rotated `-90deg` around `(27, 27)` using `strokeDasharray={C}` and `strokeDashoffset={C * (1 - clampedPct / 100)}` in `fillColor`. When `clampedPct <= 0`, omit the round-capped stroke (`strokeOpacity={0}`) so `0.0%` displays an empty track with no stray dot at 12 o'clock.
       - Centered text overlay (`.hud-orb-center`):
         - Percentage (`{lensPct.toFixed(1)}%` — or compact `100%` / tighter font size when `>= 100` so `100%` never clips inside the `38 px` inner ring).
         - Sub-label row with colored indicator dot (`background: fillColor`) + `You` (`lens === "me"`) or `Team` (`lens === "fellowship"`).
     - Do **not** render `.panel-top` (`↻`/`▾`), `.fellowship-select`, `.sync-btn`, or `.panel-details` while collapsed.
   - **When `collapsed === false`:**
     - Render the full `.stats-panel` expanded card (`aria-expanded` on the `▾` collapse button) containing `.panel-top` (`↻` + `▾`), optional `.fellowship-select`, `.headline`, `.progress-bar`, `.panel-details` (`Me`/`Fellowship` toggle, mileage, next landmark, `This week`/`All-time` toggle, leaderboard), and `.sync-btn` (`⟳ Sync Strava`) cleanly placed at the bottom of the expanded panel.

### 3.2 `src/components/MapView.tsx`
- Update `NavWatcher` (`useMapEvents`) to trigger `onNavigate()` on `click` in addition to `dragstart` and `zoomstart`, so tapping the map collapses an open `StatsPanel` back down to the `54 × 54 px` ring.

### 3.3 `src/styles.css`
- Scope the collapsed orb geometry strictly to `.stats-panel--hud.is-collapsed`:
  - `width: 54px; height: 54px; padding: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);`
  - Keep `.stats-panel` top-right anchor (`top: calc(12px + env(safe-area-inset-top, 0px)); right: calc(12px + env(safe-area-inset-right, 0px));`).
- Style `.hud-compass-orb`, `.hud-compass-svg`, `.hud-orb-center`, `.hud-orb-pct`, `.hud-orb-lens`, and `.hud-orb-dot` with smooth progress stroke transition (`transition: stroke-dashoffset 0.4s ease, stroke 0.2s ease`, disabled under `@media (prefers-reduced-motion: reduce)`).
- Keep `.stats-panel:not(.stats-panel--hud).is-collapsed` behavior unchanged for `GlobalRankingPanel`.

### 3.4 QA Iteration (`t3` / `t4`): Fluid Expand/Collapse Morph & Collapsed `You ↔ Team` Auto-Cycle
Following `@davispidgeon81`'s Stage QA feedback:
1. **Fluid Circle ↔ Full Menu Morph (Option 1 — Scroll Morph):**
   - Scope `box-sizing: border-box` uniformly to `.stats-panel--hud` (`width: 292px` expanded, `64px` collapsed after `t6`) so container width/height/radius/padding morph smoothly in both directions without a box-sizing snap.
   - When `collapsed` flips `true -> false` (and `!useReducedMotion()`), `StatsPanel` measures the expanded height in `useLayoutEffect` and smoothly animates from `64 × 64 px` (`border-radius: 32px`, `padding: 0`) to the full card size (`border-radius: 8px`, `padding: 12px`) over `360ms cubic-bezier(0.22, 1.16, 0.36, 1)` while `.hud-expanded-body` fades and settles in.
   - When `collapsed` flips `false -> true`, `StatsPanel` animates back from the recorded expanded dimensions to `64 × 64 px` (`border-radius: 32px`) while `.hud-compass-orb` settles cleanly with a subtle spring scale.
2. **Collapsed Circle `You ↔ Team` Auto-Cycle (Option A — Spring Slot-Roll + Ring Sweep):**
   - While `collapsed === true` (and `!useReducedMotion()`), an interval (`3600ms`) alternates the orb's displayed lens (`displayLens`) between `"me"` and `"fellowship"`, starting from the user's saved `localStorage` lens (`fellowship_stats_lens`) without mutating `localStorage`.
   - On each cycle tick, the SVG `.hud-compass-arc` sweeps smoothly (`0.65s cubic-bezier(0.22, 1, 0.36, 1)`), the N/E/S/W compass ticks rotate `90°`, a subtle colored halo ripple pulses, and the `%` + `• You` / `• Team` slot performs a bouncy vertical roll (`translateY` + `scale` + `opacity`).
   - Also present 3 visual transition options each for Circle ↔ Menu and `You ↔ Team` cycling in a storyboard PNG uploaded to `PIDG-28`.

### 3.5 QA Iteration (`t6` / `t7`): Slightly Larger Collapsed Ring (`64 × 64 px`) & Size Options Comparison
Following `@davispidgeon81`'s follow-up QA feedback (*"we want the circle to just be a little bit bigger so can you make it a little bit bigger and stage for me to review and then also give me size options that I can look at and review"*):
- Bump `.stats-panel--hud.is-collapsed` from `54 × 54 px` to **`64 × 64 px`** (`60 × 60 px` inner `.hud-compass-orb` & `viewBox="0 0 60 60"`, `r="24"`, `strokeWidth="3.5"`, `12.5px` `%` readout, `8.5px` `• You`/`• Team` label, `32px` morph radius).
- Stage on https://fellowship-run-stage.vercel.app and upload a **4-Size Comparison PNG** (`54 px` Previous vs `60 px` Subtle vs `64 px` Live on Stage vs `72 px` Large) to `PIDG-28` so `@davispidgeon81` can review both the live Stage build and alternative diameters.

---

## 4. Visual Sign-Off Plan

- **Art / Asset Gate:** Not triggered — zero AI-generated sprites, overlays, or map artwork are created or modified (pure SVG/CSS/React HUD).
- **Approved Design Reference:** `pidg28_compact_sizes.png` **Option B (`54 × 54 px` Gold-Bezel Compass Ring, no outer `⤢` tab)** + `pidg28_filter_and_expanded.png` expanded layout.
- **Stage QA Proof:** After implementation, capture real Playwright mobile (`393×852`) & desktop screenshots on Stage Preview showing (1) collapsed `• You` ring, (2) collapsed `• Team` ring, (3) expanded menu with `Sync Strava` & Fellowship switcher, and (4) Global View collapsed summary card, and upload the PNG sheet directly to Linear.

---

## 5. Atomic Build Plan (Mode 3 Checkpoints)

1. **`t1` — Circular Compass Ring HUD, `localStorage` Lens Persistence & Map-Tap Collapse (`StatsPanel.tsx`, `MapView.tsx`, `styles.css`, `StatsPanel.test.tsx`):**
   - Implement Option B `54 × 54 px` collapsed Gold-Bezel Compass Ring, `localStorage` `"me" | "fellowship"` lens persistence, expanded-only `Sync Strava` / Fellowship switcher / `↻`, scoped CSS, and map-tap collapse in `MapView.tsx`.
   - Expand `StatsPanel.test.tsx` to cover:
     - Collapsed state renders circular ring with active percentage + `You` / `Team` indicator and hides `Sync Strava`, Fellowship dropdown, and `↻`.
     - Clicking the collapsed ring expands the menu showing `Sync Strava`, Fellowship dropdown (when >1 fellowship), and `↻`.
     - Switching `Me` ↔ `Fellowship` persists to `localStorage`, updates ring percentage/color/label when re-collapsed, and restores on remount.
     - `100%` and `0%` edge cases render cleanly without negative dash or broken arcs.
   - Run `npm test` + `npm run build` and commit.
2. **`t2` — Stage Preview Verification & Visual QA Upload:**
   - Push branch (`hotfix/pidg-28-compact-hud` off `main`, or `release/next-release`), deploy Vercel Preview, point `fellowship-run-stage.vercel.app` via `vercel alias set <url> fellowship-run-stage.vercel.app`.
   - Run headless Playwright verification at mobile (`393×852`) + desktop (`1280×800`) against the Stage Preview URL: verify `54×54` bounding box, collapsed/expanded transitions, filter persistence across `reload()`, map-tap collapse, and `GlobalRankingPanel` untouched.
   - Upload rendered Stage QA PNG screenshots to `PIDG-28` in Linear, update `pipeline/CONTEXT.md`, and transition `PIDG-28` to `pipeline:ready-for-qa` (`@davispidgeon81`).
3. **`t3` — Production Ship (Gated on `@davispidgeon81` `SHIP RELEASE` / `pipeline:ship`):**
   - Merge to `main` (per confirmed release track), verify `https://fellowship-run.vercel.app`, and transition `PIDG-28` to `pipeline:released`.

---

## 6. Verification Plan

- **Automated:** `npm test` (full Vitest suite including expanded `StatsPanel.test.tsx`) + `npm run build` (`tsc -b && vite build`), plus `api/` count remains `12 / 12`.
- **Stage Preview QA Checklist (for `@davispidgeon81`):**
  1. Open https://fellowship-run-stage.vercel.app on your iPhone Home Screen / Safari and tap **Preview Demo Sign-In**.
  2. Confirm the top-right HUD starts as a clean **`54 × 54 px` Gold-Bezel Compass Ring** showing your percentage and `• You` (with no Strava sync, dropdown, or reload buttons visible on the map).
  3. Tap the ring to expand the full menu, switch between **`Me`** and **`Fellowship`** (and check Fellowship dropdown if in multiple), tap **`⟳ Sync Strava`**, and tap **`▾`** or anywhere on the map to collapse back into the matching colored ring (`• You` vs `• Team`).
  4. Refresh (`↻` inside the expanded header) and confirm your chosen `Me` / `Fellowship` filter is remembered.
  5. Tap the Globe icon to confirm the **Global Fellowships** collapsed summary card still works as before.
