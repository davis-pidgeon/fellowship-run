// scripts/gen-overlays.ts
// One-time OPERATOR script: batch-generates per-character item overlays via the
// OpenAI Images edit API (gpt-image-1). Walks CHARACTERS × item COLLECTABLES,
// edits each character's base sprite (with a per-slot mask for worn slots), and
// writes public/collectables/overlays/{char}/{slot}__{item}.png.
//
// Prerequisite: npm i -D openai
// Run:          OPENAI_API_KEY=… npx tsx scripts/gen-overlays.ts
//
// Resumable: existing output files are skipped, so re-running after a partial
// failure only fills in what's missing. Not part of the app build — scripts/ is
// excluded from tsconfig's `include`, so this file is never typechecked or
// bundled by `npm run build`.
import OpenAI, { toFile } from "openai";
import fs from "node:fs";
import { CHARACTERS } from "../shared/characters.js";
import { COLLECTABLES, type Slot } from "../shared/collectables.js";
import type { CharacterKey } from "../shared/types.js";

const client = new OpenAI();

// §2a — STYLE PREAMBLE (playbook §2, prepend to every prompt).
const STYLE = `Painterly storybook game-sprite of a Lord of the Rings–style character.
Clean crisp edges, subtle cel shading, muted earthy Tolkien palette, flat soft
even front lighting, NO cast ground shadow. 1024x1024, transparent background.`;

// §2c — OVERLAY DISCIPLINE BLOCK (playbook §2, append to every overlay prompt).
const DISCIPLINE = `Draw ONLY the item described — do NOT draw the character, body, skin, or face.
Everything except the item must be fully transparent. Keep the exact same 1024x1024
frame, scale, and alignment as the attached reference character so the item overlays
perfectly on top of it. Match the reference's lighting and style.`;

// Worn-on-body slots need a mask so the edit is constrained to that region
// (playbook §4, table in §4). Held/ridden slots (weapon, mount, accessory) are
// edited without a mask — the item occupies its own region of the frame.
const WORN = new Set<Slot>(["head", "body"]);

const MAX_RETRIES = 5;
const RETRY_BASE_MS = 2000;
const THROTTLE_MS = 500; // small delay between calls, in addition to retry backoff

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Calls `client.images.edit` with retry-on-429 and a short exponential backoff.
async function editWithRetry(
  params: Parameters<typeof client.images.edit>[0],
): ReturnType<typeof client.images.edit> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await client.images.edit(params);
    } catch (err: any) {
      const status = err?.status ?? err?.response?.status;
      if (status === 429 && attempt < MAX_RETRIES) {
        const delay = RETRY_BASE_MS * 2 ** attempt;
        console.warn(`  rate limited, retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_RETRIES})`);
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
  throw new Error("unreachable");
}

async function main() {
  const items = COLLECTABLES.filter((c) => c.kind === "item");

  for (const ch of CHARACTERS) {
    const basePath = `public/sprites/${ch.key}.png`;
    if (!fs.existsSync(basePath)) {
      console.warn(`skip ${ch.key}: missing base sprite ${basePath}`);
      continue;
    }
    const baseBuf = fs.readFileSync(basePath);

    for (const item of items) {
      // Optional per-item gate: only generate for characters this item applies
      // to, if the catalog specifies `appliesTo` (not in the catalog yet —
      // guarded defensively so the script still works once it's added).
      const appliesTo = (item as { appliesTo?: CharacterKey[] }).appliesTo;
      if (appliesTo && !appliesTo.includes(ch.key)) continue;

      const slot = item.slot!;
      const outDir = `public/collectables/overlays/${ch.key}`;
      const out = `${outDir}/${slot}__${item.key}.png`;
      if (fs.existsSync(out)) continue; // resumable — skip done work

      const image = await toFile(baseBuf, "base.png", { type: "image/png" });
      let mask: Awaited<ReturnType<typeof toFile>> | undefined;
      const maskPath = `public/collectables/masks/${slot}.png`;
      if (WORN.has(slot) && fs.existsSync(maskPath)) {
        mask = await toFile(fs.readFileSync(maskPath), "mask.png", { type: "image/png" });
      }

      const prompt = `${STYLE}\n${DISCIPLINE}\nThe item: ${item.promptDesc}, ${item.promptPlacement}.`;

      console.log(`generating ${out} ...`);
      const res = await editWithRetry({
        model: "gpt-image-1",
        image,
        mask,
        prompt,
        size: "1024x1024",
        background: "transparent",
      });

      const b64 = res.data?.[0]?.b64_json;
      if (!b64) {
        console.error(`  no image data returned for ${out}, skipping`);
        continue;
      }
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(out, Buffer.from(b64, "base64"));
      console.log(`  ✓ ${out}`);

      // TODO(icons): auto-crop each overlay to its bounding box and downscale
      // to public/collectables/icons/{item.key}.png (playbook §6). Most items
      // can derive their gallery/loadout icon this way for free; only
      // hand-make an icon when the auto-crop reads poorly.

      await sleep(THROTTLE_MS);
    }
  }

  console.log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
