function isIosStandalone(win: Window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (nav.standalone === false) return false;
  const ua = win.navigator?.userAgent ?? "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const matchesStandalone =
    typeof win.matchMedia === "function" &&
    win.matchMedia("(display-mode: standalone)").matches;
  return isIos && matchesStandalone;
}

function measureFixedViewportHeight(doc: Document): number | null {
  if (!doc.body) return null;
  const probe = doc.createElement("div");
  probe.style.cssText =
    "position:fixed;top:0;bottom:0;left:0;width:0;pointer-events:none;visibility:hidden;";
  doc.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h > 0 ? h : null;
}

/**
 * Compensates for iOS Safari standalone (`black-translucent` + `viewport-fit=cover`)
 * trimming `100%` / `100vh` / `100dvh`, `position: fixed; inset: 0`, and often
 * `window.innerHeight` by the top status bar inset (~20–65pt), which leaves a
 * dead gap at the bottom of the screen.
 */
export function syncStandaloneViewport(
  win: Window = window,
  doc: Document = document
): number | null {
  const root = doc.documentElement;
  if (!isIosStandalone(win)) {
    root.classList.remove("ios-standalone");
    root.style.removeProperty("--app-height");
    return null;
  }

  root.classList.add("ios-standalone");

  const sw = win.screen?.width ?? 0;
  const sh = win.screen?.height ?? 0;
  if (!sw || !sh) return null;

  const isLandscape =
    typeof win.matchMedia === "function" &&
    win.matchMedia("(orientation: landscape)").matches;
  const fullW = isLandscape ? Math.max(sw, sh) : Math.min(sw, sh);
  const fullH = isLandscape ? Math.min(sw, sh) : Math.max(sw, sh);

  const probeH = measureFixedViewportHeight(doc);
  const innerH = win.innerHeight;
  const measuredH =
    probeH !== null && innerH > 0
      ? Math.min(probeH, innerH)
      : probeH ?? innerH;
  const delta = fullH - measuredH;

  // Guard against Split View / software keyboard resizes (>100pt difference).
  if (Math.abs(win.innerWidth - fullW) <= 2 && delta > 0 && delta <= 100) {
    root.style.setProperty("--app-height", `${fullH}px`);
    return fullH;
  }

  // If WebKit already matches physical screen height without shrinking, lock to
  // fullH so CSS fallback `calc(100% + env(safe-area-inset-top))` doesn't overshoot.
  if (Math.abs(win.innerWidth - fullW) <= 2 && delta <= 0) {
    root.style.setProperty("--app-height", `${fullH}px`);
    return fullH;
  }

  root.style.removeProperty("--app-height");
  return null;
}

export function installStandaloneViewportSync(
  win: Window = window,
  doc: Document = document
): () => void {
  const sync = () => {
    syncStandaloneViewport(win, doc);
  };
  sync();
  const raf =
    typeof win.requestAnimationFrame === "function"
      ? win.requestAnimationFrame(sync)
      : 0;
  win.addEventListener("resize", sync);
  win.addEventListener("orientationchange", sync);
  win.addEventListener("pageshow", sync);
  return () => {
    if (raf && typeof win.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(raf);
    }
    win.removeEventListener("resize", sync);
    win.removeEventListener("orientationchange", sync);
    win.removeEventListener("pageshow", sync);
  };
}
