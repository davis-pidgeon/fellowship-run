import type { CharacterKey } from "./types.js";
import type { AppEventId } from "./events.js";
import { CHARACTERS } from "./characters.js";

export type Slot = "weapon" | "head" | "body" | "mount" | "accessory";
export const SLOTS: Slot[] = ["weapon", "head", "body", "mount", "accessory"];

export type UnlockRule =
  | { type: "free" }
  | { type: "distance"; miles: number }
  | { type: "single_run"; miles: number }
  | { type: "month_distance"; month: number; miles: number }
  | { type: "weekly_placement"; scope: "member" | "global_pooled" | "global_percapita" }
  | { type: "activity_type"; sportType: string; miles?: number }
  | { type: "activity_variety"; count: number }
  | { type: "quest_arc"; arc: string }
  | { type: "group_run"; count?: number };

export interface Collectable {
  key: string;
  kind: "character" | "item";
  name: string;
  icon: string;                                   // /collectables/icons/*.png
  lore?: string;
  unlock: UnlockRule;
  eventId?: AppEventId;                           // seasonal event scope (e.g. "christmas")
  retired?: boolean;                              // closed to new unlocks; existing owners keep permanently
  secret?: boolean;                               // hides name/hint in Armory until unlocked
  // characters:
  characterKey?: CharacterKey;
  defaultLoadout?: Partial<Record<Slot, string>>;
  // items:
  slot?: Slot;
  tier?: "default" | "unlockable";
  promptDesc?: string;                            // art direction (Plan 2 script)
  promptPlacement?: string;
}

// The 11 current heroes, mirrored from CHARACTERS as free collectables with a
// signature default loadout each.
const DEFAULT_LOADOUTS: Record<string, Partial<Record<Slot, string>>> = {
  frodo: { weapon: "sting", body: "elven-cloak", accessory: "one-ring" },
  sam: { body: "elven-cloak", accessory: "sam-backpack" },
  aragorn: { weapon: "anduril", body: "gondor-mail" },
  legolas: { weapon: "legolas-bow", body: "elven-cloak" },
  gimli: { weapon: "gimli-axe", head: "dwarven-helm" },
  gandalf: { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" },
  boromir: { body: "gondor-mail", accessory: "horn-of-gondor" },
  merry: { body: "elven-cloak" },
  pippin: { body: "elven-cloak" },
  arwen: { body: "elven-cloak" },
  eowyn: { head: "rohan-helm" },
};

const HERO_COLLECTABLES: Collectable[] = CHARACTERS.map((c) => ({
  key: c.key,
  kind: "character" as const,
  name: c.name,
  icon: c.sprite,
  unlock: { type: "free" as const },
  characterKey: c.key,
  defaultLoadout: DEFAULT_LOADOUTS[c.key] ?? {},
}));

// Launch wardrobe — all free & universal (tier: "default"). promptDesc /
// promptPlacement feed the Plan 2 art-generation script.
function item(
  key: string, name: string, slot: Slot, promptDesc: string, promptPlacement: string,
): Collectable {
  return { key, kind: "item", name, slot, tier: "default", unlock: { type: "free" },
    icon: `/collectables/icons/${key}.png`, promptDesc, promptPlacement };
}

function seasonalItem(
  key: string,
  name: string,
  slot: Slot,
  eventId: AppEventId,
  unlock: UnlockRule,
  promptDesc: string,
  promptPlacement: string,
  retired = false,
): Collectable {
  return {
    key,
    kind: "item",
    name,
    slot,
    tier: "unlockable",
    eventId,
    ...(retired ? { retired: true } : {}),
    unlock,
    icon: `/collectables/icons/${key}.png`,
    promptDesc,
    promptPlacement,
  };
}

const ITEM_COLLECTABLES: Collectable[] = [
  // weapon
  item("gandalf-staff", "Gandalf's Staff", "weapon", "a tall gnarled wooden wizard's staff", "held upright in the character's right hand, butt near the ground"),
  item("anduril", "Andúril", "weapon", "a long straight steel longsword with a crossguard", "held point-up in the character's right hand, angled along the forearm"),
  item("sting", "Sting", "weapon", "a short elvish sword glowing faint blue", "held in the character's right hand, angled forward"),
  item("legolas-bow", "Elven Bow", "weapon", "a slender curved elven longbow", "held in the character's left hand at their side"),
  item("gimli-axe", "Dwarven Axe", "weapon", "a broad double-bladed battle axe", "held in the character's right hand, head near the ground"),
  seasonalItem("candy-cane", "Candy Cane", "weapon", "christmas", { type: "month_distance", month: 12, miles: 50 }, "a festive red-and-white striped pixel candy cane staff", "held at a 25-degree diagonal tilt in the character's low left hand", true),
  // head
  item("gandalf-hat", "Grey Wizard Hat", "head", "a wide-brimmed pointed grey wizard hat", "resting on the character's head, tilted to match"),
  item("dwarven-helm", "Dwarven Helm", "head", "an ornate iron dwarven helmet", "worn on the character's head"),
  item("rohan-helm", "Rohan Helm", "head", "a horsehair-crested helm of Rohan", "worn on the character's head"),
  seasonalItem("santa-hat", "Santa's Hat", "head", "christmas", { type: "month_distance", month: 12, miles: 12 }, "a cozy crimson Santa hat with fluffy white fur trim and pom-pom", "worn snugly on the character's head above the eyes", true),
  // body
  item("grey-cloak", "Grey Wizard Cloak", "body", "a long flowing grey cloak", "draped over the character's shoulders and body"),
  item("elven-cloak", "Lórien Elven Cloak", "body", "a grey-green elven travelling cloak with a leaf brooch", "draped over the character's shoulders and body"),
  item("gondor-mail", "Gondor Mail", "body", "a steel chainmail hauberk with a white-tree tabard", "worn over the character's torso"),
  seasonalItem("santa-coat", "Santa's Coat", "body", "christmas", { type: "month_distance", month: 12, miles: 25 }, "a festive crimson Santa coat with white fur trim and a black belt with gold buckle", "worn over the character's torso with both arms at hip level", true),
  // accessory
  item("one-ring", "The One Ring", "accessory", "a plain gold ring on a fine chain necklace", "hanging on a chain around the character's neck"),
  item("sam-backpack", "Sam's Pack", "accessory", "a bulky travelling backpack with a bedroll", "worn on the character's back, straps over the shoulders"),
  item("horn-of-gondor", "Horn of Gondor", "accessory", "a great curved ivory war-horn banded with silver", "slung at the character's hip on a baldric"),
  seasonalItem("rudolph-nose", "Rudolph's Red Nose", "accessory", "christmas", { type: "month_distance", month: 12, miles: 1 }, "a bright glowing crimson Rudolph red nose dot", "centered on the character's nose below the eyes", true),
];

export const COLLECTABLES: Collectable[] = [...HERO_COLLECTABLES, ...ITEM_COLLECTABLES];

const BY_KEY = new Map(COLLECTABLES.map((c) => [c.key, c]));

export function collectableByKey(key: string): Collectable | undefined {
  return BY_KEY.get(key);
}
export function itemsInSlot(slot: Slot): Collectable[] {
  return COLLECTABLES.filter((c) => c.kind === "item" && c.slot === slot);
}
export function defaultLoadoutFor(characterKey: string): Partial<Record<Slot, string>> {
  return BY_KEY.get(characterKey)?.defaultLoadout ?? {};
}
const UNIVERSAL_ITEMS = new Set<string>([
  "sting",
  "anduril",
  "legolas-bow",
  "elven-cloak",
  "gondor-mail",
  "grey-cloak",
  "gandalf-hat",
  "dwarven-helm",
  "rohan-helm",
  "one-ring",
  "sam-backpack",
  "horn-of-gondor",
  "rudolph-nose",
  "santa-hat",
  "santa-coat",
  "candy-cane",
]);

/**
 * Whether `itemKey` is currently wearable by `characterKey`.
 * Base Body cloaks/armor (`PIDG-12`), base Head hats/helms (`PIDG-13`), base
 * Accessory items (`PIDG-14`), Weapon Part 1 blades & bow (`PIDG-15`: `sting`,
 * `anduril`, `legolas-bow`), and seasonal holiday gear (`PIDG-27`) in
 * `UNIVERSAL_ITEMS` are wearable by all 11 heroes; `gandalf-staff` and
 * `gimli-axe` remain scoped to signature loadouts (`defaultLoadout`) until
 * `PIDG-16`.
 */
export function isItemWearableBy(characterKey: string | null | undefined, itemKey: string): boolean {
  if (!characterKey || BY_KEY.get(characterKey)?.kind !== "character") return false;
  if (UNIVERSAL_ITEMS.has(itemKey)) return true;
  return Object.values(defaultLoadoutFor(characterKey)).includes(itemKey);
}
export function itemsForCharacterInSlot(characterKey: string | null | undefined, slot: Slot): Collectable[] {
  return itemsInSlot(slot).filter((c) => isItemWearableBy(characterKey, c.key));
}
export function filterLoadoutForCharacter(
  characterKey: string | null | undefined,
  loadout: Record<string, string>,
): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!characterKey) return clean;
  for (const [slot, key] of Object.entries(loadout)) {
    if (!SLOTS.includes(slot as Slot) || !key) continue;
    const item = BY_KEY.get(key);
    if (!item || item.kind !== "item" || item.slot !== slot) continue;
    if (!isItemWearableBy(characterKey, key)) continue;
    clean[slot] = key;
  }
  return clean;
}

/**
 * Resolves the equipped loadout when selecting or switching a hero:
 * - Same hero (e.g. color-only change): preserves current equipped items (pruned).
 * - First-time pick or switching to a different hero: keeps any compatible
 *   carried-over items and fills the new hero's signature default gear.
 */
export function resolveLoadoutOnCharacterSelect(
  previousCharacter: string | null | undefined,
  nextCharacter: CharacterKey,
  currentEquipped: unknown,
): Record<string, string> {
  const stringEntries: Record<string, string> = {};
  if (currentEquipped && typeof currentEquipped === "object" && !Array.isArray(currentEquipped)) {
    for (const [k, v] of Object.entries(currentEquipped as Record<string, unknown>)) {
      if (typeof v === "string") stringEntries[k] = v;
    }
  }
  const pruned = filterLoadoutForCharacter(nextCharacter, stringEntries);
  if (previousCharacter === nextCharacter) return pruned;
  const defaults = defaultLoadoutFor(nextCharacter);
  const merged: Record<string, string> = {};
  for (const [slot, key] of Object.entries(defaults)) {
    if (key) merged[slot] = key;
  }
  return filterLoadoutForCharacter(nextCharacter, { ...merged, ...pruned });
}
export function isFreeCollectable(key: string): boolean {
  return BY_KEY.get(key)?.unlock.type === "free";
}
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export function unlockHint(rule: UnlockRule): string {
  switch (rule.type) {
    case "free": return "";
    case "distance": return `Reach ${rule.miles} lifetime miles`;
    case "single_run": return `Finish a ${rule.miles}-mile run`;
    case "month_distance": {
      const monthName = MONTH_NAMES[rule.month - 1] ?? `Month ${rule.month}`;
      return `Run ${rule.miles} mi in ${monthName}`;
    }
    case "weekly_placement": return "Win a week";
    case "activity_type": return rule.miles != null ? `Log ${rule.miles} miles of ${rule.sportType}` : `Log a ${rule.sportType}`;
    case "activity_variety": return `Try ${rule.count} activity types`;
    case "quest_arc": return `Complete the ${rule.arc} story`;
    case "group_run": return "Run with a fellowship-mate";
  }
}
