import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Member } from "../api-client";
import { EVENT_EFFECTS_STORAGE_KEY, setEventEffectsEnabled } from "../lib/eventMode";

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
  removed: boolean;
}

const capturedOverlays: CapturedOverlay[] = [];
const capturedPolylines: CapturedPolyline[] = [];
const capturedIcons: string[] = [];
const capturedSvgLayers: CapturedSvgLayer[] = [];
const canvasFillRect = vi.fn();

vi.mock("leaflet", () => ({
  default: {
    CRS: { Simple: {} },
    icon: (opts: { className?: string }) => ({ className: opts?.className ?? "" }),
    svgOverlay: (el: SVGElement) => {
      const layer: CapturedSvgLayer = { el, removed: false };
      return {
        addTo: () => {
          capturedSvgLayers.push(layer);
          return {
            remove: () => {
              layer.removed = true;
            },
          };
        },
      };
    },
  },
}));

vi.mock("react-leaflet", () => {
  const mockMap = {
    invalidateSize: vi.fn(),
    getSize: () => ({ x: 1200, y: 800 }),
    setMinZoom: vi.fn(),
    getZoom: () => 1,
    getMinZoom: () => 0,
    setZoom: vi.fn(),
    getContainer: () => document.createElement("div"),
    on: vi.fn(),
    off: vi.fn(),
    panTo: vi.fn(),
    flyTo: vi.fn(),
    getBounds: () => ({ contains: () => false }),
    latLngToContainerPoint: () => ({ x: 100, y: 100 }),
  };
  return {
    MapContainer: ({ children }: { children?: ReactNode }) => <div data-testid="map-container">{children}</div>,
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
    window.localStorage.removeItem(EVENT_EFFECTS_STORAGE_KEY);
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

  it("mounts building Christmas lights, snow accumulation/falling snow, Santa sleigh, and frosty Ring when enabled and unmounts cleanly on toggle off", () => {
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

    expect(screen.getByTestId("christmas-snow-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("christmas-santa")).toBeInTheDocument();
    expect(canvasFillRect).toHaveBeenCalled();
    expect(capturedIcons.some((c) => c.includes("fellowship-ring--christmas"))).toBe(true);

    const activeSvg = capturedSvgLayers.find((l) => !l.removed);
    expect(activeSvg).toBeDefined();
    expect(activeSvg!.el.querySelector('[data-layer="building-lights"]')).not.toBeNull();
    expect(activeSvg!.el.querySelector('[data-layer="snow-drifts"]')).not.toBeNull();

    act(() => {
      setEventEffectsEnabled(false);
    });

    expect(screen.queryByTestId("christmas-snow-canvas")).not.toBeInTheDocument();
    expect(screen.queryByTestId("christmas-santa")).not.toBeInTheDocument();
    expect(activeSvg!.removed).toBe(true);
    expect(capturedIcons[capturedIcons.length - 1]).toBe("fellowship-ring");
  });
});
