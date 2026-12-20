# PIDG-14: Wearables Weekly 3/5: Universal Accessories — Ring, Pack & Horn (30 overlays) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-14/wearables-weekly-35-universal-accessories-ring-pack-and-horn-30
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (shared `release/next-release` branch off `main` once approved)

## 1. Goal & User-Visible Behavior
Make all 3 **Accessory** slot base items — **The One Ring** (`one-ring`), **Sam's Pack** (`sam-backpack`), and **Horn of Gondor** (`horn-of-gondor`) — universally wearable across **all 11 Fellowship heroes** (`33/33` universal base Accessory overlays = `3` existing signature overlays from `PIDG-5` + `30` new real AI-edited overlays; alongside the `11/11` `rudolph-nose` seasonal overlays already shipped in `PIDG-27`, bringing total Accessory slot coverage to `44/44`).

- **Gear Up Customizer (`src/components/Loadout.tsx`):** Every hero sees `3 available · 4 total` (with active Christmas mode; `3 available · 3 total` off-season if `rudolph-nose` is unearned) under **Accessory** and can tap to equip or unequip any of the 3 base accessories instead of seeing `"Coming soon"`. Non-signature items in **Weapon** remain `"Coming soon"` until weekly releases `PIDG-15`–`PIDG-16`.
- **Signature Default Loadouts Preserved:** `DEFAULT_LOADOUTS` does **not** change — selecting a hero for the first time still equips that hero's signature defaults (`frodo` → `one-ring`, `sam` → `sam-backpack`, `boromir` → `horn-of-gondor`; all other heroes stay accessory-free by default).
- **Hero-Switch Carryover:** When switching between heroes in **Gear Up**, any equipped Accessory item (`one-ring`, `sam-backpack`, or `horn-of-gondor`) stays equipped on the newly selected hero via `resolveLoadoutOnCharacterSelect`.
- **Live Map & Player Card Rendering:** Both `CharacterFigure` (Player Card / Picker) and `composeFigure` (Leaflet map markers) automatically render `/collectables/overlays/<hero>/accessory__<item>.png` in z-order (`mount → base → body → head → weapon → accessory`).

## 2. Scope & Non-Goals
### In Scope — 30 New Real AI-Edited Accessory Overlays (`512×768` transparent PNG)
- **`one-ring` (10 new):** `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `frodo`)*
- **`sam-backpack` (10 new):** `frodo` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `sam`)*
- **`horn-of-gondor` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `boromir`)*

### In Scope — Code, Tests, QA Tooling & Release Notes
- `shared/collectables.ts`: add `"one-ring"`, `"sam-backpack"`, and `"horn-of-gondor"` to `UNIVERSAL_ITEMS` and update the `isItemWearableBy` doc comment (noting Weapon remains scoped to signature gear until `PIDG-15`–`PIDG-16`).
- `shared/collectables.test.ts`: assert universal Accessory wearability across heroes, update `itemsForCharacterInSlot("gandalf", "accessory")` to `["one-ring", "sam-backpack", "horn-of-gondor", "rudolph-nose"]`, and assert cross-hero Accessory retention in `filterLoadoutForCharacter` (e.g., `sam` wearing `horn-of-gondor`).
- `api/loadout.test.ts`: add validation assertions confirming universal Accessory items are accepted on any valid hero (and still rejected for `null` / unknown heroes).
- `api/character.test.ts`: update both `pruneLoadoutOnCharacterSwitch("sam", { weapon: "sting", body: "elven-cloak", accessory: "one-ring" })` and `resolveLoadoutOnCharacterSelect("frodo", "sam", { weapon: "sting", body: "elven-cloak", accessory: "one-ring" })` so `body: "elven-cloak"` and `accessory: "one-ring"` carry over while `weapon: "sting"` is dropped.
- `src/components/Loadout.test.tsx`: assert **Accessory** displays `3 available · 4 total` (in active Christmas mode) with all 3 base accessories enabled across heroes, while non-signature **Weapon** items remain `"Coming soon"`.
- `scripts/make-qa-md.py`, `docs/wearables-qa.md`, `docs/qa-previews/**`: track `UNIVERSAL_ACCESSORY_ITEMS` (`PIDG-14`, `30` new / `33` total base Accessory) separately from `PIDG-12` (`24` new / `33` total Body), `PIDG-13` (`30` new / `33` total base Head), `PIDG-27` (`44` Holiday), and deferred `PIDG-15`–`PIDG-16` (`50` remaining across `198` total combos); regenerate per-hero strips and QA matrix.
- `shared/release-notes.ts` + `public/releases/`: prepend a newest-first `ReleaseNoteEntry` (with compressed Stage PNG screenshot(s)) per the mandatory `PIDG-31` pre-QA **Release Notes & Release Push Gate**.

### Out of Scope / Non-Goals
- Cross-character Weapon overlays (`PIDG-15`–`PIDG-16`, `50` remaining overlays).
- Database migrations or backfills (none needed: `0007_collectables.sql` already stores `users.equipped_items` JSONB, and all 3 Accessory items are already `tier: "default"`, `unlock: { type: "free" }`).
- New serverless functions or crons (Vercel Hobby remains at **12/12** functions and **2/2** crons).
- Modifying `DEFAULT_LOADOUTS`, regenerating `rudolph-nose` overlays (`PIDG-27`), changing `SLOT_Z` layer order, or flat PNG sticker-stamping.

## 3. Technical Design
- **Catalog & Validation (`shared/collectables.ts`):**
  - Extend `UNIVERSAL_ITEMS` with `"one-ring"`, `"sam-backpack"`, and `"horn-of-gondor"`.
  - No API, DB, or UI logic changes are needed because `api/_lib/loadout.ts`, `api/character.ts`, `api/me.ts`, `src/lib/figure.ts`, and `src/components/Loadout.tsx` already delegate to `isItemWearableBy` / `filterLoadoutForCharacter`.
- **Database Migrations (Stage & Prod):** None required.
- **Asset Generation Pipeline (`pipeline/specs/PIDG-5-art-prompts.md`):**
  - All 11 bare hero bases (`public/sprites/_orig/<hero>.png`), all 3 Armory icons (`public/collectables/icons/{one-ring,sam-backpack,horn-of-gondor}.png`), and all 3 signature overlays (`frodo/accessory__one-ring.png`, `sam/accessory__sam-backpack.png`, `boromir/accessory__horn-of-gondor.png`) are already verified and present.
  - Edit each hero's pure white-bg bare base via `image-generator`, attaching the matching Armory icon + locked signature overlay composite reference + style anchors (`public/sprites/_orig/aragorn.png`, `main:public/sprites/gandalf.png`).
  - Post-process every overlay: `python3 scripts/cutout-white-bg.py` → `python3 scripts/extract-overlay-diff.py public/sprites/_orig/<hero>.png <cutout.png> <race> public/collectables/overlays/<hero>/accessory__<item>.png` (`--anchor body`) → inspect composite preview via `read_file`.
- **QA Matrix Accounting (`scripts/make-qa-md.py`):**
  - `198` total combos (`11 × 18`) = `20` signature (`PIDG-5`) + `24` universal Body new (`PIDG-12`) + `30` universal Head new (`PIDG-13`) + `30` universal Accessory new (`PIDG-14`) + `44` holiday (`PIDG-27`) + `50` deferred (`PIDG-15`–`PIDG-16`).

## 4. Visual Sign-Off Plan (STRICT — Prototype Gate Before Batching)
- **Zero Sticker-Stamping:** Every overlay MUST be a real AI image-edit of that exact hero's bare base, preserving the ~28–34px Octopath/FF6 pixel grid, iconic 2px vertical slit eyes, snug proportions, and unchanged arms/hands (**strictly 2 hands total**).
- **Accessory-Specific Art Discipline (matching `PIDG-5` signature refs):**
  - **`one-ring`:** Plain gold ring on a fine dark/silver chain necklace hanging centered at the collar/upper chest (matching `frodo/accessory__one-ring.png`). On bearded heroes (`gimli`, `gandalf`), the chain/ring must rest visibly over the upper chest/beard without covering the 2px eyes or mouth area.
  - **`sam-backpack`:** Rolled bedroll ends peeking symmetrically behind both shoulders with brown leather shoulder straps down the front chest/vest (matching `sam/accessory__sam-backpack.png`). Straps must stay crisp over cloaks/mail in z-order (`accessory` draws after `body`) without covering hair, beards, or faces.
  - **`horn-of-gondor`:** Great curved ivory war-horn banded with silver slung at the viewer's-right hip on a thin diagonal leather baldric across the chest (matching `boromir/accessory__horn-of-gondor.png`), keeping **both hands untouched and empty at sides** (strictly 2 hands total).
  - **Z-Order Spot Checks:** Spot-check prototypes and representative batches stacked with `body` cloaks/mail (`elven-cloak`, `gondor-mail`, `grey-cloak`) and `weapon` overlays so there is zero clipping or ghost hand overlap.
- **Step 1 — 3 Cross-Race Prototype Iterations First (Wait for `@davispidgeon81` Sign-Off):**
  Generate and extract **3 representative prototype overlays first** before touching the remaining 27:
  1. `gandalf` + `one-ring` *(Wizard w/ full beard — verifies gold ring & chain readability over beard/grey robe)*
  2. `aragorn` + `sam-backpack` *(Man — verifies wider-shoulder bedroll silhouette & straps, plus layering over `gondor-mail`)*
  3. `arwen` + `horn-of-gondor` *(Elf w/ long hair — verifies diagonal baldric & hip horn clear of hair with 2 untouched hands)*
  Render a crisp PNG preview strip (`bare` vs `equipped` + `body`-combo spot-checks), upload directly to `PIDG-14` via `prepare_file_upload` + `upload_linear_image.py`, mark `t2` as `waiting_approval`, and pause for `@davispidgeon81`'s explicit visual approval.
- **Step 2 — Quota-Resilient Batching (Remaining 27 Overlays After Sign-Off):**
  Generate the remaining 27 overlays in small atomic batches (4–5 overlays per task/commit), verifying every composite with `read_file` before committing. If `image-generator` hits HTTP 429 (`RESOURCE_EXHAUSTED`), commit completed verified assets and write `resumeAfter` (UTC ISO-8601) into `pipeline/active/PIDG-14.json`.

## 5. Atomic Checkpointed Tasks (Post-Approval)
1. **`t1` — Code, Tests & QA Script:** Update `shared/collectables.ts`, `shared/collectables.test.ts`, `api/loadout.test.ts`, `api/character.test.ts`, `src/components/Loadout.test.tsx`, and `scripts/make-qa-md.py`. Run `npm test` + `npm run build` and commit.
2. **`t2` — Visual Prototype Gate (`waiting_approval`):** Generate & extract 3 prototype overlays (`gandalf/accessory__one-ring.png`, `aragorn/accessory__sam-backpack.png`, `arwen/accessory__horn-of-gondor.png`), upload preview strip PNG to `PIDG-14`, and request `@davispidgeon81` visual sign-off.
3. **`t3` — `one-ring` Batch A (5):** `sam`, `aragorn`, `legolas`, `gimli`, `boromir` (verify & commit).
4. **`t4` — `one-ring` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
5. **`t5` — `sam-backpack` Batch A (5):** `frodo`, `legolas`, `gimli`, `gandalf`, `boromir` (verify & commit).
6. **`t6` — `sam-backpack` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
7. **`t7` — `horn-of-gondor` Batch A (5):** `frodo`, `sam`, `aragorn`, `legolas`, `gimli` (verify & commit).
8. **`t8` — `horn-of-gondor` Batch B (4):** `gandalf`, `merry`, `pippin`, `eowyn` (verify & commit).
9. **`t9` — QA Matrix, Release Notes Gate, Stage Preview & Handoff:** Run `python3 scripts/make-qa-md.py` (`30/30` new `PIDG-14`, `33/33` base Accessory, `44/44` total Accessory, `50` deferred), `npm test`, and `npm run build`; push `release/next-release`; point `fellowship-run-stage.vercel.app` to the Stage preview deployment; prepend newest-first `ReleaseNoteEntry` in `shared/release-notes.ts` + compressed Stage screenshot(s) in `public/releases/` (per `PIDG-31` gate); upload QA sheet PNGs to `PIDG-14`; mark `t10` `waiting_approval` and transition `PIDG-14` → `pipeline:ready-for-qa`.
10. **`t10` — Production Ship (`waiting_approval`, gated on `pipeline:ship`):** Merge `release/next-release` → `main`, verify Production deployment (`https://fellowship-run.vercel.app`), confirm **What's New** & `/admin` → **Release Push** entry, rotate `Next Release` milestone, and transition `PIDG-14` → `pipeline:released`.

## 6. Verification Plan & Stage QA Checklist
- **Automated Checks:** `npm test` (all Vitest suites green, including `shared/release-notes.test.ts`), `npm run build` (`tsc -b && vite build`), and `python3 scripts/make-qa-md.py` (`30/30` `PIDG-14` new, `33/33` base Accessory, `44/44` total Accessory including `rudolph-nose`, `50` deferred, `0` missing).
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage Preview → Demo Login → Player Card → **Gear Up** → **Accessory**.
  2. Confirm **The One Ring**, **Sam's Pack**, and **Horn of Gondor** are all selectable across multiple heroes (e.g., Gandalf with One Ring, Aragorn with Sam's Pack, Arwen with Horn of Gondor, Gimli with Horn of Gondor), while non-signature **Weapon** items stay `"Coming soon"`.
  3. Confirm accessories sit cleanly with beards/hair/cloaks (`Body` + `Accessory` combos), **strictly 2 hands total** on `horn-of-gondor`, hero-switch carryover works, reload persists, and map markers render cleanly.
  4. Verify the new entry appears in **Settings → What's New** (with screenshot) and is selectable in `/admin` → **Release Push**.
