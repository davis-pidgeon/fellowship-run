import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProfileDetail } from "./ProfileDetail";
import type { Member } from "../api-client";

const selfMember: Member = {
  id: "u1",
  displayName: "Davis Pidgeon",
  chosenCharacter: "gandalf",
  color: "#8e24aa",
  totalMiles: 66.9,
  openedQuests: [],
  stats: {
    runs: 17,
    longestMiles: 7.1,
    avgMiles: 3.9,
    avgPaceSecPerMile: 623,
    weekStreak: 3,
    mostCommonActivity: "Run",
  },
  activities: [{ name: "Morning Jog", date: "2026-12-01T12:00:00Z" }],
  fellowshipName: "Frodo's Fellowship",
  equippedItems: { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" },
};

describe("ProfileDetail Gear Up customizer", () => {
  it("keeps the 4 primary tabs on one row without a Wearables tab and shows Gear Up for self", () => {
    render(
      <ProfileDetail
        member={selfMember}
        onClose={() => {}}
        isSelf
        unlocks={[]}
        onSaveLoadout={() => {}}
        onChangeCharacter={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Stats" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Achievements" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sayings" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Wearables" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Gear Up/i })).toBeInTheDocument();
  });

  it("hides Gear Up on other runners' player cards", () => {
    render(<ProfileDetail member={selfMember} onClose={() => {}} isSelf={false} />);
    expect(screen.queryByRole("button", { name: /Gear Up/i })).not.toBeInTheDocument();
  });

  it("swaps KPIs for Option C switcher + visual tray on Gear Up, and opens Option B hero scroll when tapping hero name", () => {
    const onChangeCharacter = vi.fn();
    const onSaveLoadout = vi.fn();
    render(
      <ProfileDetail
        member={selfMember}
        onClose={() => {}}
        isSelf
        unlocks={[]}
        onSaveLoadout={onSaveLoadout}
        onChangeCharacter={onChangeCharacter}
      />,
    );

    // KPI visible initially
    expect(screen.getByText("Runs")).toBeInTheDocument();

    // Tap Gear Up
    fireEvent.click(screen.getByRole("button", { name: /Gear Up/i }));
    expect(screen.queryByText("Runs")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Done/i })).toBeInTheDocument();

    // Option C <- Hero -> switcher
    fireEvent.click(screen.getByRole("button", { name: "Next hero" }));
    expect(onChangeCharacter).toHaveBeenCalledWith("boromir");
    fireEvent.click(screen.getByRole("button", { name: "Previous hero" }));
    expect(onChangeCharacter).toHaveBeenCalledWith("gimli");

    // Tap hero name to open Option B scrollable hero strip
    expect(screen.queryByRole("listbox", { name: "Choose hero" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Choose hero: Gandalf/i }));
    const strip = screen.getByRole("listbox", { name: "Choose hero" });
    expect(strip).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "Aragorn" }));
    expect(onChangeCharacter).toHaveBeenCalledWith("aragorn");

    // Tap Done returns to KPIs
    fireEvent.click(screen.getByRole("button", { name: /Done/i }));
    expect(screen.getByText("Runs")).toBeInTheDocument();
  });
});
