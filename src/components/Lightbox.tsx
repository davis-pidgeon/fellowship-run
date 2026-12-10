export interface LightboxContent {
  src?: string;
  fallbackSrc?: string;
  title: string;
  sub?: string;
  body?: string;
  locked?: boolean;
  kind?: "pixel" | "screenshot";
}

// A simple enlarge view: big image + caption on a dark backdrop, click to close.
// Sits above any other modal (higher z-index).
export function Lightbox({ content, onClose }: { content: LightboxContent | null; onClose: () => void }) {
  if (!content) return null;
  const isScreenshot = content.kind === "screenshot";
  return (
    <div className="lightbox-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={"lightbox" + (isScreenshot ? " lightbox-wide" : "")} onClick={(e) => e.stopPropagation()}>
        <button className="passport-close" onClick={onClose} aria-label="Close">✕</button>
        {content.src && (
          <img
            className={"lightbox-img" + (isScreenshot ? " screenshot" : "") + (content.locked ? " locked" : "")}
            src={content.src}
            alt={content.title}
            onError={(e) => {
              const img = e.currentTarget;
              if (content.fallbackSrc && img.dataset.fb !== "1") { img.dataset.fb = "1"; img.src = content.fallbackSrc; }
              else img.style.display = "none";
            }}
          />
        )}
        <h3 className="lightbox-title">{content.title}</h3>
        {content.sub && <div className="lightbox-sub">{content.sub}</div>}
        {content.body && <p className="lightbox-body">{content.body}</p>}
      </div>
    </div>
  );
}
