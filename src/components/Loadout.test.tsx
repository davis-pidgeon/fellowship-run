import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { Loadout } from "./Loadout";

describe("Loadout", () => {
  it("groups owned base items plus locked active-event items by slot and shows filter pills", () => {
    render(
      <Loadout
        characterKey="gandalf"
        equipped={{}}
        unlocks={[]}
        unlockProgress={{ "santa-coat": { current: 14, target: 25 } }}
        saving={false}
        onChange={() => {}}
      />
    );

    // Filter pills
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Weapon" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Head" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Body" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acc." })).toBeInTheDocument();

    // All 4 active slot groups are rendered (5 default + 1 seasonal weapon, 3+1 head, 3+1 body, 3+1 acc)
    const weaponSection = screen.getByRole("region", { name: "Weapon items" });
    expect(within(weaponSection).getAllByRole("button")).toHaveLength(6);
    expect(screen.getByRole("region", { name: "Head items" })).toBeInTheDocument();
    const bodySection = screen.getByRole("region", { name: "Body items" });
    expect(within(bodySection).getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("region", { name: "Accessory items" })).toBeInTheDocument();

    // Locked active seasonal item displays hint + progress and is disabled
    const santaCoat = within(bodySection).getByRole("button", {
      name: /Santa's Coat \(Body\) — Locked: Run 25 mi in December \(14 \/ 25 mi\)/i,
    });
    expect(santaCoat).toBeDisabled();
    expect(santaCoat).toHaveClass("locked");
  });

  it("hides unearned seasonal items when no event is active, while keeping unlocked seasonal items", () => {
    render(
      <Loadout
        characterKey="gandalf"
        equipped={{}}
        unlocks={["rudolph-nose"]}
        activeEvent={null}
        saving={false}
        onChange={() => {}}
      />
    );

    const bodySection = screen.getByRole("region", { name: "Body items" });
    expect(within(bodySection).getAllByRole("button")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Santa's Coat/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rudolph's Red Nose \(Accessory\)/i })).toBeEnabled();
  });

  it("enables universal and signature items for the active hero and grays out non-available items as Coming soon", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);

    const weaponSection = screen.getByRole("region", { name: "Weapon items" });
    expect(weaponSection).toHaveTextContent("4 available · 6 total");

    const staffCard = within(weaponSection).getByRole("button", { name: /Gandalf's Staff \(Weapon\)/i });
    expect(staffCard).toBeEnabled();
    expect(staffCard).toHaveAttribute("aria-pressed", "false");
    expect(within(weaponSection).getByRole("button", { name: /Sting \(Weapon\)/i })).toBeEnabled();
    expect(within(weaponSection).getByRole("button", { name: /Andúril \(Weapon\)/i })).toBeEnabled();
    expect(within(weaponSection).getByRole("button", { name: /Elven Bow \(Weapon\)/i })).toBeEnabled();

    const axeCard = within(weaponSection).getByRole("button", { name: /Dwarven Axe \(Weapon\) — Coming soon/i });
    expect(axeCard).toBeDisabled();
    expect(axeCard).toHaveClass("coming-soon");
    expect(axeCard).toHaveTextContent("Coming soon");

    const headSection = screen.getByRole("region", { name: "Head items" });
    expect(headSection).toHaveTextContent("3 available · 4 total");
    expect(within(headSection).getByRole("button", { name: /Grey Wizard Hat \(Head\)/i })).toBeEnabled();
    expect(within(headSection).getByRole("button", { name: /Dwarven Helm \(Head\)/i })).toBeEnabled();
    expect(within(headSection).getByRole("button", { name: /Rohan Helm \(Head\)/i })).toBeEnabled();

    const bodySection = screen.getByRole("region", { name: "Body items" });
    expect(bodySection).toHaveTextContent("3 available · 4 total");
    expect(within(bodySection).getByRole("button", { name: /Lórien Elven Cloak \(Body\)/i })).toBeEnabled();
    expect(within(bodySection).getByRole("button", { name: /Gondor Mail \(Body\)/i })).toBeEnabled();
    expect(within(bodySection).getByRole("button", { name: /Grey Wizard Cloak \(Body\)/i })).toBeEnabled();

    const accessorySection = screen.getByRole("region", { name: "Accessory items" });
    expect(accessorySection).toHaveTextContent("3 available · 4 total");
    expect(within(accessorySection).getByRole("button", { name: /The One Ring \(Accessory\)/i })).toBeEnabled();
    expect(within(accessorySection).getByRole("button", { name: /Sam's Pack \(Accessory\)/i })).toBeEnabled();
    expect(within(accessorySection).getByRole("button", { name: /Horn of Gondor \(Accessory\)/i })).toBeEnabled();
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
    expect(within(screen.getByRole("region", { name: "Body items" })).getAllByRole("button")).toHaveLength(4);

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("region", { name: "Weapon items" })).toBeInTheDocument();
  });

  it("disables interactive cards while saving", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /Gandalf's Staff \(Weapon\)/i })).toBeDisabled();
  });
});
