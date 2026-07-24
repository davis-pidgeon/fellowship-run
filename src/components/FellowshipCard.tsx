import { useEffect, useState } from "react";
import { api, type FellowshipCardData } from "../api-client";
import { CHARACTERS } from "../../shared/characters";
import { RankIcon } from "./RankIcon";
import { Lightbox, type LightboxContent } from "./Lightbox";

type Tab = "trophies" | "members";
function spriteFor(character: string | null): string {
  return CHARACTERS.find((c) => c.key === character)?.sprite ?? "/sprites/frodo.png";
}
function weekLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function FellowshipCard({ fellowshipId, isLeader, onClose }: {
  fellowshipId: string | null; isLeader: boolean; onClose: () => void;
}) {
  const [data, setData] = useState<FellowshipCardData | null>(null);
  const [tab, setTab] = useState<Tab>("trophies");
  const [enlarged, setEnlarged] = useState<LightboxContent | null>(null);

  useEffect(() => {
    if (!fellowshipId) { setData(null); return; }
    setData(null);
    api.fellowship(fellowshipId).then(setData).catch(() => setData(null));
  }, [fellowshipId]);

  if (!fellowshipId) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="fellowship-card" onClick={(e) => e.stopPropagation()}>
        <button className="passport-close" onClick={onClose} aria-label="Close">✕</button>
        {!data ? (
          <div className="fc-loading">Loading…</div>
        ) : (
          <>
            <h2 className="fc-name">{data.fellowship.name}</h2>
            <div className="fc-standing">
              {isLeader && <img className="fc-crown" src="/crown.png" alt="#1" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />}
              {isLeader ? "Currently #1 · " : ""}{Math.round(data.standing.pooledMiles)} / {data.standing.totalMiles} mi · {data.standing.memberCount} members
            </div>

            <div className="fc-tabs">
              <button className={"fc-tab" + (tab === "trophies" ? " on" : "")} onClick={() => setTab("trophies")}>Trophies</button>
              <button className={"fc-tab" + (tab === "members" ? " on" : "")} onClick={() => setTab("members")}>Members</button>
            </div>

            {tab === "trophies" && (
              <div className="fc-body">
                <div className="fc-shelf-head">Weekly Victories <span>{data.weeklyBadges.length}</span></div>
                <div className="fc-shelf">
                  {data.weeklyBadges.length === 0 && <div className="fc-empty">No weekly wins yet.</div>}
                  {data.weeklyBadges.map((b, i) => {
                    const src = b.scope === "global_pooled" ? "/badges/week-pooled.png" : "/badges/week-percapita.png";
                    return (
                      <button
                        className="fc-badge"
                        key={i}
                        title={`Week of ${weekLabel(b.week_start)}`}
                        onClick={() => setEnlarged({ src, title: "Fellowship of the Week", sub: `Week of ${weekLabel(b.week_start)} · ${b.scope === "global_pooled" ? "Most total miles" : "Most miles per member"}` })}
                      >
                        <img src={src} alt={b.scope} onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
                        <small>{weekLabel(b.week_start)}</small>
                      </button>
                    );
                  })}
                </div>

                <div className="fc-shelf-head">Lands Reached <span>{data.landmarks.reached.length}/{data.landmarks.all.length}</span></div>
                <div className="fc-shelf">
                  {data.landmarks.all.map((l) => {
                    const got = data.landmarks.reached.includes(l.id);
                    return (
                      <button
                        className={"fc-medal" + (got ? "" : " locked")}
                        key={l.id}
                        title={l.name}
                        onClick={() => setEnlarged({ src: `/medals/${l.id}.png`, title: l.name, sub: got ? "Reached ✓" : "Not yet reached", locked: !got })}
                      >
                        <img src={`/medals/${l.id}.png`} alt={l.name}
                          onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
                        <small>{l.name}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === "members" && (
              <div className="fc-member-grid">
                {data.members.map((m, i) => (
                  <div className="fc-mtile" key={m.id} style={{ ["--c" as string]: m.color ?? "#fdd835" }}>
                    <div className="fc-mrank"><RankIcon i={i} className="fc-mrank-icon" /></div>
                    <img className="fc-msprite" src={spriteFor(m.chosenCharacter)} alt={m.displayName} />
                    <div className="fc-mname">{m.displayName}</div>
                    <div className="fc-mstats">
                      <div><div className="fc-mv tot">{Math.round(m.totalMiles)}</div><div className="fc-mk">total mi</div></div>
                      <div><div className="fc-mv wk">+{Math.round(m.lastWeekMiles)}</div><div className="fc-mk">last wk</div></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        <Lightbox content={enlarged} onClose={() => setEnlarged(null)} />
      </div>
    </div>
  );
}
