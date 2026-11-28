import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { syncStandaloneViewport } from "./standaloneViewport";

const originalScreen = window.screen;
const originalMatchMedia = window.matchMedia;
const originalInnerWidth = window.innerWidth;
const originalInnerHeight = window.innerHeight;

beforeEach(() => {
  document.documentElement.classList.remove("ios-standalone");
  document.documentElement.style.removeProperty("--app-height");
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  Object.defineProperty(window, "screen", { value: originalScreen, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: originalInnerWidth, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: originalInnerHeight, configurable: true });
  window.matchMedia = originalMatchMedia;
  document.documentElement.classList.remove("ios-standalone");
  document.documentElement.style.removeProperty("--app-height");
});

describe("syncStandaloneViewport", () => {
  it("sets --app-height and ios-standalone class when iOS black-translucent trims innerHeight by safe-area-top", () => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(window, "screen", { value: { width: 393, height: 852 }, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 393, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 793, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;

    expect(syncStandaloneViewport()).toBe(852);
    expect(document.documentElement.classList.contains("ios-standalone")).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("852px");
  });

  it("compensates when window.innerHeight reports 852 but position:fixed inset:0 measures 793", () => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(window, "screen", { value: { width: 393, height: 852 }, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 393, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 852, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      height: 793,
      width: 0,
      top: 0,
      left: 0,
      bottom: 793,
      right: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    expect(syncStandaloneViewport()).toBe(852);
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("852px");
  });

  it("clears --app-height and ios-standalone class outside iOS standalone mode", () => {
    document.documentElement.classList.add("ios-standalone");
    document.documentElement.style.setProperty("--app-height", "852px");
    Object.defineProperty(navigator, "standalone", { value: false, configurable: true });

    expect(syncStandaloneViewport()).toBeNull();
    expect(document.documentElement.classList.contains("ios-standalone")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("");
  });

  it("locks --app-height to 852 when already full height, and removes it when keyboard shrinks >100pt", () => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(window, "screen", { value: { width: 393, height: 852 }, configurable: true });
    Object.defineProperty(window, "innerWidth", { value: 393, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;

    Object.defineProperty(window, "innerHeight", { value: 852, configurable: true });
    expect(syncStandaloneViewport()).toBe(852);
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("852px");

    Object.defineProperty(window, "innerHeight", { value: 500, configurable: true });
    expect(syncStandaloneViewport()).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--app-height")).toBe("");
  });
});
