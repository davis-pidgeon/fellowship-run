import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MeResponse, FellowshipSummary } from "../api-client";
import { ROUTE, TOTAL_MILES } from "../../shared/route";
import { nextLandmark as findNextLandmark } from "../../shared/milestones";
import { percentComplete } from "../../shared/progress";
import { DEFAULT_COLOR } from "../../shared/characters";
import { useReducedMotion } from "../lib/eventMode";
import { RankIcon } from "./RankIcon";

const FELLOWSHIP_COLOR = "#c0392b";
export const STATS_LENS_STORAGE_KEY = "fellowship_stats_lens";
export const HUD_CYCLE_INTERVAL_MS = 3600;
export const HUD_ORB_SIZE = 64;
const HUD_ORB_RADIUS_PX = `${HUD_ORB_SIZE / 2}px`;
const HUD_EXPAND_MS = 360;
const HUD_COLLAPSE_MS = 280;
const HUD_SLOT_EXIT_MS = 380;
const HUD_SVG_SIZE = 60;
const HUD_SVG_CENTER = HUD_SVG_SIZE / 2;
const HUD_RING_RADIUS = 24;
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

interface OrbView {
  compactPctText: string;
  clampedPct: number;
  isHundred: boolean;
  dashOffset: number;
  fillColor: string;
  lensTag: "You" | "Team";
  lensLabel: "You" | "Fellowship";
}

function computeOrbView(
  targetLens: StatsLens,
  personalPct: number,
  fellowshipPct: number,
  userColor?: string | null
): OrbView {
  const rawPct = targetLens === "me" ? personalPct : fellowshipPct;
  const clampedPct = Math.min(100, Math.max(0, Number.isFinite(rawPct) ? rawPct : 0));
  const isHundred = clampedPct >= 99.95;
  return {
    compactPctText: isHundred ? "100%" : `${clampedPct.toFixed(1)}%`,
    clampedPct,
    isHundred,
    dashOffset: HUD_RING_CIRCUMFERENCE * (1 - clampedPct / 100),
    fillColor: targetLens === "me" ? userColor ?? DEFAULT_COLOR : FELLOWSHIP_COLOR,
    lensTag: targetLens === "me" ? "You" : "Team",
    lensLabel: targetLens === "me" ? "You" : "Fellowship",
  };
}

function OrbSlotContent({ view }: { view: OrbView }) {
  return (
    <>
      <span className={"hud-orb-pct" + (view.isHundred ? " is-hundred" : "")}>{view.compactPctText}</span>
      <span className="hud-orb-lens">
        <span className="hud-orb-dot" style={{ background: view.fillColor }} aria-hidden="true" />
        {view.lensTag}
      </span>
    </>
  );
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
  const reducedMotion = useReducedMotion();
  const [lens, setLensState] = useState<StatsLens>(readStoredLens);
  const [orbCycle, setOrbCycle] = useState<{ lens: StatsLens; outgoing: StatsLens | null; seq: number }>({
    lens,
    outgoing: null,
    seq: 0,
  });
  const [morphPhase, setMorphPhase] = useState<"idle" | "expanding" | "collapsing">("idle");
  const [rankView, setRankView] = useState<"week" | "all">("week");
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = collapsedProp ?? internalCollapsed;
  const setCollapsed = onCollapsedChange ?? setInternalCollapsed;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const prevCollapsedRef = useRef(collapsed);
  const expandedSizeRef = useRef<{ width: number; height: number } | null>(null);
  const morphTimerRef = useRef<number | null>(null);

  const selectLens = (nextLens: StatsLens) => {
    setLensState(nextLens);
    writeStoredLens(nextLens);
  };

  useEffect(() => {
    setOrbCycle({ lens, outgoing: null, seq: 0 });
    if (!collapsed || reducedMotion) return;

    const interval = window.setInterval(() => {
      setOrbCycle((prev) => ({
        lens: prev.lens === "me" ? "fellowship" : "me",
        outgoing: prev.lens,
        seq: prev.seq + 1,
      }));
    }, HUD_CYCLE_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, [collapsed, lens, reducedMotion]);

  useEffect(() => {
    if (!orbCycle.outgoing) return;
    const clearTimer = window.setTimeout(() => {
      setOrbCycle((prev) => (prev.outgoing ? { ...prev, outgoing: null } : prev));
    }, HUD_SLOT_EXIT_MS);
    return () => window.clearTimeout(clearTimer);
  }, [orbCycle.seq, orbCycle.outgoing]);

  useLayoutEffect(() => {
    const el = panelRef.current;
    const prev = prevCollapsedRef.current;
    prevCollapsedRef.current = collapsed;

    const clearInline = (node: HTMLDivElement) => {
      node.style.transition = "";
      node.style.width = "";
      node.style.height = "";
      node.style.borderRadius = "";
      node.style.padding = "";
      node.style.overflow = "";
    };

    if (prev === collapsed) return;

    const wasMidTransition = morphTimerRef.current !== null;
    let liveStart: { width: number; height: number; radius: string; padding: string } | null = null;
    if (wasMidTransition) {
      if (el) {
        const cs = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const width = parseFloat(cs.width) || rect.width;
        const height = parseFloat(cs.height) || rect.height;
        if (width > 0 && height > 0) {
          liveStart = {
            width,
            height,
            radius: cs.borderRadius || (prev ? HUD_ORB_RADIUS_PX : "8px"),
            padding: cs.padding || (prev ? "0px" : "12px"),
          };
        }
      }
      window.clearTimeout(morphTimerRef.current!);
      morphTimerRef.current = null;
    }

    if (!el || reducedMotion) {
      if (el) clearInline(el);
      setMorphPhase("idle");
      return;
    }

    if (!collapsed) {
      const startW = liveStart ? liveStart.width : HUD_ORB_SIZE;
      const startH = liveStart ? liveStart.height : HUD_ORB_SIZE;
      const startRadius = liveStart ? liveStart.radius : HUD_ORB_RADIUS_PX;
      const startPadding = liveStart ? liveStart.padding : "0px";

      clearInline(el);
      const targetW = el.offsetWidth;
      const targetH = el.offsetHeight;
      if (targetH <= HUD_ORB_SIZE || targetW <= HUD_ORB_SIZE) {
        setMorphPhase("idle");
        return;
      }
      expandedSizeRef.current = { width: targetW, height: targetH };
      setMorphPhase("expanding");

      el.style.transition = "none";
      el.style.width = `${startW}px`;
      el.style.height = `${startH}px`;
      el.style.borderRadius = startRadius;
      el.style.padding = startPadding;
      el.style.overflow = "hidden";
      void el.offsetHeight;

      el.style.transition =
        "width 0.36s cubic-bezier(0.22, 1.16, 0.36, 1), height 0.36s cubic-bezier(0.22, 1.16, 0.36, 1), border-radius 0.3s ease, padding 0.3s ease, box-shadow 0.3s ease";
      el.style.width = `${targetW}px`;
      el.style.height = `${targetH}px`;
      el.style.borderRadius = "8px";
      el.style.padding = "12px";

      morphTimerRef.current = window.setTimeout(() => {
        if (panelRef.current) clearInline(panelRef.current);
        setMorphPhase("idle");
        morphTimerRef.current = null;
      }, HUD_EXPAND_MS);
    } else {
      const prevSize = expandedSizeRef.current;
      const startW = liveStart ? liveStart.width : (prevSize?.width ?? 0);
      const startH = liveStart ? liveStart.height : (prevSize?.height ?? 0);
      const startRadius = liveStart ? liveStart.radius : "8px";
      const startPadding = liveStart ? liveStart.padding : "12px";
      if (startH <= HUD_ORB_SIZE || startW <= HUD_ORB_SIZE) {
        clearInline(el);
        setMorphPhase("idle");
        return;
      }
      setMorphPhase("collapsing");

      el.style.transition = "none";
      el.style.width = `${startW}px`;
      el.style.height = `${startH}px`;
      el.style.borderRadius = startRadius;
      el.style.padding = startPadding;
      el.style.overflow = "hidden";
      void el.offsetHeight;

      el.style.transition =
        "width 0.28s cubic-bezier(0.4, 0, 0.2, 1), height 0.28s cubic-bezier(0.4, 0, 0.2, 1), border-radius 0.26s ease, padding 0.26s ease, box-shadow 0.26s ease";
      el.style.width = `${HUD_ORB_SIZE}px`;
      el.style.height = `${HUD_ORB_SIZE}px`;
      el.style.borderRadius = HUD_ORB_RADIUS_PX;
      el.style.padding = "0px";

      morphTimerRef.current = window.setTimeout(() => {
        if (panelRef.current) clearInline(panelRef.current);
        setMorphPhase("idle");
        morphTimerRef.current = null;
      }, HUD_COLLAPSE_MS);
    }
  }, [collapsed, reducedMotion]);

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) {
        window.clearTimeout(morphTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!collapsed && morphPhase === "idle" && panelRef.current && panelRef.current.offsetHeight > HUD_ORB_SIZE) {
      expandedSizeRef.current = {
        width: panelRef.current.offsetWidth,
        height: panelRef.current.offsetHeight,
      };
    }
  });

  const personalPct = percentComplete(me.user.totalMiles, ROUTE);
  const fellowshipPct = percentComplete(me.fellowshipMiles, ROUTE);
  const displayLens = collapsed ? orbCycle.lens : lens;
  const cycleSeq = orbCycle.seq;
  const orbView = computeOrbView(displayLens, personalPct, fellowshipPct, me.user.color);
  const outgoingView = orbCycle.outgoing
    ? computeOrbView(orbCycle.outgoing, personalPct, fellowshipPct, me.user.color)
    : null;
  const expandedView = computeOrbView(lens, personalPct, fellowshipPct, me.user.color);
  const lensMiles = lens === "me" ? me.user.totalMiles : me.fellowshipMiles;
  const lensPct = lens === "me" ? personalPct : fellowshipPct;
  const next = nextLandmark(lensMiles);
  const wk = (m: { thisWeekMiles?: number }) => m.thisWeekMiles ?? 0;
  const leaders = [...me.members].sort((a, b) =>
    rankView === "week" ? wk(b) - wk(a) : b.totalMiles - a.totalMiles);

  const panelClass =
    "stats-panel stats-panel--hud" +
    (collapsed ? " is-collapsed" : "") +
    (morphPhase !== "idle" ? ` is-${morphPhase}` : "");

  return (
    <div ref={panelRef} className={panelClass}>
      {collapsed ? (
        <button
          type="button"
          className="hud-compass-orb"
          data-testid="hud-compass-orb"
          data-lens={displayLens}
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
          aria-label={`Open stats menu (${orbView.lensLabel} ${orbView.compactPctText})`}
          title={`Tap to expand (${orbView.lensLabel} ${orbView.compactPctText})`}
        >
          {cycleSeq > 0 && !reducedMotion && (
            <span
              key={cycleSeq}
              className="hud-orb-pulse-ring"
              style={{ borderColor: orbView.fillColor }}
              aria-hidden="true"
            />
          )}
          <svg
            className="hud-compass-svg"
            viewBox={`0 0 ${HUD_SVG_SIZE} ${HUD_SVG_SIZE}`}
            width={HUD_SVG_SIZE}
            height={HUD_SVG_SIZE}
            aria-hidden="true"
          >
            <g
              className="hud-compass-ticks"
              style={{
                transform: `rotate(${cycleSeq * 90}deg)`,
                transformOrigin: `${HUD_SVG_CENTER}px ${HUD_SVG_CENTER}px`,
                transformBox: "view-box",
              }}
            >
              <line x1={HUD_SVG_CENTER} y1={0} x2={HUD_SVG_CENTER} y2={3.2} stroke="#b5905a" strokeWidth={1.5} />
              <line x1={HUD_SVG_SIZE - 3.2} y1={HUD_SVG_CENTER} x2={HUD_SVG_SIZE} y2={HUD_SVG_CENTER} stroke="#b5905a" strokeWidth={1.5} />
              <line x1={HUD_SVG_CENTER} y1={HUD_SVG_SIZE - 3.2} x2={HUD_SVG_CENTER} y2={HUD_SVG_SIZE} stroke="#b5905a" strokeWidth={1.5} />
              <line x1={0} y1={HUD_SVG_CENTER} x2={3.2} y2={HUD_SVG_CENTER} stroke="#b5905a" strokeWidth={1.5} />
            </g>
            <circle
              className="hud-compass-track"
              cx={HUD_SVG_CENTER}
              cy={HUD_SVG_CENTER}
              r={HUD_RING_RADIUS}
              fill="none"
              stroke="#4a3a26"
              strokeWidth={3.5}
            />
            <circle
              className="hud-compass-arc"
              data-testid="hud-compass-arc"
              cx={HUD_SVG_CENTER}
              cy={HUD_SVG_CENTER}
              r={HUD_RING_RADIUS}
              fill="none"
              stroke={orbView.fillColor}
              strokeWidth={3.5}
              strokeLinecap="round"
              transform={`rotate(-90 ${HUD_SVG_CENTER} ${HUD_SVG_CENTER})`}
              strokeDasharray={HUD_RING_CIRCUMFERENCE}
              strokeDashoffset={orbView.dashOffset}
              strokeOpacity={orbView.clampedPct <= 0 ? 0 : 1}
            />
          </svg>
          <span className="hud-orb-center">
            {outgoingView && (
              <span
                key={`out-${cycleSeq}`}
                className="hud-orb-slot is-leaving"
                data-testid="hud-orb-outgoing"
                aria-hidden="true"
              >
                <OrbSlotContent view={outgoingView} />
              </span>
            )}
            <span
              key={cycleSeq > 0 ? `in-${displayLens}-${cycleSeq}` : "steady"}
              className={"hud-orb-slot" + (cycleSeq > 0 && !reducedMotion ? " is-entering" : "")}
            >
              <OrbSlotContent view={orbView} />
            </span>
          </span>
        </button>
      ) : (
        <div className="hud-expanded-body">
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
            <div className="progress-fill" style={{ width: `${lensPct}%`, background: expandedView.fillColor }} />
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
        </div>
      )}
    </div>
  );
}
