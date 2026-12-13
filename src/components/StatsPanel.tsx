import { useState } from "react";
import type { MeResponse, FellowshipSummary } from "../api-client";
import { ROUTE, TOTAL_MILES } from "../../shared/route";
import { nextLandmark as findNextLandmark } from "../../shared/milestones";
import { percentComplete } from "../../shared/progress";
import { DEFAULT_COLOR } from "../../shared/characters";
import { RankIcon } from "./RankIcon";

const FELLOWSHIP_COLOR = "#c0392b";
export const STATS_LENS_STORAGE_KEY = "fellowship_stats_lens";
const HUD_RING_RADIUS = 21;
const HUD_RING_CIRCUMFERENCE = 2 * Math.PI * HUD_RING_RADIUS;

export type StatsLens = "me" | "fellowship";

function readStoredLens(): StatsLens {
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(STATS_LENS_STORAGE_KEY) === "fellowship") {
      return "fellowship";
    }
  } catch {
    // Ignore storage read failures in restricted contexts.
  }
  return "me";
}

function writeStoredLens(lens: StatsLens): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STATS_LENS_STORAGE_KEY, lens);
    }
  } catch {
    // Ignore storage write failures (e.g., private browsing quota).
  }
}

export function nextLandmark(miles: number): { name: string; milesAway: number } | null {
  return findNextLandmark(miles, ROUTE);
}

export function StatsPanel({
  me,
  onSync,
  syncing,
  onSelectMember,
  collapsed: collapsedProp,
  onCollapsedChange,
  fellowships,
  fellowshipId,
  onSelectFellowship,
}: {
  me: MeResponse;
  onSync: () => void;
  syncing: boolean;
  onSelectMember: (id: string) => void;
  collapsed?: boolean;
  onCollapsedChange?: (v: boolean) => void;
  fellowships: FellowshipSummary[];
  fellowshipId: string | undefined;
  onSelectFellowship: (id: string) => void;
}) {
  const [lens, setLensState] = useState<StatsLens>(readStoredLens);
  const [rankView, setRankView] = useState<"week" | "all">("week");
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = collapsedProp ?? internalCollapsed;
  const setCollapsed = onCollapsedChange ?? setInternalCollapsed;

  const selectLens = (nextLens: StatsLens) => {
    setLensState(nextLens);
    writeStoredLens(nextLens);
  };

  const personalPct = percentComplete(me.user.totalMiles, ROUTE);
  const fellowshipPct = percentComplete(me.fellowshipMiles, ROUTE);
  const lensMiles = lens === "me" ? me.user.totalMiles : me.fellowshipMiles;
  const lensPct = lens === "me" ? personalPct : fellowshipPct;
  const clampedPct = Math.min(100, Math.max(0, Number.isFinite(lensPct) ? lensPct : 0));
  const isHundred = clampedPct >= 99.95;
  const compactPctText = isHundred ? "100%" : `${clampedPct.toFixed(1)}%`;
  const dashOffset = HUD_RING_CIRCUMFERENCE * (1 - clampedPct / 100);
  const fillColor = lens === "me" ? me.user.color ?? DEFAULT_COLOR : FELLOWSHIP_COLOR;
  const lensTag = lens === "me" ? "You" : "Team";
  const next = nextLandmark(lensMiles);
  const wk = (m: { thisWeekMiles?: number }) => m.thisWeekMiles ?? 0;
  const leaders = [...me.members].sort((a, b) =>
    rankView === "week" ? wk(b) - wk(a) : b.totalMiles - a.totalMiles);

  return (
    <div className={"stats-panel stats-panel--hud" + (collapsed ? " is-collapsed" : "")}>
      {collapsed ? (
        <button
          type="button"
          className="hud-compass-orb"
          data-testid="hud-compass-orb"
          data-lens={lens}
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
          aria-label={`Open stats menu (${lens === "me" ? "You" : "Fellowship"} ${compactPctText})`}
          title={`Tap to expand (${lens === "me" ? "You" : "Fellowship"} ${compactPctText})`}
        >
          <svg
            className="hud-compass-svg"
            viewBox="0 0 54 54"
            width="54"
            height="54"
            aria-hidden="true"
          >
            <line x1={27} y1={0} x2={27} y2={2.8} stroke="#b5905a" strokeWidth={1.4} />
            <line x1={51.2} y1={27} x2={54} y2={27} stroke="#b5905a" strokeWidth={1.4} />
            <line x1={27} y1={51.2} x2={27} y2={54} stroke="#b5905a" strokeWidth={1.4} />
            <line x1={0} y1={27} x2={2.8} y2={27} stroke="#b5905a" strokeWidth={1.4} />
            <circle
              className="hud-compass-track"
              cx={27}
              cy={27}
              r={HUD_RING_RADIUS}
              fill="none"
              stroke="#4a3a26"
              strokeWidth={3.2}
            />
            <circle
              className="hud-compass-arc"
              data-testid="hud-compass-arc"
              cx={27}
              cy={27}
              r={HUD_RING_RADIUS}
              fill="none"
              stroke={fillColor}
              strokeWidth={3.2}
              strokeLinecap="round"
              transform="rotate(-90 27 27)"
              strokeDasharray={HUD_RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              strokeOpacity={clampedPct <= 0 ? 0 : 1}
            />
          </svg>
          <span className="hud-orb-center">
            <span className={"hud-orb-pct" + (isHundred ? " is-hundred" : "")}>{compactPctText}</span>
            <span className="hud-orb-lens">
              <span className="hud-orb-dot" style={{ background: fillColor }} aria-hidden="true" />
              {lensTag}
            </span>
          </span>
        </button>
      ) : (
        <>
          <div className="panel-top">
            <button
              type="button"
              className="panel-refresh"
              onClick={(e) => {
                e.stopPropagation();
                window.location.reload();
              }}
              title="Refresh"
              aria-label="Refresh page"
            >
              ↻
            </button>
            <button
              type="button"
              className="panel-collapse"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsed(true);
              }}
              title="Collapse"
              aria-label="Collapse panel"
              aria-expanded={true}
            >
              ▾
            </button>
          </div>

          {fellowships.length > 1 && (
            <select
              className="fellowship-select"
              value={fellowshipId ?? ""}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onSelectFellowship(e.target.value)}
              aria-label="Choose fellowship"
            >
              {fellowships.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          )}

          <div className="headline">
            <div className={lens === "me" ? "hl active" : "hl"}>
              <span className="label">You</span><strong>{personalPct.toFixed(1)}%</strong>
            </div>
            <div className={lens === "fellowship" ? "hl active" : "hl"}>
              <span className="label">Fellowship</span><strong>{fellowshipPct.toFixed(1)}%</strong>
            </div>
          </div>

          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${lensPct}%`, background: fillColor }} />
          </div>

          <div className="panel-details">
            <div className="lens-toggle">
              <button type="button" aria-pressed={lens === "me"} onClick={() => selectLens("me")}>Me</button>
              <button type="button" aria-pressed={lens === "fellowship"} onClick={() => selectLens("fellowship")}>Fellowship</button>
            </div>

            <div className="mileage">
              {lens === "me" ? "You: " : "Fellowship: "}
              {Math.round(lensMiles)} / {TOTAL_MILES} mi to Mount Doom
            </div>

            <div data-testid="next-landmark" className="next-landmark">
              {next ? `🏅 Next: ${next.name} in ${next.milesAway} mi` : "🏔️ Mount Doom reached!"}
            </div>

            <div className="rank-view-toggle">
              <button type="button" aria-pressed={rankView === "week"} onClick={() => setRankView("week")}>This week</button>
              <button type="button" aria-pressed={rankView === "all"} onClick={() => setRankView("all")}>All-time</button>
            </div>

            <ul className="leaderboard">
              {leaders.map((m, i) => (
                <li
                  key={m.id}
                  data-testid="leader-row"
                  className={"leader-row" + (m.id === me.user.id ? " you" : "")}
                  onClick={() => onSelectMember(m.id)}
                  title="Show on map"
                >
                  <span className="dot" style={{ background: m.color ?? "#fdd835" }} />
                  <RankIcon i={i} />
                  <span className="leader-name">{m.displayName}</span>
                  <span className="leader-mi">{rankView === "week" ? `+${Math.round(m.thisWeekMiles ?? 0)}` : Math.round(m.totalMiles)} mi</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            className="sync-btn"
            onClick={(e) => {
              e.stopPropagation();
              onSync();
            }}
            disabled={syncing}
          >
            {syncing ? "Syncing…" : "⟳ Sync Strava"}
          </button>
        </>
      )}
    </div>
  );
}
