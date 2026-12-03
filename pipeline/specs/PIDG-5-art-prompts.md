# PIDG-5 Golden-Standard Art Prompt Recipe (Locked)

Every fresh background pipeline session MUST follow these exact verified prompt templates so every hero and AI-edited overlay matches the approved Golden-Standard Aragorn (`public/sprites/_orig/aragorn.png`) and Original Gandalf (`git show main:public/sprites/gandalf.png`).

---

## 1. Golden-Standard Bare Hero Base Prompt Template
Always attach BOTH:
1. Locked bare style anchor: `/Users/courtneyeaglepidgeon/Claude Code/Running/public/sprites/_orig/aragorn.png`
2. Original character identity reference (extract via `git show main:public/sprites/<hero>.png` to a temp file before generating, plus `main:public/sprites/gandalf.png` as the second golden-standard reference).

```text
Generate a 16-bit SNES / Octopath Traveler / Final Fantasy VI HD-2D pixel-art RPG character sprite of <HERO_NAME> (bare base — NO cloak, NO sword/weapon, NO hat/helm, NO backpack/horn) on a PURE SOLID WHITE (#FFFFFF) background with NO shadow, NO floor, NO scenery, NO border, and NO text.

GOLDEN STANDARD STYLE REFERENCES — MATCH THIS EXACT ART STYLE 1:1:
1. <PATH_TO_ARAGORN_ANCHOR> (exact coarse ~28-34px pixel grid, moody shading, bare empty-handed stance)
2. <PATH_TO_ORIGINAL_HERO_FROM_MAIN> (keep this character's identity, hair color, outfit colors, and charm)
3. <PATH_TO_ORIGINAL_GANDALF_FROM_MAIN> (golden-standard dark-fantasy pixel dithering and proportions)

CRITICAL PIXEL-ART DNA (STRICT):
- Exact coarse retro pixel resolution: roughly ~28-34 chunky visible sprite pixels tall (BIG chunky pixel blocks — NOT high-res micro-pixels!).
- Iconic FF6 / Octopath RPG face: simple soulful minimalist pixel face — ONLY two vertical dark pixel slit eyes (2px tall dark brown/black eyes with warm pale skin highlights, NO white cartoon sclera, NO drawn eyebrows, NO cartoon nose or smiling mouth!).
- Compact, grounded stocky silhouette: head sits snugly into the shoulders (no skinny neck!), sturdy boots/bare hobbit feet planted flat.
- Moody, rich Tolkien pixel shading: muted earthy dark-fantasy colors with rich pixel-by-pixel dithering (NOT flat bright cartoon blocks!).
- Crisp dark pixel outline matching the anchors.
- Bare base: NO cloak/cape, NO weapon/staff/bow/axe, NO hat/helmet, NO horn/backpack. Both hands sturdy and empty at sides slightly clear of hips.
- NO cast ground shadow, NO glow, centered horizontally on a pure solid white (#FFFFFF) 2:3 portrait canvas with generous white margin all around.
```

After generating each bare hero:
1. Cut out white background: `python3 scripts/cutout-white-bg.py <generated.jpg> public/sprites/_orig/<hero>.png`
2. Normalize onto 512×768 race-scaled frame: `python3 scripts/normalize-sprites.py`
3. Visually inspect the cutout with `read_file` BEFORE committing — reject and regenerate any hero that drifts into tall/narrow mannequin proportions or cartoon sclera eyes!

---

## 2. Real AI Image-Edited Overlay Prompt Template (NEVER Sticker-Stamp!)
For each `(hero, item)` overlay, edit THAT EXACT HERO'S bare base (`public/sprites/_orig/<hero>.png` composited onto a pure solid white background, or its original white-bg source):

```text
EDIT the attached exact 16-bit pixel-art <HERO_NAME> base sprite (<PATH_TO_HERO_WHITE_BG_BASE>) to equip ONLY ONE item:
- **<ITEM_NAME>:** <ITEM_DESCRIPTION_AND_PLACEMENT>

STRICT EDIT DISCIPLINE:
- Keep the character's EXACT position, scale, face, 2px vertical RPG eyes, hair, boots, coarse ~30px 16-bit pixel grid, moody Octopath/FF6 shading, and PURE SOLID WHITE (#FFFFFF) background 100% IDENTICAL to the attached base sprite!
- Cloaks MUST drape over shoulders and flow BEHIND the body and legs (leaving front tunic/chest AND any beard/chin/face clearly visible — NEVER a flat front apron, and NEVER drape a collar/clasp over a beard or face!).
- **Hand-Anchor Rule (STRICT — Zero Extra Hands):** Keep BOTH arms and hands in their EXACT bare-base hanging positions at the sides/hips! NEVER raise, bend, or extend a new arm/hand — because overlays layer ON TOP of the untouched bare base sprite (`public/sprites/<hero>.png`), moving an arm leaves the original hanging hand visible underneath (causing 2–3 hands!). Instead, grip any held weapon or staff (`gandalf-staff`, `anduril`, `legolas-bow`, etc.) directly inside the hero's existing hanging hand right at hip level (just like `frodo/weapon__sting` and `gimli/weapon__gimli-axe`). **Important for `gandalf-staff`:** do NOT attach `main:public/sprites/gandalf.png` as a pose reference for the staff edit (the old `main` Gandalf sprite held its arm higher at belt height, which causes the editor to move the hand up and leave a duplicate lower hand). Keep Gandalf's grey sleeve full-length and BOTH hands at the exact same lower hip y-level below his belt (do NOT bend the elbow or shorten the sleeve). IMPORTANT: 3 upright/vertical attempts all bent the hand up to belt height — do NOT prompt for upright/vertical; instead prompt for a ~25-30° DIAGONAL tilt (mirroring `gimli/weapon__gimli-axe.png`) with the crystal crown up-left clear of his head and the shaft passing diagonally down-right across his lower robe straight through his bottom hip fist (1-shot, no retry loops). Attach ONLY Gandalf's bare white-bg base + `icons/gandalf-staff.png` + white-bg `gimli+axe` composite ref.
- Hats/helms MUST fit snugly and proportionally to the hero's head (matching `gimli/head__dwarven-helm` or `main:public/sprites/gandalf.png` proportions — NEVER oversized/giant!), sitting cleanly ABOVE the eyes so the hero's exact 2px vertical eyes remain fully visible.
- Accessories (horn slung on a leather baldric/strap at the hip keeping BOTH hands empty and unchanged at sides, one ring on chain at collar, backpack behind shoulders with straps & bedroll peeking over shoulders) MUST integrate naturally without covering the face or adding/moving hands.
- NO cast ground shadow, NO border, NO text.
```

After generating each AI-edited image:
1. Cut out white background: `python3 scripts/cutout-white-bg.py <edited.jpg> /tmp/edit_<hero>_<item>.png`
2. Extract pixel-locked transparent 512×768 overlay diff:
   `python3 scripts/extract-overlay-diff.py public/sprites/_orig/<hero>.png /tmp/edit_<hero>_<item>.png <race> public/collectables/overlays/<hero>/<slot>__<item>.png`
3. Visually verify the composite preview (`docs/qa-previews/<hero>/<slot>__<item>.png` via `read_file`) BEFORE committing — confirm **strictly 2 hands total** (no ghost/duplicate base hand) and zero cardboard-apron overlap, run `python3 scripts/make-qa-md.py` to refresh `docs/wearables-qa.md` + `docs/qa-previews/`, and upload batch QA sheets directly into a Linear comment on `PIDG-5` via `prepare_file_upload` + `upload_linear_image.py`!

---

## 3. Quota Discipline
- If `image-generator` returns HTTP 429 (`RESOURCE_EXHAUSTED` with reset duration), immediately commit all completed & verified assets, update `pipeline/active/PIDG-5.json` setting `resumeAfter` on the next pending task to `now + reset_duration + 3 minutes`, set `cadence.json` to `quiet`, post a short progress comment on `PIDG-5`, and exit cleanly so `heartbeat.py` auto-resumes with zero wasted tokens!
