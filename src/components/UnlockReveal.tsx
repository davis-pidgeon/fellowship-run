import { collectableByKey, unlockHint } from "../../shared/collectables.js";
import { CharacterFigure } from "./CharacterFigure";

// Content-agnostic "you unlocked something" event: the first key in the
// queue plays a silhouette-hold → glow/scale-in reveal with its name and how
// it was earned, then a tap/click advances (onDone). Same choreography for
// every collectable — only the art/text differ.
export function UnlockReveal({ queue, onDone }: { queue: string[]; onDone: (key: string) => void }) {
  if (queue.length === 0) return null;
  const key = queue[0];
  const c = collectableByKey(key);
  if (!c) return null;

  const caption = unlockHint(c.unlock) || "New!";
  const isChristmas = c.eventId === "christmas";

  return (
    <div className="reveal-backdrop" role="dialog" aria-modal="true" onClick={() => onDone(key)}>
      <div className={"reveal" + (isChristmas ? " reveal-christmas" : "")}>
        {isChristmas && <span className="reveal-badge">🎄 Holiday Gear Unlocked</span>}
        <span className="reveal-art">
          {c.kind === "character" ? (
            <CharacterFigure characterKey={c.characterKey ?? c.key} alt={c.name} />
          ) : (
            <img
              src={c.icon}
              alt={c.name}
              className="reveal-icon"
              onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
            />
          )}
        </span>
        <h2 className="reveal-name">{c.name}</h2>
        <p className="reveal-caption">{caption}</p>
        <p className="reveal-tap">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
