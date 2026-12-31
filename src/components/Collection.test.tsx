import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Collection } from "./Collection";
import { COLLECTABLES } from "../../shared/collectables.js";

describe("Collection", () => {
  it("renders all active items and hides unowned retired Christmas items", () => {
    const activeItems = COLLECTABLES.filter((c) => c.kind === "item" && !c.retired);
    const { container } = render(<Collection kind="item" unlocks={[]} />);
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(activeItems.length);
    expect(screen.getByText("Andúril")).toBeInTheDocument();
    expect(screen.getByText("The One Ring")).toBeInTheDocument();
    expect(screen.queryByText("Santa's Hat")).not.toBeInTheDocument();
    expect(screen.queryByText("Santa's Coat")).not.toBeInTheDocument();
    expect(screen.queryByText("Candy Cane")).not.toBeInTheDocument();
    expect(screen.queryByText("Rudolph's Red Nose")).not.toBeInTheDocument();
    expect(screen.queryByText("Returns next December")).not.toBeInTheDocument();
  });

  it("keeps owned retired Christmas items visible in All, Unlocked, and Seasonal while hiding unowned retired items", () => {
    const { container } = render(
      <Collection kind="item" unlocks={["rudolph-nose"]} />
    );

    const activeCount = COLLECTABLES.filter((c) => c.kind === "item" && !c.retired).length;
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(activeCount + 1);
    expect(container.querySelectorAll(".collection-tile.locked")).toHaveLength(0);
    expect(screen.getByText("Rudolph's Red Nose")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Seasonal" }));
    expect(container.querySelectorAll(".collection-tile")).toHaveLength(1);
    expect(screen.getByText("Rudolph's Red Nose")).toBeInTheDocument();
    expect(screen.queryByText("Returns next December")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Unlocked" }));
    expect(container.querySelectorAll(".collection-tile.locked")).toHaveLength(0);
    expect(screen.getByText("Rudolph's Red Nose")).toBeInTheDocument();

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
