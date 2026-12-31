import { useState } from "react";
import { COLLECTABLES, isFreeCollectable, unlockHint, type Collectable } from "../../shared/collectables.js";
import { ACTIVE_EVENT, isEventActive, type AppEvent } from "../../shared/events.js";
import type { UnlockProgressMap } from "../api-client";
import { CharacterFigure } from "./CharacterFigure";

type ArmoryFilter = "all" | "unlocked" | "seasonal" | "challenges";

const ARMORY_FILTERS: { key: ArmoryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unlocked", label: "Unlocked" },
  { key: "seasonal", label: "Seasonal" },
  { key: "challenges", label: "Challenges" },
];

function fmtMiles(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function matchesFilter(c: Collectable, filter: ArmoryFilter, owned: boolean): boolean {
  switch (filter) {
    case "all": return true;
    case "unlocked": return owned;
    case "seasonal": return Boolean(c.eventId);
    case "challenges": return c.tier === "unlockable" && !c.eventId;
  }
}

// Display-only gallery of the catalog's collectables (Heroes / Armory tabs in
// the backpack). Owned items render in full color with their name; locked
// ones render as a silhouette/greyed icon with the unlock hint and progress.
export function Collection({
  kind, unlocks, unlockProgress, activeEvent = ACTIVE_EVENT,
}: {
  kind: "character" | "item";
  unlocks: string[];
  unlockProgress?: UnlockProgressMap;
  activeEvent?: AppEvent | null;
}) {
  const [filter, setFilter] = useState<ArmoryFilter>("all");
  const allOfKind = COLLECTABLES.filter((c) => c.kind === kind);
  const items = kind === "item"
    ? allOfKind.filter((c) => {
        const owned = isFreeCollectable(c.key) || unlocks.includes(c.key);
        if (!owned && c.retired) return false;
        return matchesFilter(c, filter, owned);
      })
    : allOfKind;

  return (
    <div className="collection-wrap">
      {kind === "item" && (
        <div className="collection-filters" role="group" aria-label="Filter Armory items">
          {ARMORY_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={"collection-filter-pill" + (filter === f.key ? " active" : "")}
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="journal-empty">
          {filter === "challenges"
            ? "No non-event challenge gear yet — check back soon!"
            : "No items match this filter yet."}
        </p>
      ) : (
        <div className="collection-grid">
          {items.map((c) => {
            const owned = isFreeCollectable(c.key) || unlocks.includes(c.key);
            const offSeason = !owned && Boolean(c.eventId && !isEventActive(c.eventId, activeEvent));
            const progress = !owned && !offSeason ? unlockProgress?.[c.key] : undefined;
            const pct = progress && progress.target > 0
              ? Math.min(100, Math.round((progress.current / progress.target) * 100))
              : 0;
            const caption = owned
              ? c.name
              : c.secret
                ? "???"
                : offSeason
                  ? (c.eventId === "christmas" ? "Returns next December" : "Returns next season")
                  : unlockHint(c.unlock);

            return (
              <div key={c.key} className={"collection-tile" + (owned ? "" : " locked")}>
                <span className="collection-art">
                  {!owned && <span className="collection-lock" aria-hidden="true">🔒</span>}
                  {kind === "character" ? (
                    <CharacterFigure characterKey={c.characterKey ?? c.key} alt={c.name} silhouette={!owned} />
                  ) : (
                    <img
                      src={c.icon}
                      alt={c.secret && !owned ? "Secret item" : c.name}
                      className="collection-icon"
                      onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
                    />
                  )}
                </span>
                <small>{caption}</small>
                {!owned && progress && !c.secret && (
                  <div className="collection-progress" aria-label={`Progress: ${fmtMiles(Math.min(progress.current, progress.target))} of ${fmtMiles(progress.target)} miles`}>
                    <div className="collection-progress-track">
                      <div className="collection-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="collection-progress-text">
                      {fmtMiles(Math.min(progress.current, progress.target))} / {fmtMiles(progress.target)} mi
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
