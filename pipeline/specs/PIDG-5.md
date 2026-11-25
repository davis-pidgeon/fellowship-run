# THE-5: Finish & Ship Collectables & Wearable Gear — Release Spec

- **Linear Issue:** https://linear.app/the-pidgeons/issue/THE-5/finish-and-ship-collectables-and-wearable-gear-running-080826
- **Linear Spec Doc:** https://linear.app/the-pidgeons/document/collectables-and-wearable-gear-running-080826-release-spec-draft-f445496af414
- **Branch:** `running-080826` (31 commits ahead of `main`)
- **Status:** `pipeline:spec-review` (awaiting `@davispidgeon81` approval)

## Decisions Locked In
- **Art:** Gemini generates all 11 base sprites, 14 item icons, and wearable overlays via Antigravity `image-generator` (using existing sprites in `public/sprites/` for inspiration while elevating/unifying the painterly storybook Tolkien style).
- **Stage & Prod:** Full Supabase MCP plugin + Vercel CLI pipeline (`plnfdfszuzomoumowasz` for Stage, `qdwuzvztnzxtouowjmjx` for Prod; Prod strictly gated on `pipeline:ship`).

## Atomic Checkpointed Build Tasks
1. **Task 1 — Style Anchor & First 4 Base Sprites:** `aragorn` (anchor), `frodo`, `sam`, `gandalf` (1024x1024 transparent painterly 3/4 A-pose, right hand clear). Commit.
2. **Task 2 — Remaining 7 Base Sprites + Normalization:** `legolas`, `gimli`, `boromir`, `merry`, `pippin`, `arwen`, `eowyn`; run `python3 scripts/normalize-sprites.py`. Commit.
3. **Task 3 — 14 Wardrobe Item Icons:** All 14 launch item icons under `public/collectables/icons/{key}.png`. Commit.
4. **Task 4 — Default Loadout Overlays (Signature Gear):** Generate signature default-loadout overlays for all 11 heroes; contact-sheet QA & commit.
5. **Task 5 — Universal Overlays Batch 1 (`aragorn`, `frodo`, `sam`, `gandalf`):** Generate remaining item overlays; contact-sheet QA & commit.
6. **Task 6 — Universal Overlays Batch 2 (`legolas`, `gimli`, `boromir`, `merry`):** Generate remaining item overlays; contact-sheet QA & commit.
7. **Task 7 — Universal Overlays Batch 3 (`pippin`, `arwen`, `eowyn`):** Generate remaining item overlays; full contact sheet QA (`npx tsx scripts/make-contact-sheet.ts`); commit.
8. **Task 8 — Stage Migration, Backfill & QA Prep:** Apply `0007_collectables.sql` to Stage Supabase (`plnfdfszuzomoumowasz`), run `scripts/backfill-unlocks.ts`, run `npm test` + `npm run build`, deploy Vercel Preview, move to `pipeline:ready-for-qa`.
9. **Task 9 — Prod Promotion & Merge (Gated on `pipeline:ship`):** Apply `0007_collectables.sql` to Prod (`qdwuzvztnzxtouowjmjx`), backfill Prod users, `vercel --prod`, merge `running-080826` → `main`, move to `pipeline:released`.
