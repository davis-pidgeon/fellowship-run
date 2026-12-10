import { useEffect, useState, useSyncExternalStore } from "react";
import { ACTIVE_EVENT } from "../../shared/events.js";

export const EVENT_EFFECTS_STORAGE_KEY = "fellowship_event_effects";
export const SNOW_CHECKPOINT_STORAGE_PREFIX = "fellowship_snow_checkpoint_v1";
const EVENT_CHANGE_NAME = "fellowship:event-effects-change";

export interface SnowCheckpoint {
  fraction: number;
  updatedAt: string;
}

export interface SnowPreviewOverride {
  startFraction: number;
  targetFraction: number;
}

function getSafeStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    const ls = window.localStorage;
    if (ls && typeof ls.getItem === "function" && typeof ls.setItem === "function") {
      return ls;
    }
  } catch {
    return null;
  }
  return null;
}

export function getEventEffectsEnabled(): boolean {
  if (!ACTIVE_EVENT) return false;
  const ls = getSafeStorage();
  if (!ls) return true;
  try {
    const raw = ls.getItem(EVENT_EFFECTS_STORAGE_KEY);
    if (raw === "0" || raw === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function setEventEffectsEnabled(enabled: boolean): void {
  const ls = getSafeStorage();
  if (ls) {
    try {
      ls.setItem(EVENT_EFFECTS_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // ignore storage write failures (e.g., private browsing quota)
    }
  }
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent(EVENT_CHANGE_NAME));
  }
}

function subscribeEventEffects(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === EVENT_EFFECTS_STORAGE_KEY) {
      onChange();
    }
  };
  window.addEventListener(EVENT_CHANGE_NAME, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT_CHANGE_NAME, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useEventEffectsEnabled(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    subscribeEventEffects,
    getEventEffectsEnabled,
    () => Boolean(ACTIVE_EVENT)
  );
  return [enabled, setEventEffectsEnabled];
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(readReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduced(Boolean(mq.matches));
    const onChange = (e: MediaQueryListEvent) => setReduced(Boolean(e.matches));
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  return reduced;
}

export function getSnowCheckpointKey(seasonKey: string, userId?: string | null): string {
  const safeUser = userId && userId.trim() ? userId.trim() : "default";
  return `${SNOW_CHECKPOINT_STORAGE_PREFIX}:${seasonKey}:${safeUser}`;
}

export function getSnowCheckpoint(
  seasonKey: string,
  userId?: string | null
): SnowCheckpoint | null {
  const ls = getSafeStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(getSnowCheckpointKey(seasonKey, userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SnowCheckpoint>;
    if (typeof parsed.fraction !== "number" || !Number.isFinite(parsed.fraction)) {
      return null;
    }
    return {
      fraction: Math.min(1, Math.max(0, parsed.fraction)),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function setSnowCheckpoint(
  seasonKey: string,
  fraction: number,
  userId?: string | null,
  now: Date = new Date()
): void {
  const ls = getSafeStorage();
  if (!ls) return;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  try {
    ls.setItem(
      getSnowCheckpointKey(seasonKey, userId),
      JSON.stringify({
        fraction: Number(clamped.toFixed(6)),
        updatedAt: now.toISOString(),
      })
    );
  } catch {
    // ignore storage write failures (e.g., private browsing quota)
  }
}

export function readSnowPreviewOverride(search?: string): SnowPreviewOverride | null {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  if (!rawSearch) return null;
  const params = new URLSearchParams(rawSearch);
  const rawDay = params.get("snowDay");
  const rawFrom = params.get("snowFromDay");
  if (rawDay === null && rawFrom === null) return null;

  const parseDay = (val: string | null): number | null => {
    if (val === null || val.trim() === "") return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    return Math.min(25, Math.max(0, n));
  };

  const targetDay = parseDay(rawDay);
  const fromDay = parseDay(rawFrom);
  if (targetDay === null && fromDay === null) return null;

  const resolvedDay = targetDay ?? fromDay ?? 0;
  const resolvedTarget = resolvedDay / 25;
  const resolvedStart =
    fromDay !== null
      ? Math.min(resolvedTarget, fromDay / 25)
      : Math.max(0, (resolvedDay - 1) / 25);

  return {
    startFraction: resolvedStart,
    targetFraction: resolvedTarget,
  };
}
