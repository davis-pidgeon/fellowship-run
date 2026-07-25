import type { CharacterKey } from "./types.js";

// A character's race sets its ON-SCREEN size (not the image size). The size is
// baked into the sprite by scripts/normalize-sprites.py, which reads the `race`
// below and scales each character to RACE_HEIGHTS. Positioning (feet baseline)
// is identical for every race, so characters of different sizes still line up.
// To add a future character: give it a race here, drop the PNG in public/sprites,
// then run `python3 scripts/normalize-sprites.py`.
export type Race = "hobbit" | "dwarf" | "man" | "elf" | "wizard";

export interface CharacterDef {
  key: CharacterKey;
  name: string;
  sprite: string; // path under /sprites
  race: Race;
}

export const CHARACTERS: CharacterDef[] = [
  { key: "frodo", name: "Frodo (Hobbit)", sprite: "/sprites/frodo.png", race: "hobbit" },
  { key: "sam", name: "Sam (Hobbit)", sprite: "/sprites/sam.png", race: "hobbit" },
  { key: "aragorn", name: "Aragorn (Ranger)", sprite: "/sprites/aragorn.png", race: "man" },
  { key: "legolas", name: "Legolas (Elf)", sprite: "/sprites/legolas.png", race: "elf" },
  { key: "gimli", name: "Gimli (Dwarf)", sprite: "/sprites/gimli.png", race: "dwarf" },
  { key: "gandalf", name: "Gandalf (Wizard)", sprite: "/sprites/gandalf.png", race: "wizard" },
  { key: "boromir", name: "Boromir (Warrior)", sprite: "/sprites/boromir.png", race: "man" },
  { key: "merry", name: "Merry (Hobbit)", sprite: "/sprites/merry.png", race: "hobbit" },
  { key: "pippin", name: "Pippin (Hobbit)", sprite: "/sprites/pippin.png", race: "hobbit" },
  { key: "arwen", name: "Arwen (Elf)", sprite: "/sprites/arwen.png", race: "elf" },
  { key: "eowyn", name: "Éowyn (Shieldmaiden)", sprite: "/sprites/eowyn.png", race: "man" },
];

export interface MarkerColor {
  name: string;
  hex: string;
}

// Selectable marker outline colors (single source of truth for client + server).
export const MARKER_COLORS: MarkerColor[] = [
  { name: "Crimson", hex: "#e53935" },
  { name: "Azure", hex: "#1e88e5" },
  { name: "Emerald", hex: "#43a047" },
  { name: "Gold", hex: "#fdd835" },
  { name: "Violet", hex: "#8e24aa" },
  { name: "Amber", hex: "#fb8c00" },
  { name: "Cyan", hex: "#00acc1" },
  { name: "Rose", hex: "#ec407a" },
];

export const DEFAULT_COLOR = MARKER_COLORS[3].hex; // Gold
