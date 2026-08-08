import { describe, it, expect } from "vitest";
import {
  COLLECTABLES, collectableByKey, itemsInSlot, defaultLoadoutFor, isFreeCollectable, SLOTS,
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
});
