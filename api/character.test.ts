import { describe, it, expect } from "vitest";
import {
  isValidCharacter, characterSelectable, pruneLoadoutOnCharacterSwitch, resolveLoadoutOnCharacterSelect,
} from "./character";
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

describe("pruneLoadoutOnCharacterSwitch", () => {
  it("drops items not wearable by the new hero and keeps universal and signature items", () => {
    expect(
      pruneLoadoutOnCharacterSwitch("sam", {
        weapon: "sting",
        body: "elven-cloak",
        accessory: "one-ring",
      }),
    ).toEqual({ weapon: "sting", body: "elven-cloak", accessory: "one-ring" });
    expect(
      pruneLoadoutOnCharacterSwitch("sam", {
        weapon: "gandalf-staff",
        body: "elven-cloak",
      }),
    ).toEqual({ body: "elven-cloak" });
    expect(pruneLoadoutOnCharacterSwitch("aragorn", null)).toEqual({});
    expect(pruneLoadoutOnCharacterSwitch("aragorn", { weapon: "anduril", body: "gondor-mail" })).toEqual({
      weapon: "anduril",
      body: "gondor-mail",
    });
  });
});

describe("resolveLoadoutOnCharacterSelect", () => {
  it("equips signature default gear on initial hero selection", () => {
    expect(resolveLoadoutOnCharacterSelect(null, "gandalf", {})).toEqual({
      weapon: "gandalf-staff",
      head: "gandalf-hat",
      body: "grey-cloak",
    });
  });

  it("equips the new hero's signature default gear when switching heroes while keeping compatible items", () => {
    expect(
      resolveLoadoutOnCharacterSelect("gandalf", "aragorn", {
        weapon: "gandalf-staff",
        head: "gandalf-hat",
        body: "grey-cloak",
      }),
    ).toEqual({
      weapon: "anduril",
      head: "gandalf-hat",
      body: "grey-cloak",
    });

    expect(
      resolveLoadoutOnCharacterSelect("frodo", "sam", {
        weapon: "sting",
        body: "elven-cloak",
        accessory: "one-ring",
      }),
    ).toEqual({
      weapon: "sting",
      body: "elven-cloak",
      accessory: "one-ring",
    });
  });

  it("preserves current loadout when re-saving the same hero (e.g. color change)", () => {
    expect(resolveLoadoutOnCharacterSelect("aragorn", "aragorn", { weapon: "anduril" })).toEqual({
      weapon: "anduril",
    });
    expect(resolveLoadoutOnCharacterSelect("aragorn", "aragorn", {})).toEqual({});
  });
});
