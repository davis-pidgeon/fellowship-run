import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LoadingRing } from "./LoadingRing";
import { EVENT_EFFECTS_STORAGE_KEY, setEventEffectsEnabled } from "../lib/eventMode";

describe("LoadingRing", () => {
  afterEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
  });

  it("renders New Year's sparkler variant and event badge when Event Effects are enabled", () => {
    setEventEffectsEnabled(true);
    render(<LoadingRing label="Summoning the Fellowship…" />);
    const ring = screen.getByRole("status", { name: "Loading" });
    expect(ring).toHaveClass("pixel-ring--new-year");
    expect(ring).not.toHaveClass("pixel-ring--christmas");
    expect(ring.querySelectorAll("span")).toHaveLength(12);
    expect(ring.querySelector(".spark-gold")).toBeInTheDocument();
    expect(ring.querySelector(".spark-ivory")).toBeInTheDocument();
    expect(ring.querySelector(".spark-ice")).toBeInTheDocument();
    expect(ring.querySelector(".spark-silver")).toBeInTheDocument();
    expect(screen.getByText(/New Year's Edition/i)).toBeInTheDocument();
    expect(screen.getByText("Summoning the Fellowship…")).toBeInTheDocument();
  });

  it("restores the classic gold ring without badge when Event Effects are toggled off", () => {
    setEventEffectsEnabled(false);
    render(<LoadingRing />);
    const ring = screen.getByRole("status", { name: "Loading" });
    expect(ring).not.toHaveClass("pixel-ring--new-year");
    expect(ring).not.toHaveClass("pixel-ring--christmas");
    expect(ring.querySelector(".spark-gold")).not.toBeInTheDocument();
    expect(screen.queryByText(/New Year's Edition/i)).not.toBeInTheDocument();
  });
});
