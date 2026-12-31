import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type L from "leaflet";
import { MAP_HEIGHT, MAP_WIDTH } from "../lib/christmasMapData";
import { attachMapCanvasOverlay } from "../lib/mapCanvasOverlay";
import { NEW_YEAR_FIREWORK_SITES, sampleFireworkFrame } from "../lib/newYearMapData";

/**
 * Map-locked retro pixel fireworks hovering over all 9 Middle-earth cities/structures
 * on a non-interactive Leaflet overlayPane canvas (zIndex: 675).
 */
export function MapNewYearFireworksLayer({
  bounds,
  reducedMotion,
}: {
  bounds: L.LatLngBoundsExpression;
  reducedMotion: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = MAP_WIDTH;
    canvas.height = MAP_HEIGHT;
    canvas.setAttribute("data-testid", "new-year-fireworks-canvas");
    const detach = attachMapCanvasOverlay(map, bounds, canvas, 675, "map-new-year-canvas");

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) {
      return () => detach();
    }

    const drawFrame = (elapsedMs: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      const frame = sampleFireworkFrame(NEW_YEAR_FIREWORK_SITES, elapsedMs, reducedMotion);
      // Dark 1px pixel border behind sparks so bright champagne/gold fireworks pop over snow & parchment sky
      for (const p of frame.pixels) {
        ctx.globalAlpha = p.alpha * 0.72;
        ctx.fillStyle = "#18181b";
        ctx.fillRect(p.x - 1, p.y - 1, p.size + 2, p.size + 2);
      }
      for (const p of frame.pixels) {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;
    };

    drawFrame(0);
    if (reducedMotion) {
      return () => detach();
    }

    let raf = 0;
    const startPerf = performance.now();
    const tick = (now: number) => {
      if (!document.hidden) {
        drawFrame(Math.max(0, now - startPerf));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      detach();
    };
  }, [map, bounds, reducedMotion]);

  return null;
}
