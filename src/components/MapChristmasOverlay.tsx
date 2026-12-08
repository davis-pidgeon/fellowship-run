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
  SNOW_ACCUMULATION_DRIFTS,
  computeSantaPose,
  computeSnowAccumulation,
  nextSantaSessionDialogLine,
  type SantaPose,
} from "../lib/christmasMapData";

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

function santaBoundsAt(x: number, y: number): L.LatLngBoundsExpression {
  const lat = MAP_HEIGHT - y;
  return [
    [lat - SANTA_MAP_HEIGHT / 2, x - SANTA_MAP_WIDTH / 2],
    [lat + SANTA_MAP_HEIGHT / 2, x + SANTA_MAP_WIDTH / 2],
  ];
}

function createSantaSvg(): { svg: SVGSVGElement; flipGroup: SVGGElement } {
  const svg = svgEl("svg", {
    viewBox: "0 0 72 22",
    preserveAspectRatio: "xMidYMid meet",
    "shape-rendering": "crispEdges",
    class: "christmas-santa-overlay",
    "data-testid": "christmas-santa",
    role: "button",
    "aria-label": "Santa sleigh",
    tabindex: "0",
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

  svg.appendChild(flipGroup);
  return { svg, flipGroup };
}

/**
 * Map-locked Christmas layer rendered inside Leaflet via L.svgOverlay so
 * architectural house/castle lights and progressive snow accumulation drifts
 * stay pixel-locked to Middle-earth coordinates across every pan & zoom.
 */
export function MapChristmasLayer({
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

    const snowGroup = svgEl("g", {
      "data-layer": "snow-drifts",
      "fill-opacity": "0.75",
    });
    const startMs = Date.now();
    const initialAcc = computeSnowAccumulation(0, reducedMotion);
    const driftRefs: { el: SVGRectElement; threshold: number }[] = [];

    for (const [x, y, width, height, threshold] of SNOW_ACCUMULATION_DRIFTS) {
      const rect = svgEl("rect", {
        x,
        y,
        width: Math.min(width, 8),
        height,
        rx: 0.9,
        fill: width >= 7 ? "#eef7ff" : "#dbeeff",
        class: "map-snow-drift",
        opacity: threshold <= initialAcc ? "1" : "0",
      });
      snowGroup.appendChild(rect);
      driftRefs.push({ el: rect, threshold });
    }
    svg.appendChild(snowGroup);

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

    let timer: ReturnType<typeof setInterval> | undefined;
    if (!reducedMotion) {
      let lastApplied = initialAcc;
      timer = setInterval(() => {
        const nextAcc = computeSnowAccumulation(Date.now() - startMs, false);
        if (nextAcc <= lastApplied) return;
        for (const item of driftRefs) {
          if (item.threshold > lastApplied && item.threshold <= nextAcc) {
            item.el.setAttribute("opacity", "1");
          }
        }
        lastApplied = nextAcc;
        if (nextAcc >= 1 && timer !== undefined) {
          clearInterval(timer);
          timer = undefined;
        }
      }, 400);
    }

    return () => {
      if (timer !== undefined) clearInterval(timer);
      overlay.remove();
    };
  }, [map, bounds, reducedMotion]);

  return null;
}

interface SantaDialogState {
  text: string;
  x: number;
  y: number;
}

/**
 * Map-locked interactive Santa sleigh rendered inside Leaflet via L.svgOverlay so
 * Santa scales with map zoom, moves freely in Middle-earth coordinates across all
 * 9 map structures, stops flying while speaking, and advances per-session dialog.
 */
export function MapChristmasSantaLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const map = useMap();
  const [dialog, setDialog] = useState<SantaDialogState | null>(null);
  const [screen, setScreen] = useState<{ x: number; y: number } | null>(null);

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

    const { svg, flipGroup } = createSantaSvg();
    let currentFacingLeft = poseRef.current.facingLeft;
    const applyPose = (pose: SantaPose) => {
      poseRef.current = pose;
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

    const initialPose = computeSantaPose(flightElapsedRef.current, reducedMotion);
    applyPose(initialPose);

    const overlay = L.svgOverlay(svg, santaBoundsAt(initialPose.x, initialPose.y), {
      interactive: true,
      zIndex: 700,
      bubblingMouseEvents: false,
    }).addTo(map) as L.SVGOverlay;

    const clearDialog = () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      pausedRef.current = false;
      setDialog(null);
    };

    const handleSantaTap = (e?: L.LeafletEvent | Event) => {
      if (e && "originalEvent" in e && e.originalEvent) {
        L.DomEvent?.stopPropagation?.(e.originalEvent as Event);
      }
      if (e && typeof (e as Event).stopPropagation === "function") {
        (e as Event).stopPropagation();
      } else if (e) {
        L.DomEvent?.stopPropagation?.(e as unknown as L.DomEvent.PropagableEvent);
      }

      pausedRef.current = true;
      const line = nextSantaSessionDialogLine();
      setDialog({
        text: line,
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
    svg.addEventListener("keydown", onKeyDown);

    const hasLeafletOn = typeof overlay.on === "function";
    if (hasLeafletOn) {
      overlay.on("click", handleSantaTap);
    } else {
      svg.addEventListener("click", handleSantaTap);
    }

    const onMapClick = () => {
      if (pausedRef.current) clearDialog();
    };
    map.on("click", onMapClick);

    let isZooming = false;
    const onZoomStart = () => {
      isZooming = true;
    };
    const onZoomEnd = () => {
      isZooming = false;
      if (typeof overlay.setBounds === "function") {
        overlay.setBounds(santaBoundsAt(poseRef.current.x, poseRef.current.y) as L.LatLngBounds);
      }
    };
    map.on("zoomstart", onZoomStart);
    map.on("zoomend", onZoomEnd);

    let raf = 0;
    let prevPerf = performance.now();
    if (!reducedMotion) {
      const tick = (now: number) => {
        const dt = Math.min(100, Math.max(0, now - prevPerf));
        prevPerf = now;
        if (!pausedRef.current && !document.hidden) {
          flightElapsedRef.current += dt;
          const nextPose = computeSantaPose(flightElapsedRef.current, false);
          applyPose(nextPose);
          if (!isZooming && typeof overlay.setBounds === "function") {
            overlay.setBounds(santaBoundsAt(nextPose.x, nextPose.y) as L.LatLngBounds);
          }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      pausedRef.current = false;
      svg.removeEventListener("keydown", onKeyDown);
      if (hasLeafletOn) {
        overlay.off?.("click", handleSantaTap);
      } else {
        svg.removeEventListener("click", handleSantaTap);
      }
      map.off("click", onMapClick);
      map.off("zoomstart", onZoomStart);
      map.off("zoomend", onZoomEnd);
      overlay.remove();
    };
  }, [map, reducedMotion]);

  if (!dialog || !screen) return null;

  const clampedX = Math.min(Math.max(screen.x, 96), window.innerWidth - 96);
  const clampedY = Math.min(Math.max(screen.y, 92), window.innerHeight - 40);

  return createPortal(
    <div
      data-testid="santa-speech-bubble"
      className="speech-bubble santa-speech-bubble"
      style={{ left: clampedX, top: clampedY }}
    >
      {dialog.text}
    </div>,
    document.body
  );
}

interface Snowflake {
  x: number;
  y: number;
  size: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
}

const FLAKE_COUNT = 52;

function createFlakes(w: number, h: number): Snowflake[] {
  const flakes: Snowflake[] = [];
  for (let i = 0; i < FLAKE_COUNT; i++) {
    // Deterministic spread on init so tests & reloads look balanced immediately
    const seed = (i * 9301 + 49297) % 233280;
    const r1 = seed / 233280;
    const r2 = ((i * 4391 + 17389) % 233280) / 233280;
    const r3 = ((i * 7919 + 104729) % 233280) / 233280;
    flakes.push({
      x: r1 * Math.max(w, 320),
      y: r2 * Math.max(h, 480),
      size: i % 3 === 0 ? 3 : 2,
      vy: 20 + r3 * 24,
      swayAmp: 6 + r1 * 10,
      swayFreq: 0.7 + r2 * 0.9,
      phase: r3 * Math.PI * 2,
      alpha: 0.55 + r2 * 0.35,
    });
  }
  return flakes;
}

/**
 * Viewport-space falling pixel snow + bottom border frost accumulation.
 */
export function MapChristmasViewport({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let width = canvas.clientWidth || window.innerWidth || 800;
    let height = canvas.clientHeight || window.innerHeight || 600;
    const syncSize = () => {
      width = canvas.clientWidth || window.innerWidth || 800;
      height = canvas.clientHeight || window.innerHeight || 600;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    };
    syncSize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncSize) : null;
    ro?.observe(canvas);
    window.addEventListener("resize", syncSize);

    const flakes = createFlakes(width, height);
    const startMs = Date.now();

    const drawFrame = (nowMs: number, dtSec: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const elapsed = nowMs - startMs;
      const acc = computeSnowAccumulation(elapsed, reducedMotion);

      // Subtle stepped snowdrift along the bottom viewport rim growing over time
      const driftMaxH = Math.round(1 + acc * 5);
      ctx.fillStyle = "rgba(232, 244, 255, 0.45)";
      const step = 10;
      for (let bx = 0; bx < width; bx += step) {
        const wave = Math.sin(bx * 0.05) * 0.5 + 0.5;
        const hBar = Math.max(1, Math.round(driftMaxH * (0.4 + 0.6 * wave)));
        ctx.fillRect(bx, height - hBar, step, hBar);
      }

      // Falling crisp pixel flakes
      for (const f of flakes) {
        if (!reducedMotion && dtSec > 0) {
          f.y += f.vy * dtSec;
          if (f.y > height + 4) {
            f.y = -4;
            f.x = (f.x + 37) % Math.max(width, 1);
          }
        }
        const sx = Math.round(
          f.x + Math.sin(elapsed * 0.001 * f.swayFreq + f.phase) * f.swayAmp
        );
        const wrappedX = ((sx % Math.max(width, 1)) + Math.max(width, 1)) % Math.max(width, 1);
        const sy = Math.round(f.y);
        ctx.fillStyle = `rgba(240, 248, 255, ${f.alpha.toFixed(2)})`;
        ctx.fillRect(wrappedX, sy, f.size, f.size);
      }
    };

    drawFrame(startMs, 0);
    if (reducedMotion) {
      return () => {
        ro?.disconnect();
        window.removeEventListener("resize", syncSize);
      };
    }

    let raf = 0;
    let prevTime = performance.now();
    const tick = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (now - prevTime) / 1000));
      prevTime = now;
      if (!document.hidden) {
        drawFrame(Date.now(), dtSec);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", syncSize);
    };
  }, [reducedMotion]);

  return (
    <div className="christmas-viewport-layer" aria-hidden="true">
      <canvas
        ref={canvasRef}
        data-testid="christmas-snow-canvas"
        className="christmas-snow-canvas"
      />
    </div>
  );
}
