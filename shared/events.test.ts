import { describe, expect, it } from "vitest";
import { ACTIVE_EVENT, isEventActive, type AppEvent } from "./events.js";

describe("shared/events", () => {
  it("exposes Christmas Edition as the active event", () => {
    expect(ACTIVE_EVENT).not.toBeNull();
    expect(ACTIVE_EVENT?.id).toBe("christmas");
    expect(ACTIVE_EVENT?.badge).toContain("Christmas Edition");
    expect(isEventActive("christmas")).toBe(true);
  });

  it("returns false when no event is active or a different event is passed", () => {
    expect(isEventActive("christmas", null)).toBe(false);
    const other = { id: "halloween" } as unknown as AppEvent;
    expect(isEventActive("christmas", other)).toBe(false);
  });
});
