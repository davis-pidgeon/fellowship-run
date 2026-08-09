import { COLLECTABLES, isFreeCollectable, unlockHint } from "../../shared/collectables.js";
import { CharacterFigure } from "./CharacterFigure";

// Display-only gallery of the catalog's collectables (Heroes / Armory tabs in
// the backpack). Owned items render in full color with their name; locked
// ones render as a silhouette/greyed icon with the unlock hint. Equipping
// happens elsewhere (player card / picker) — this is a shelf, not a picker.
export function Collection({ kind, unlocks }: { kind: "character" | "item"; unlocks: string[] }) {
  const items = COLLECTABLES.filter((c) => c.kind === kind);

  return (
    <div className="collection-grid">
      {items.map((c) => {
        const owned = isFreeCollectable(c.key) || unlocks.includes(c.key);
        return (
          <div key={c.key} className={"collection-tile" + (owned ? "" : " locked")}>
            <span className="collection-art">
              {!owned && <span className="collection-lock" aria-hidden="true">🔒</span>}
              {kind === "character" ? (
                <CharacterFigure characterKey={c.characterKey ?? c.key} alt={c.name} silhouette={!owned} />
              ) : (
                <img
                  src={c.icon}
                  alt={c.name}
                  className="collection-icon"
                  onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
                />
              )}
            </span>
            <small>{owned ? c.name : unlockHint(c.unlock)}</small>
          </div>
        );
      })}
    </div>
  );
}
