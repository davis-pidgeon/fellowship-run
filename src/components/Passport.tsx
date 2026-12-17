import { useState, type SyntheticEvent } from "react";
import { ROUTE } from "../../shared/route";
import { SIDE_QUESTS, ARCS, type QuestArc } from "../../shared/sidequests";
import type { UnlockProgressMap } from "../api-client";
import { Lightbox, type LightboxContent } from "./Lightbox";
import { Collection } from "./Collection";

type Tab = "all" | "postcards" | "letters" | "badges" | "heroes" | "armory";
const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "postcards", label: "Postcards" },
  { key: "letters", label: "Letters" },
  { key: "badges", label: "Badges" },
  { key: "heroes", label: "Heroes" },
  { key: "armory", label: "Armory" },
];

interface Postcard { kind: "postcard"; id: string; title: string; mi: number; scene: string; lore?: string; sortKey: number; }
interface Letter { kind: "letter"; id: string; title: string; mi: number; story: string; arc: QuestArc; arcColor: string; sortKey: number; }
interface Badge { kind: "badge"; id: string; week: string; sortKey: number; }
type Entry = Postcard | Letter | Badge;

function fmtWeek(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// Every item renders fully open (like the player card) — no tap-to-reveal.
function PostcardCard({ p }: { p: Postcard }) {
  return (
    <div className="journal-postcard">
      <img src={p.scene} alt={p.title} onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
      <h4>{p.title} <span className="journal-mi">· {p.mi} mi</span></h4>
      {p.lore && <p>{p.lore}</p>}
    </div>
  );
}
function LetterCard({ l }: { l: Letter }) {
  return (
    <div className="journal-letter" style={{ borderLeftColor: l.arcColor }}>
      <h4>{l.title} <span className="journal-mi">· {l.mi} mi</span></h4>
      <p>{l.story}</p>
    </div>
  );
}
// Thumbnail image + short label + enlarge content, per entry kind, for the
// overview grids (All / Badges).
function thumbFor(e: Entry): string {
  return e.kind === "postcard" ? e.scene : e.kind === "letter" ? "/envelope.png" : "/badges/member-week.png";
}
function labelFor(e: Entry): string {
  return e.kind === "badge" ? fmtWeek(e.week) : e.title;
}
function lightboxFor(e: Entry): LightboxContent {
  if (e.kind === "postcard") return { src: e.scene, title: e.title, sub: `${e.mi} mi`, body: e.lore };
  if (e.kind === "letter") return { src: "/envelope.png", title: e.title, sub: `${e.mi} mi`, body: e.story };
  return { src: "/badges/member-week.png", fallbackSrc: "/badges/week-pooled.png", title: "Member of the Week", sub: `Week of ${fmtWeek(e.week)}` };
}

// Badges use the dedicated member-week art if present, else fall back to an
// existing week-win badge so the tile is never empty.
const BADGE_FALLBACK = "/badges/week-pooled.png";
function onThumbError(fallback?: string) {
  return (ev: SyntheticEvent<HTMLImageElement>) => {
    const img = ev.currentTarget;
    if (fallback && img.dataset.fb !== "1") { img.dataset.fb = "1"; img.src = fallback; }
    else img.style.display = "none";
  };
}

function Tile({ e, onOpen }: { e: Entry; onOpen: (e: Entry) => void }) {
  return (
    <button className={"journal-tile journal-tile-" + e.kind} onClick={() => onOpen(e)} title={labelFor(e)}>
      <img src={thumbFor(e)} alt={labelFor(e)} onError={onThumbError(e.kind === "badge" ? BADGE_FALLBACK : undefined)} />
      <small>{labelFor(e)}</small>
    </button>
  );
}

export function Passport({ totalMiles, openedQuestIds, weeklyBadges, unlocks, unlockProgress }: {
  totalMiles: number;
  openedQuestIds: string[];
  weeklyBadges: { week_start: string }[];
  unlocks: string[];
  unlockProgress?: UnlockProgressMap;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [enlarged, setEnlarged] = useState<LightboxContent | null>(null);

  const postcards: Postcard[] = ROUTE.filter((w) => w.isLandmark && w.cumulativeMiles <= totalMiles).map((w) => ({
    kind: "postcard", id: w.landmarkId!, title: w.name, mi: w.cumulativeMiles, scene: `/scenes/${w.landmarkId}.png`, lore: w.lore, sortKey: w.cumulativeMiles,
  }));
  const openedSet = new Set(openedQuestIds);
  const letters: Letter[] = SIDE_QUESTS.filter((q) => openedSet.has(q.id)).map((q) => ({
    kind: "letter", id: q.id, title: q.title, mi: q.revealMiles, story: q.story, arc: q.arc, arcColor: ARCS[q.arc]?.color ?? "#c9a24a", sortKey: q.revealMiles,
  }));
  const badges: Badge[] = weeklyBadges.map((b) => ({
    kind: "badge", id: `week-${b.week_start}`, week: b.week_start, sortKey: new Date(`${b.week_start}T00:00:00Z`).getTime() / 1e9,
  }));

  const empty = postcards.length === 0 && letters.length === 0 && badges.length === 0;
  const allEntries: Entry[] = [...postcards, ...letters, ...badges].sort((a, b) => b.sortKey - a.sortKey);

  // Letters grouped by story arc (organized) for the Letters tab.
  const arcOrder = Object.keys(ARCS) as QuestArc[];
  const letterGroups = arcOrder
    .map((arc) => ({ arc, info: ARCS[arc], items: letters.filter((l) => l.arc === arc).sort((a, b) => a.mi - b.mi) }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <button className="backpack-btn" onClick={() => setOpen(true)} title="Your journey" aria-label="Open your journey log">
        <img src="/pack.png" alt="Backpack" />
      </button>

      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
          <div className="profile-detail journal" onClick={(e) => e.stopPropagation()}>
            <button className="passport-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            <h2 className="pd-name">Your Journey</h2>

            <div className="pd-tabs">
              {TABS.map((t) => (
                <button key={t.key} className={"pd-tab" + (tab === t.key ? " active" : "")} onClick={() => setTab(t.key)}>{t.label}</button>
              ))}
            </div>

            {tab === "heroes" ? (
              <Collection kind="character" unlocks={unlocks} unlockProgress={unlockProgress} />
            ) : tab === "armory" ? (
              <Collection kind="item" unlocks={unlocks} unlockProgress={unlockProgress} />
            ) : empty ? (
              <p className="journal-empty">No postcards, letters, or badges yet — lace up and reach a landmark, find a letter, or win a week!</p>
            ) : tab === "all" ? (
              <div className="journal-grid">
                {allEntries.map((e) => <Tile key={e.id} e={e} onOpen={(x) => setEnlarged(lightboxFor(x))} />)}
              </div>
            ) : tab === "postcards" ? (
              <div className="journal-body">
                {postcards.length
                  ? postcards.slice().sort((a, b) => a.mi - b.mi).map((p) => <PostcardCard key={p.id} p={p} />)
                  : <p className="journal-empty">No postcards yet — reach a landmark to collect one.</p>}
              </div>
            ) : tab === "letters" ? (
              <div className="journal-body">
                {letterGroups.length
                  ? letterGroups.map((g) => (
                      <div key={g.arc} className="journal-arc">
                        <div className="journal-arc-head"><span className="collection-dot" style={{ background: g.info.color }} />{g.info.title}</div>
                        {g.items.map((l) => <LetterCard key={l.id} l={l} />)}
                      </div>
                    ))
                  : <p className="journal-empty">No letters yet — find one along the road.</p>}
              </div>
            ) : (
              badges.length
                ? <div className="journal-grid journal-grid-big">
                    {badges.slice().sort((a, b) => b.sortKey - a.sortKey).map((b) => <Tile key={b.id} e={b} onOpen={(x) => setEnlarged(lightboxFor(x))} />)}
                  </div>
                : <p className="journal-empty">No badges yet — win a week to earn one.</p>
            )}

            <Lightbox content={enlarged} onClose={() => setEnlarged(null)} />
          </div>
        </div>
      )}
    </>
  );
}
