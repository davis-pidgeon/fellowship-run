# Image Generation Playbook — Characters & Wearable Overlays

**Date:** 2026-08-08
**Companion to:** `docs/superpowers/specs/2026-08-08-collectables-unlockables-design.md`
**Goal:** Generate every base character + wearable overlay + gallery icon
consistently and efficiently with OpenAI image models.

---

## 0. TL;DR — the workflow in one breath

1. **Lock the look** once: a canvas spec + a style-anchor image + a reusable
   prompt preamble.
2. **Recreate the 11 base sprites** to that spec (hand-iterated in the ChatGPT app
   — quality matters, low volume).
3. **Author overlays by *editing the base*** (`images.edit` with the base as the
   input image + a slot mask) so every overlay is pixel-aligned to that character
   — done at scale by a **batch script** over `shared/collectables.ts`.
4. **Derive silhouettes and most icons for free** (CSS filter / auto-crop) — don't
   generate what you can compute.
5. **QA on a contact sheet** that composites base + overlays before committing.

Model: **`gpt-image-1`** — it's the one that supports transparent backgrounds
(`background:"transparent"`, `output_format:"png"`). gpt-image-2 does **not** do
transparency, so it's out for this work.

---

## 1. The canvas spec (the single most important thing)

Every image — base and overlay — is generated to the **same fixed frame** so
overlays drop straight onto bases with no per-image alignment. Put this in every
prompt.

- **Canvas:** 1024×1024, square, transparent background, PNG.
- **Facing:** 3/4 view, facing screen-left (match the current marker sprites).
- **Framing:** full body, head-to-feet visible. **Feet rest on a fixed baseline
  at y ≈ 960** (bottom-center). Small headroom above the tallest race.
- **Pose:** neutral standing A-pose — arms held slightly away from the torso,
  weapon hand (character's right) relaxed and *clear of the body* so a weapon
  overlay has room. Feet flat and level.
- **Scale by race:** keep the existing race heights (hobbit < dwarf < man/elf <
  wizard). The base sprite carries the size; overlays inherit it because they're
  authored against that character's base.
- **Lighting:** flat, soft, even, front-lit. **No cast ground shadow** (it breaks
  layering and the map look). Consistent light direction across everything.
- **Style:** one adjective set, reused verbatim everywhere — e.g. *"painterly
  storybook game-sprite, clean crisp edges, subtle cel shading, muted Tolkien-
  earthy palette."* Whatever you pick, freeze the wording.

> **Why a fixed hand-clear A-pose matters:** it's what lets a single weapon/
> accessory overlay sit correctly without redrawing the arm. The current sprites
> have varied poses — that's exactly why the spec calls for recreating the 11.

---

## 2. Reusable prompt building blocks

Keep these as constants; compose them. `{{...}}` are fill-ins.

### 2a. STYLE PREAMBLE (prepend to every prompt)
```
Painterly storybook game-sprite of a Lord of the Rings–style character.
Clean crisp edges, subtle cel shading, muted earthy Tolkien palette, flat soft
even front lighting, NO cast ground shadow. 1024x1024, transparent background.
```

### 2b. CANVAS/POSE BLOCK (append to every BASE prompt)
```
Full body head-to-feet, 3/4 view facing screen-left, neutral standing A-pose with
arms slightly away from the torso and the right hand relaxed and clear of the body.
Feet flat and level, resting on the bottom-center baseline with a little headroom
above. Character centered horizontally.
```

### 2c. OVERLAY DISCIPLINE BLOCK (append to every OVERLAY prompt)
```
Draw ONLY the item described — do NOT draw the character, body, skin, or face.
Everything except the item must be fully transparent. Keep the exact same 1024x1024
frame, scale, and alignment as the attached reference character so the item overlays
perfectly on top of it. Match the reference's lighting and style.
```

---

## 3. Phase A — recreate the 11 base sprites

**Volume:** 11 (+ each new hero later). **Do these by hand in the ChatGPT app**
— low count, high quality bar, sets the style anchor everything else references.

**Method (per hero):** upload the *current* sprite as an identity reference, then:

```
{{STYLE PREAMBLE}}
Redraw this exact character — {{Aragorn: a weathered human ranger, shoulder-length
dark hair, stubble, worn leather-and-cloth ranger garb, no weapon drawn}} — keeping
their identity and colors, but in the standard pose below.
{{CANVAS/POSE BLOCK}}
```

- Do **Aragorn (a "man") first** and treat its output as the **style anchor**.
  Attach that anchor image alongside the reference in every subsequent hero prompt:
  *"Match the rendering style of the second attached image."* This is what keeps
  all 11 coherent.
- Save as `public/sprites/{characterKey}.png`. Run `scripts/normalize-sprites.py`
  as today (race sizing / baseline).
- **QA:** drop all 11 onto one row — heights stepped by race, feet aligned, same
  style, same light. Fix outliers before moving on.

---

## 4. Phase B — wearable overlays (the volume, via script)

Every overlay is generated by **editing that character's base**, so alignment is
automatic. Two slot classes need slightly different handling:

| Class | Slots | Method | Isolation |
|---|---|---|---|
| **Held / ridden** | weapon, mount, most accessories | edit base, no mask (item occupies its own region) | crop to item bbox |
| **Worn-on-body** | head, body, some accessories | edit base **with a slot mask** over head/torso | mask constrains the edit region |

### 4a. Held-item prompt (e.g. weapon)
Input image = the character's base. Prompt:
```
{{STYLE PREAMBLE}}
{{OVERLAY DISCIPLINE BLOCK}}
The item: {{Andúril, a long straight steel longsword with a crossguard}}, positioned
exactly as if held point-up in the character's RIGHT hand, angled naturally along the
forearm, at the hand position shown in the reference.
```

### 4b. Worn-item prompt (e.g. head) — with a mask
Input image = base; **mask** = PNG same size, transparent over the head region only.
Prompt:
```
{{STYLE PREAMBLE}}
{{OVERLAY DISCIPLINE BLOCK}}
The item: {{a wide-brimmed pointed grey wizard hat}}, sized and angled to sit
correctly on the character's head at the position shown, tilted to match the head.
```
The mask keeps the model editing only the head area; combined with the "draw ONLY
the item" instruction, the result is a clean, aligned head overlay.

### 4c. Mount (the pose exception — see spec §3a)
A ridden mount changes the pose. Recommended: generate a **mounted base variant**
per *mountable* hero (not every hero rides), then that variant's own weapon/head
overlays target the seated pose:
```
{{STYLE PREAMBLE}}
Redraw {{this character}} SEATED astride {{Brego, a bay horse}}, both fully visible,
same 3/4 facing-left view, feet/hooves on the bottom-center baseline. Keep the
character's identity and colors.
{{but render the whole character+mount — this is a variant BASE, not an overlay}}
```
Store mounted variants as their own base (`{characterKey}__mounted.png`) that the
compositor swaps to when a mount is equipped.

### 4d. Naming (maps 1:1 to the catalog, so the script is trivial)
```
public/sprites/{characterKey}.png                       # base rig
public/sprites/{characterKey}__mounted.png              # mounted variant (if any)
public/collectables/overlays/{characterKey}/{slot}__{itemKey}.png
public/collectables/icons/{itemKey}.png                 # gallery/loadout icon
public/collectables/masks/{slot}.png                    # reusable per-slot masks
```

---

## 5. Phase C — the batch script (efficiency for ~150+ overlays)

Generate the long tail with a Node script that walks `shared/collectables.ts`, so
you never hand-drive the ChatGPT UI for volume. Sketch:

```ts
// scripts/gen-overlays.ts  (run with: OPENAI_API_KEY=… npx tsx scripts/gen-overlays.ts)
import OpenAI from "openai";
import fs from "node:fs";
import { CHARACTERS } from "../shared/characters.js";
import { COLLECTABLES } from "../shared/collectables.js";

const client = new OpenAI();
const STYLE = `...preamble...`;
const DISCIPLINE = `...overlay discipline...`;
const WORN = new Set(["head", "body"]);

for (const ch of CHARACTERS) {
  const base = fs.readFileSync(`public/sprites/${ch.key}.png`);
  for (const item of COLLECTABLES.filter(c => c.kind === "item")) {
    const out = `public/collectables/overlays/${ch.key}/${item.slot}__${item.key}.png`;
    if (fs.existsSync(out)) continue;                    // resumable — skip done work
    const images = [await toFile(base, "base.png")];
    const mask = WORN.has(item.slot!) ? await toFile(
      fs.readFileSync(`public/collectables/masks/${item.slot}.png`), "mask.png") : undefined;
    const res = await client.images.edit({
      model: "gpt-image-1",
      image: images,
      mask,                                              // only for worn slots
      prompt: `${STYLE}\n${DISCIPLINE}\nThe item: ${item.promptDesc}, ${item.promptPlacement}.`,
      size: "1024x1024",
      background: "transparent",
    });
    fs.mkdirSync(`public/collectables/overlays/${ch.key}`, { recursive: true });
    fs.writeFileSync(out, Buffer.from(res.data[0].b64_json!, "base64"));
    console.log("✓", out);
  }
}
```

Add two fields to each **item** in the catalog to feed the script:
`promptDesc` (what the item *is*) and `promptPlacement` (where it sits on the
character). That keeps art direction in the same single source of truth as
everything else.

**Efficiency notes:**
- **Resumable:** skip files that exist → safe to re-run after failures.
- **Throttle:** small concurrency (e.g. 3) + retry on 429; image calls are slow.
- **Cost:** ~150–200 images is a small, one-off spend; batch off-peak, review, and
  only regenerate the rejects.
- **Not every item on every character:** gate with an optional
  `item.appliesTo?: CharacterKey[]` (or per-race) so you don't pay for combos you
  won't ship.

---

## 6. Don't generate what you can compute

- **Locked silhouettes:** render the base with CSS `filter: brightness(0)` (or a
  dark tint) at runtime. **No silhouette art needed.**
- **Gallery/loadout icons:** for most items, auto-crop the overlay to its bounding
  box and downscale → the icon. Only hand-make an icon when the auto-crop reads
  poorly. Script this alongside overlay generation.
- **Map vs card:** one composite asset, two render sizes. No separate map art.

---

## 7. QA checklist (before committing any batch)

Build a throwaway **contact-sheet HTML page** that, for each character, stacks
`base + one-of-each-slot overlay` at the real z-order
(`mount · base · body · head · weapon · accessory`). Check:

- [ ] Transparent background (view on a checkerboard).
- [ ] Item lands in the right place on the base — no floating, no clipping.
- [ ] Consistent scale + lighting + style with the base.
- [ ] Silhouette test: `brightness(0)` still reads as the character.
- [ ] Z-order correct when several slots are equipped together.
- [ ] Edge cleanliness (no white halo from background removal).

I can generate this contact sheet for you as part of implementation.

---

## 8. Suggested order of operations

1. Freeze §1 canvas spec + §2 prompt blocks. Pick the style adjectives.
2. Phase A: Aragorn anchor → remaining 10 bases → normalize → QA row.
3. Decide the launch **item list** + which slots/characters each applies to; fill
   `promptDesc` / `promptPlacement` in `shared/collectables.ts`.
4. Paint the reusable **slot masks** (head, body) once — same for all characters.
5. Phase B/C: run `gen-overlays.ts`; review on the contact sheet; regenerate
   rejects only.
6. Auto-derive icons; wire everything to `CharacterFigure`.

**Two tools I can build for you when we implement:** (a) the `gen-overlays.ts`
batch/icon script, and (b) the QA contact-sheet page.
