# PIDG-13: Wearables Weekly 2/5: Universal Helms & Hats (30 overlays) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-13/wearables-weekly-25-universal-helms-and-hats-30-overlays
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (shared `release/next-release` branch off `main` once approved)

## 1. Goal & User-Visible Behavior
Make all 3 **Head** slot base items — **Grey Wizard Hat** (`gandalf-hat`), **Dwarven Helm** (`dwarven-helm`), and **Rohan Helm** (`rohan-helm`) — universally wearable across **all 11 Fellowship heroes** (`33/33` universal Head overlays = `3` existing signature overlays from `PIDG-5` + `30` new real AI-edited overlays; alongside the `11/11` `santa-hat` seasonal overlays already shipped in `PIDG-27`).

- **Gear Up Customizer (`src/components/Loadout.tsx`):** Every hero sees `3 available · 4 total` (with `santa-hat` unlocked or active in December; `3 available · 3 total` off-season if `santa-hat` is unearned) under **Head** and can tap to equip or unequip any of the 3 base helms/hats instead of seeing `"Coming soon"`. Non-signature items in **Weapon** and **Accessory** remain `"Coming soon"` until weekly releases `PIDG-14`–`PIDG-16`.
- **Signature Default Loadouts Preserved:** `DEFAULT_LOADOUTS` does **not** change — selecting a hero for the first time (or switching with empty/incompatible slots) still equips that hero's signature defaults (`gandalf` → `gandalf-hat`, `gimli` → `dwarven-helm`, `eowyn` → `rohan-helm`; all other heroes stay bare-headed by default).
- **Hero-Switch Carryover:** When switching between heroes in **Gear Up**, any equipped Head item (`gandalf-hat`, `dwarven-helm`, or `rohan-helm`) stays equipped on the newly selected hero via `resolveLoadoutOnCharacterSelect`.
- **Live Map & Player Card Rendering:** Both `CharacterFigure` (Player Card / Picker) and `composeFigure` (Leaflet map markers) automatically render `/collectables/overlays/<hero>/head__<item>.png` in z-order (`mount → base → body → head → weapon → accessory`).

## 2. Scope & Non-Goals
### In Scope — 30 New Real AI-Edited Head Overlays (`512×768` transparent PNG)
- **`gandalf-hat` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `gandalf`)*
- **`dwarven-helm` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `gimli`)*
- **`rohan-helm` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`)
  *(already complete from `PIDG-5`: `eowyn`)*

### In Scope — Code, Tests, QA Tooling & Release Notes
- `shared/collectables.ts`: add `"gandalf-hat"`, `"dwarven-helm"`, and `"rohan-helm"` to `UNIVERSAL_ITEMS` and update the `isItemWearableBy` doc comment.
- `shared/collectables.test.ts`: assert universal Head wearability across heroes, update `itemsForCharacterInSlot("gandalf", "head")` to `["gandalf-hat", "dwarven-helm", "rohan-helm", "santa-hat"]`, and verify `filterLoadoutForCharacter` retains cross-hero Head items.
- `api/loadout.test.ts`: add validation assertions confirming universal Head items are accepted on any valid hero (and still rejected for `null` / unknown heroes).
- `api/character.test.ts`: update `resolveLoadoutOnCharacterSelect("gandalf", "aragorn", { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" })` so `head: "gandalf-hat"` and `body: "grey-cloak"` carry over while `weapon` falls back to `"anduril"`.
- `src/components/Loadout.test.tsx`: assert **Head** displays `3 available · 4 total` (in active Christmas mode) with all 3 base helms/hats enabled across heroes.
- `scripts/make-qa-md.py`, `docs/wearables-qa.md`, `docs/qa-previews/**`: track `PIDG-13` Universal Head overlays (`30` new / `33` total base Head) separately from `PIDG-12` (`24` new / `33` total Body), `PIDG-27` (`44` Holiday), and deferred `PIDG-14`–`PIDG-16` (`80` remaining across `198` total combos); regenerate per-hero strips and QA matrix.
- `shared/release-notes.ts` + `public/releases/`: prepend a newest-first `ReleaseNoteEntry` (with compressed Stage PNG screenshot(s)) per the mandatory `PIDG-31` pre-QA **Release Notes & Release Push Gate**.

### Out of Scope / Non-Goals
- Cross-character Weapon and Accessory overlays (`PIDG-14`–`PIDG-16`, `80` remaining overlays).
- Database migrations or backfills (none needed: `0007_collectables.sql` already stores `users.equipped_items` JSONB, and all 3 Head items are already `tier: "default"`, `unlock: { type: "free" }`).
- New serverless functions or crons (Vercel Hobby remains at **12/12** functions and **2/2** crons).
- Modifying `DEFAULT_LOADOUTS`, regenerating `santa-hat` overlays (`PIDG-27`), or flat PNG sticker-stamping.

## 3. Technical Design
- **Catalog & Validation (`shared/collectables.ts`):**
  - Extend `UNIVERSAL_ITEMS` to include `"gandalf-hat"`, `"dwarven-helm"`, and `"rohan-helm"`.
  - No API or UI logic changes are needed because `api/_lib/loadout.ts`, `api/character.ts`, `api/me.ts`, and `src/components/Loadout.tsx` already delegate to `isItemWearableBy` / `filterLoadoutForCharacter`.
- **Database Migrations (Stage & Prod):** None required.
- **Asset Generation Pipeline (`pipeline/specs/PIDG-5-art-prompts.md`):**
  - All 11 bare hero bases (`public/sprites/_orig/<hero>.png`), all 3 Armory icons (`public/collectables/icons/{gandalf-hat,dwarven-helm,rohan-helm}.png`), and all 3 signature overlays are already verified and present.
  - Edit each hero's pure white-bg bare base via `image-generator` attaching the matching Armory icon + locked signature overlay ref (`gandalf/head__gandalf-hat.png`, `gimli/head__dwarven-helm.png`, or `eowyn/head__rohan-helm.png`) + style anchors (`public/sprites/_orig/aragorn.png`, `main:public/sprites/gandalf.png`).
  - Post-process every overlay: `python3 scripts/cutout-white-bg.py` → `python3 scripts/extract-overlay-diff.py public/sprites/_orig/<hero>.png <cutout.png> <race> public/collectables/overlays/<hero>/head__<item>.png` → inspect composite preview via `read_file`.
- **QA Matrix Accounting (`scripts/make-qa-md.py`):**
  - `198` total combos (`11 × 18`) = `20` signature (`PIDG-5`) + `24` universal Body new (`PIDG-12`) + `30` universal Head new (`PIDG-13`) + `44` holiday (`PIDG-27`) + `80` deferred (`PIDG-14`–`PIDG-16`).

## 4. Visual Sign-Off Plan (STRICT — Prototype Gate Before Batching)
- **Zero Sticker-Stamping:** Every overlay MUST be a real AI image-edit of that exact hero's bare base, preserving the ~28–34px Octopath/FF6 pixel grid, iconic 2px vertical slit eyes, snug proportions, and unchanged arms/hands (**strictly 2 hands total**).
- **Head-Specific Art Discipline:**
  - Hats and helms must fit **snugly and proportionally** to each hero's head (matching `main:public/sprites/gandalf.png`, `gimli/head__dwarven-helm.png`, and `eowyn/head__rohan-helm.png` — never oversized/floating), sitting cleanly **above the 2px vertical slit eyes** so eyes, beards, and faces remain fully readable.
  - Hair interaction: long hair (`arwen`, `eowyn`, `legolas`) frames naturally below/behind brims and cheekguards; hobbit curls tuck snugly; beards (`gimli`, `gandalf`) stay completely unobstructed.
  - Check **cloaked/body combo readability** during spot-check QA (ensure headpieces layer crisply over `elven-cloak`, `gondor-mail`, and `grey-cloak` in z-order).
- **Step 1 — 3 Prototype Iterations First (Wait for `@davispidgeon81` Sign-Off):**
  Generate and extract **3 representative cross-race prototype overlays first** before touching the remaining 27:
  1. `gimli` + `gandalf-hat` *(Dwarf w/ full beard — verifies snug wizard-hat brim clear of eyes & beard)*
  2. `frodo` + `dwarven-helm` *(Hobbit — verifies ornate iron dwarven helm scaled onto compact frame)*
  3. `arwen` + `rohan-helm` *(Elf w/ long hair — verifies horsehair-crested helm framing long hair & 2px eyes)*
  Render a crisp PNG preview strip (`bare` vs `equipped` composites), upload directly to `PIDG-13` via `prepare_file_upload` + `upload_linear_image.py`, mark `t2` as `waiting_approval`, and pause for `@davispidgeon81`'s explicit visual approval.
- **Step 2 — Quota-Resilient Batching (Remaining 27 Overlays After Sign-Off):**
  Generate the remaining 27 overlays in small atomic batches (4–5 overlays per task/commit), verifying every composite with `read_file` before committing. If `image-generator` hits HTTP 429 (`RESOURCE_EXHAUSTED`), commit completed verified assets and write `resumeAfter` (UTC ISO-8601) into `pipeline/active/PIDG-13.json`.

## 5. Atomic Checkpointed Tasks (Post-Approval)
1. **`t1` — Code, Tests & QA Script:** Update `shared/collectables.ts`, `shared/collectables.test.ts`, `api/loadout.test.ts`, `api/character.test.ts`, `src/components/Loadout.test.tsx`, and `scripts/make-qa-md.py`. Run `npm test` + `npm run build` and commit.
2. **`t2` — Visual Prototype Gate (`waiting_approval`):** Generate & extract 3 prototype overlays (`gimli/head__gandalf-hat.png`, `frodo/head__dwarven-helm.png`, `arwen/head__rohan-helm.png`), upload preview strip PNG to `PIDG-13`, and request `@davispidgeon81` visual sign-off.
3. **`t3` — `gandalf-hat` Batch A (5):** `frodo`, `sam`, `aragorn`, `legolas`, `boromir` (verify & commit).
4. **`t4` — `gandalf-hat` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
5. **`t5` — `dwarven-helm` Batch A (5):** `sam`, `aragorn`, `legolas`, `gandalf`, `boromir` (verify & commit).
6. **`t6` — `dwarven-helm` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify & commit).
7. **`t7` — `rohan-helm` Batch A (5):** `frodo`, `sam`, `aragorn`, `legolas`, `gimli` (verify & commit).
8. **`t8` — `rohan-helm` Batch B (4):** `gandalf`, `boromir`, `merry`, `pippin` (verify & commit).
9. **`t9` — QA Matrix, Release Notes Gate, Stage Preview & Handoff:** Run `python3 scripts/make-qa-md.py` (`30/30` new `PIDG-13`, `33/33` universal Head ready, `80` deferred), `npm test`, and `npm run build`; push `release/next-release`; point `fellowship-run-stage.vercel.app` to the Stage preview deployment; prepend newest-first `ReleaseNoteEntry` in `shared/release-notes.ts` + compressed Stage screenshot(s) in `public/releases/` (per `PIDG-31` gate); upload QA sheet PNGs to `PIDG-13`; mark `t10` `waiting_approval` and transition `PIDG-13` → `pipeline:ready-for-qa`.
10. **`t10` — Production Ship (`waiting_approval`, gated on `pipeline:ship`):** Merge `release/next-release` → `main`, verify Production deployment (`https://fellowship-run.vercel.app`), confirm **What's New** & `/admin` → **Release Push** entry, rotate `Next Release` milestone, and transition `PIDG-13` → `pipeline:released`.

## 6. Verification Plan & Stage QA Checklist
- **Automated Checks:** `npm test` (all Vitest suites green, including `shared/release-notes.test.ts`), `npm run build` (`tsc -b && vite build`), and `python3 scripts/make-qa-md.py` (`30/30` `PIDG-13` new, `33/33` base Head, `44/44` total Head including `santa-hat`, `0` missing).
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage Preview → Demo Login → Player Card → **Gear Up** → **Head**.
  2. Confirm **Grey Wizard Hat**, **Dwarven Helm**, and **Rohan Helm** are all selectable across multiple heroes (e.g., Gimli in Grey Wizard Hat, Frodo in Dwarven Helm, Arwen in Rohan Helm, Gandalf in Rohan Helm), while non-signature **Weapon** and **Accessory** items stay `"Coming soon"`.
  3. Confirm hats/helms sit cleanly above the 2px eyes with beards and hair unobstructed, switch heroes to verify Head gear carries over, reload to verify persistence, and check the Map marker + `Body` cloak combo layering.
  4. Verify the new entry appears in **Settings → What's New** (with screenshot) and is selectable in `/admin` → **Release Push**.
