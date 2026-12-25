import { describe, it, expect } from "vitest";
import { validateLoadout } from "./_lib/loadout";
import { collectableByKey, type Collectable } from "../shared/collectables";

describe("validateLoadout", () => {
  it("accepts signature free items in the right slot for that hero", () => {
    const r = validateLoadout({ weapon: "anduril", body: "gondor-mail" }, [], collectableByKey, "aragorn");
    expect(r).toEqual({ ok: true, clean: { weapon: "anduril", body: "gondor-mail" } });
  });

  it("accepts universal Body, Head, Accessory, and Weapon Part 1 items on any valid hero", () => {
    expect(validateLoadout({ weapon: "sting" }, [], collectableByKey, "gimli")).toEqual({
      ok: true,
      clean: { weapon: "sting" },
    });
    expect(validateLoadout({ weapon: "anduril" }, [], collectableByKey, "gandalf")).toEqual({
      ok: true,
      clean: { weapon: "anduril" },
    });
    expect(validateLoadout({ weapon: "legolas-bow" }, [], collectableByKey, "merry")).toEqual({
      ok: true,
      clean: { weapon: "legolas-bow" },
    });
    expect(validateLoadout({ body: "grey-cloak" }, [], collectableByKey, "gimli")).toEqual({
      ok: true,
      clean: { body: "grey-cloak" },
    });
    expect(validateLoadout({ body: "gondor-mail" }, [], collectableByKey, "frodo")).toEqual({
      ok: true,
      clean: { body: "gondor-mail" },
    });
    expect(validateLoadout({ body: "elven-cloak" }, [], collectableByKey, "eowyn")).toEqual({
      ok: true,
      clean: { body: "elven-cloak" },
    });
    expect(validateLoadout({ head: "gandalf-hat" }, [], collectableByKey, "gimli")).toEqual({
      ok: true,
      clean: { head: "gandalf-hat" },
    });
    expect(validateLoadout({ head: "dwarven-helm" }, [], collectableByKey, "frodo")).toEqual({
      ok: true,
      clean: { head: "dwarven-helm" },
    });
    expect(validateLoadout({ head: "rohan-helm" }, [], collectableByKey, "arwen")).toEqual({
      ok: true,
      clean: { head: "rohan-helm" },
    });
    expect(validateLoadout({ accessory: "one-ring" }, [], collectableByKey, "gandalf")).toEqual({
      ok: true,
      clean: { accessory: "one-ring" },
    });
    expect(validateLoadout({ accessory: "sam-backpack" }, [], collectableByKey, "aragorn")).toEqual({
      ok: true,
      clean: { accessory: "sam-backpack" },
    });
    expect(validateLoadout({ accessory: "horn-of-gondor" }, [], collectableByKey, "arwen")).toEqual({
      ok: true,
      clean: { accessory: "horn-of-gondor" },
    });
  });

  it("rejects cross-character items outside a hero's signature gear", () => {
    expect(validateLoadout({ weapon: "gandalf-staff" }, [], collectableByKey, "frodo").ok).toBe(false);
    expect(validateLoadout({ weapon: "gimli-axe" }, [], collectableByKey, "aragorn").ok).toBe(false);
    expect(validateLoadout({ weapon: "anduril" }, [], collectableByKey, null).ok).toBe(false);
  });

  it("drops a slot set to empty/none", () => {
    expect(validateLoadout({ weapon: "" }, [], collectableByKey, "frodo")).toEqual({ ok: true, clean: {} });
  });

  it("rejects an unknown item key", () => {
    expect(validateLoadout({ weapon: "sauron-blade" }, [], collectableByKey, "aragorn").ok).toBe(false);
  });

  it("rejects an item placed in the wrong slot", () => {
    expect(validateLoadout({ head: "anduril" }, [], collectableByKey, "aragorn").ok).toBe(false); // anduril is a weapon
  });

  // The launch catalog is entirely free-tier, so collectableByKey alone can't
  // exercise the "unlockable item not owned" branch. Inject a fake unlockable
  // item via the `lookup` parameter to genuinely exercise ownership gating.
  const fakeLookup = (k: string): Collectable | undefined =>
    k === "test-relic"
      ? ({
          key: "test-relic",
          kind: "item",
          name: "Test Relic",
          icon: "",
          slot: "weapon",
          tier: "unlockable",
          unlock: { type: "distance", miles: 100 },
        } as Collectable)
      : collectableByKey(k);

  it("rejects an unlockable item the user does not own", () => {
    expect(validateLoadout({ weapon: "test-relic" }, [], fakeLookup, "aragorn", () => true).ok).toBe(false);
  });

  it("accepts an unlockable item the user owns", () => {
    expect(validateLoadout({ weapon: "test-relic" }, ["test-relic"], fakeLookup, "aragorn", () => true)).toEqual({
      ok: true,
      clean: { weapon: "test-relic" },
    });
  });

  it("gates universal Christmas items on user_unlocks ownership across all heroes", () => {
    expect(validateLoadout({ head: "santa-hat" }, [], collectableByKey, "gimli").ok).toBe(false);
    expect(
      validateLoadout(
        { weapon: "candy-cane", head: "santa-hat", body: "santa-coat", accessory: "rudolph-nose" },
        ["candy-cane", "santa-hat", "santa-coat", "rudolph-nose"],
        collectableByKey,
        "gimli"
      )
    ).toEqual({
      ok: true,
      clean: { weapon: "candy-cane", head: "santa-hat", body: "santa-coat", accessory: "rudolph-nose" },
    });
  });
});
