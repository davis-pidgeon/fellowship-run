import { describe, it, expect } from "vitest";
import { baseSpriteFor, overlaySrc, figureLayers, loadoutSignature } from "./figure";

describe("figure layers", () => {
  it("baseSpriteFor falls back to frodo for unknown/null", () => {
    expect(baseSpriteFor("gandalf")).toBe("/sprites/gandalf.png");
    expect(baseSpriteFor(null)).toBe("/sprites/frodo.png");
  });
  it("overlaySrc builds the conventional path", () => {
    expect(overlaySrc("aragorn", "weapon", "anduril")).toBe("/collectables/overlays/aragorn/weapon__anduril.png");
  });
  it("figureLayers returns base only when nothing equipped", () => {
    const l = figureLayers("gandalf", {});
    expect(l.map((x) => x.key)).toEqual(["base"]);
    expect(l[0].src).toBe("/sprites/gandalf.png");
  });
  it("orders layers mount, base, body, head, weapon, accessory", () => {
    const l = figureLayers("gandalf", { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak", mount: "horse", accessory: "one-ring" });
    expect(l.map((x) => x.key)).toEqual(["mount", "base", "body", "head", "weapon", "accessory"]);
  });
  it("skips empty/absent slots", () => {
    const l = figureLayers("frodo", { weapon: "sting", head: "" });
    expect(l.map((x) => x.key)).toEqual(["base", "weapon"]);
  });
  it("loadoutSignature is stable regardless of key order", () => {
    expect(loadoutSignature("frodo", { weapon: "sting", body: "elven-cloak" }))
      .toBe(loadoutSignature("frodo", { body: "elven-cloak", weapon: "sting" }));
  });
});
