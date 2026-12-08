import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  EVENT_EFFECTS_STORAGE_KEY,
  getEventEffectsEnabled,
  setEventEffectsEnabled,
  useEventEffectsEnabled,
  useReducedMotion,
} from "./eventMode";

describe("src/lib/eventMode", () => {
  beforeEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
  });

  afterEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
    vi.restoreAllMocks();
  });

  it("defaults event effects to ON when unset and persists OFF/ON toggles", () => {
    expect(getEventEffectsEnabled()).toBe(true);
    setEventEffectsEnabled(false);
    expect(window.localStorage.getItem(EVENT_EFFECTS_STORAGE_KEY)).toBe("0");
    expect(getEventEffectsEnabled()).toBe(false);

    setEventEffectsEnabled(true);
    expect(window.localStorage.getItem(EVENT_EFFECTS_STORAGE_KEY)).toBe("1");
    expect(getEventEffectsEnabled()).toBe(true);
  });

  it("synchronizes multiple hook subscribers immediately when toggled", () => {
    const h1 = renderHook(() => useEventEffectsEnabled());
    const h2 = renderHook(() => useEventEffectsEnabled());
    expect(h1.result.current[0]).toBe(true);
    expect(h2.result.current[0]).toBe(true);

    act(() => {
      h1.result.current[1](false);
    });
    expect(h1.result.current[0]).toBe(false);
    expect(h2.result.current[0]).toBe(false);

    act(() => {
      h2.result.current[1](true);
    });
    expect(h1.result.current[0]).toBe(true);
    expect(h2.result.current[0]).toBe(true);
  });

  it("tracks prefers-reduced-motion media query", () => {
    let listener: ((e: MediaQueryListEvent) => void) | null = null;
    const mq = {
      matches: true,
      addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
        listener = cb;
      },
      removeEventListener: vi.fn(),
    };
    vi.spyOn(window, "matchMedia").mockReturnValue(mq as unknown as MediaQueryList);

    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);

    act(() => {
      listener?.({ matches: false } as MediaQueryListEvent);
    });
    expect(result.current).toBe(false);
  });
});
