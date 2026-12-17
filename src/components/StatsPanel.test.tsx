import { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { StatsPanel, STATS_LENS_STORAGE_KEY, HUD_CYCLE_INTERVAL_MS, HUD_ORB_SIZE, nextLandmark } from "./StatsPanel";
import type { MeResponse } from "../api-client";

const me: MeResponse = {
  user: { id: "u1", displayName: "Davis", avatarUrl: null, chosenCharacter: "aragorn", color: "#e53935", totalMiles: 458, equippedItems: {} },
  isAdmin: false,
  fellowships: [{ id: "f1", name: "The Fellowship" }],
  fellowship: { id: "f1", name: "The Fellowship" },
  members: [
    { id: "u1", displayName: "Davis", chosenCharacter: "aragorn", color: "#e53935", totalMiles: 458, openedQuests: [], stats: { runs: 0, longestMiles: 0, avgMiles: 0, avgPaceSecPerMile: null, weekStreak: 0, mostCommonActivity: null }, activities: [], equippedItems: {} },
    { id: "u2", displayName: "Sam", chosenCharacter: "frodo", color: "#1e88e5", totalMiles: 200, openedQuests: [], stats: { runs: 0, longestMiles: 0, avgMiles: 0, avgPaceSecPerMile: null, weekStreak: 0, mostCommonActivity: null }, activities: [], equippedItems: {} },
  ],
  fellowshipMiles: 658,
  openedQuests: [],
  notifiedAchievements: [],
  weeklyBadges: [],
  unlocks: [],
};

const multiFellowships = [
  { id: "f1", name: "The Fellowship" },
  { id: "f2", name: "Shire Striders" },
];

describe("nextLandmark", () => {
  it("returns the next landmark ahead", () => {
    expect(nextLandmark(458)?.name).toBe("Mines of Moria");
  });
  it("returns null past the end", () => {
    expect(nextLandmark(2000)).toBeNull();
  });
});

describe("StatsPanel", () => {
  beforeEach(() => {
    localStorage.removeItem(STATS_LENS_STORAGE_KEY);
  });

  afterEach(() => {
    localStorage.removeItem(STATS_LENS_STORAGE_KEY);
  });

  it("shows both personal and fellowship percentages", () => {
    render(<StatsPanel me={me} onSync={() => {}} syncing={false} onSelectMember={() => {}} fellowships={me.fellowships} fellowshipId="f1" onSelectFellowship={() => {}} />);
    // personal: 458/1779 ≈ 25.7% ; fellowship: 658/1779 ≈ 37.0%
    expect(screen.getByText(/25\.7%/)).toBeInTheDocument();
    expect(screen.getByText(/37\.0%/)).toBeInTheDocument();
  });
  it("lists members sorted by miles", () => {
    render(<StatsPanel me={me} onSync={() => {}} syncing={false} onSelectMember={() => {}} fellowships={me.fellowships} fellowshipId="f1" onSelectFellowship={() => {}} />);
    const rows = screen.getAllByTestId("leader-row");
    expect(rows[0]).toHaveTextContent("Davis");
    expect(rows[1]).toHaveTextContent("Sam");
  });
  it("fires onSync when the button is clicked", () => {
    const onSync = vi.fn();
    render(<StatsPanel me={me} onSync={onSync} syncing={false} onSelectMember={() => {}} fellowships={me.fellowships} fellowshipId="f1" onSelectFellowship={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /sync/i }));
    expect(onSync).toHaveBeenCalled();
  });
  it("toggles the detail lens between Me and Fellowship", () => {
    render(<StatsPanel me={me} onSync={() => {}} syncing={false} onSelectMember={() => {}} fellowships={me.fellowships} fellowshipId="f1" onSelectFellowship={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /fellowship/i }));
    // fellowship at 658 mi -> next landmark still Moria (800), distance 142
    expect(screen.getByTestId("next-landmark")).toHaveTextContent(/142/);
  });

  it("renders compact circular compass ring when collapsed and hides Sync Strava, Fellowship switcher, and refresh", () => {
    render(
      <StatsPanel
        me={me}
        collapsed={true}
        onSync={() => {}}
        syncing={false}
        onSelectMember={() => {}}
        fellowships={multiFellowships}
        fellowshipId="f1"
        onSelectFellowship={() => {}}
      />
    );
    const orb = screen.getByTestId("hud-compass-orb");
    expect(HUD_ORB_SIZE).toBe(64);
    expect(orb.querySelector("svg.hud-compass-svg")).toHaveAttribute("viewBox", "0 0 60 60");
    expect(orb).toHaveAttribute("aria-expanded", "false");
    expect(orb).toHaveAttribute("data-lens", "me");
    expect(orb).toHaveTextContent("25.7%");
    expect(orb).toHaveTextContent("You");
    expect(screen.queryByRole("button", { name: /sync/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/choose fellowship/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /refresh page/i })).not.toBeInTheDocument();
    const arc = screen.getByTestId("hud-compass-arc");
    expect(arc).toHaveAttribute("stroke", "#e53935");
    expect(arc).toHaveAttribute("stroke-opacity", "1");
  });

  it("expands on orb click to show Sync Strava, Fellowship switcher, and refresh, and remembers Me/Fellowship filter across remounts", () => {
    function Harness() {
      const [collapsed, setCollapsed] = useState(true);
      return (
        <StatsPanel
          me={me}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          onSync={() => {}}
          syncing={false}
          onSelectMember={() => {}}
          fellowships={multiFellowships}
          fellowshipId="f1"
          onSelectFellowship={() => {}}
        />
      );
    }

    const { unmount } = render(<Harness />);
    fireEvent.click(screen.getByTestId("hud-compass-orb"));

    expect(screen.getByRole("button", { name: /sync strava/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/choose fellowship/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /refresh page/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^fellowship$/i }));
    expect(localStorage.getItem(STATS_LENS_STORAGE_KEY)).toBe("fellowship");

    fireEvent.click(screen.getByRole("button", { name: /collapse panel/i }));
    const orb = screen.getByTestId("hud-compass-orb");
    expect(orb).toHaveAttribute("data-lens", "fellowship");
    expect(orb).toHaveTextContent("37.0%");
    expect(orb).toHaveTextContent("Team");
    expect(screen.getByTestId("hud-compass-arc")).toHaveAttribute("stroke", "#c0392b");

    unmount();
    render(<Harness />);
    const remountOrb = screen.getByTestId("hud-compass-orb");
    expect(remountOrb).toHaveAttribute("data-lens", "fellowship");
    expect(remountOrb).toHaveTextContent("37.0%");
    expect(remountOrb).toHaveTextContent("Team");
  });

  it("renders 0% and 100% edge cases cleanly without stray arc dot or clipping", () => {
    const zeroMe: MeResponse = {
      ...me,
      user: { ...me.user, totalMiles: 0 },
      fellowshipMiles: 0,
    };
    const { rerender } = render(
      <StatsPanel
        me={zeroMe}
        collapsed={true}
        onSync={() => {}}
        syncing={false}
        onSelectMember={() => {}}
        fellowships={me.fellowships}
        fellowshipId="f1"
        onSelectFellowship={() => {}}
      />
    );
    expect(screen.getByTestId("hud-compass-orb")).toHaveTextContent("0.0%");
    const zeroArc = screen.getByTestId("hud-compass-arc");
    expect(zeroArc).toHaveAttribute("stroke-opacity", "0");
    expect(Number(zeroArc.getAttribute("stroke-dashoffset"))).toBeGreaterThan(0);

    const fullMe: MeResponse = {
      ...me,
      user: { ...me.user, totalMiles: 2500 },
      fellowshipMiles: 2500,
    };
    rerender(
      <StatsPanel
        me={fullMe}
        collapsed={true}
        onSync={() => {}}
        syncing={false}
        onSelectMember={() => {}}
        fellowships={me.fellowships}
        fellowshipId="f1"
        onSelectFellowship={() => {}}
      />
    );
    expect(screen.getByTestId("hud-compass-orb")).toHaveTextContent("100%");
    const fullArc = screen.getByTestId("hud-compass-arc");
    expect(fullArc).toHaveAttribute("stroke-opacity", "1");
    expect(Number(fullArc.getAttribute("stroke-dashoffset"))).toBeCloseTo(0, 5);
  });

  it("cycles cleanly between You and Team while collapsed without overwriting saved lens", () => {
    vi.useFakeTimers();
    try {
      render(
        <StatsPanel
          me={me}
          collapsed={true}
          onSync={() => {}}
          syncing={false}
          onSelectMember={() => {}}
          fellowships={me.fellowships}
          fellowshipId="f1"
          onSelectFellowship={() => {}}
        />
      );

      const orb = screen.getByTestId("hud-compass-orb");
      expect(orb).toHaveAttribute("data-lens", "me");
      expect(orb).toHaveTextContent("25.7%");
      expect(orb).toHaveTextContent("You");
      expect(screen.getByTestId("hud-compass-arc")).toHaveAttribute("stroke", "#e53935");

      act(() => {
        vi.advanceTimersByTime(HUD_CYCLE_INTERVAL_MS);
      });
      expect(orb).toHaveAttribute("data-lens", "fellowship");
      expect(screen.getByTestId("hud-orb-outgoing")).toHaveTextContent("You");
      expect(screen.getByTestId("hud-compass-arc")).toHaveAttribute("stroke", "#c0392b");

      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(screen.queryByTestId("hud-orb-outgoing")).not.toBeInTheDocument();
      expect(orb).toHaveTextContent("37.0%");
      expect(orb).toHaveTextContent("Team");
      expect(localStorage.getItem(STATS_LENS_STORAGE_KEY)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(HUD_CYCLE_INTERVAL_MS);
      });
      expect(orb).toHaveAttribute("data-lens", "me");
      expect(screen.getByTestId("hud-compass-arc")).toHaveAttribute("stroke", "#e53935");
    } finally {
      vi.useRealTimers();
    }
  });

  it("pauses orb auto-cycling when prefers-reduced-motion is enabled", () => {
    vi.useFakeTimers();
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    try {
      render(
        <StatsPanel
          me={me}
          collapsed={true}
          onSync={() => {}}
          syncing={false}
          onSelectMember={() => {}}
          fellowships={me.fellowships}
          fellowshipId="f1"
          onSelectFellowship={() => {}}
        />
      );
      const orb = screen.getByTestId("hud-compass-orb");
      expect(orb).toHaveAttribute("data-lens", "me");

      act(() => {
        vi.advanceTimersByTime(HUD_CYCLE_INTERVAL_MS * 2);
      });
      expect(orb).toHaveAttribute("data-lens", "me");
      expect(orb).toHaveTextContent("You");
    } finally {
      window.matchMedia = origMatchMedia;
      vi.useRealTimers();
    }
  });
});
