import { useEffect, useState, useSyncExternalStore } from "react";
import { ACTIVE_EVENT } from "../../shared/events.js";

export const EVENT_EFFECTS_STORAGE_KEY = "fellowship_event_effects";
const EVENT_CHANGE_NAME = "fellowship:event-effects-change";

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
