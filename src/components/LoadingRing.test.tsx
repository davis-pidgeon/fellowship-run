import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LoadingRing } from "./LoadingRing";
import { EVENT_EFFECTS_STORAGE_KEY, setEventEffectsEnabled } from "../lib/eventMode";

describe("LoadingRing", () => {
  afterEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
  });

  it("renders Christmas lights variant and event badge when Event Effects are enabled", () => {
    setEventEffectsEnabled(true);
    render(<LoadingRing label="Summoning the Fellowship…" />);
    const ring = screen.getByRole("status", { name: "Loading" });
    expect(ring).toHaveClass("pixel-ring--christmas");
    expect(ring.querySelectorAll("span")).toHaveLength(12);
    expect(ring.querySelector(".bulb-red")).toBeInTheDocument();
    expect(ring.querySelector(".bulb-green")).toBeInTheDocument();
    expect(ring.querySelector(".bulb-gold")).toBeInTheDocument();
    expect(ring.querySelector(".bulb-ice")).toBeInTheDocument();
    expect(screen.getByText(/Christmas Edition/i)).toBeInTheDocument();
    expect(screen.getByText("Summoning the Fellowship…")).toBeInTheDocument();
  });

  it("restores the classic gold ring without badge when Event Effects are toggled off", () => {
    setEventEffectsEnabled(false);
    render(<LoadingRing />);
    const ring = screen.getByRole("status", { name: "Loading" });
    expect(ring).not.toHaveClass("pixel-ring--christmas");
    expect(ring.querySelector(".bulb-red")).not.toBeInTheDocument();
    expect(screen.queryByText(/Christmas Edition/i)).not.toBeInTheDocument();
  });
});
