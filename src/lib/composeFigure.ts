import { baseCrownClipPolygon, figureLayers, baseSpriteFor, loadoutSignature } from "./figure";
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
    const baseClip = baseCrownClipPolygon(characterKey, equipped);
    const imgs = await Promise.all(layers.map((l) => loadImage(l.src)));
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return baseSpriteFor(characterKey);
    layers.forEach((layer, idx) => {
      const img = imgs[idx];
      if (!img) return;
      if (layer.key === "base" && baseClip) {
        ctx.save();
        ctx.beginPath();
        baseClip.forEach(([x, y], i) => {
          const px = x * CANVAS_W;
          const py = y * CANVAS_H;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
        ctx.restore();
      } else {
        ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
      }
    });
    try { return canvas.toDataURL("image/png"); }
    catch { return baseSpriteFor(characterKey); }
  })();
  cache.set(sig, p);
  return p;
}
