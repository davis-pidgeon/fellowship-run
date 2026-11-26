import { useInstallPrompt } from "../lib/useInstallPrompt";

/**
 * Subtle, dismissible web-only "Install App" pill + iPhone 2-step Add to Home Screen guide.
 * Automatically hidden when running inside the installed standalone PWA.
 */
export function InstallPrompt() {
  const { canInstall, showIosGuide, triggerInstall, dismiss, closeIosGuide } = useInstallPrompt();

  if (!canInstall && !showIosGuide) return null;

  return (
    <>
      {canInstall && (
        <div className="install-pill" role="region" aria-label="Install app">
          <button
            type="button"
            className="install-pill-btn"
            onClick={triggerInstall}
          >
            📲 Install App
          </button>
          <button
            type="button"
            className="install-pill-dismiss"
            onClick={dismiss}
            aria-label="Dismiss install prompt"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {showIosGuide && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add Fellowship Run to Home Screen" onClick={closeIosGuide}>
          <div className="install-guide" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="passport-close" onClick={closeIosGuide} aria-label="Close">
              ✕
            </button>
            <h3>Install Fellowship Run</h3>
            <p className="install-guide-sub">Add to your iPhone Home Screen for the full-screen app experience:</p>
            <ol className="install-guide-steps">
              <li>
                Tap the <strong>Share</strong> icon{" "}
                <span className="install-share-glyph" aria-hidden="true">⬆️</span>{" "}
                in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
              </li>
            </ol>
            <div className="install-guide-actions">
              <button type="button" className="sync-btn install-guide-done" onClick={closeIosGuide}>
                Got it
              </button>
              <button type="button" className="install-guide-hide" onClick={dismiss}>
                Don&apos;t show again
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
