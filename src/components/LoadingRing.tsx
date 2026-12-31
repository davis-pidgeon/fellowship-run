import { ACTIVE_EVENT, isEventActive } from "../../shared/events.js";
import { useEventEffectsEnabled } from "../lib/eventMode";

const SEGMENTS = 12;
const BULB_COLORS = ["red", "green", "gold", "ice"] as const;
const SPARK_COLORS = ["gold", "ivory", "ice", "silver"] as const;

// A pixel-art spinning ring: gold pixel-squares arranged in a circle, with a
// bright segment that chases around (or seasonal Christmas bulbs / NYE sparklers
// when Event Effects are enabled).
export function LoadingRing({ label = "Loading…" }: { label?: string }) {
  const [eventEffectsEnabled] = useEventEffectsEnabled();
  const christmas = isEventActive("christmas") && eventEffectsEnabled;
  const newYear = isEventActive("new-year") && eventEffectsEnabled;

  return (
    <div className="centered">
      <div
        className={
          "pixel-ring"
          + (christmas ? " pixel-ring--christmas" : "")
          + (newYear ? " pixel-ring--new-year" : "")
        }
        role="status"
        aria-label="Loading"
      >
        {Array.from({ length: SEGMENTS }).map((_, i) => (
          <span
            key={i}
            className={
              christmas
                ? `bulb-${BULB_COLORS[i % BULB_COLORS.length]}`
                : newYear
                  ? `spark-${SPARK_COLORS[i % SPARK_COLORS.length]}`
                  : undefined
            }
            style={{
              transform: `rotate(${(i * 360) / SEGMENTS}deg) translateY(-38px)`,
              animationDelay: `${-((SEGMENTS - i) * 1.2) / SEGMENTS}s`,
            }}
          />
        ))}
      </div>
      <p className="subtitle">{label}</p>
      {(christmas || newYear) && ACTIVE_EVENT && (
        <span className="loading-event-badge">{ACTIVE_EVENT.badge}</span>
      )}
    </div>
  );
}
