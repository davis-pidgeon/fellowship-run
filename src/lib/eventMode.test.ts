import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  EVENT_EFFECTS_STORAGE_KEY,
  SNOW_CHECKPOINT_STORAGE_PREFIX,
  getEventEffectsEnabled,
  getSnowCheckpoint,
  getSnowCheckpointKey,
  readSnowPreviewOverride,
  setEventEffectsEnabled,
  setSnowCheckpoint,
  useEventEffectsEnabled,
  useReducedMotion,
} from "./eventMode";

describe("src/lib/eventMode", () => {
  beforeEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(SNOW_CHECKPOINT_STORAGE_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
  });

  afterEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(SNOW_CHECKPOINT_STORAGE_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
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

  it("persists per-user seasonal snow checkpoints safely in localStorage", () => {
    expect(getSnowCheckpoint("2026", "user-1")).toBeNull();
    expect(getSnowCheckpointKey("2026", "user-1")).toBe(
      `${SNOW_CHECKPOINT_STORAGE_PREFIX}:2026:user-1`
    );

    setSnowCheckpoint("2026", 8 / 25, "user-1", new Date("2026-12-08T18:00:00Z"));
    setSnowCheckpoint("2026", 1 / 25, "user-2", new Date("2026-12-01T10:00:00Z"));

    expect(getSnowCheckpoint("2026", "user-1")).toEqual({
      fraction: 0.32,
      updatedAt: "2026-12-08T18:00:00.000Z",
    });
    expect(getSnowCheckpoint("2026", "user-2")?.fraction).toBeCloseTo(0.04, 6);

    // Clamps out-of-range values and tolerates corrupt JSON
    setSnowCheckpoint("2026", 1.5, "user-1");
    expect(getSnowCheckpoint("2026", "user-1")?.fraction).toBe(1);
    window.localStorage.setItem(getSnowCheckpointKey("2026", "user-1"), "{bad-json");
    expect(getSnowCheckpoint("2026", "user-1")).toBeNull();
  });

  it("parses non-destructive ?snowDay / ?snowFromDay Stage QA preview overrides", () => {
    expect(readSnowPreviewOverride("")).toBeNull();
    expect(readSnowPreviewOverride("?foo=bar")).toBeNull();
    expect(readSnowPreviewOverride("?snowFromDay=1&snowDay=8")).toEqual({
      startFraction: 1 / 25,
      targetFraction: 8 / 25,
    });
    expect(readSnowPreviewOverride("?snowFromDay=25&snowDay=25")).toEqual({
      startFraction: 1,
      targetFraction: 1,
    });
    expect(readSnowPreviewOverride("?snowDay=10")).toEqual({
      startFraction: 9 / 25,
      targetFraction: 10 / 25,
    });
  });
});
