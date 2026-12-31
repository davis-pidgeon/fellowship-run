import { describe, expect, it } from "vitest";
import { ACTIVE_EVENT, hasWinterSnow, isEventActive, type AppEvent } from "./events.js";

describe("shared/events", () => {
  it("exposes New Year's Edition with winter snow as the active event", () => {
    expect(ACTIVE_EVENT).not.toBeNull();
    expect(ACTIVE_EVENT?.id).toBe("new-year");
    expect(ACTIVE_EVENT?.badge).toContain("New Year's Edition");
    expect(isEventActive("new-year")).toBe(true);
    expect(isEventActive("christmas")).toBe(false);
    expect(hasWinterSnow()).toBe(true);
  });

  it("returns false when no event is active or a different event is passed", () => {
    expect(isEventActive("new-year", null)).toBe(false);
    expect(hasWinterSnow(null)).toBe(false);
    const other = { id: "christmas" } as unknown as AppEvent;
    expect(isEventActive("new-year", other)).toBe(false);
    expect(isEventActive("christmas", other)).toBe(true);
    expect(hasWinterSnow(other)).toBe(false);
  });
});
