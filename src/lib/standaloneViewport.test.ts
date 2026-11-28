import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { syncStandaloneViewport } from "./standaloneViewport";

const originalScreen = window.screen;
const originalMatchMedia = window.matchMedia;
const originalInnerWidth = window.innerWidth;
const originalInnerHeight = window.innerHeight;

beforeEach(() => {
  document.documentElement.style.removeProperty("--app-height");
});

afterEach(() => {
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  Object.defineProperty(window, "screen", { value: originalScreen, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: originalInnerWidth, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: originalInnerHeight, configurable: true });
  window.matchMedia = originalMatchMedia;
  document.documentElement.style.removeProperty("--app-height");
});

describe("syncStandaloneViewport", () => {
  it("sets --app-height to physical screen height when iOS black-translucent trims innerHeight by safe-area-top", () => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(window, "screen", { value: { width: 393, height: 852 }, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 393, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 793, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;

    expect(syncStandaloneViewport()).toBe(852);
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("852px");
  });

  it("clears --app-height outside iOS standalone mode", () => {
    document.documentElement.style.setProperty("--app-height", "852px");
    Object.defineProperty(navigator, "standalone", { value: false, configurable: true });

    expect(syncStandaloneViewport()).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("");
  });

  it("does not set --app-height when innerHeight already matches screen height or shrinks >100pt (keyboard)", () => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(window, "screen", { value: { width: 393, height: 852 }, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 393, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;

    Object.defineProperty(window, "innerHeight", { value: 852, configurable: true });
    expect(syncStandaloneViewport()).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("");

    Object.defineProperty(window, "innerHeight", { value: 500, configurable: true });
    expect(syncStandaloneViewport()).toBeNull();
  });
});
