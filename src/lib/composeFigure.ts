import { figureLayers, baseSpriteFor, loadoutSignature } from "./figure";
import type { EquippedItems } from "../api-client";

const CANVAS_W = 128, CANVAS_H = 192; // 2:3, matches the sprite frame
const cache = new Map<string, Promise<string>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // missing overlay → skip
    img.src = src;
  });
}

// Flatten base + overlays to a single data-URL for the Leaflet ImageOverlay,
// which can only take one image per marker. Cached by loadout signature.
export function composeFigure(characterKey: string | null, equipped: EquippedItems = {}): Promise<string> {
  const sig = loadoutSignature(characterKey, equipped);
  const hit = cache.get(sig);
  if (hit) return hit;
  const p = (async () => {
    const layers = figureLayers(characterKey, equipped);
    const imgs = await Promise.all(layers.map((l) => loadImage(l.src)));
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return baseSpriteFor(characterKey);
    for (const img of imgs) if (img) ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
    try { return canvas.toDataURL("image/png"); }
    catch { return baseSpriteFor(characterKey); }
  })();
  cache.set(sig, p);
  return p;
}
