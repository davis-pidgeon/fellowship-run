import { describe, it, expect } from "vitest";
import { isValidCharacter, characterSelectable } from "./character";
import { collectableByKey, type Collectable } from "../shared/collectables";

describe("isValidCharacter", () => {
  it("accepts a known character", () => expect(isValidCharacter("frodo")).toBe(true));
  it("rejects an unknown character", () => expect(isValidCharacter("sauron")).toBe(false));
});

describe("characterSelectable", () => {
  it("free heroes are selectable with no ownership", () => {
    expect(characterSelectable("gandalf", [])).toBe(true);
    expect(characterSelectable("frodo", [])).toBe(true);
    expect(characterSelectable("eowyn", [])).toBe(true);
  });

  const fakeLookup = (k: string) =>
    k === "test-hero"
      ? ({
          key: "test-hero",
          kind: "character",
          name: "Test Hero",
          icon: "",
          unlock: { type: "distance", miles: 100 },
        } as Collectable)
      : collectableByKey(k);

  it("an unlockable character is NOT selectable without ownership", () => {
    expect(characterSelectable("test-hero", [], fakeLookup)).toBe(false);
  });

  it("an unlockable character IS selectable with ownership", () => {
    expect(characterSelectable("test-hero", ["test-hero"], fakeLookup)).toBe(true);
  });
});
