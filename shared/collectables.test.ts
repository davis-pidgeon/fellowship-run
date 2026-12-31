import { describe, it, expect } from "vitest";
import {
  COLLECTABLES, collectableByKey, itemsInSlot, defaultLoadoutFor,
  isItemWearableBy, itemsForCharacterInSlot, filterLoadoutForCharacter,
  isFreeCollectable, unlockHint, SLOTS,
} from "./collectables.js";

describe("collectables catalog", () => {
  it("has all 11 current heroes as free characters", () => {
    const chars = COLLECTABLES.filter((c) => c.kind === "character");
    expect(chars).toHaveLength(11);
    expect(chars.every((c) => c.unlock.type === "free")).toBe(true);
  });
  it("every item has a valid slot and a tier", () => {
    for (const it of COLLECTABLES.filter((c) => c.kind === "item")) {
      expect(SLOTS).toContain(it.slot);
      expect(it.tier === "default" || it.tier === "unlockable").toBe(true);
    }
  });
  it("keys are unique", () => {
    const keys = COLLECTABLES.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("looks up by key", () => {
    expect(collectableByKey("gandalf")?.name).toBe("Gandalf (Wizard)");
    expect(collectableByKey("nope")).toBeUndefined();
  });
  it("lists items in a slot", () => {
    expect(itemsInSlot("weapon").length).toBeGreaterThan(0);
    expect(itemsInSlot("weapon").every((c) => c.slot === "weapon")).toBe(true);
  });
  it("gives Gandalf a default loadout of staff+hat+cloak", () => {
    expect(defaultLoadoutFor("gandalf")).toEqual({ weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" });
  });
  it("treats the 11 heroes and default items as free, unlockables as not", () => {
    expect(isFreeCollectable("gandalf")).toBe(true);
    expect(isFreeCollectable("anduril")).toBe(true);   // tier: default
    expect(isFreeCollectable("nonexistent")).toBe(false);
  });
  it("every defaultLoadout item exists in the catalog", () => {
    for (const c of COLLECTABLES.filter((c) => c.kind === "character")) {
      for (const key of Object.values(c.defaultLoadout ?? {})) {
        expect(collectableByKey(key)).toBeDefined();
      }
    }
  });
  it("every default-tier item is free (guards the free-key-never-stored invariant)", () => {
    for (const it of COLLECTABLES.filter((c) => c.kind === "item" && c.tier === "default")) {
      expect(it.unlock.type).toBe("free");
    }
  });
  it("makes Body, Head, Accessory, and Weapon Part 1 (Sting, Andúril, Elven Bow) universal across all 11 heroes while scoping Staff and Axe to signature gear", () => {
    expect(isItemWearableBy("aragorn", "anduril")).toBe(true);
    expect(isItemWearableBy("gimli", "sting")).toBe(true);
    expect(isItemWearableBy("gandalf", "anduril")).toBe(true);
    expect(isItemWearableBy("merry", "legolas-bow")).toBe(true);
    expect(isItemWearableBy("aragorn", "gondor-mail")).toBe(true);
    expect(isItemWearableBy("aragorn", "elven-cloak")).toBe(true);
    expect(isItemWearableBy("aragorn", "grey-cloak")).toBe(true);
    expect(isItemWearableBy("gimli", "grey-cloak")).toBe(true);
    expect(isItemWearableBy("gimli", "gandalf-hat")).toBe(true);
    expect(isItemWearableBy("frodo", "dwarven-helm")).toBe(true);
    expect(isItemWearableBy("arwen", "rohan-helm")).toBe(true);
    expect(isItemWearableBy("gandalf", "one-ring")).toBe(true);
    expect(isItemWearableBy("aragorn", "sam-backpack")).toBe(true);
    expect(isItemWearableBy("arwen", "horn-of-gondor")).toBe(true);
    expect(isItemWearableBy("eowyn", "elven-cloak")).toBe(true);
    expect(isItemWearableBy("frodo", "gondor-mail")).toBe(true);
    expect(isItemWearableBy("aragorn", "gandalf-staff")).toBe(false);
    expect(isItemWearableBy("frodo", "gimli-axe")).toBe(false);
    expect(isItemWearableBy("sauron", "elven-cloak")).toBe(false);
    expect(isItemWearableBy(null, "anduril")).toBe(false);
    expect(isItemWearableBy(null, "sting")).toBe(false);
    expect(isItemWearableBy(null, "legolas-bow")).toBe(false);
    expect(isItemWearableBy(null, "elven-cloak")).toBe(false);
    expect(isItemWearableBy(null, "gandalf-hat")).toBe(false);
    expect(isItemWearableBy(null, "one-ring")).toBe(false);
    expect(itemsForCharacterInSlot("gandalf", "weapon").map((c) => c.key)).toEqual([
      "gandalf-staff",
      "anduril",
      "sting",
      "legolas-bow",
      "candy-cane",
    ]);
    expect(itemsForCharacterInSlot("gandalf", "head").map((c) => c.key)).toEqual([
      "gandalf-hat",
      "dwarven-helm",
      "rohan-helm",
      "santa-hat",
    ]);
    expect(itemsForCharacterInSlot("gandalf", "body").map((c) => c.key)).toEqual([
      "grey-cloak",
      "elven-cloak",
      "gondor-mail",
      "santa-coat",
    ]);
    expect(itemsForCharacterInSlot("gandalf", "accessory").map((c) => c.key)).toEqual([
      "one-ring",
      "sam-backpack",
      "horn-of-gondor",
      "rudolph-nose",
    ]);
    expect(filterLoadoutForCharacter("sam", {
      weapon: "candy-cane",
      head: "santa-hat",
      body: "santa-coat",
      accessory: "rudolph-nose",
    })).toEqual({
      weapon: "candy-cane",
      head: "santa-hat",
      body: "santa-coat",
      accessory: "rudolph-nose",
    });
    expect(filterLoadoutForCharacter("sam", {
      weapon: "sting",
      head: "rohan-helm",
      body: "gondor-mail",
      accessory: "horn-of-gondor",
    })).toEqual({
      weapon: "sting",
      head: "rohan-helm",
      body: "gondor-mail",
      accessory: "horn-of-gondor",
    });
    expect(filterLoadoutForCharacter("sam", {
      weapon: "gimli-axe",
      head: "rohan-helm",
    })).toEqual({
      head: "rohan-helm",
    });
  });

  it("registers the 4 Christmas unlockable items on the 1/12/25/50 mi December ladder as retired", () => {
    const christmas = COLLECTABLES.filter((c) => c.eventId === "christmas");
    expect(christmas.map((c) => [c.key, c.slot, c.tier, c.retired, c.unlock])).toEqual([
      ["candy-cane", "weapon", "unlockable", true, { type: "month_distance", month: 12, miles: 50 }],
      ["santa-hat", "head", "unlockable", true, { type: "month_distance", month: 12, miles: 12 }],
      ["santa-coat", "body", "unlockable", true, { type: "month_distance", month: 12, miles: 25 }],
      ["rudolph-nose", "accessory", "unlockable", true, { type: "month_distance", month: 12, miles: 1 }],
    ]);
    for (const item of christmas) {
      expect(isFreeCollectable(item.key)).toBe(false);
    }
  });
});

describe("unlockHint", () => {
  it("describes a distance unlock", () => {
    expect(unlockHint({ type: "distance", miles: 250 })).toBe("Reach 250 lifetime miles");
  });
  it("describes a weekly_placement unlock", () => {
    expect(unlockHint({ type: "weekly_placement", scope: "member" })).toBe("Win a week");
  });
  it("describes a free unlock as empty", () => {
    expect(unlockHint({ type: "free" })).toBe("");
  });
  it("describes activity_type with and without a mile threshold", () => {
    expect(unlockHint({ type: "activity_type", sportType: "Ride" })).toBe("Log a Ride");
    expect(unlockHint({ type: "activity_type", sportType: "Ride", miles: 50 })).toBe("Log 50 miles of Ride");
  });
  it("describes month_distance unlocks", () => {
    expect(unlockHint({ type: "month_distance", month: 12, miles: 25 })).toBe("Run 25 mi in December");
    expect(unlockHint({ type: "month_distance", month: 1, miles: 10 })).toBe("Run 10 mi in January");
  });
});
