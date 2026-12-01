import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Loadout } from "./Loadout";

describe("Loadout", () => {
  it("renders a row for each gear slot", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);
    expect(screen.getByLabelText("Weapon slot")).toBeInTheDocument();
    expect(screen.getByLabelText("Head slot")).toBeInTheDocument();
    expect(screen.getByLabelText("Body slot")).toBeInTheDocument();
    expect(screen.getByLabelText("Accessory slot")).toBeInTheDocument();
  });

  it("shows 'None' when nothing is equipped in a slot", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);
    const weaponSelect = screen.getByLabelText("Weapon slot") as HTMLSelectElement;
    expect(weaponSelect.value).toBe("");
  });

  it("calls onChange with the slot set when an owned item is selected", () => {
    const onChange = vi.fn();
    render(
      <Loadout
        characterKey="gandalf"
        equipped={{}}
        unlocks={["gandalf-hat"]}
        saving={false}
        onChange={onChange}
      />
    );
    const headSelect = screen.getByLabelText("Head slot");
    fireEvent.change(headSelect, { target: { value: "gandalf-hat" } });
    expect(onChange).toHaveBeenCalledWith({ head: "gandalf-hat" });
  });

  it("calls onChange without the slot when 'None' is selected", () => {
    const onChange = vi.fn();
    render(
      <Loadout
        characterKey="gandalf"
        equipped={{ head: "gandalf-hat" }}
        unlocks={["gandalf-hat"]}
        saving={false}
        onChange={onChange}
      />
    );
    const headSelect = screen.getByLabelText("Head slot");
    fireEvent.change(headSelect, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith({});
  });

  it("disables selects while saving", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving onChange={() => {}} />);
    expect(screen.getByLabelText("Weapon slot")).toBeDisabled();
  });

  it("only offers signature items for the active hero and disables empty slots", () => {
    render(<Loadout characterKey="gandalf" equipped={{}} unlocks={[]} saving={false} onChange={() => {}} />);
    const weaponOptions = [...(screen.getByLabelText("Weapon slot") as HTMLSelectElement).options].map((o) => o.value);
    expect(weaponOptions).toEqual(["", "gandalf-staff"]);
    expect(screen.getByLabelText("Accessory slot")).toBeDisabled();
  });
});
