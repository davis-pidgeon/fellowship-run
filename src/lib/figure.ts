import { CHARACTERS } from "../../shared/characters.js";
import type { Slot } from "../../shared/collectables.js";
import crownMasks from "../../shared/crown-masks.json";
import type { EquippedItems } from "../api-client";

export const SLOT_Z: Slot[] = ["mount", "body", "head", "weapon", "accessory"];

type CrownPoint = readonly [number, number];
const HEAD_CROWN_MASKS = crownMasks.head as Record<string, Record<string, number[][]>>;

export function baseSpriteFor(characterKey: string | null): string {
  return CHARACTERS.find((c) => c.key === characterKey)?.sprite ?? "/sprites/frodo.png";
}

export function overlaySrc(characterKey: string, slot: Slot, itemKey: string): string {
  return `/collectables/overlays/${characterKey}/${slot}__${itemKey}.png`;
}

// Back-to-front layer list. Mount sits behind the base; everything else in front.
export function figureLayers(characterKey: string | null, equipped: EquippedItems = {}): { key: string; src: string }[] {
  const ck = characterKey ?? "frodo";
  const layers: { key: string; src: string }[] = [];
  if (equipped.mount) layers.push({ key: "mount", src: overlaySrc(ck, "mount", equipped.mount) });
  layers.push({ key: "base", src: baseSpriteFor(characterKey) });
  for (const slot of ["body", "head", "weapon", "accessory"] as Slot[]) {
    const item = equipped[slot];
    if (item) layers.push({ key: slot, src: overlaySrc(ck, slot, item) });
  }
  return layers;
}

/**
 * Returns a normalized [0..1] polygon clipping the bare base sprite's crown
 * so tight headgear (such as `rohan-helm`) never shows bare hair poking out
 * behind the dome while keeping interior dome pixels, eyes, beards, and lower
 * hair intact. Returns `null` when no mask is needed.
 */
export function baseCrownClipPolygon(
  characterKey: string | null,
  equipped: EquippedItems = {},
): readonly CrownPoint[] | null {
  const headItem = equipped.head;
  if (!headItem) return null;
  const ck = characterKey ?? "frodo";
  const raw = HEAD_CROWN_MASKS[headItem]?.[ck];
  if (!raw?.length) return null;
  return raw.map(([x, y]) => [x / crownMasks.width, y / crownMasks.height] as const);
}

export function toCssClipPolygon(poly: readonly CrownPoint[]): string {
  const pts = poly.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`);
  return `polygon(${pts.join(", ")})`;
}

export function loadoutSignature(characterKey: string | null, equipped: EquippedItems = {}): string {
  const parts = SLOT_Z.map((s) => `${s}:${equipped[s] ?? ""}`).join("|");
  return `${characterKey ?? "frodo"}#${parts}`;
}
