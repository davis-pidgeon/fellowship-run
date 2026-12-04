# PIDG-5: Finish & Ship Collectables & Wearable Gear — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-5/finish-and-ship-collectables-and-wearable-gear-running-080826
- **Linear Spec Doc:** https://linear.app/the-pidgeons/document/collectables-and-wearable-gear-running-080826-release-spec-draft-f445496af414
- **Branch:** `main` (merged from `running-080826`)
- **Status:** `pipeline:released` (scoped to **Signature Base Gear Only** per `@davispidgeon81` on `2026-12-01`; shipped to Production `2026-12-03`)

## Decisions Locked In
- **Scope (`2026-12-01` @davispidgeon81):** Launch `PIDG-5` with **each hero's signature base gear only** (**20** `DEFAULT_LOADOUTS` overlays + all **14** Armory icons), enforcing signature-only equipping in `Loadout.tsx`, `validateLoadout`, hero switching (`api/character.ts`), and `api/me.ts`, while keeping `0007_collectables.sql` and the universal layer architecture intact.
- **UI & Default Loadout Refinement (`2026-12-03` @davispidgeon81):**
  - Retire the wrapped 5th `Wearables` tab so `Stats · Achievements · Collection · Sayings` stays on one clean row.
  - Add **`Gear Up`** / **`✓ Done`** pill button on the `Stats` tab anchoring the Hero Stage while swapping KPIs for the customizer tray.
  - Use **Option C + Option B hybrid** hero switching: `◀ Hero Name ▶` arrows under the sprite, plus tapping the hero's name opens Option B's horizontal scrollable 11-hero strip.
  - Display **all owned base items** (all 14 items) grouped by slot (`Weapon`, `Head`, `Body`, `Accessory`) with slot filter pills (`All · Weapon · Head · Body · Acc.`), interactive tap-to-toggle cards for the active hero's signature gear, and grayed-out **`Coming soon`** cards for items not yet available on that hero.
  - Equip each existing user & newly selected hero with their hero's `defaultLoadoutFor(chosen_character)` by default.
- **Weekly Follow-Up Releases (134 remaining cross-character overlays):**
  - `PIDG-12` — Wearables Weekly 1/5: Universal Cloaks & Armor (24 overlays)
  - `PIDG-13` — Wearables Weekly 2/5: Universal Helms & Hats (30 overlays)
  - `PIDG-14` — Wearables Weekly 3/5: Universal Accessories — Ring, Pack & Horn (30 overlays)
  - `PIDG-15` — Wearables Weekly 4/5: Universal Blades & Elven Bow (30 overlays)
  - `PIDG-16` — Wearables Weekly 5/5: Universal Staff & Battle Axe (20 overlays)
- **Art:** Golden-Standard ~28–34px Octopath/FF6 HD-2D pixel grid matching `public/sprites/_orig/aragorn.png` and `git show main:public/sprites/gandalf.png` (`pipeline/specs/PIDG-5-art-prompts.md`). 14/14 Armory icons (`gs3`), **20/20** signature overlays (`gs4`), and all 4 `gs5_polish` fixes (`gandalf/head__gandalf-hat` compact fit, `gandalf/body__grey-cloak` beard-clear drape, `aragorn/weapon__anduril` hip-grip, `legolas/weapon__legolas-bow` diagonal hip-grip) are complete. Next: Stage DB migration, backfill, Vercel Preview verification & QA handoff (`gs6`).
- **Stage & Prod:** Full Supabase + Vercel pipeline (`plnfdfszuzomoumowasz` for Stage, `qdwuzvztnzxtouowjmjx` for Prod; Prod strictly gated on `pipeline:ship`).

## Atomic Checkpointed Build Tasks
1. **`gs0` (done):** Golden-Standard Aragorn bare base + 3 AI-edited gear iterations approved by `@davispidgeon81`, `scripts/extract-overlay-diff.py` ready.
2. **`gs1` (done):** 5 bare hero bases (`frodo`, `sam`, `gandalf`, `gimli`, `legolas`) cut out & normalized.
3. **`gs2` (done):** Remaining 5 bare hero bases (`boromir`, `merry`, `pippin`, `arwen`, `eowyn`) cut out & normalized (11/11 complete).
4. **`gs_scope` (done):** Scope `Loadout.tsx`, `validateLoadout`, `api/character.ts` hero switch pruning, `api/me.ts`, and `scripts/make-qa-md.py` to each hero's signature base gear only; update unit tests (`npm test` + `npm run build` green).
5. **`gs3` (done):** All 14 Golden-Standard Armory item icons (`public/collectables/icons/*.png`) generated, cut out, and normalized (`7266d71`).
6. **`gs4` (done, 20/20):** All 20 signature default-loadout overlays complete (`gandalf/weapon__gandalf-staff` finished via ~20° diagonal hip-anchor AI edit + `scripts/extract-overlay-diff.py`, strictly 2 hands total). `docs/wearables-qa.md` and `docs/qa-previews/` refreshed.
7. **`gs5_polish` (done):** Regenerated `gandalf/head__gandalf-hat` (compact snug fit), `gandalf/body__grey-cloak` (open-front drape leaving white beard 100% uncovered), `aragorn/weapon__anduril` (hip-fist grip, strictly 2 hands), and `legolas/weapon__legolas-bow` (diagonal hip-fist grip, strictly 2 hands). Refreshed `docs/wearables-qa.md` and `docs/qa-previews/`.
8. **`gs6` (done):** `0007_collectables.sql` verified on Stage Supabase (`plnfdfszuzomoumowasz`) + `scripts/backfill-unlocks.ts` executed cleanly, `npm test` (`40/40` files, `222/222` tests) + `npm run build` green, pushed to `origin/running-080826`, Stage Preview live and API-verified at `https://fellowship-cnu73i4hp-fellowship81.vercel.app`, final QA gallery uploaded to `PIDG-5`, moved to `pipeline:ready-for-qa`.
9. **`gs8_default_loadouts` (done):** Initial character selection and `scripts/backfill-unlocks.ts` default empty `equipped_items` to `defaultLoadoutFor(chosen_character)`; Stage users backfilled.
10. **`gs9_gear_up_ui` (done):** Option C + B hybrid `Gear Up` player-card customizer (`◀ Hero ▶` + tap hero name for hero strip, slot filter pills, slot-grouped visual item grid with `"Coming soon"` grayed cards, `Wearables` tab retired).
11. **`gs10_stage_qa` (done):** All 4 Stage users verified backfilled with `defaultLoadoutFor`, `npm test` (`41/41` files, `227/227` tests) & `npm run build` green, pushed `running-080826` (`2fcf454`), live Stage Preview (`https://fellowship-qzs2t0vev-fellowship81.vercel.app` / `https://fellowship-run-git-running-080826-fellowship81.vercel.app`) Playwright-verified (4-tab row, `Gear Up`, `◀ Hero ▾ ▶` + 11-hero strip, slot filters + `Coming soon` cards, live `POST /api/character` + `POST /api/character?kind=loadout` persistence), mobile QA triptych uploaded to `PIDG-5`, transitioned to `pipeline:ready-for-qa`.
12. **`gs7` (done — Shipped `2026-12-03`):** Applied `0007_collectables.sql` to Prod (`qdwuzvztnzxtouowjmjx`), backfilled all 17 Prod users (including default `equipped_items`), merged `running-080826` → `main`, deployed to Production (`https://fellowship-run.vercel.app`), moved to `pipeline:released`.
