import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { MeResponse } from "../api-client";
import { DEFAULT_SANTA_DIALOG } from "../../shared/santa-dialog";
import Admin from "./Admin";

const adminMe: MeResponse = {
  user: {
    id: "u1",
    displayName: "Davis Pidgeon",
    avatarUrl: null,
    chosenCharacter: "aragorn",
    color: "#e8c96a",
    totalMiles: 100,
    equippedItems: {},
  },
  isAdmin: true,
  fellowships: [{ id: "f1", name: "The Fellowship" }],
  fellowship: { id: "f1", name: "The Fellowship" },
  members: [],
  fellowshipMiles: 100,
  openedQuests: [],
  notifiedAchievements: [],
  weeklyBadges: [],
  unlocks: [],
  santaDialog: DEFAULT_SANTA_DIALOG,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Admin page tabs", () => {
  it("switches between Fellowships, Release Push, and Santa Dialog tabs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("kind=santa-dialog")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ categories: DEFAULT_SANTA_DIALOG, updatedAt: null, isCustom: false }),
              { status: 200 }
            )
          );
        }
        if (url.includes("kind=release-push")) {
          return Promise.resolve(
            new Response(JSON.stringify({ ok: true, eligibleUserCount: 2, alreadySent: false }), { status: 200 })
          );
        }
        if (url.includes("/api/admin/members")) {
          return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
        }
        return Promise.resolve(new Response(JSON.stringify({ fellowships: [] }), { status: 200 }));
      })
    );

    render(
      <MemoryRouter>
        <Admin me={adminMe} />
      </MemoryRouter>
    );

    expect(screen.getByRole("tab", { name: "Fellowships" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Fellowships" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Santa Dialog/i }));
    expect(screen.getByRole("tab", { name: /Santa Dialog/i })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("admin-santa-dialog-panel")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Release Push" }));
    expect(screen.getByRole("heading", { name: "Release Push" })).toBeInTheDocument();
    expect(await screen.findByText(/Not sent yet/i)).toBeInTheDocument();
  });
});
