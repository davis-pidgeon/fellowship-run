import { describe, it, expect } from "vitest";
import { validateLoadout } from "./_lib/loadout";
import { collectableByKey, type Collectable } from "../shared/collectables";

describe("validateLoadout", () => {
  it("accepts free items in the right slot for anyone", () => {
    const r = validateLoadout({ weapon: "anduril" }, []);
    expect(r).toEqual({ ok: true, clean: { weapon: "anduril" } });
  });

  it("drops a slot set to empty/none", () => {
    expect(validateLoadout({ weapon: "" }, [])).toEqual({ ok: true, clean: {} });
  });

  it("rejects an unknown item key", () => {
    expect(validateLoadout({ weapon: "sauron-blade" }, []).ok).toBe(false);
  });

  it("rejects an item placed in the wrong slot", () => {
    expect(validateLoadout({ head: "anduril" }, []).ok).toBe(false); // anduril is a weapon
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
    expect(validateLoadout({ weapon: "test-relic" }, [], fakeLookup).ok).toBe(false);
  });

  it("accepts an unlockable item the user owns", () => {
    expect(validateLoadout({ weapon: "test-relic" }, ["test-relic"], fakeLookup)).toEqual({
      ok: true,
      clean: { weapon: "test-relic" },
    });
  });
});
