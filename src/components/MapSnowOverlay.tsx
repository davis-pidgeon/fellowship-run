import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type L from "leaflet";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  computeAdventSnowTarget,
  computeSnowCatchUpProgress,
  createMapSnowflakes,
  getAdventSeasonKey,
  getSnowTerrainCells,
} from "../lib/christmasMapData";
import {
  getSnowCheckpoint,
  readSnowPreviewOverride,
  setSnowCheckpoint,
} from "../lib/eventMode";
import { attachMapCanvasOverlay } from "../lib/mapCanvasOverlay";

/**
 * Checkpointed winter snow accumulation canvas (zIndex: 145) starting from the
 * user's last-seen checkpoint and smoothly catching up to today's target
 * (full 25/25 through Jan 31) while keeping seas, rivers, Mordor, plaques, and route clear.
 */
export function MapSnowAccumulationLayer({
  bounds,
  reducedMotion,
  currentUserId,
}: {
  bounds: L.LatLngBoundsExpression;
  reducedMotion: boolean;
  currentUserId?: string;
}) {
  const map = useMap();

  useEffect(() => {
    const snowCanvas = document.createElement("canvas");
    snowCanvas.width = MAP_WIDTH;
    snowCanvas.height = MAP_HEIGHT;
    snowCanvas.setAttribute("data-testid", "map-snow-accumulation-canvas");
    const detachSnow = attachMapCanvasOverlay(map, bounds, snowCanvas, 145);

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = snowCanvas.getContext("2d");
    } catch {
      ctx = null;
    }

    const cells = getSnowTerrainCells();
    const previewOverride = readSnowPreviewOverride();
    const initialNow = new Date();
    let activeSeasonKey = getAdventSeasonKey(initialNow);
    let activeTarget = previewOverride
      ? previewOverride.targetFraction
      : computeAdventSnowTarget(initialNow);
    const storedCheckpoint = previewOverride
      ? null
      : getSnowCheckpoint(activeSeasonKey, currentUserId);
    let activeStart = previewOverride
      ? previewOverride.startFraction
      : Math.min(activeTarget, storedCheckpoint?.fraction ?? 0);
    let startMs = Date.now();
    let cursor = 0;
    let latestProgress = reducedMotion ? activeTarget : activeStart;
    let lastPersistedProgress = previewOverride ? 1 : (storedCheckpoint?.fraction ?? 0);
    let lastPersistAtMs = 0;

    const persistProgress = (fraction: number, force = false) => {
      if (previewOverride) return;
      if (fraction <= lastPersistedProgress + 0.0005) return;
      const nowMs = Date.now();
      if (!force && nowMs - lastPersistAtMs < 1000) return;
      lastPersistedProgress = fraction;
      lastPersistAtMs = nowMs;
      setSnowCheckpoint(activeSeasonKey, fraction, currentUserId, new Date(nowMs));
    };

    const syncDataset = (progress: number) => {
      snowCanvas.dataset.snowStart = activeStart.toFixed(4);
      snowCanvas.dataset.snowTarget = activeTarget.toFixed(4);
      snowCanvas.dataset.snowProgress = progress.toFixed(4);
    };

    const paintUpTo = (progress: number) => {
      if (!ctx) return;
      while (cursor < cells.length && cells[cursor].threshold <= progress) {
        const cell = cells[cursor];
        ctx.fillStyle = cell.fill;
        ctx.fillRect(cell.x, cell.y, cell.size, cell.size);
        cursor++;
      }
    };

    const initialProgress = computeSnowCatchUpProgress(
      activeStart,
      activeTarget,
      0,
      reducedMotion
    );
    latestProgress = initialProgress;
    paintUpTo(initialProgress);
    syncDataset(initialProgress);
    if (reducedMotion) {
      persistProgress(initialProgress, true);
    }

    let timer: ReturnType<typeof setInterval> | undefined;
    const stopCatchUpTimer = () => {
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    };

    const startCatchUpTimer = () => {
      if (reducedMotion || !ctx || timer !== undefined || latestProgress >= activeTarget) {
        return;
      }
      timer = setInterval(() => {
        const nextAcc = computeSnowCatchUpProgress(
          activeStart,
          activeTarget,
          Date.now() - startMs,
          false
        );
        latestProgress = nextAcc;
        paintUpTo(nextAcc);
        syncDataset(nextAcc);
        const done = nextAcc >= activeTarget;
        persistProgress(nextAcc, done);
        if (done) {
          stopCatchUpTimer();
        }
      }, 200);
    };

    startCatchUpTimer();

    const checkDateRollover = () => {
      if (previewOverride) return;
      const now = new Date();
      const nextSeason = getAdventSeasonKey(now);
      const nextTarget = computeAdventSnowTarget(now);
      if (nextSeason !== activeSeasonKey) {
        stopCatchUpTimer();
        activeSeasonKey = nextSeason;
        activeStart = 0;
        activeTarget = nextTarget;
        startMs = Date.now();
        cursor = 0;
        ctx?.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
        lastPersistedProgress = 0;
        latestProgress = reducedMotion ? nextTarget : 0;
        paintUpTo(latestProgress);
        syncDataset(latestProgress);
        if (reducedMotion) {
          persistProgress(latestProgress, true);
        } else {
          startCatchUpTimer();
        }
        return;
      }
      if (nextTarget > activeTarget) {
        activeStart = latestProgress;
        activeTarget = nextTarget;
        startMs = Date.now();
        if (reducedMotion) {
          latestProgress = nextTarget;
          paintUpTo(nextTarget);
          syncDataset(nextTarget);
          persistProgress(nextTarget, true);
        } else {
          syncDataset(latestProgress);
          startCatchUpTimer();
        }
      }
    };

    const dateCheckTimer = previewOverride ? undefined : setInterval(checkDateRollover, 60_000);
    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        checkDateRollover();
      }
    };
    const onPageHide = () => {
      if (Date.now() - startMs >= 400) {
        persistProgress(latestProgress, true);
      }
    };
    if (!previewOverride && typeof window !== "undefined") {
      window.addEventListener("focus", checkDateRollover);
      window.addEventListener("pagehide", onPageHide);
      document.addEventListener("visibilitychange", onVisibility);
    }

    return () => {
      if (Date.now() - startMs >= 400) {
        persistProgress(latestProgress, true);
      }
      stopCatchUpTimer();
      if (dateCheckTimer !== undefined) clearInterval(dateCheckTimer);
      if (!previewOverride && typeof window !== "undefined") {
        window.removeEventListener("focus", checkDateRollover);
        window.removeEventListener("pagehide", onPageHide);
        document.removeEventListener("visibilitychange", onVisibility);
      }
      detachSnow();
    };
  }, [map, bounds, reducedMotion, currentUserId]);

  return null;
}

/**
 * Map-locked falling pixel snowflakes rendered inside Leaflet's overlayPane so
 * snowflakes stay relative to Middle-earth coordinates across every pan and zoom.
 */
export function MapSnowfallLayer({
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
    canvas.setAttribute("data-testid", "map-snowfall-canvas");
    const detach = attachMapCanvasOverlay(map, bounds, canvas, 660);

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) {
      return () => detach();
    }

    const flakes = createMapSnowflakes();
    const startMs = Date.now();

    const drawFrame = (nowMs: number, dtSec: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      const elapsed = nowMs - startMs;

      for (const f of flakes) {
        if (!reducedMotion && dtSec > 0) {
          f.y += f.vy * dtSec;
          if (f.y > MAP_HEIGHT + 4) {
            f.y = -4;
            f.x = (f.x + 53) % MAP_WIDTH;
          }
        }
        const sx = Math.round(
          f.x + Math.sin(elapsed * 0.001 * f.swayFreq + f.phase) * f.swayAmp
        );
        const wrappedX = ((sx % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;
        const sy = Math.round(f.y);
        ctx.fillStyle = `rgba(240, 248, 255, ${f.alpha.toFixed(2)})`;
        ctx.fillRect(wrappedX, sy, f.size, f.size);
      }
    };

    drawFrame(startMs, 0);
    if (reducedMotion) {
      return () => detach();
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
      detach();
    };
  }, [map, bounds, reducedMotion]);

  return null;
}
