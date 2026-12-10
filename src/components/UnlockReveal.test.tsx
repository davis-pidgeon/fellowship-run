// src/components/UnlockReveal.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { UnlockReveal } from "./UnlockReveal";

describe("UnlockReveal", () => {
  it("renders nothing for an empty queue", () => {
    const { container } = render(<UnlockReveal queue={[]} onDone={() => {}} />);
    expect(container.firstChild).toBeNull();
  });
  it("shows the first collectable's name and fires onDone on dismiss", () => {
    const onDone = vi.fn();
    render(<UnlockReveal queue={["anduril"]} onDone={onDone} />);
    expect(screen.getByText(/And[uú]ril/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("dialog"));
    expect(onDone).toHaveBeenCalledWith("anduril");
  });
  it("renders festive holiday badge and styling for Christmas unlocks", () => {
    const { container } = render(<UnlockReveal queue={["santa-hat"]} onDone={() => {}} />);
    expect(screen.getByText(/Holiday Gear Unlocked/i)).toBeInTheDocument();
    expect(screen.getByText("Santa's Hat")).toBeInTheDocument();
    expect(screen.getByText("Run 12 mi in December")).toBeInTheDocument();
    expect(container.querySelector(".reveal.reveal-christmas")).toBeInTheDocument();
  });
});
