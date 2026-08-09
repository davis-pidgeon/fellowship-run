import { CHARACTERS, MARKER_COLORS } from "../../shared/characters.js";
import type { CharacterKey } from "../../shared/types.js";
import { collectableByKey, unlockHint } from "../../shared/collectables.js";
import { CharacterFigure } from "./CharacterFigure";

// Shared character + color picker used by first-time select and Settings.
export function CharacterPicker({
  color,
  onColor,
  onPick,
  saving,
  currentCharacter,
  unlocks = [],
}: {
  color: string;
  onColor: (hex: string) => void;
  onPick: (key: CharacterKey) => void;
  saving: boolean;
  currentCharacter?: CharacterKey | null;
  unlocks?: string[];
}) {
  return (
    <>
      <p className="subtitle">Pick your marker color</p>
      <div className="color-row">
        {MARKER_COLORS.map((c) => (
          <button
            key={c.hex}
            title={c.name}
            aria-label={c.name}
            aria-pressed={color === c.hex}
            onClick={() => onColor(c.hex)}
            className={"color-swatch" + (color === c.hex ? " selected" : "")}
            style={{ background: c.hex }}
          />
        ))}
      </div>

      <p className="subtitle">Then pick your hero</p>
      <div className="character-grid">
        {CHARACTERS.map((c) => {
          const locked = collectableByKey(c.key)?.unlock.type !== "free" && !unlocks.includes(c.key);
          return (
            <button
              key={c.key}
              disabled={saving || locked}
              onClick={() => !locked && onPick(c.key)}
              className={"character-card" + (currentCharacter === c.key ? " current" : "")}
              style={{ borderColor: color }}
              title={locked ? unlockHint(collectableByKey(c.key)!.unlock) : undefined}
            >
              <span className="char-sprite-zone">
                {locked && <span className="char-lock-badge" aria-hidden="true">🔒</span>}
                <CharacterFigure
                  characterKey={c.key}
                  alt={c.name}
                  className="runner-sprite"
                  silhouette={locked}
                  style={locked ? undefined : { filter: `drop-shadow(0 0 3px ${color})` }}
                />
              </span>
              <span className="char-name">{c.name}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
