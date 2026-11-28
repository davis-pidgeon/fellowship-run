/**
 * Compensates for iOS Safari standalone (`black-translucent` + `viewport-fit=cover`)
 * trimming `100%` / `100vh` / `100dvh` and `window.innerHeight` by the top status
 * bar inset (~20–65pt), which leaves a dead gap at the bottom of the screen.
 */
export function syncStandaloneViewport(
  win: Window = window,
  doc: Document = document
): number | null {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (!nav.standalone) {
    doc.documentElement.style.removeProperty("--app-height");
    return null;
  }

  const sw = win.screen?.width ?? 0;
  const sh = win.screen?.height ?? 0;
  if (!sw || !sh) return null;

  const isLandscape =
    typeof win.matchMedia === "function" &&
    win.matchMedia("(orientation: landscape)").matches;
  const fullW = isLandscape ? Math.max(sw, sh) : Math.min(sw, sh);
  const fullH = isLandscape ? Math.min(sw, sh) : Math.max(sw, sh);
  const delta = fullH - win.innerHeight;

  // Guard against Split View / software keyboard resizes (>100pt difference).
  if (Math.abs(win.innerWidth - fullW) <= 2 && delta > 0 && delta <= 100) {
    doc.documentElement.style.setProperty("--app-height", `${fullH}px`);
    return fullH;
  }

  if (delta <= 0) {
    doc.documentElement.style.removeProperty("--app-height");
  }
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
  win.addEventListener("resize", sync);
  win.addEventListener("orientationchange", sync);
  return () => {
    win.removeEventListener("resize", sync);
    win.removeEventListener("orientationchange", sync);
  };
}
