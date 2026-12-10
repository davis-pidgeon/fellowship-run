import { useState, useEffect } from "react";
import type { Member, RecentActivity, EquippedItems, UnlockProgressMap } from "../api-client";
import { ROUTE, TOTAL_MILES } from "../../shared/route";
import { percentComplete } from "../../shared/progress";
import { SIDE_QUESTS, ARCS, type QuestArc } from "../../shared/sidequests";
import { CHARACTERS } from "../../shared/characters.js";
import type { CharacterKey } from "../../shared/types.js";
import { collectableByKey, defaultLoadoutFor } from "../../shared/collectables.js";
import { fmtPace, latestLandmark, latestNoteTitle } from "./ProfilePopover";
import { computeAchievements } from "../achievements";
import { CharacterFigure } from "./CharacterFigure";
import { Loadout } from "./Loadout";

type Tab = "stats" | "achievements" | "collection" | "sayings";
const TABS: { key: Tab; label: string }[] = [
  { key: "stats", label: "Stats" },
  { key: "achievements", label: "Achievements" },
  { key: "collection", label: "Collection" },
  { key: "sayings", label: "Sayings" },
];

function shortHeroName(name: string): string {
  return name.replace(/\s*\([^)]*\)$/, "");
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// A speech bubble above the profile sprite that cycles through ALL of the
// character's activity names (newest first), continuously.
function StatSpeechBubble({ activities }: { activities: RecentActivity[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (activities.length <= 1) return;
    const iv = setInterval(() => setI((x) => (x + 1) % activities.length), 3500);
    return () => clearInterval(iv);
  }, [activities.length]);
  if (!activities.length) return null;
  return <div className="pd-speech" key={i}>{activities[i % activities.length].name}</div>;
}
function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="pd-stat">
      <span className="pd-stat-label">{label}</span>
      <span className="pd-stat-val">{value}</span>
    </div>
  );
}

// Full-screen character profile: sprite centered, stats radiating around it,
// with tabs for Stats / Achievements / Collection / Sayings and an inline
// "Gear Up" customizer mode on your own Stats card.
export function ProfileDetail({
  member, onClose, isSelf, unlocks, unlockProgress, onSaveLoadout, savingLoadout, onChangeCharacter, savingCharacter,
}: {
  member: Member | null;
  onClose: () => void;
  isSelf?: boolean;
  unlocks?: string[];
  unlockProgress?: UnlockProgressMap;
  onSaveLoadout?: (next: EquippedItems) => void;
  savingLoadout?: boolean;
  onChangeCharacter?: (character: CharacterKey) => void;
  savingCharacter?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("stats");
  const [customizing, setCustomizing] = useState(false);
  const [heroStripOpen, setHeroStripOpen] = useState(false);

  useEffect(() => {
    setCustomizing(false);
    setHeroStripOpen(false);
    setTab("stats");
  }, [member?.id]);

  if (!member) return null;
  const canEditLoadout = Boolean(isSelf && onSaveLoadout);
  const canSwitchHero = Boolean(isSelf && onChangeCharacter);
  const ownedUnlocks = unlocks ?? [];
  const selectableHeroes = CHARACTERS.filter(
    (c) => collectableByKey(c.key)?.unlock.type === "free" || ownedUnlocks.includes(c.key),
  );
  const currentHero = CHARACTERS.find((c) => c.key === member.chosenCharacter) ?? selectableHeroes[0];
  const currentHeroLabel = currentHero ? shortHeroName(currentHero.name) : "Choose Hero";

  const stepHero = (delta: -1 | 1) => {
    if (!onChangeCharacter || selectableHeroes.length === 0 || savingCharacter) return;
    const idx = selectableHeroes.findIndex((c) => c.key === member.chosenCharacter);
    const nextIdx = idx < 0
      ? 0
      : (idx + delta + selectableHeroes.length) % selectableHeroes.length;
    onChangeCharacter(selectableHeroes[nextIdx].key);
  };

  const s = member.stats;
  const color = member.color ?? "#fdd835";
  const pct = percentComplete(member.totalMiles, ROUTE);

  const left: [string, string][] = [
    ["Runs", String(s.runs)],
    ["Avg pace", fmtPace(s.avgPaceSecPerMile)],
    ["Longest run", s.longestMiles ? `${s.longestMiles.toFixed(1)} mi` : "—"],
    ["Avg / run", s.avgMiles ? `${s.avgMiles.toFixed(1)} mi` : "—"],
  ];
  const right: [string, string][] = [
    ["Total miles", `${member.totalMiles.toFixed(1)}`],
    ["Journey", `${pct.toFixed(1)}%`],
    ["Latest landmark", latestLandmark(member.totalMiles)],
    ["Latest note", latestNoteTitle(member.openedQuests)],
  ];

  const openedSet = new Set(member.openedQuests);
  const arcOrder = Object.keys(ARCS) as QuestArc[];
  const collections = arcOrder.map((arc) => {
    const all = SIDE_QUESTS.filter((q) => q.arc === arc);
    return { arc, info: ARCS[arc], total: all.length, found: all.filter((q) => openedSet.has(q.id)).length };
  });
  const landmarksReached = ROUTE.filter((w) => w.isLandmark && w.cumulativeMiles <= member.totalMiles).length;
  const totalLandmarks = ROUTE.filter((w) => w.isLandmark).length;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="profile-detail" onClick={(e) => e.stopPropagation()} style={{ borderColor: color }}>
        <button className="passport-close" onClick={onClose} aria-label="Close">✕</button>
        <h2 className="pd-name" style={{ color }}>{member.displayName}</h2>

        <div className="pd-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={"pd-tab" + (tab === t.key ? " active" : "")}
              style={tab === t.key ? { borderBottomColor: color, color: "#f0e2c0" } : undefined}
              onClick={() => {
                setTab(t.key);
                if (t.key !== "stats") {
                  setCustomizing(false);
                  setHeroStripOpen(false);
                }
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "stats" && !customizing && (
          <div className="pd-stats-body">
            <div className="pd-col">{left.map(([l, v]) => <StatCard key={l} label={l} value={v} />)}</div>
            <div className="pd-center">
              <StatSpeechBubble activities={member.activities} />
              <CharacterFigure characterKey={member.chosenCharacter} equipped={member.equippedItems}
                className="pd-sprite" alt={member.displayName}
                style={{ filter: `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 6px ${color})` }} />
              {member.fellowshipName && <div className="pd-fellowship">{member.fellowshipName}</div>}
              <div className="pd-progress"><div className="pd-progress-fill" style={{ width: `${pct}%`, background: color }} /></div>
              <div className="pd-progress-label">{member.totalMiles.toFixed(1)} / {TOTAL_MILES} mi</div>
              {canEditLoadout && (
                <button
                  type="button"
                  className="pd-gear-up-btn"
                  onClick={() => setCustomizing(true)}
                >
                  ⚔ Gear Up
                </button>
              )}
            </div>
            <div className="pd-col">{right.map(([l, v]) => <StatCard key={l} label={l} value={v} />)}</div>
          </div>
        )}

        {tab === "stats" && customizing && canEditLoadout && (
          <div className="pd-customize-body">
            <div className="pd-center pd-center-customizing">
              <CharacterFigure
                characterKey={member.chosenCharacter}
                equipped={member.equippedItems}
                className="pd-sprite"
                alt={member.displayName}
                style={{ filter: `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 6px ${color})` }}
              />
              {canSwitchHero && (
                <div className="pd-hero-switcher">
                  <button
                    type="button"
                    className="pd-hero-arrow"
                    aria-label="Previous hero"
                    disabled={savingCharacter}
                    onClick={() => stepHero(-1)}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    className={"pd-hero-name-btn" + (heroStripOpen ? " open" : "")}
                    aria-expanded={heroStripOpen}
                    aria-label={`Choose hero: ${currentHeroLabel}`}
                    onClick={() => setHeroStripOpen((open) => !open)}
                  >
                    <span>{currentHeroLabel}</span>
                    <span className="pd-hero-caret" aria-hidden="true">{heroStripOpen ? "▴" : "▾"}</span>
                  </button>
                  <button
                    type="button"
                    className="pd-hero-arrow"
                    aria-label="Next hero"
                    disabled={savingCharacter}
                    onClick={() => stepHero(1)}
                  >
                    ▶
                  </button>
                </div>
              )}
              <div className="pd-progress"><div className="pd-progress-fill" style={{ width: `${pct}%`, background: color }} /></div>
              <div className="pd-progress-label">
                {member.totalMiles.toFixed(1)} / {TOTAL_MILES} mi
                {member.fellowshipName ? ` · ${member.fellowshipName}` : ""}
              </div>
              <button
                type="button"
                className="pd-gear-up-btn active"
                onClick={() => {
                  setCustomizing(false);
                  setHeroStripOpen(false);
                }}
              >
                ✓ Done
              </button>
            </div>

            {canSwitchHero && heroStripOpen && (
              <div className="pd-hero-strip-wrap">
                <div className="pd-hero-strip-head">
                  <span>Choose Hero ({selectableHeroes.length})</span>
                  <span className="pd-hero-strip-hint">Swipe →</span>
                </div>
                <div className="pd-hero-strip" role="listbox" aria-label="Choose hero">
                  {selectableHeroes.map((c) => {
                    const selected = c.key === member.chosenCharacter;
                    const chipEquipped = selected ? member.equippedItems : defaultLoadoutFor(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={savingCharacter}
                        className={"pd-hero-chip" + (selected ? " active" : "")}
                        onClick={() => onChangeCharacter?.(c.key)}
                      >
                        <CharacterFigure
                          characterKey={c.key}
                          equipped={chipEquipped}
                          className="pd-hero-chip-sprite"
                        />
                        <span className="pd-hero-chip-name">{shortHeroName(c.name)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Loadout
              characterKey={member.chosenCharacter}
              equipped={member.equippedItems}
              unlocks={ownedUnlocks}
              unlockProgress={unlockProgress}
              saving={Boolean(savingLoadout || savingCharacter)}
              onChange={onSaveLoadout!}
            />
          </div>
        )}

        {tab === "collection" && (
          <div className="pd-list">
            <div className="pd-collect-row">
              <span className="collection-dot" style={{ background: "#c9a24a" }} />
              <span>Landmarks</span>
              <span className="collection-count">{landmarksReached}/{totalLandmarks}</span>
            </div>
            {collections.map((c) => (
              <div className="pd-collect-row" key={c.arc}>
                <span className="collection-dot" style={{ background: c.info.color }} />
                <span>{c.info.title}</span>
                <span className="collection-count">{c.found}/{c.total}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "achievements" && (() => {
          const badges = computeAchievements(member);
          const earned = badges.filter((b) => b.earned).length;
          return (
            <div className="pd-badges">
              <div className="pd-badges-head">{earned} / {badges.length} earned</div>
              <div className="pd-badge-grid">
                {badges.map((b) => (
                  <div key={b.id} className={"pd-badge" + (b.earned ? " earned" : "")} title={b.description}>
                    <span className="pd-badge-icon">{b.earned ? b.icon : "🔒"}</span>
                    <span className="pd-badge-name">{b.name}</span>
                    <span className="pd-badge-desc">{b.description}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
        {tab === "sayings" && (
          member.activities.length === 0 ? (
            <div className="pd-empty">💬 No runs yet — your character's sayings come from your Strava activity names.</div>
          ) : (
            <div className="pd-list">
              <div className="pd-badges-head">Your character says your Strava activity names</div>
              {member.activities.map((a, i) => (
                <div className="pd-saying-row" key={i}>
                  <span className="pd-saying-name">“{a.name}”</span>
                  <span className="pd-saying-date">{fmtDate(a.date)}</span>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
