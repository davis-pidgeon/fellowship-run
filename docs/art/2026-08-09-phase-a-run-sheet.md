# Phase A Run Sheet — recreate the 11 base sprites + 2 masks, then run the overlay batch

**Companion to:** `docs/art/2026-08-08-image-generation-playbook.md`
**Goal:** produce overlay-ready base sprites and the worn-slot masks, then generate the item overlays with `scripts/gen-overlays.ts`.

Do these in order. Phase A (bases + masks) is manual in the ChatGPT app. Phase B (overlays) is the script you run.

---

## 0. The frozen blocks (paste into every base prompt)

**STYLE PREAMBLE**
```
Painterly storybook game-sprite of a Lord of the Rings–style character. Clean crisp
edges, subtle cel shading, muted earthy Tolkien palette, flat soft even front lighting,
NO cast ground shadow. 1024x1024, transparent background.
```

**CANVAS/POSE BLOCK**
```
Full body head-to-feet, 3/4 view facing screen-left, neutral standing A-pose with arms
slightly away from the torso and the RIGHT hand relaxed and clear of the body. Feet flat
and level, resting on the bottom-center baseline with a little headroom above. Character
centered horizontally. No weapon or held object unless stated.
```

> The "right hand clear of the body" bit is what lets a weapon overlay sit cleanly later. Keep it in every prompt.

---

## 1. Phase A — the 11 base sprites

**Method:** In the ChatGPT app, upload the character's CURRENT sprite (`public/sprites/{key}.png`) as an identity reference, then paste `STYLE PREAMBLE` + the hero line below + `CANVAS/POSE BLOCK`. Save the result to `public/sprites/{key}.png` (overwrite).

**Do Aragorn FIRST and keep it as the style anchor.** For every hero after Aragorn, ALSO attach your finished Aragorn image and add: *"Match the rendering style of the second attached image."* This is what keeps all 11 coherent.

| # | key | Hero line (paste after STYLE PREAMBLE) |
|---|---|---|
| 1 | `aragorn` | Redraw this exact character — Aragorn, a weathered human ranger: shoulder-length dark hair, stubble, worn leather-and-cloth ranger garb in browns and greens, no crown, no weapon drawn — keeping their identity and colors, in the standard pose below. |
| 2 | `frodo` | Redraw this exact character — Frodo, a young hobbit: curly brown hair, bare feet, a simple waistcoat and traveling cloak, kind youthful face — keeping identity and colors, in the standard pose below. |
| 3 | `sam` | Redraw this exact character — Samwise, a stout sandy-haired hobbit: rounder face, plain earth-toned hobbit clothes, sturdy and earnest — keeping identity and colors, in the standard pose below. |
| 4 | `legolas` | Redraw this exact character — Legolas, a fair Sindarin elf: long straight blond hair, slender build, greens and greys of a woodland archer, no bow drawn — keeping identity and colors, in the standard pose below. |
| 5 | `gimli` | Redraw this exact character — Gimli, a stocky red-bearded dwarf: elaborate braided beard, heavy dwarven clothing and pauldrons, broad and short — keeping identity and colors, in the standard pose below. |
| 6 | `gandalf` | Redraw this exact character — Gandalf the Grey, an old wizard: long grey hair and beard, grey robes, kindly weathered face, no hat and no staff (those are separate items) — keeping identity and colors, in the standard pose below. |
| 7 | `boromir` | Redraw this exact character — Boromir, a proud human warrior of Gondor: shoulder-length brown hair, bracers and a tunic with subtle white-tree motifs, strong build, no weapon drawn — keeping identity and colors, in the standard pose below. |
| 8 | `merry` | Redraw this exact character — Meriadoc, a hobbit: tousled brown hair, traveling clothes and cloak, a shade taller and bolder than Frodo — keeping identity and colors, in the standard pose below. |
| 9 | `pippin` | Redraw this exact character — Peregrin, the youngest hobbit: light curly hair, boyish face, traveling clothes and cloak — keeping identity and colors, in the standard pose below. |
| 10 | `arwen` | Redraw this exact character — Arwen, a noble half-elven woman: long dark hair, a flowing elven gown in deep blues/greys, graceful, no weapon — keeping identity and colors, in the standard pose below. |
| 11 | `eowyn` | Redraw this exact character — Éowyn, a shieldmaiden of Rohan: long blonde hair, a pale riding dress or light Rohan garb, resolute — keeping identity and colors, in the standard pose below. |

**After all 11:** run the existing normalizer so race sizing/baseline stays consistent:
```
python3 scripts/normalize-sprites.py
```
Then eyeball all 11 in a row — heights stepped by race, feet aligned, one coherent style. Regenerate any outlier before moving on.

---

## 2. Phase A — the 2 worn-slot masks (one-time)

`gpt-image-1` edit masks: a PNG the **same size as the base (1024×1024)** where the region to edit is **fully transparent (alpha 0)** and everything else is **opaque**. Because every base now shares the standard frame, ONE mask per slot works for all characters.

Make these once in any image editor (start from a fully opaque 1024×1024 fill, then erase to transparent over the region):

- `public/collectables/masks/head.png` — transparent hole over the **head** area (roughly the top-center, about y≈120–340), opaque elsewhere.
- `public/collectables/masks/body.png` — transparent hole over the **torso** area (roughly center, about y≈320–640), opaque elsewhere.

These are approximate; refine after seeing the first batch. If a mask file is absent the script still runs — it just generates that worn item without the mask constraint (rougher). Weapon / accessory / mount slots use **no** mask.

---

## 3. Phase B — run the overlay batch (you run this)

Once the bases (and ideally the masks) are in place:

```
# 1. install the SDK (kept out of the repo's package.json on purpose)
npm i -D openai

# 2. run the batch with YOUR key (make sure you have image-generation credit)
OPENAI_API_KEY=sk-...yourkey... npx tsx scripts/gen-overlays.ts
```

- It walks all 11 heroes × the 14 wardrobe items and writes `public/collectables/overlays/{char}/{slot}__{item}.png`.
- **Resumable:** it skips files that already exist, so you can stop/re-run freely and only regenerate what you delete.
- **Throttled + retries on 429.** Expect ~150 images; budget a few dollars and some minutes.
- Costs money on YOUR OpenAI account — this is the metered step.

## 4. QA the batch

```
npx tsx scripts/make-contact-sheet.ts
open public/collectables/contact-sheet.html
```
Check each character on the checkerboard: gear lands in the right place, no floating/clipping, consistent scale/lighting, clean edges (no white halo). Delete and re-run rejects. Then load the app and confirm heroes wear their gear on the map, player card, gallery, and reveal.

## 5. Icons (optional, later)

Gallery/loadout icons (`/collectables/icons/{key}.png`) can be auto-cropped from the overlays or generated individually. Not required to ship — missing icons fall back to text. (`gen-overlays.ts` leaves an icon TODO.)
