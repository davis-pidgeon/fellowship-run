# PIDG-5: Finish & Ship Collectables & Wearable Gear — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/PIDG-5/finish-and-ship-collectables-and-wearable-gear-running-080826
- **Linear Spec Doc:** https://linear.app/the-pidgeons/document/collectables-and-wearable-gear-running-080826-release-spec-draft-f445496af414
- **Branch:** `running-080826`
- **Status:** `pipeline:building` (scoped to **Signature Base Gear Only** per `@davispidgeon81` on `2026-12-01`)

## Decisions Locked In
- **Scope (`2026-12-01` @davispidgeon81):** Launch `PIDG-5` with **each hero's signature base gear only** (**20** `DEFAULT_LOADOUTS` overlays + all **14** Armory icons), enforcing signature-only equipping in `Loadout.tsx`, `validateLoadout`, hero switching (`api/character.ts`), and `api/me.ts`, while keeping `0007_collectables.sql` and the universal layer architecture intact.
- **Weekly Follow-Up Releases (134 remaining cross-character overlays):**
  - `PIDG-12` — Wearables Weekly 1/5: Universal Cloaks & Armor (24 overlays)
  - `PIDG-13` — Wearables Weekly 2/5: Universal Helms & Hats (30 overlays)
  - `PIDG-14` — Wearables Weekly 3/5: Universal Accessories — Ring, Pack & Horn (30 overlays)
  - `PIDG-15` — Wearables Weekly 4/5: Universal Blades & Elven Bow (30 overlays)
  - `PIDG-16` — Wearables Weekly 5/5: Universal Staff & Battle Axe (20 overlays)
- **Art:** Golden-Standard ~28–34px Octopath/FF6 HD-2D pixel grid matching `public/sprites/_orig/aragorn.png` and `git show main:public/sprites/gandalf.png` (`pipeline/specs/PIDG-5-art-prompts.md`). 14/14 Armory icons (`gs3`) and 15/20 signature overlays complete (`frodo`, `sam`, `aragorn`, `legolas`, `gimli`, `arwen` default loadouts + `gandalf` hat/cloak + `boromir` gondor-mail); remaining 5 overlays paused for image-gen 5h quota reset (`2026-12-03T21:10:00Z`). Per `@davispidgeon81` (`2026-12-03`), finish the remaining 5 overlays first incorporating Hand-Anchor discipline (strictly 2 hands total), proportional snugly-fitted helms/hats, and clean collar clearance below chin/beard; defer polishing `gandalf/head__gandalf-hat` (oversized), `gandalf/body__grey-cloak` (covers beard), `aragorn/weapon__anduril` (2 right hands), and `legolas/weapon__legolas-bow` (3 hands total) until after `20/20` (`gs5_polish`) if quota capacity permits.
- **Stage & Prod:** Full Supabase + Vercel pipeline (`plnfdfszuzomoumowasz` for Stage, `qdwuzvztnzxtouowjmjx` for Prod; Prod strictly gated on `pipeline:ship`).

## Atomic Checkpointed Build Tasks
1. **`gs0` (done):** Golden-Standard Aragorn bare base + 3 AI-edited gear iterations approved by `@davispidgeon81`, `scripts/extract-overlay-diff.py` ready.
2. **`gs1` (done):** 5 bare hero bases (`frodo`, `sam`, `gandalf`, `gimli`, `legolas`) cut out & normalized.
3. **`gs2` (done):** Remaining 5 bare hero bases (`boromir`, `merry`, `pippin`, `arwen`, `eowyn`) cut out & normalized (11/11 complete).
4. **`gs_scope` (done):** Scope `Loadout.tsx`, `validateLoadout`, `api/character.ts` hero switch pruning, `api/me.ts`, and `scripts/make-qa-md.py` to each hero's signature base gear only; update unit tests (`npm test` + `npm run build` green).
5. **`gs3` (done):** All 14 Golden-Standard Armory item icons (`public/collectables/icons/*.png`) generated, cut out, and normalized (`7266d71`).
6. **`gs4` (in_progress, 15/20 done, `resumeAfter: 2026-12-03T21:10:00Z`):** Generate the remaining **5 signature default-loadout overlays** (`gandalf/weapon__gandalf-staff`, `boromir/accessory__horn-of-gondor`, `merry/body__elven-cloak`, `pippin/body__elven-cloak`, `eowyn/head__rohan-helm`) via real AI image-edit + `scripts/extract-overlay-diff.py` using the Hand-Anchor Rule (`strictly 2 hands total`), proportional helm sizing, and clean collar clearance; run `python3 scripts/make-qa-md.py` and upload QA showcase PNGs to `PIDG-5`. Commit.
7. **`gs5_polish` (pending, optional post-20/20 if capacity permits):** Only after `gs4` finishes `20/20`, regenerate `gandalf/head__gandalf-hat` (smaller snug proportions), `gandalf/body__grey-cloak` (leaving white beard uncovered), `aragorn/weapon__anduril`, and `legolas/weapon__legolas-bow` (gripping at hip hand, strictly 2 hands total), if image-gen capacity remains.
8. **`gs6` (pending):** Apply `0007_collectables.sql` to Stage Supabase (`plnfdfszuzomoumowasz`), run `scripts/backfill-unlocks.ts`, verify `npm test` + `npm run build`, push `running-080826`, verify Vercel Stage Preview, upload final QA sheet to `PIDG-5`, and move to `pipeline:ready-for-qa`.
9. **`gs7` (waiting_approval — Gated on `pipeline:ship`):** Apply `0007_collectables.sql` to Prod (`qdwuzvztnzxtouowjmjx`), backfill Prod users, `vercel --prod`, merge `running-080826` → `main`, move to `pipeline:released`.
