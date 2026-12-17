import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Collection } from "./Collection";
import { COLLECTABLES } from "../../shared/collectables.js";

describe("Collection", () => {
  it("renders a tile for every item in the catalog", () => {
    const expected = COLLECTABLES.filter((c) => c.kind === "item").length;
    const { container } = render(<Collection kind="item" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(expected);
  });

  it("shows every default-tier item as owned and unlockable items as locked with progress until earned", () => {
    const expectedLocked = COLLECTABLES.filter((c) => c.kind === "item" && c.tier === "unlockable").length;
    const { container } = render(
      <Collection
        kind="item"
        unlocks={[]}
        unlockProgress={{ "santa-coat": { current: 12.4, target: 25 } }}
      />
    );
    expect(container.querySelectorAll(".collection-tile.locked")).toHaveLength(expectedLocked);
    expect(container.querySelectorAll(".collection-lock")).toHaveLength(expectedLocked);
    expect(screen.getByText("Andúril")).toBeInTheDocument();
    expect(screen.getByText("The One Ring")).toBeInTheDocument();
    expect(screen.getByText("12.4 / 25 mi")).toBeInTheDocument();
  });

  it("filters Armory items by All / Unlocked / Seasonal / Challenges and shows off-season label", () => {
    const { container } = render(
      <Collection kind="item" unlocks={["rudolph-nose"]} activeEvent={null} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Seasonal" }));
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(4);
    expect(screen.getByText("Rudolph's Red Nose")).toBeInTheDocument();
    expect(screen.getAllByText("Returns next December")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: "Unlocked" }));
    expect(container.querySelectorAll(".collection-tile.locked")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Challenges" }));
    expect(screen.getByText(/No non-event challenge gear yet/i)).toBeInTheDocument();
  });

  it("renders character tiles as CharacterFigures", () => {
    const expected = COLLECTABLES.filter((c) => c.kind === "character").length;
    const { container } = render(<Collection kind="character" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(expected);
    expect(container.querySelectorAll(".char-figure")).toHaveLength(expected);
  });
});
