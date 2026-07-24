import { useState } from "react";
import type { RankingRow } from "../api-client";
import { RankIcon } from "./RankIcon";

type Metric = "pooled" | "percapita";

function valueFor(r: RankingRow, metric: Metric, timeframe: "all" | "week"): number {
  if (timeframe === "all") return metric === "pooled" ? r.pooledMiles : r.memberCount ? r.pooledMiles / r.memberCount : 0;
  return metric === "pooled" ? r.weekPooled : r.weekPerCapita;
}

function Rows({ rows, metric, timeframe, myId, onSelect, week }: {
  rows: RankingRow[]; metric: Metric; timeframe: "all" | "week"; myId: string | undefined;
  onSelect: (id: string) => void; week: boolean;
}) {
  const sorted = [...rows].sort((a, b) => valueFor(b, metric, timeframe) - valueFor(a, metric, timeframe));
  return (
    <>
      {sorted.map((r, i) => (
        <div
          key={r.id}
          className={"rank-row" + (r.id === myId ? " me" : "")}
          onClick={() => onSelect(r.id)}
          title="Open fellowship card"
        >
          <span className="rank-rk"><RankIcon i={i} /></span>
          <span className="rank-nm">{r.name}</span>
          <span className="rank-val">{week ? "+" : ""}{Math.round(valueFor(r, metric, timeframe))}</span>
        </div>
      ))}
    </>
  );
}

// The global-view ranking panel. Deliberately reuses the fellowship StatsPanel's
// container + collapse chrome (.stats-panel / .panel-top / .panel-details /
// is-collapsed) so switching between fellowship and global view is a seamless,
// same-place, same-behavior experience — only the contents change.
export function GlobalRankingPanel({
  rankings,
  myFellowshipId,
  onSelectFellowship,
  collapsed: collapsedProp,
  onCollapsedChange,
}: {
  rankings: RankingRow[];
  myFellowshipId: string | undefined;
  onSelectFellowship: (id: string) => void;
  collapsed?: boolean;
  onCollapsedChange?: (v: boolean) => void;
}) {
  const [metric, setMetric] = useState<Metric>("pooled");
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = collapsedProp ?? internalCollapsed;
  const setCollapsed = onCollapsedChange ?? setInternalCollapsed;
  const [showAll, setShowAll] = useState(false);

  const byAll = [...rankings].sort((a, b) => valueFor(b, metric, "all") - valueFor(a, metric, "all"));
  const byWeek = [...rankings].sort((a, b) => valueFor(b, metric, "week") - valueFor(a, metric, "week"));
  const listAll = showAll ? byAll : byAll.slice(0, 3);
  const listWeek = showAll ? byWeek : byWeek.slice(0, 3);

  // Collapsed summary uses the progress standings (pooled miles) — same basis as
  // the 👑 crown — regardless of the metric toggle (hidden while collapsed).
  const byProgress = [...rankings].sort((a, b) => b.pooledMiles - a.pooledMiles);
  const leader = byProgress.find((r) => r.isProgressLeader) ?? byProgress[0];
  const myIdx = byProgress.findIndex((r) => r.id === myFellowshipId);
  const myRow = myIdx >= 0 ? byProgress[myIdx] : undefined;
  const iAmLeader = !!leader && leader.id === myFellowshipId;

  return (
    <div
      className={"stats-panel" + (collapsed ? " is-collapsed" : "")}
      onClick={collapsed ? () => setCollapsed(false) : undefined}
    >
      <div className="panel-top">
        <button
          className="panel-refresh"
          onClick={(e) => { e.stopPropagation(); window.location.reload(); }}
          title="Refresh"
          aria-label="Refresh page"
        >
          ↻
        </button>
        <button
          className="panel-collapse"
          onClick={(e) => { e.stopPropagation(); setCollapsed(!collapsed); }}
          title={collapsed ? "Expand" : "Collapse"}
          aria-label={collapsed ? "Expand panel" : "Collapse panel"}
        >
          {collapsed ? "⤢" : "▾"}
        </button>
      </div>

      <div className="global-panel-head">
        <img className="global-panel-icon" src="/global.png" alt="" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
        Fellowships
      </div>

      {/* Glanceable standings shown while collapsed (parity with the fellowship
          panel keeping its headline visible when collapsed). */}
      {collapsed && (
        <div className="global-summary">
          {leader && (
            <div className="rank-row">
              <span className="rank-rk"><RankIcon i={0} /></span>
              <span className="rank-nm">{iAmLeader ? "You're #1!" : leader.name}</span>
              <span className="rank-val">{Math.round(leader.pooledMiles)}</span>
            </div>
          )}
          {!iAmLeader && myRow && (
            <div className="rank-row me">
              <span className="rank-rk"><RankIcon i={myIdx} /></span>
              <span className="rank-nm">{myRow.name}</span>
              <span className="rank-val">{Math.round(myRow.pooledMiles)}</span>
            </div>
          )}
        </div>
      )}

      <div className="panel-details">
        <div className="metric-toggle">
          <button aria-pressed={metric === "pooled"} onClick={() => setMetric("pooled")}>Pooled</button>
          <button aria-pressed={metric === "percapita"} onClick={() => setMetric("percapita")}>Per-capita</button>
        </div>

        <div className={showAll ? "rank-scroll" : undefined}>
          <Rows rows={listAll} metric={metric} timeframe="all" myId={myFellowshipId} onSelect={onSelectFellowship} week={false} />
          <div className="mini-head">This week</div>
          <Rows rows={listWeek} metric={metric} timeframe="week" myId={myFellowshipId} onSelect={onSelectFellowship} week={true} />
        </div>

        <button className="expand-btn" onClick={() => setShowAll((s) => !s)}>
          {showAll ? "Show top 3 ▴" : "See full rankings ⤢"}
        </button>
      </div>
    </div>
  );
}
