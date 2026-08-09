import { CHARACTERS } from "../../shared/characters.js";
import type { Slot } from "../../shared/collectables.js";
import type { EquippedItems } from "../api-client";

export const SLOT_Z: Slot[] = ["mount", "body", "head", "weapon", "accessory"];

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

export function loadoutSignature(characterKey: string | null, equipped: EquippedItems = {}): string {
  const parts = SLOT_Z.map((s) => `${s}:${equipped[s] ?? ""}`).join("|");
  return `${characterKey ?? "frodo"}#${parts}`;
}
