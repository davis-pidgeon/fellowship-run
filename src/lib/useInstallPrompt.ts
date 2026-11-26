import { useCallback, useEffect, useState } from "react";

export const INSTALL_DISMISSED_KEY = "fr_install_dismissed";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

/**
 * Returns true when running inside an installed Home Screen / standalone PWA shell.
 */
export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaStandalone || iosStandalone;
}

/**
 * Detects iOS / iPadOS browsers where Safari's Share -> Add to Home Screen flow is used.
 */
export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent ?? "";
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  // iPadOS 13+ reports Macintosh in UA with touch points.
  return navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1;
}

function readDismissed(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    }
  } catch {
    // Ignore storage failures in private/restricted contexts.
  }
}

/**
 * Manages the web-only "Install App" prompt across Chromium (beforeinstallprompt)
 * and iOS Safari (2-step Share -> Add to Home Screen guide).
 */
export function useInstallPrompt() {
  const [standalone, setStandalone] = useState<boolean>(() => isStandaloneDisplayMode());
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const isIos = isIosDevice();

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosGuide(false);
      setStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    const mq = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: standalone)") : null;
    const onDisplayChange = (e: MediaQueryListEvent) => setStandalone(e.matches || isStandaloneDisplayMode());
    mq?.addEventListener?.("change", onDisplayChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      mq?.removeEventListener?.("change", onDisplayChange);
    };
  }, []);

  const canInstall = !standalone && !dismissed && (deferredPrompt !== null || isIos);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") {
        setStandalone(true);
      }
      return;
    }
    if (isIos) {
      setShowIosGuide(true);
    }
  }, [deferredPrompt, isIos]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    setShowIosGuide(false);
    writeDismissed();
  }, []);

  const closeIosGuide = useCallback(() => {
    setShowIosGuide(false);
  }, []);

  return {
    standalone,
    isIos,
    canInstall,
    hasNativePrompt: deferredPrompt !== null,
    showIosGuide,
    triggerInstall,
    dismiss,
    closeIosGuide,
  };
}
