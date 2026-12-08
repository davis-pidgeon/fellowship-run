import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import {
  CHRISTMAS_LIGHT_BULBS,
  MAP_HEIGHT,
  MAP_WIDTH,
  SNOW_ACCUMULATION_DRIFTS,
  computeSnowAccumulation,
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
      }, 1500);
    }

    return () => {
      if (timer !== undefined) clearInterval(timer);
      overlay.remove();
    };
  }, [map, bounds, reducedMotion]);

  return null;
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
 * Viewport-space falling pixel snow + bottom border frost accumulation +
 * flying pixel Santa sleigh (always visible regardless of zoom/pan location).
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
      <div
        data-testid="christmas-santa"
        className={"christmas-santa-track" + (reducedMotion ? " is-static" : "")}
      >
        <svg
          className="christmas-santa-svg"
          viewBox="0 0 72 22"
          width="144"
          height="44"
          shapeRendering="crispEdges"
        >
          {/* Pixel stardust trail */}
          <rect x="2" y="12" width="2" height="2" fill="#fef08a" opacity="0.65" />
          <rect x="7" y="14" width="2" height="2" fill="#bae6fd" opacity="0.8" />
          <rect x="11" y="10" width="2" height="2" fill="#fde047" opacity="0.9" />
          <rect x="15" y="13" width="2" height="2" fill="#e0f2fe" opacity="0.95" />

          {/* Gift sack */}
          <rect x="18" y="8" width="6" height="6" fill="#7c2d12" />
          <rect x="19" y="7" width="4" height="1" fill="#9a3412" />

          {/* Santa Claus */}
          <rect x="25" y="3" width="3" height="2" fill="#dc2626" />
          <rect x="24" y="4" width="1" height="2" fill="#ffffff" />
          <rect x="25" y="5" width="4" height="1" fill="#ffffff" />
          <rect x="25" y="6" width="4" height="2" fill="#fed7aa" />
          <rect x="26" y="8" width="4" height="2" fill="#ffffff" />
          <rect x="24" y="9" width="6" height="5" fill="#dc2626" />
          <rect x="28" y="10" width="2" height="1" fill="#facc15" />

          {/* Red & gold sleigh */}
          <rect x="18" y="12" width="14" height="4" fill="#b91c1c" />
          <rect x="32" y="11" width="3" height="4" fill="#dc2626" />
          <rect x="16" y="17" width="20" height="2" fill="#facc15" />
          <rect x="35" y="15" width="2" height="3" fill="#facc15" />
          <rect x="21" y="16" width="2" height="1" fill="#facc15" />
          <rect x="30" y="16" width="2" height="1" fill="#facc15" />

          {/* Reins */}
          <rect x="34" y="12" width="25" height="1" fill="#fcd34d" opacity="0.85" />

          {/* Back reindeer */}
          <rect x="40" y="11" width="8" height="4" fill="#78350f" />
          <rect x="46" y="8" width="3" height="4" fill="#92400e" />
          <rect x="48" y="8" width="3" height="2" fill="#92400e" />
          <rect x="46" y="5" width="1" height="3" fill="#d6b88d" />
          <rect x="45" y="6" width="3" height="1" fill="#d6b88d" />
          <rect x="40" y="15" width="2" height="3" fill="#78350f" />
          <rect x="46" y="15" width="2" height="3" fill="#78350f" />

          {/* Lead reindeer (Rudolph) */}
          <rect x="55" y="10" width="8" height="4" fill="#92400e" />
          <rect x="61" y="7" width="3" height="4" fill="#b45309" />
          <rect x="63" y="7" width="3" height="2" fill="#b45309" />
          <rect x="66" y="8" width="2" height="2" fill="#ef4444" />
          <rect x="61" y="4" width="1" height="3" fill="#fde68a" />
          <rect x="60" y="5" width="3" height="1" fill="#fde68a" />
          <rect x="55" y="14" width="2" height="3" fill="#92400e" />
          <rect x="62" y="14" width="2" height="3" fill="#92400e" />
        </svg>
      </div>
    </div>
  );
}
