import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { Loadout } from "./Loadout";

describe("Loadout", () => {
  it("groups all owned base items by slot and shows filter pills", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);

    // Filter pills
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Weapon" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Head" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Body" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acc." })).toBeInTheDocument();

    // All 4 active slot groups are rendered with all 14 base items
    const weaponSection = screen.getByRole("region", { name: "Weapon items" });
    expect(within(weaponSection).getAllByRole("button")).toHaveLength(5);
    expect(screen.getByRole("region", { name: "Head items" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Body items" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Accessory items" })).toBeInTheDocument();
  });

  it("enables signature items for the active hero and grays out non-available items as Coming soon", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);

    const staffCard = screen.getByRole("button", { name: /Gandalf's Staff \(Weapon\)/i });
    expect(staffCard).toBeEnabled();
    expect(staffCard).toHaveAttribute("aria-pressed", "false");

    const andurilCard = screen.getByRole("button", { name: /Andúril \(Weapon\) — Coming soon/i });
    expect(andurilCard).toBeDisabled();
    expect(andurilCard).toHaveClass("coming-soon");
    expect(andurilCard).toHaveTextContent("Coming soon");

    const bodySection = screen.getByRole("region", { name: "Body items" });
    expect(bodySection).toHaveTextContent("3 available · 3 total");
    expect(within(bodySection).getByRole("button", { name: /Lórien Elven Cloak \(Body\)/i })).toBeEnabled();
    expect(within(bodySection).getByRole("button", { name: /Gondor Mail \(Body\)/i })).toBeEnabled();
    expect(within(bodySection).getByRole("button", { name: /Grey Wizard Cloak \(Body\)/i })).toBeEnabled();
  });

  it("toggles an item on and off when tapped", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Grey Wizard Hat \(Head\)/i }));
    expect(onChange).toHaveBeenCalledWith({ head: "gandalf-hat" });

    rerender(
      <Loadout
        characterKey="gandalf"
        equipped={{ head: "gandalf-hat" }}
        unlocks={[]}
        saving={false}
        onChange={onChange}
      />,
    );
    const equippedHat = screen.getByRole("button", { name: /Grey Wizard Hat \(Head\), equipped/i });
    expect(equippedHat).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(equippedHat);
    expect(onChange).toHaveBeenLastCalledWith({});
  });

  it("filters visible slot groups when a slot pill is clicked", () => {
    render(<Loadout characterKey="aragorn" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(screen.queryByRole("region", { name: "Weapon items" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Body items" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Body items" })).getAllByRole("button")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("region", { name: "Weapon items" })).toBeInTheDocument();
  });

  it("disables interactive cards while saving", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /Gandalf's Staff \(Weapon\)/i })).toBeDisabled();
  });
});
