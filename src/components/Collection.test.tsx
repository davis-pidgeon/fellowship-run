import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Collection } from "./Collection";
import { COLLECTABLES } from "../../shared/collectables.js";

describe("Collection", () => {
  it("renders a tile for every item in the catalog", () => {
    const expected = COLLECTABLES.filter((c) => c.kind === "item").length;
    const { container } = render(<Collection kind="item" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(expected);
  });

  it("shows every default-tier item as owned and unlockable items as locked until earned", () => {
    const expectedLocked = COLLECTABLES.filter((c) => c.kind === "item" && c.tier === "unlockable").length;
    const { container, getByText } = render(<Collection kind="item" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile.locked")).toHaveLength(expectedLocked);
    expect(container.querySelectorAll(".collection-lock")).toHaveLength(expectedLocked);
    // owned tiles show the collectable's name, not the unlock hint
    expect(getByText("Andúril")).toBeInTheDocument();
    expect(getByText("The One Ring")).toBeInTheDocument();
  });

  it("renders character tiles as CharacterFigures", () => {
    const expected = COLLECTABLES.filter((c) => c.kind === "character").length;
    const { container } = render(<Collection kind="character" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(expected);
    expect(container.querySelectorAll(".char-figure")).toHaveLength(expected);
  });
});
