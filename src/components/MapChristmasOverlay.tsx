import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import {
  CHRISTMAS_LIGHT_BULBS,
  MAP_HEIGHT,
  MAP_WIDTH,
  SANTA_DIALOG_DURATION_MS,
  SANTA_MAP_HEIGHT,
  SANTA_MAP_WIDTH,
  SANTA_TOUR_STOPS,
  computeSantaPose,
  getSantaSessionCategory,
  nextSantaSessionDialog,
  normalizeSantaDialogMap,
  type SantaDialogCategory,
  type SantaDialogMap,
  type SantaPose,
} from "../lib/christmasMapData";
import { MapSnowAccumulationLayer, MapSnowfallLayer } from "./MapSnowOverlay";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function createSantaGroup(): {
  santaGroup: SVGGElement;
  flipGroup: SVGGElement;
} {
  const santaGroup = svgEl("g", {
    class: "christmas-santa-overlay",
    "data-testid": "christmas-santa",
    role: "button",
    "aria-label": "Santa sleigh",
    tabindex: "0",
  });

  const scaleX = SANTA_MAP_WIDTH / 72;
  const scaleY = SANTA_MAP_HEIGHT / 22;
  const scaleGroup = svgEl("g", {
    transform: `scale(${scaleX.toFixed(4)} ${scaleY.toFixed(4)}) translate(-36 -11)`,
  });

  const flipGroup = svgEl("g", { "data-santa-flip": "false" });
  // Transparent hit area so mobile taps anywhere on/around the sleigh/reindeer register cleanly
  flipGroup.appendChild(
    svgEl("rect", { x: -2, y: -6, width: 76, height: 34, fill: "#000", "fill-opacity": 0 })
  );

  const rects: readonly [number, number, number, number, string, number?][] = [
    // Pixel stardust trail
    [2, 12, 2, 2, "#fef08a", 0.65],
    [7, 14, 2, 2, "#bae6fd", 0.8],
    [11, 10, 2, 2, "#fde047", 0.9],
    [15, 13, 2, 2, "#e0f2fe", 0.95],
    // Gift sack
    [18, 8, 6, 6, "#7c2d12"],
    [19, 7, 4, 1, "#9a3412"],
    // Santa Claus
    [25, 3, 3, 2, "#dc2626"],
    [24, 4, 1, 2, "#ffffff"],
    [25, 5, 4, 1, "#ffffff"],
    [25, 6, 4, 2, "#fed7aa"],
    [26, 8, 4, 2, "#ffffff"],
    [24, 9, 6, 5, "#dc2626"],
    [28, 10, 2, 1, "#facc15"],
    // Red & gold sleigh
    [18, 12, 14, 4, "#b91c1c"],
    [32, 11, 3, 4, "#dc2626"],
    [16, 17, 20, 2, "#facc15"],
    [35, 15, 2, 3, "#facc15"],
    [21, 16, 2, 1, "#facc15"],
    [30, 16, 2, 1, "#facc15"],
    // Reins
    [34, 12, 25, 1, "#fcd34d", 0.85],
    // Back reindeer
    [40, 11, 8, 4, "#78350f"],
    [46, 8, 3, 4, "#92400e"],
    [48, 8, 3, 2, "#92400e"],
    [46, 5, 1, 3, "#d6b88d"],
    [45, 6, 3, 1, "#d6b88d"],
    [40, 15, 2, 3, "#78350f"],
    [46, 15, 2, 3, "#78350f"],
    // Lead reindeer (Rudolph)
    [55, 10, 8, 4, "#92400e"],
    [61, 7, 3, 4, "#b45309"],
    [63, 7, 3, 2, "#b45309"],
    [66, 8, 2, 2, "#ef4444"],
    [61, 4, 1, 3, "#fde68a"],
    [60, 5, 3, 1, "#fde68a"],
    [55, 14, 2, 3, "#92400e"],
    [62, 14, 2, 3, "#92400e"],
  ];

  for (const [x, y, width, height, fill, opacity] of rects) {
    const attrs: Record<string, string | number> = { x, y, width, height, fill };
    if (opacity !== undefined) attrs.opacity = opacity;
    flipGroup.appendChild(svgEl("rect", attrs));
  }

  scaleGroup.appendChild(flipGroup);
  santaGroup.appendChild(scaleGroup);
  return { santaGroup, flipGroup };
}

/**
 * Architectural house/castle/tower Christmas lights SVG overlay (zIndex: 150).
 */
export function MapChristmasLightsLayer({
  bounds,
  reducedMotion,
}: {
  bounds: L.LatLngBoundsExpression;
  reducedMotion: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (typeof L.svgOverlay !== "function") return;
    const svg = svgEl("svg", {
      viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
      preserveAspectRatio: "none",
      "shape-rendering": "crispEdges",
      class: "map-christmas-svg" + (reducedMotion ? " map-christmas-svg--static" : ""),
      "data-testid": "map-christmas-svg",
    });

    const lightsGroup = svgEl("g", { "data-layer": "building-lights" });
    for (const bulb of CHRISTMAS_LIGHT_BULBS) {
      const halo = svgEl("rect", {
        x: bulb.x - 2.6,
        y: bulb.y - 2.6,
        width: 5.2,
        height: 5.2,
        rx: 1.2,
        class: `map-bulb-halo map-bulb--${bulb.color} phase-${bulb.phase}`,
      });
      const core = svgEl("rect", {
        x: bulb.x - 1.5,
        y: bulb.y - 1.5,
        width: 3,
        height: 3,
        class: `map-bulb-core map-bulb--${bulb.color} phase-${bulb.phase}`,
      });
      lightsGroup.appendChild(halo);
      lightsGroup.appendChild(core);
    }
    svg.appendChild(lightsGroup);

    const overlay = L.svgOverlay(svg, bounds, {
      interactive: false,
      zIndex: 150,
    }).addTo(map);

    return () => {
      overlay.remove();
    };
  }, [map, bounds, reducedMotion]);

  return null;
}

/**
 * Combined Christmas snow + building lights layer (mounted only when Christmas Edition is active).
 */
export function MapChristmasLayer({
  bounds,
  reducedMotion,
  currentUserId,
}: {
  bounds: L.LatLngBoundsExpression;
  reducedMotion: boolean;
  currentUserId?: string;
}) {
  return (
    <>
      <MapSnowAccumulationLayer
        bounds={bounds}
        reducedMotion={reducedMotion}
        currentUserId={currentUserId}
      />
      <MapChristmasLightsLayer bounds={bounds} reducedMotion={reducedMotion} />
    </>
  );
}

export { MapSnowfallLayer as MapChristmasSnowfallLayer };

interface SantaDialogState {
  text: string;
  category: SantaDialogCategory;
  x: number;
  y: number;
}

/**
 * Map-locked interactive Santa sleigh rendered inside a fixed-bounds full-map
 * L.svgOverlay so Santa scales with map zoom, moves freely across all 9 structures
 * WITHOUT ever pausing during zoom gestures, stops flying while speaking, and
 * uses categorized escalating dialog with randomness and idle cooldown.
 */
export function MapChristmasSantaLayer({
  bounds,
  reducedMotion,
  santaDialog,
}: {
  bounds: L.LatLngBoundsExpression;
  reducedMotion: boolean;
  santaDialog?: SantaDialogMap;
}) {
  const map = useMap();
  const [dialog, setDialog] = useState<SantaDialogState | null>(null);
  const [screen, setScreen] = useState<{ x: number; y: number } | null>(null);
  const santaDialogRef = useRef<SantaDialogMap>(normalizeSantaDialogMap(santaDialog));

  useEffect(() => {
    santaDialogRef.current = normalizeSantaDialogMap(santaDialog);
  }, [santaDialog]);

  const flightElapsedRef = useRef(0);
  const pausedRef = useRef(false);
  const poseRef = useRef<SantaPose>({
    x: SANTA_TOUR_STOPS[0].x,
    y: SANTA_TOUR_STOPS[0].y,
    facingLeft: false,
  });
  const dismissTimerRef = useRef<number | null>(null);

  const syncBubbleScreen = useCallback(
    (d: SantaDialogState | null) => {
      if (!d) {
        setScreen(null);
        return;
      }
      const lat = MAP_HEIGHT - d.y;
      if (!map.getBounds().contains([lat, d.x])) {
        setScreen(null);
        return;
      }
      const topLat = MAP_HEIGHT - (d.y - SANTA_MAP_HEIGHT / 2);
      const cp = map.latLngToContainerPoint([topLat, d.x]);
      const rect = map.getContainer().getBoundingClientRect?.();
      setScreen({ x: (rect?.left ?? 0) + cp.x, y: (rect?.top ?? 0) + cp.y });
    },
    [map]
  );

  useEffect(() => {
    syncBubbleScreen(dialog);
  }, [dialog, syncBubbleScreen]);

  useMapEvents({
    move: () => syncBubbleScreen(dialog),
    zoom: () => syncBubbleScreen(dialog),
  });

  useEffect(() => {
    if (typeof L.svgOverlay !== "function") return;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`,
      preserveAspectRatio: "none",
      "shape-rendering": "crispEdges",
      class: "christmas-santa-stage-svg",
      "data-testid": "christmas-santa-stage",
    });

    const { santaGroup, flipGroup } = createSantaGroup();
    santaGroup.setAttribute("data-santa-category", getSantaSessionCategory());
    svg.appendChild(santaGroup);

    let currentFacingLeft = poseRef.current.facingLeft;
    const applyPose = (pose: SantaPose) => {
      poseRef.current = pose;
      santaGroup.setAttribute("transform", `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)})`);
      if (pose.facingLeft !== currentFacingLeft) {
        currentFacingLeft = pose.facingLeft;
        flipGroup.setAttribute("data-santa-flip", pose.facingLeft ? "true" : "false");
        if (pose.facingLeft) {
          flipGroup.setAttribute("transform", "translate(72 0) scale(-1 1)");
        } else {
          flipGroup.removeAttribute("transform");
        }
      }
    };

    applyPose(computeSantaPose(flightElapsedRef.current, reducedMotion));

    const overlay = L.svgOverlay(svg, bounds, {
      interactive: false,
      zIndex: 700,
    }).addTo(map) as L.SVGOverlay;

    const clearDialog = () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      pausedRef.current = false;
      setDialog(null);
    };

    const handleSantaTap = (e?: Event) => {
      if (e) {
        if (typeof e.stopPropagation === "function") e.stopPropagation();
        L.DomEvent?.stopPropagation?.(e);
      }

      pausedRef.current = true;
      const reply = nextSantaSessionDialog(santaDialogRef.current);
      santaGroup.setAttribute("data-santa-category", reply.category);
      setDialog({
        text: reply.text,
        category: reply.category,
        x: poseRef.current.x,
        y: poseRef.current.y,
      });

      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      dismissTimerRef.current = window.setTimeout(() => {
        dismissTimerRef.current = null;
        pausedRef.current = false;
        setDialog(null);
      }, SANTA_DIALOG_DURATION_MS);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleSantaTap(e);
      }
    };
    santaGroup.addEventListener("click", handleSantaTap);
    santaGroup.addEventListener("keydown", onKeyDown);

    const onMapClick = () => {
      if (pausedRef.current) clearDialog();
    };
    map.on("click", onMapClick);

    let raf = 0;
    let prevPerf = performance.now();
    if (!reducedMotion) {
      const tick = (now: number) => {
        const dt = Math.min(100, Math.max(0, now - prevPerf));
        prevPerf = now;
        if (!pausedRef.current && !document.hidden) {
          flightElapsedRef.current += dt;
          applyPose(computeSantaPose(flightElapsedRef.current, false));
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    const cooldownTimer = window.setInterval(() => {
      santaGroup.setAttribute("data-santa-category", getSantaSessionCategory());
    }, 1000);

    return () => {
      window.clearInterval(cooldownTimer);
      if (raf) cancelAnimationFrame(raf);
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      pausedRef.current = false;
      santaGroup.removeEventListener("click", handleSantaTap);
      santaGroup.removeEventListener("keydown", onKeyDown);
      map.off("click", onMapClick);
      overlay.remove();
    };
  }, [map, bounds, reducedMotion]);

  if (!dialog || !screen) return null;

  const clampedX = Math.min(Math.max(screen.x, 96), window.innerWidth - 96);
  const clampedY = Math.min(Math.max(screen.y, 92), window.innerHeight - 40);

  return createPortal(
    <div
      data-testid="santa-speech-bubble"
      data-santa-category={dialog.category}
      className={`speech-bubble santa-speech-bubble santa-speech-bubble--${dialog.category}`}
      style={{ left: clampedX, top: clampedY }}
    >
      {dialog.text}
    </div>,
    document.body
  );
}
