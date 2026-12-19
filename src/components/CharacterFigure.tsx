import type { CSSProperties } from "react";
import { baseCrownClipPolygon, figureLayers, toCssClipPolygon } from "../lib/figure";
import type { EquippedItems } from "../api-client";

// Layered character render: base sprite + equipped-item overlays stacked in
// z-order. Used on the player card, the character picker, and the collection
// gallery. (The map uses the canvas compositor instead — see lib/composeFigure.)
export function CharacterFigure({
  characterKey, equipped, className, style, silhouette, alt,
}: {
  characterKey: string | null;
  equipped?: EquippedItems;
  className?: string;
  style?: CSSProperties;
  silhouette?: boolean;
  alt?: string;
}) {
  const layers = figureLayers(characterKey, equipped);
  const baseClip = baseCrownClipPolygon(characterKey, equipped);
  const baseStyle = baseClip ? { clipPath: toCssClipPolygon(baseClip) } : undefined;
  return (
    <span
      className={"char-figure" + (silhouette ? " char-figure-silhouette" : "") + (className ? ` ${className}` : "")}
      style={style}
      role="img"
      aria-label={alt}
    >
      {layers.map((l) => (
        <img
          key={l.key}
          src={l.src}
          alt=""
          aria-hidden="true"
          className={"char-figure-layer char-figure-" + l.key}
          style={l.key === "base" ? baseStyle : undefined}
          onError={(e) => {
            // A missing overlay must not break the figure; the base never 404s.
            if (l.key !== "base") (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      ))}
    </span>
  );
}
