// scripts/make-contact-sheet.ts
// QA contact-sheet generator: writes a static HTML page that, for every
// character, stacks the base sprite + one sample overlay per slot (at the
// real z-order) on a checkerboard background, so an operator can eyeball
// overlay alignment before committing an art batch. Missing overlay PNGs
// (all of them, until scripts/gen-overlays.ts has run) just hide themselves
// via onerror — the page still renders the bare heroes.
//
// Only writes a file — no network, no DB. Safe to run any time.
// Run: npx tsx scripts/make-contact-sheet.ts
import fs from "node:fs";
import path from "node:path";
import { CHARACTERS } from "../shared/characters.js";
import { COLLECTABLES, type Slot } from "../shared/collectables.js";

// Back-to-front layer z-order — mirrors src/lib/figure.ts SLOT_Z / figureLayers.
// Inlined here (rather than importing figure.ts) because figure.ts pulls in a
// type from ../api-client, which complicates plain `npx tsx` module resolution
// for a standalone script; this convention is otherwise a straight copy.
const SLOT_Z: Slot[] = ["mount", "body", "head", "weapon", "accessory"];

function overlaySrc(characterKey: string, slot: Slot, itemKey: string): string {
  return `/collectables/overlays/${characterKey}/${slot}__${itemKey}.png`;
}

// One sample item per slot, picked from the item collectables (kind === "item").
const sampleItemBySlot: Partial<Record<Slot, string>> = {};
for (const slot of SLOT_Z) {
  const item = COLLECTABLES.find((c) => c.kind === "item" && c.slot === slot);
  if (item) sampleItemBySlot[slot] = item.key;
}

function figureHtml(characterKey: string, sprite: string): string {
  const layers: string[] = [];

  // mount sits behind the base
  const mountItem = sampleItemBySlot.mount;
  if (mountItem) {
    layers.push(
      `<img class="figure-layer" src="${overlaySrc(characterKey, "mount", mountItem)}" alt="" onerror="this.style.display='none'">`,
    );
  }

  // base sprite — defines the box, never expected to 404
  layers.push(`<img class="figure-layer figure-base" src="${sprite}" alt="${characterKey}">`);

  // body, head, weapon, accessory — front-of-base overlays, in z-order
  for (const slot of ["body", "head", "weapon", "accessory"] as Slot[]) {
    const item = sampleItemBySlot[slot];
    if (!item) continue;
    layers.push(
      `<img class="figure-layer" src="${overlaySrc(characterKey, slot, item)}" alt="" onerror="this.style.display='none'">`,
    );
  }

  return `<span class="char-figure">${layers.join("")}</span>`;
}

const cards = CHARACTERS.map((c) => {
  const slotLabels = SLOT_Z
    .filter((s) => sampleItemBySlot[s])
    .map((s) => `${s}=${sampleItemBySlot[s]}`)
    .join(", ");
  return `
    <div class="card">
      <div class="checker">${figureHtml(c.key, c.sprite)}</div>
      <div class="caption">${c.name}</div>
      <div class="slots">${slotLabels}</div>
    </div>`;
}).join("\n");

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Contact Sheet — Overlay QA</title>
<style>
  body { background: #1b1610; color: #e8dcc0; font-family: system-ui, sans-serif; margin: 0; padding: 24px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  p.sub { color: #a89876; font-size: 13px; margin: 0 0 20px; }
  .grid { display: flex; flex-wrap: wrap; gap: 16px; }
  .card { border: 1px solid #4a3f2c; border-radius: 6px; padding: 10px; background: #241d14; width: 168px; }
  .caption { text-align: center; margin-top: 8px; font-size: 13px; }
  .slots { text-align: center; margin-top: 2px; font-size: 10px; color: #8a7a5a; line-height: 1.3; }

  /* Checkerboard background so PNG transparency is visible. */
  .checker {
    width: 128px;
    height: 192px;
    margin: 0 auto;
    background-color: #3a3a3a;
    background-image:
      linear-gradient(45deg, #555 25%, transparent 25%),
      linear-gradient(-45deg, #555 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #555 75%),
      linear-gradient(-45deg, transparent 75%, #555 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Same layering approach as src/components/CharacterFigure.tsx: a
     positioned container with a DEFINITE size, base sets the box, overlays
     are absolutely positioned at 100%x100% on top of it. */
  .char-figure { position: relative; display: inline-block; width: 128px; height: 192px; }
  .figure-layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; }
  .figure-base { position: relative; }
</style>
</head>
<body>
<h1>Overlay Contact Sheet</h1>
<p class="sub">One sample item per slot, real z-order (mount, base, body, head, weapon, accessory). Missing overlay art hides itself — bare heroes still render.</p>
<div class="grid">
${cards}
</div>
</body>
</html>
`;

const outDir = path.join(process.cwd(), "public", "collectables");
const outFile = path.join(outDir, "contact-sheet.html");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html);
console.log(`Wrote ${outFile} (${CHARACTERS.length} characters)`);
