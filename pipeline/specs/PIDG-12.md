# PIDG-12: Wearables Weekly 1/5: Universal Cloaks & Armor (24 overlays) — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-12/wearables-weekly-15-universal-cloaks-and-armor-24-overlays
- **Project:** Fellowship Run (`P-PIDG-1`)
- **Requester / Approver:** `@davispidgeon81`
- **Target Train:** `Fellowship Run → Next Release` (new shared release branch off `main` once approved)

## 1. Goal & User-Visible Behavior
Make all 3 **Body** slot items — **Lórien Elven Cloak** (`elven-cloak`), **Gondor Mail** (`gondor-mail`), and **Grey Wizard Cloak** (`grey-cloak`) — universally wearable across **all 11 Fellowship heroes** (33 total body overlays = 9 existing signature overlays from `PIDG-5` + 24 new real AI-edited overlays).

- **Gear Up Customizer (`Loadout.tsx`):** Every hero sees `3 available · 3 total` under the **Body** section and can tap to equip/unequip any of the 3 cloaks & armor sets instead of seeing `"Coming soon"`. Non-signature items in **Weapon**, **Head**, and **Accessory** remain `"Coming soon"` until weekly releases `PIDG-13`–`PIDG-16`.
- **Signature Default Loadouts Preserved:** `DEFAULT_LOADOUTS` does **not** change — selecting a hero for the first time (or switching heroes with empty/incompatible slots) still equips that hero's signature default loadout (`frodo` → `elven-cloak`, `aragorn` → `gondor-mail`, `gandalf` → `grey-cloak`, `gimli`/`eowyn` → bare body by default).
- **Hero-Switch Carryover:** When switching between heroes in `Gear Up`, any equipped Body item (`elven-cloak`, `gondor-mail`, or `grey-cloak`) stays equipped on the newly selected hero via `resolveLoadoutOnCharacterSelect`.
- **Live Map & Player Card Rendering:** Both `CharacterFigure` (Player Card / Picker) and `composeFigure` (Leaflet map markers) automatically render `/collectables/overlays/<hero>/body__<item>.png` in z-order (`mount → base → body → head → weapon → accessory`).

## 2. Scope & Non-Goals
### In Scope — 24 New Real AI-Edited Body Overlays (512×768 transparent PNG)
- **`elven-cloak` (5 new):** `aragorn` (`man`), `gimli` (`dwarf`), `gandalf` (`wizard`), `boromir` (`man`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `frodo`, `sam`, `legolas`, `merry`, `pippin`, `arwen`)*
- **`gondor-mail` (9 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `legolas` (`elf`), `gimli` (`dwarf`), `gandalf` (`wizard`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `aragorn`, `boromir`)*
- **`grey-cloak` (10 new):** `frodo` (`hobbit`), `sam` (`hobbit`), `aragorn` (`man`), `legolas` (`elf`), `gimli` (`dwarf`), `boromir` (`man`), `merry` (`hobbit`), `pippin` (`hobbit`), `arwen` (`elf`), `eowyn` (`man`)
  *(already complete from `PIDG-5`: `gandalf`)*

### In Scope — Code, Tests & QA Tooling
- `shared/collectables.ts`: allow `elven-cloak`, `gondor-mail`, and `grey-cloak` across all 11 valid heroes in `isItemWearableBy`.
- `shared/collectables.test.ts`, `api/loadout.test.ts`, `api/character.test.ts`, `src/components/Loadout.test.tsx`: update and expand unit tests for universal Body wearability, validation, hero-switch carryover, and `Loadout` cards.
- `scripts/make-qa-md.py`, `docs/wearables-qa.md`, `docs/qa-previews/**`: track universal `PIDG-12` items separately from deferred `PIDG-13`–`PIDG-16` items and regenerate per-hero QA previews + strips (`33/33` Body ready).

### Out of Scope / Non-Goals
- Weapon, Head, and Accessory cross-character overlays (`PIDG-13`–`PIDG-16`, `110` remaining overlays).
- Database migrations or backfill scripts (none needed: `0007_collectables.sql` already stores `users.equipped_items` JSONB, and all 3 body items already have `tier: "default"`, `unlock: { type: "free" }`).
- New serverless functions or crons (Vercel Hobby stays at **12/12** functions and **2/2** crons).
- Modifying `DEFAULT_LOADOUTS` or using flat PNG sticker-stamping.

## 3. Technical Design
- **Catalog & Validation (`shared/collectables.ts`):**
  - Add `const UNIVERSAL_ITEMS = new Set<string>(["elven-cloak", "gondor-mail", "grey-cloak"]);`.
  - Update `isItemWearableBy(characterKey, itemKey)` to verify `characterKey` is a valid hero in `CHARACTERS` (or `collectableByKey(characterKey)?.kind === "character"`) and return `true` when `UNIVERSAL_ITEMS.has(itemKey)` OR `Object.values(defaultLoadoutFor(characterKey)).includes(itemKey)`.
  - Existing API paths (`api/_lib/loadout.ts`, `api/character.ts`, `api/me.ts`) and UI (`src/components/Loadout.tsx`) delegate directly to `isItemWearableBy` / `filterLoadoutForCharacter`, so zero endpoint changes are needed.
  - Note on `api/character.test.ts`: the existing `resolveLoadoutOnCharacterSelect("gandalf", "aragorn", { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" })` assertion will be updated so `body: "grey-cloak"` carries over across heroes while `weapon` falls back to `anduril` and `head` is pruned.
- **Database Migrations (Stage & Prod):** None required.
- **Asset Generation Pipeline (`pipeline/specs/PIDG-5-art-prompts.md`):**
  - Input base per `(hero, item)`: `public/sprites/_orig/<hero>.png` composited onto pure `#FFFFFF`, edited via `image-generator` with `public/collectables/icons/<item>.png` + the locked Golden-Standard body overlay reference (`frodo/body__elven-cloak.png`, `aragorn/body__gondor-mail.png`, or `gandalf/body__grey-cloak.png`) and `public/sprites/_orig/aragorn.png` / `main:public/sprites/gandalf.png` style anchors.
  - Post-processing per asset: `python3 scripts/cutout-white-bg.py` → `python3 scripts/extract-overlay-diff.py public/sprites/_orig/<hero>.png <cutout.png> <race> public/collectables/overlays/<hero>/body__<item>.png` → composite inspection via `read_file`.
- **QA Matrix (`scripts/make-qa-md.py`):**
  - Add `UNIVERSAL_ITEMS = {"elven-cloak", "gondor-mail", "grey-cloak"}` so `docs/wearables-qa.md` reports `PIDG-12 Universal Body` readiness (`33/33`) cleanly apart from `PIDG-13`–`PIDG-16` deferred items (`110` remaining).

## 4. Visual Sign-Off Plan (STRICT — Prototype Gate Before Batching)
- **Zero Sticker-Stamping:** Every overlay MUST be a real AI image-edit of that exact hero's bare base, preserving the ~28–34px Octopath/FF6 pixel grid, 2px vertical slit eyes, and exact unmoved hip-level arms/hands (**strictly 2 hands total**).
- **Body-Specific Art Discipline:**
  - **Cloaks (`elven-cloak`, `grey-cloak`):** Open-front shoulder drape flowing behind body/legs; must part cleanly **below/behind beards** (`gimli`, `gandalf`) and frame long hair (`arwen`, `eowyn`) without covering the face or turning into a flat front apron.
  - **Armor (`gondor-mail`):** Steel chainmail sleeves/hauberk + dark White-Tree tabard fitted naturally to each hero's torso/race scale (`hobbit` stocky compact frame, `dwarf` broad frame below beard, `man`/`elf`/`wizard` full frame) while keeping bare hands unchanged at hip positions.
- **Step 1 — 3 Prototype Iterations First (Wait for `@davispidgeon81` Sign-Off):**
  - All 11 bare hero bases (`public/sprites/_orig/<hero>.png`) and 3 Armory icons are already locked from `PIDG-5`.
  - Generate and extract **3 representative cross-race prototype overlays first** before touching the other 21:
    1. `gimli` + `grey-cloak` *(Dwarf w/ long beard — verifies clean beard clearance)*
    2. `eowyn` + `elven-cloak` *(Human Shieldmaiden w/ long hair — verifies open-front drape)*
    3. `frodo` + `gondor-mail` *(Hobbit — verifies chainmail + White-Tree tabard scaling on compact frame)*
  - Render a crisp PNG preview strip (`bare` vs `equipped` composites), upload directly to Linear via `prepare_file_upload` + `upload_linear_image.py`, mark the gate `waiting_approval`, and pause for `@davispidgeon81`'s explicit visual approval.
- **Step 2 — Quota-Resilient Batching (Remaining 21 Overlays After Sign-Off):**
  - Generate remaining 21 overlays in small atomic batches (4–5 overlays per task/commit), visually verifying every composite before committing. If `image-generator` hits HTTP 429 (`RESOURCE_EXHAUSTED`), commit completed assets and record `resumeAfter` in `pipeline/active/PIDG-12.json`.

## 5. Atomic Checkpointed Tasks (Post-Approval)
1. **`t1` — Code, Tests & QA Script:** Update `shared/collectables.ts`, unit tests (`shared/collectables.test.ts`, `api/loadout.test.ts`, `api/character.test.ts`, `src/components/Loadout.test.tsx`), and `scripts/make-qa-md.py`. Run `npm test` + `npm run build` and commit.
2. **`t2` — Visual Prototype Gate (`waiting_approval`):** Generate & extract 3 prototype overlays (`gimli/body__grey-cloak.png`, `eowyn/body__elven-cloak.png`, `frodo/body__gondor-mail.png`), render preview PNG, upload to `PIDG-12`, and request `@davispidgeon81` visual sign-off.
3. **`t3` — Remaining `elven-cloak` (4):** `aragorn`, `gimli`, `gandalf`, `boromir` (verify composites & commit).
4. **`t4` — `gondor-mail` Batch A (4):** `sam`, `legolas`, `gimli`, `gandalf` (verify composites & commit).
5. **`t5` — `gondor-mail` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify composites & commit).
6. **`t6` — `grey-cloak` Batch A (5):** `frodo`, `sam`, `aragorn`, `legolas`, `boromir` (verify composites & commit).
7. **`t7` — `grey-cloak` Batch B (4):** `merry`, `pippin`, `arwen`, `eowyn` (verify composites & commit).
8. **`t8` — QA Matrix, Stage Preview Verification & Handoff:** Run `python3 scripts/make-qa-md.py` (`33/33` Body ready), `npm test`, and `npm run build`; push release branch; verify on Vercel Stage Preview (`Gear Up` → `Body` filter, equipping across heroes, map render); upload composite QA sheet PNGs to Linear; move `PIDG-12` → `pipeline:ready-for-qa`.
9. **`t9` — Production Ship (`waiting_approval`, gated on `pipeline:ship`):** Merge release branch → `main`, verify Production deployment (`https://fellowship-run.vercel.app`), rotate `Next Release` milestone, move `PIDG-12` → `pipeline:released`.

## 6. Verification Plan & Stage QA Checklist
- **Automated Checks:** `npm test` (all Vitest suites green) + `npm run build` (`tsc -b && vite build`) + `python3 scripts/make-qa-md.py` (`33/33` Body overlays, `0` missing).
- **Stage QA Checklist (for `@davispidgeon81`):**
  1. Open Stage Preview → tap Demo Login → open your Player Card → tap **Gear Up** → tap **Body**.
  2. Verify **Lórien Elven Cloak**, **Gondor Mail**, and **Grey Wizard Cloak** all show as selectable (`3 available · 3 total`) across multiple heroes (e.g., Gimli, Frodo, Éowyn, Aragorn), while non-signature Weapon/Head/Accessory items stay `"Coming soon"`.
  3. Equip a newly unlocked cloak/armor on a hero (e.g., Gimli in `Grey Wizard Cloak`, Frodo in `Gondor Mail`), verify clean layering (beard/face unobstructed, strictly 2 hands), switch heroes to confirm Body gear carries over, reload to confirm persistence, and check the Map marker.
