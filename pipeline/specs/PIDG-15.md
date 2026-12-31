# PIDG-15: Wearables Weekly 4/5: Universal Blades & Elven Bow (30 overlays) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-15/wearables-weekly-45-universal-blades-and-elven-bow-30-overlays
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (shared `release/next-release` branch off `main` once approved)

## 1. Goal & User-Visible Behavior
Make the first 3 **Weapon** slot base items — **Sting** (`sting`), **Andúril** (`anduril`), and **Elven Bow** (`legolas-bow`) — universally wearable across **all 11 Fellowship heroes** (`33/33` universal overlays across these 3 weapons = `3` existing signature overlays from `PIDG-5` + `30` new real AI-edited overlays).

- **Gear Up Customizer (`src/components/Loadout.tsx`):**
  - **Gandalf** and **Gimli** see `4 available · 6 total` under **Weapon** during active Christmas mode (their own signature `gandalf-staff` / `gimli-axe` + `sting`, `anduril`, `legolas-bow`; off-season `4 available · 5 total` if `candy-cane` is unearned), with only the other hero's staff/axe remaining `"Coming soon"` until `PIDG-16`.
  - The other **9 heroes** (`frodo`, `sam`, `aragorn`, `legolas`, `boromir`, `merry`, `pippin`, `arwen`, `eowyn`) see `3 available · 6 total` under **Weapon** during active Christmas mode (off-season `3 available · 5 total` if `candy-cane` is unearned), with `gandalf-staff` and `gimli-axe` remaining `"Coming soon"` until `PIDG-16`.
- **Signature Default Loadouts Preserved:** `DEFAULT_LOADOUTS` does **not** change — selecting a hero for the first time still equips that hero's signature weapon (`frodo` → `sting`, `aragorn` → `anduril`, `legolas` → `legolas-bow`, `gimli` → `gimli-axe`, `gandalf` → `gandalf-staff`; all others weapon-free by default).
- **Hero-Switch Carryover:** When switching between heroes in **Gear Up**, any equipped `sting`, `anduril`, or `legolas-bow` stays equipped on the newly selected hero via `resolveLoadoutOnCharacterSelect`. Equipping `gandalf-staff` or `gimli-axe` continues to swap back to the destination hero's signature default (or empty) until `PIDG-16`.
- **Live Map & Player Card Rendering:** Both `CharacterFigure` (Player Card / Picker) and `composeFigure` (Leaflet map markers) automatically render `/collectables/overlays/<hero>/weapon__<item>.png` in z-order (`mount → base → body → head → weapon → accessory`).

## 2. Scope & Non-Goals
### In Scope — 30 New Real AI-Edited Weapon Overlays (`512×768` transparent PNG)
- **`sting` (10 new):** `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `frodo`)*
- **`anduril` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `aragorn`)*
- **`legolas-bow` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `legolas`)*

### In Scope — Code, Tests, QA Tooling & Release Notes
- `shared/collectables.ts`: add `"sting"`, `"anduril"`, and `"legolas-bow"` to `UNIVERSAL_ITEMS` and update the `isItemWearableBy` doc comment (noting `gandalf-staff` and `gimli-axe` remain scoped to signature loadouts until `PIDG-16`).
- `shared/collectables.test.ts`:
  - Assert universal wearability for `sting`, `anduril`, and `legolas-bow` across heroes while keeping `isItemWearableBy("aragorn", "gandalf-staff") === false` and `isItemWearableBy(null, "anduril") === false` (plus `null` check for `sting` / `legolas-bow` if desired).
  - Update `itemsForCharacterInSlot("gandalf", "weapon")` to `["gandalf-staff", "anduril", "sting", "legolas-bow", "candy-cane"]`.
  - Update `filterLoadoutForCharacter("sam", { weapon: "sting", head: "rohan-helm", body: "gondor-mail", accessory: "horn-of-gondor" })` to keep `weapon: "sting"`, and add a check confirming `weapon: "gimli-axe"` (or `"gandalf-staff"`) is still dropped on `sam`.
- `api/loadout.test.ts`:
  - Add positive assertions confirming `sting`, `anduril`, and `legolas-bow` are accepted on non-signature heroes.
  - Update the negative cross-character test (previously `anduril` on `frodo`) to assert `gandalf-staff` on `frodo` (and `null` hero) is rejected.
- `api/character.test.ts`:
  - Update `pruneLoadoutOnCharacterSwitch("sam", { weapon: "sting", body: "elven-cloak", accessory: "one-ring" })` to keep `weapon: "sting"`, and verify `gandalf-staff` is dropped on `sam`.
  - Update `resolveLoadoutOnCharacterSelect("frodo", "sam", { weapon: "sting", body: "elven-cloak", accessory: "one-ring" })` to carry over `weapon: "sting"` (while preserving the existing `gandalf` → `aragorn` test showing `gandalf-staff` swaps to `anduril`).
- `src/components/Loadout.test.tsx`:
  - Update the `gandalf` Weapon assertions from `Andúril (Weapon) — Coming soon` to `4 available · 6 total` with `Gandalf's Staff`, `Sting`, `Andúril`, and `Elven Bow` enabled, and `Dwarven Axe (Weapon) — Coming soon` disabled.
- `scripts/make-qa-md.py`, `docs/wearables-qa.md`, `docs/qa-previews/**`: track `UNIVERSAL_WEAPON_P1_ITEMS` (`PIDG-15`, `30` new / `33` total across `sting`, `anduril`, `legolas-bow`) separately from `PIDG-12` (`24`), `PIDG-13` (`30`), `PIDG-14` (`30`), `PIDG-27` (`44`), and deferred `PIDG-16` (`20` remaining across `198` total combos); regenerate per-hero strips and QA matrix.
- `shared/release-notes.ts` + `public/releases/`: prepend a newest-first `ReleaseNoteEntry` (with compressed Stage PNG screenshot(s)) per the mandatory `PIDG-31` pre-QA **Release Notes & Release Push Gate**.

### Out of Scope / Non-Goals
- Cross-character `gandalf-staff` and `gimli-axe` overlays (`PIDG-16`, final `20` overlays).
- Database migrations or backfills (`0007_collectables.sql` already stores `users.equipped_items` JSONB, and all 3 weapon items are already `tier: "default"`, `unlock: { type: "free" }`).
- New serverless functions or crons (Vercel Hobby remains at **12/12** functions and **2/2** crons).
- Modifying `DEFAULT_LOADOUTS`, regenerating `candy-cane` overlays (`PIDG-27`), changing `SLOT_Z` layer order, or flat PNG sticker-stamping.

## 3. Technical Design
- **Catalog & Validation (`shared/collectables.ts`):**
  - Extend `UNIVERSAL_ITEMS` with `"sting"`, `"anduril"`, and `"legolas-bow"`.
  - No API, DB, or UI logic changes are needed because `api/_lib/loadout.ts`, `api/character.ts`, `api/me.ts`, `src/lib/figure.ts`, and `src/components/Loadout.tsx` already delegate to `isItemWearableBy` / `filterLoadoutForCharacter`.
- **Database Migrations (Stage & Prod):** None required.
- **Asset Generation Pipeline (`pipeline/specs/PIDG-5-art-prompts.md`):**
  - All 11 bare hero bases (`public/sprites/_orig/<hero>.png`), all 3 Armory icons (`public/collectables/icons/{sting,anduril,legolas-bow}.png`), and all 3 locked signature overlays (`frodo/weapon__sting.png`, `aragorn/weapon__anduril.png`, `legolas/weapon__legolas-bow.png`) are already verified and present.
  - Edit each hero's pure white-bg bare base via `image-generator`, attaching the matching Armory icon + locked signature weapon composite reference + style anchors (`public/sprites/_orig/aragorn.png`, `main:public/sprites/gandalf.png`).
  - Post-process every overlay: `python3 scripts/cutout-white-bg.py` → `python3 scripts/extract-overlay-diff.py public/sprites/_orig/<hero>.png <cutout.png> <race> public/collectables/overlays/<hero>/weapon__<item>.png` (`--anchor body`, auto-selected for `weapon__` filenames) → inspect composite preview via `read_file`.
  - **Strict Hand-Anchor Check:** Keep BOTH arms/sleeves full-length and unbent at bare-base hip positions so layering over `public/sprites/<hero>.png` yields **strictly 2 hands total** with zero ghost/duplicate base hand.
- **QA Matrix Accounting (`scripts/make-qa-md.py`):**
  - `198` total combos (`11 × 18`) = `20` signature (`PIDG-5`) + `24` universal Body new (`PIDG-12`) + `30` universal Head new (`PIDG-13`) + `30` universal Accessory new (`PIDG-14`) + `44` holiday (`PIDG-27`) + `30` universal Weapon Part 1 new (`PIDG-15`) + `20` deferred (`PIDG-16`).

## 4. Visual Sign-Off Plan (STRICT — Prototype Gate Before Batching)
- **Zero Sticker-Stamping:** Every overlay MUST be a real AI image-edit of that exact hero's bare base, preserving the ~28–34px Octopath/FF6 pixel grid, iconic 2px vertical slit eyes, snug proportions, and unchanged hanging arms/hands (**strictly 2 hands total**).
- **Weapon-Specific Art Discipline (matching `PIDG-5` signature refs):**
  - **`sting` (ref: `frodo/weapon__sting.png`):** Short glowing faint-blue elvish blade with dark/gold curved crossguard gripped inside the hero's **viewer's-left low hanging fist**, pointing **down-and-left (~40° outward from vertical)** away from the hip/leg; viewer's-right arm/hand untouched and empty. Proportional short-sword scale across races (blade remains short/elven even on tall heroes).
  - **`anduril` (ref: `aragorn/weapon__anduril.png`):** Long straight steel longsword with ornate wide crossguard and round silver pommel gripped inside the hero's **viewer's-left low hanging fist**, angling **up-and-left (~20° tilt)** past shoulder/head height on the viewer's left (clear of hair, helms, beards, and cloaks); viewer's-right arm/hand untouched and empty.
  - **`legolas-bow` (ref: `legolas/weapon__legolas-bow.png`):** Slender curved pale-gold/ashwood elven recurve longbow with fine dark string gripped inside the hero's **viewer's-left low hanging fist**, sweeping **diagonally (~25–30° tilt)** from upper tip above/left of the shoulder down across the front legs to lower tip near the viewer's-right boot; viewer's-right arm/hand untouched and empty. On Gandalf, **do NOT attach `main:public/sprites/gandalf.png`** as a pose ref (use bare white-bg Gandalf + `icons/legolas-bow.png` + `legolas+bow` composite ref so his sleeve stays full-length at hip level).
  - **Z-Order Spot Checks:** Spot-check prototypes and representative batches stacked with `body` cloaks/mail (`elven-cloak`, `gondor-mail`, `grey-cloak`), `head` helms/hats, and `accessory` items (`horn-of-gondor`, `sam-backpack`) to verify zero clipping or ghost hands.
- **Step 1 — 3 Cross-Race Prototype Iterations First (Wait for `@davispidgeon81` Sign-Off):**
  Generate and extract **3 representative cross-race prototype overlays first** before touching the remaining 27:
  1. `gimli` + `sting` *(Dwarf — verifies short-blade scale, low hip grip, and angle clear of beard/boots)*
  2. `gandalf` + `anduril` *(Wizard w/ full beard & wide robe — verifies upward ~20° longsword angle clear of beard/sleeve with strictly 2 hands)*
  3. `merry` + `legolas-bow` *(Hobbit — verifies small-stature diagonal bow sweep across tunic/legs clear of bare feet & face)*
  Render a crisp PNG preview strip (`bare` vs `equipped` + `body`/`head` combo spot-checks), upload directly to `PIDG-15` via `prepare_file_upload` + `upload_linear_image.py`, mark `t2` as `waiting_approval`, and pause for `@davispidgeon81`'s explicit visual approval.
- **Step 2 — Quota-Resilient Batching (Remaining 27 Overlays After Sign-Off):**
  Generate the remaining 27 overlays in small atomic batches (4–5 overlays per task/commit), verifying every composite with `read_file` before committing. If `image-generator` hits HTTP 429 (`RESOURCE_EXHAUSTED`) or HTTP 503 capacity limits, commit completed verified assets and write `resumeAfter` (UTC ISO-8601) into `pipeline/active/PIDG-15.json`.

## 5. Atomic Checkpointed Tasks (Post-Approval)
1. **`t1` — Code, Tests & QA Script:** Update `shared/collectables.ts`, `shared/collectables.test.ts`, `api/loadout.test.ts`, `api/character.test.ts`, `src/components/Loadout.test.tsx`, and `scripts/make-qa-md.py`. Run `npm test` + `npm run build` and commit.
2. **`t2` — Visual Prototype Gate (`waiting_approval`):** Generate & extract 3 prototype overlays (`gimli/weapon__sting.png`, `gandalf/weapon__anduril.png`, `merry/weapon__legolas-bow.png`), upload preview strip PNG to `PIDG-15`, and request `@davispidgeon81` visual sign-off.
3. **`t3` — `sting` Batch A (5):** `sam`, `aragorn`, `legolas`, `gandalf`, `boromir` (verify & commit).
4. **`t4` — `sting` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
5. **`t5` — `anduril` Batch A (5):** `frodo`, `sam`, `legolas`, `gimli`, `boromir` (verify & commit).
6. **`t6` — `anduril` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
7. **`t7` — `legolas-bow` Batch A (5):** `frodo`, `sam`, `aragorn`, `gimli`, `gandalf` (verify & commit).
8. **`t8` — `legolas-bow` Batch B (4):** `boromir`, `pippin`, `arwen`, `eowyn` (verify & commit).
9. **`t9` — QA Matrix, Release Notes Gate, Stage Preview & Handoff:** Run `python3 scripts/make-qa-md.py` (`30/30` new `PIDG-15`, `33/33` across `sting`/`anduril`/`legolas-bow`, `20` deferred for `PIDG-16`), `npm test`, and `npm run build`; push `release/next-release`; point `fellowship-run-stage.vercel.app` to the Stage preview deployment; prepend newest-first `ReleaseNoteEntry` in `shared/release-notes.ts` + compressed Stage screenshot(s) in `public/releases/` (per `PIDG-31` gate); upload QA sheet PNGs to `PIDG-15`; mark `t10` `waiting_approval` and transition `PIDG-15` → `pipeline:ready-for-qa`.
10. **`t10` — Production Ship (`waiting_approval`, gated on `pipeline:ship`):** Merge `release/next-release` → `main`, verify Production deployment (`https://fellowship-run.vercel.app`), confirm **What's New** & `/admin` → **Release Push** entry, rotate `Next Release` milestone, and transition `PIDG-15` → `pipeline:released`.

## 6. Verification Plan & Stage QA Checklist
- **Automated Checks:** `npm test` (all Vitest suites green, including `shared/release-notes.test.ts`), `npm run build` (`tsc -b && vite build`), and `python3 scripts/make-qa-md.py` (`30/30` `PIDG-15` new, `20` deferred for `PIDG-16`, `0` missing).
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage Preview → Demo Login → Player Card → **Gear Up** → **Weapon**.
  2. Confirm **Sting**, **Andúril**, and **Elven Bow** are all selectable across multiple heroes (e.g., Gimli with Sting, Gandalf with Andúril, Merry with Elven Bow, Aragorn with Elven Bow), while non-signature **Gandalf's Staff** and **Dwarven Axe** stay `"Coming soon"`.
  3. Confirm **strictly 2 hands total** on every tested weapon, clean grip alignment at the viewer's-left low fist, zero clipping with beards/hair/cloaks (`Body` + `Weapon` + `Accessory` combos), hero-switch carryover works, reload persists, and map markers render cleanly.
  4. Verify the new entry appears in **Settings → What's New** (with screenshot) and is selectable in `/admin` → **Release Push**.
