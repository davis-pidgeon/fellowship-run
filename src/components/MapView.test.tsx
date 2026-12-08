import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Member } from "../api-client";
import {
  EVENT_EFFECTS_STORAGE_KEY,
  SNOW_CHECKPOINT_STORAGE_PREFIX,
  getSnowCheckpoint,
  setEventEffectsEnabled,
  setSnowCheckpoint,
} from "../lib/eventMode";
import {
  DEFAULT_SANTA_DIALOG,
  MAP_HEIGHT,
  MAP_WIDTH,
  SANTA_COOLDOWN_STEP_MS,
  SANTA_DIALOG_DURATION_MS,
  SNOW_ACCUMULATION_DURATION_MS,
  resetSantaSessionDialog,
} from "../lib/christmasMapData";

interface CapturedOverlay {
  url: string;
  bounds: [[number, number], [number, number]];
  zIndex?: number;
}

interface CapturedPolyline {
  positions: [number, number][];
}

interface CapturedSvgLayer {
  el: SVGElement;
  bounds: [[number, number], [number, number]];
  options?: { interactive?: boolean; zIndex?: number };
  boundsHistory: [[number, number], [number, number]][];
  handlers: Record<string, ((e?: unknown) => void)[]>;
  removed: boolean;
}

const capturedOverlays: CapturedOverlay[] = [];
const capturedPolylines: CapturedPolyline[] = [];
const capturedIcons: string[] = [];
const capturedSvgLayers: CapturedSvgLayer[] = [];
const mapHandlers: Record<string, ((e?: unknown) => void)[]> = {};
const canvasFillRect = vi.fn();
let mockOverlayPane = document.createElement("div");

vi.mock("leaflet", () => {
  class MockBounds {
    min: { x: number; y: number };
    max: { x: number; y: number };
    constructor(a: { x: number; y: number }, b: { x: number; y: number }) {
      this.min = a;
      this.max = b;
    }
    getSize() {
      return { x: Math.abs(this.max.x - this.min.x), y: Math.abs(this.max.y - this.min.y) };
    }
  }
  const mockLatLngBounds = (b: [[number, number], [number, number]]) => ({
    getNorthWest: () => ({ lat: b[1][0], lng: b[0][1] }),
    getSouthEast: () => ({ lat: b[0][0], lng: b[1][1] }),
  });
  return {
    default: {
      CRS: { Simple: {} },
      DomEvent: {
        stopPropagation: vi.fn(),
      },
      DomUtil: {
        setPosition: vi.fn(),
        setTransform: vi.fn(),
      },
      Bounds: MockBounds,
      latLngBounds: mockLatLngBounds,
      Layer: {
        extend: (proto: Record<string, unknown>) =>
          class {
            addTo(m: unknown) {
              if (typeof proto.onAdd === "function") (proto.onAdd as (m: unknown) => void).call(this, m);
              return this;
            }
            remove() {
              if (typeof proto.onRemove === "function") (proto.onRemove as () => void).call(this);
            }
            _reset() {
              if (typeof proto._reset === "function") (proto._reset as () => void).call(this);
            }
          },
      },
      icon: (opts: { className?: string }) => ({ className: opts?.className ?? "" }),
      svgOverlay: (
        el: SVGElement,
        bounds: [[number, number], [number, number]],
        options?: { interactive?: boolean; zIndex?: number }
      ) => {
        const layer: CapturedSvgLayer = {
          el,
          bounds,
          options,
          boundsHistory: [bounds],
          handlers: {},
          removed: false,
        };
        const api = {
          on: (ev: string, fn: (e?: unknown) => void) => {
            layer.handlers[ev] = layer.handlers[ev] ?? [];
            layer.handlers[ev].push(fn);
            return api;
          },
          off: (ev: string, fn: (e?: unknown) => void) => {
            layer.handlers[ev] = (layer.handlers[ev] ?? []).filter((f) => f !== fn);
            return api;
          },
          setBounds: (nextBounds: [[number, number], [number, number]]) => {
            layer.bounds = nextBounds;
            layer.boundsHistory.push(nextBounds);
            return api;
          },
          remove: () => {
            layer.removed = true;
          },
        };
        return {
          addTo: () => {
            capturedSvgLayers.push(layer);
            return api;
          },
        };
      },
    },
  };
});

vi.mock("react-leaflet", () => {
  const mockMap = {
    invalidateSize: vi.fn(),
    getSize: () => ({ x: 1200, y: 800 }),
    setMinZoom: vi.fn(),
    getZoom: () => 1,
    getMinZoom: () => 0,
    setZoom: vi.fn(),
    getZoomScale: () => 1,
    getContainer: () => mockOverlayPane,
    getPanes: () => ({ overlayPane: mockOverlayPane }),
    latLngToLayerPoint: (ll: { lat?: number; lng?: number }) => ({ x: ll?.lng ?? 0, y: ll?.lat ?? 0 }),
    on: (ev: string, fn: (e?: unknown) => void) => {
      mapHandlers[ev] = mapHandlers[ev] ?? [];
      mapHandlers[ev].push(fn);
    },
    off: (ev: string, fn: (e?: unknown) => void) => {
      mapHandlers[ev] = (mapHandlers[ev] ?? []).filter((f) => f !== fn);
    },
    panTo: vi.fn(),
    flyTo: vi.fn(),
    getBounds: () => ({ contains: () => true }),
    latLngToContainerPoint: () => ({ x: 320, y: 240 }),
  };
  return {
    MapContainer: ({ children }: { children?: ReactNode }) => (
      <div
        data-testid="map-container"
        ref={(node) => {
          if (node && !node.contains(mockOverlayPane)) {
            node.appendChild(mockOverlayPane);
          }
        }}
      >
        {children}
      </div>
    ),
    ImageOverlay: ({ url, bounds, zIndex }: CapturedOverlay) => {
      capturedOverlays.push({ url, bounds, zIndex });
      return null;
    },
    Polyline: ({ positions }: CapturedPolyline) => {
      capturedPolylines.push({ positions });
      return null;
    },
    Marker: ({ icon }: { icon?: { className?: string } }) => {
      if (icon?.className) capturedIcons.push(icon.className);
      return null;
    },
    useMap: () => mockMap,
    useMapEvents: () => mockMap,
  };
});

vi.mock("../lib/composeFigure", () => ({
  composeFigure: (char: string) => Promise.resolve(`/sprites/${char}.png`),
}));

import { MapView } from "./MapView";

function makeMember(id: string, totalMiles: number): Member {
  return {
    id,
    displayName: id,
    chosenCharacter: id === "u1" ? "gimli" : id === "u2" ? "sam" : "frodo",
    color: "#3b82f6",
    totalMiles,
    openedQuests: [],
    stats: {
      runs: 1,
      longestMiles: totalMiles,
      avgMiles: totalMiles,
      avgPaceSecPerMile: null,
      weekStreak: 1,
      mostCommonActivity: "Run",
    },
    activities: [],
    equippedItems: {},
  };
}

describe("MapView perpendicular stagger & deterministic lanes", () => {
  let nowMs = 0;

  beforeEach(() => {
    capturedOverlays.length = 0;
    capturedPolylines.length = 0;
    capturedIcons.length = 0;
    capturedSvgLayers.length = 0;
    mockOverlayPane = document.createElement("div");
    for (const k of Object.keys(mapHandlers)) delete mapHandlers[k];
    resetSantaSessionDialog();
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(SNOW_CHECKPOINT_STORAGE_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
    canvasFillRect.mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      fillRect: canvasFillRect,
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D);
    nowMs = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      const id = window.setTimeout(() => {
        nowMs += 5000;
        cb(nowMs);
      }, 0);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
  });

  afterEach(() => {
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
    for (const k of Object.keys(window.localStorage)) {
      if (k.startsWith(SNOW_CHECKPOINT_STORAGE_PREFIX)) {
        window.localStorage.removeItem(k);
      }
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("places equal-mile Shire runners at identical X (stacked vertically) and sorts lanes deterministically by member id", async () => {
    const membersA = [makeMember("u2", 138), makeMember("u1", 138), makeMember("u3", 180)];
    const { rerender } = render(
      <MapView
        members={membersA}
        fellowshipMiles={456}
        focus={null}
        myMiles={138}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
      />
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });

    const latestRunners = capturedOverlays
      .filter((o) => o.zIndex === 650)
      .slice(-3);
    expect(latestRunners).toHaveLength(3);

    const centerX = (o: CapturedOverlay) => (o.bounds[0][1] + o.bounds[1][1]) / 2;
    const footY = (o: CapturedOverlay) => o.bounds[0][0];

    // Ordered by id: u1 (138mi), u2 (138mi), u3 (180mi)
    const u1 = latestRunners[0];
    const u2 = latestRunners[1];
    const u3 = latestRunners[2];

    // Equal-mile runners on the Eastbound Shire road align perpendicularly (< 0.5px X delta vs 8px before)
    expect(Math.abs(centerX(u1) - centerX(u2))).toBeLessThan(0.5);
    // And they fan apart vertically (by STAGGER = 8px)
    expect(Math.abs(footY(u1) - footY(u2))).toBeCloseTo(8, 1);
    // More miles (u3 at 180mi) is strictly farther East than u1/u2 (138mi)
    expect(centerX(u3)).toBeGreaterThan(centerX(u1));

    // Re-rendering with shuffled input order produces the exact same lane coordinates
    capturedOverlays.length = 0;
    rerender(
      <MapView
        members={[membersA[2], membersA[0], membersA[1]]}
        fellowshipMiles={456}
        focus={null}
        myMiles={138}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
      />
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    const shuffledRunners = capturedOverlays.filter((o) => o.zIndex === 650).slice(-3);
    expect(centerX(shuffledRunners[0])).toBeCloseTo(centerX(u1), 3);
    expect(footY(shuffledRunners[0])).toBeCloseTo(footY(u1), 3);
    expect(centerX(shuffledRunners[1])).toBeCloseTo(centerX(u2), 3);
    expect(footY(shuffledRunners[1])).toBeCloseTo(footY(u2), 3);
  });

  it("mounts map-locked building lights, terrain snow accumulation, map-locked falling snow, fixed-bounds Santa, and frosty Ring when enabled and unmounts cleanly on toggle off", () => {
    setEventEffectsEnabled(true);
    render(
      <MapView
        members={[makeMember("u1", 100)]}
        fellowshipMiles={100}
        focus={null}
        myMiles={100}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
      />
    );

    const snowAccumCanvas = screen.getByTestId("map-snow-accumulation-canvas");
    const snowfallCanvas = screen.getByTestId("christmas-snow-canvas");
    expect(snowAccumCanvas).toBeInTheDocument();
    expect(snowfallCanvas).toBeInTheDocument();
    expect(snowAccumCanvas.style.zIndex).toBe("145");
    expect(snowfallCanvas.style.zIndex).toBe("660");
    expect(canvasFillRect).toHaveBeenCalled();
    expect(capturedIcons.some((c) => c.includes("fellowship-ring--christmas"))).toBe(true);

    const activeSvgs = capturedSvgLayers.filter((l) => !l.removed);
    const mapLayer = activeSvgs.find((l) => l.el.querySelector('[data-layer="building-lights"]'));
    const santaStageLayer = activeSvgs.find((l) => l.el.getAttribute("data-testid") === "christmas-santa-stage");

    expect(mapLayer).toBeDefined();
    expect(santaStageLayer).toBeDefined();
    expect(santaStageLayer!.options?.interactive).toBe(false);
    expect(santaStageLayer!.options?.zIndex).toBe(700);
    // Fixed full-map bounds keep Santa locked to map coordinates and avoid setBounds freezes during zoom
    expect(santaStageLayer!.bounds).toEqual([[0, 0], [MAP_HEIGHT, MAP_WIDTH]]);
    expect(santaStageLayer!.el.querySelector('[data-testid="christmas-santa"]')).not.toBeNull();

    act(() => {
      setEventEffectsEnabled(false);
    });

    expect(screen.queryByTestId("christmas-snow-canvas")).not.toBeInTheDocument();
    expect(screen.queryByTestId("map-snow-accumulation-canvas")).not.toBeInTheDocument();
    expect(mapLayer!.removed).toBe(true);
    expect(santaStageLayer!.removed).toBe(true);
    expect(capturedIcons[capturedIcons.length - 1]).toBe("fellowship-ring");
  });

  it("keeps Santa flying smoothly during zoom, stops while dialog is visible, escalates across all 4 categories with cooldown & custom dialog, resets on reopen, and resumes flying on dismiss", async () => {
    setEventEffectsEnabled(true);
    const customDialog = {
      happy: ["festive greeting 1", "festive greeting 2"],
      polite: ["polite chat 1", "polite chat 2"],
      annoyed: ["annoyed grumble 1", "annoyed grumble 2"],
      done: ["done silence 1", "done silence 2"],
    };
    const { unmount } = render(
      <MapView
        members={[makeMember("u1", 100)]}
        fellowshipMiles={100}
        focus={null}
        myMiles={100}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
        santaDialog={customDialog}
      />
    );

    const santaStageLayer = capturedSvgLayers.find(
      (l) => !l.removed && l.el.getAttribute("data-testid") === "christmas-santa-stage"
    )!;
    const santaGroup = santaStageLayer.el.querySelector('[data-testid="christmas-santa"]')!;
    const initialTransform = santaGroup.getAttribute("transform");

    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });

    const movedTransform = santaGroup.getAttribute("transform");
    expect(movedTransform).not.toBe(initialTransform);

    // During Leaflet zoom gestures (zoomstart without zoomend yet), Santa must KEEP moving!
    act(() => {
      for (const fn of mapHandlers.zoomstart ?? []) fn({});
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(santaGroup.getAttribute("transform")).not.toBe(movedTransform);
    act(() => {
      for (const fn of mapHandlers.zoomend ?? []) fn({});
    });

    const clickSanta = () => {
      act(() => {
        santaGroup.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    };

    // Tap through 10 times: 3 happy -> 3 polite -> 3 annoyed -> 1 done (random within each category, no back-to-back repeats)
    const expectedOrder = [
      "happy", "happy", "happy",
      "polite", "polite", "polite",
      "annoyed", "annoyed", "annoyed",
      "done", "done",
    ] as const;
    let prevText = "";
    for (const expectedCat of expectedOrder) {
      clickSanta();
      const bubble = screen.getByTestId("santa-speech-bubble");
      expect(bubble).toHaveAttribute("data-santa-category", expectedCat);
      const txt = bubble.textContent ?? "";
      expect(customDialog[expectedCat]).toContain(txt);
      expect(txt).not.toBe(prevText);
      prevText = txt;
    }

    // While dialog is open, Santa stops flying (transform does not advance)
    const frozenTransform = santaGroup.getAttribute("transform");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(santaGroup.getAttribute("transform")).toBe(frozenTransform);

    // Clicking the map background closes dialog and lets Santa resume flying
    act(() => {
      for (const fn of mapHandlers.click ?? []) fn({});
    });
    expect(screen.queryByTestId("santa-speech-bubble")).not.toBeInTheDocument();

    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(santaGroup.getAttribute("transform")).not.toBe(frozenTransform);

    // Verify auto-dismiss timing resets cleanly on fresh app open
    unmount();
    resetSantaSessionDialog();
    vi.useFakeTimers();
    render(
      <MapView
        members={[makeMember("u1", 100)]}
        fellowshipMiles={100}
        focus={null}
        myMiles={100}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
      />
    );
    const freshStage = capturedSvgLayers.find(
      (l) => !l.removed && l.el.getAttribute("data-testid") === "christmas-santa-stage"
    )!;
    const freshSanta = freshStage.el.querySelector('[data-testid="christmas-santa"]')!;
    act(() => {
      freshSanta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const freshBubble = screen.getByTestId("santa-speech-bubble");
    expect(freshBubble).toHaveAttribute("data-santa-category", "happy");
    expect(DEFAULT_SANTA_DIALOG.happy).toContain(freshBubble.textContent ?? "");

    act(() => {
      vi.advanceTimersByTime(SANTA_DIALOG_DURATION_MS + 50);
    });
    expect(screen.queryByTestId("santa-speech-bubble")).not.toBeInTheDocument();

    // Escalate to "done" then verify one-category-at-a-time cooldown over idle time
    for (let i = 0; i < 9; i++) {
      act(() => {
        freshSanta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    }
    expect(screen.getByTestId("santa-speech-bubble")).toHaveAttribute("data-santa-category", "done");

    act(() => {
      vi.advanceTimersByTime(SANTA_COOLDOWN_STEP_MS);
    });
    act(() => {
      freshSanta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(screen.getByTestId("santa-speech-bubble")).toHaveAttribute("data-santa-category", "annoyed");
    vi.useRealTimers();
  });

  it("checkpoints Advent Dec 1-25 snow per user, smoothly catches up 7/25 over 30s, keeps same-day revisits steady, and handles midnight rollover", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) =>
      window.setTimeout(() => {
        nowMs += 200;
        cb(nowMs);
      }, 200)
    );
    vi.setSystemTime(new Date(2026, 11, 8, 23, 59, 45)); // Dec 8, 15s before midnight
    setEventEffectsEnabled(true);
    setSnowCheckpoint("2026", 1 / 25, "u1", new Date(2026, 11, 1, 10, 0, 0));

    const { unmount } = render(
      <MapView
        members={[makeMember("u1", 100)]}
        fellowshipMiles={100}
        focus={null}
        myMiles={100}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
        currentUserId="u1"
      />
    );

    const canvas = screen.getByTestId("map-snow-accumulation-canvas");
    expect(canvas.dataset.snowStart).toBe("0.0400");
    expect(canvas.dataset.snowTarget).toBe("0.3200");
    expect(canvas.dataset.snowProgress).toBe("0.0400");

    // Halfway through 30s (at midnight rollover: 15s elapsed = Dec 9 00:00:00)
    act(() => {
      vi.advanceTimersByTime(SNOW_ACCUMULATION_DURATION_MS / 2);
    });
    const midProgress = Number(canvas.dataset.snowProgress);
    expect(midProgress).toBeCloseTo(4.5 / 25, 2);

    // Finish remaining 15s -> reaches Dec 8 target (8/25), or advances toward Dec 9 (9/25)
    act(() => {
      vi.advanceTimersByTime(SNOW_ACCUMULATION_DURATION_MS / 2 + 200);
    });
    expect(Number(canvas.dataset.snowProgress)).toBeGreaterThanOrEqual(8 / 25 - 0.001);

    // Trigger midnight check cleanly (Dec 9 -> 9/25 = 0.3600)
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(canvas.dataset.snowTarget).toBe("0.3600");
    expect(Number(canvas.dataset.snowProgress)).toBeCloseTo(0.36, 3);
    expect(getSnowCheckpoint("2026", "u1")?.fraction).toBeCloseTo(0.36, 3);

    // Reopening later on Dec 9 starts directly at 0.3600 with no reset
    unmount();
    render(
      <MapView
        members={[makeMember("u1", 100)]}
        fellowshipMiles={100}
        focus={null}
        myMiles={100}
        onOpenQuest={vi.fn()}
        onNavigate={vi.fn()}
        openedQuestIds={[]}
        onSelectRunner={vi.fn()}
        currentUserId="u1"
      />
    );
    const revisitedCanvas = screen.getByTestId("map-snow-accumulation-canvas");
    expect(revisitedCanvas.dataset.snowStart).toBe("0.3600");
    expect(revisitedCanvas.dataset.snowTarget).toBe("0.3600");
    expect(revisitedCanvas.dataset.snowProgress).toBe("0.3600");
  });
});
