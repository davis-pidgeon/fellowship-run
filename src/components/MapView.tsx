import { MapContainer, ImageOverlay, Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import type { Member } from "../api-client";
import type { Ghost } from "../api-client";
import { positionForMiles, positionForMilesOffset, routeNormals, trailPointsForMiles } from "../../shared/progress";
import { ROUTE as ROUTE_WAYPOINTS } from "../../shared/route";
import { DEFAULT_COLOR } from "../../shared/characters";
import { SIDE_QUESTS, ARCS, type SideQuest } from "../../shared/sidequests";
import mapUrl from "../assets/map.png";
import { baseSpriteFor } from "../lib/figure";
import { composeFigure } from "../lib/composeFigure";
import { hasWinterSnow, isEventActive } from "../../shared/events.js";
import type { SantaDialogMap } from "../../shared/santa-dialog.js";
import { useEventEffectsEnabled, useReducedMotion } from "../lib/eventMode";
import {
  MapChristmasLightsLayer,
  MapChristmasSantaLayer,
} from "./MapChristmasOverlay";
import { MapSnowAccumulationLayer, MapSnowfallLayer } from "./MapSnowOverlay";
import { MapNewYearFireworksLayer } from "./MapNewYearOverlay";

const HEIGHT = 1086;
const WIDTH = 1448;
const bounds: L.LatLngBoundsExpression = [[0, 0], [HEIGHT, WIDTH]];
const CHAR_W = 46;
const CHAR_H = 69; // 2:3, matches the sprite art
// Normalized sprites fill most of their frame so they look big in the UI cards
// (settings / player card / cluster picker). On the map we want them small, so
// the sprite box is scaled down by this factor; CHAR_W/CHAR_H stay the reference
// for stagger, clustering, and the speech-bubble anchor.
const MAP_SPRITE_SCALE = 0.4;
// Normalized sprites place the feet at ~92% down the canvas (~8% empty below);
// drop the box by that fraction so the feet (not the box bottom) sit on the path.
const FOOT_FRAC = 0.08;
const QUEST_W = 50;
const QUEST_H = 28; // envelope aspect
const ANIM_MS = 4500;
const ZOOM_IN = 0.8; // zoom in past "cover" so the follow view feels close
// Sideways nudge per runner so trails read as parallel ribbons AND clustered
// characters fan out enough to tell apart — each character shares its trail's
// perpendicular offset so the trail runs straight up into the character's feet.
const STAGGER = 8;
const ROUTE_NORMALS = routeNormals(ROUTE_WAYPOINTS);

export interface MapFocus {
  id: string;
  nonce: number;
}

// Ghosts carry everything the player card needs, minus a recent-activity list
// (which isn't shipped across fellowships) — map them into the `Member` shape
// so they flow through the same cluster/picker/detail path as real members.
// (Intentional local copy of the identical helper in Dashboard.tsx — not shared.)
function ghostToMember(ghost: Ghost): Member {
  return { id: ghost.userId, displayName: ghost.displayName, chosenCharacter: ghost.chosenCharacter, color: ghost.color,
    totalMiles: ghost.totalMiles, openedQuests: ghost.openedQuests, stats: ghost.stats, activities: [], fellowshipName: ghost.fellowshipName,
    equippedItems: ghost.equippedItems };
}

// CRS.Simple counts latitude UPWARD; image pixels count y DOWNWARD.
function latFor(imgY: number): number {
  return HEIGHT - imgY;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// The zoom at which the map just covers the viewport (never zoom out past this).
function coverZoomFor(vw: number, vh: number): number {
  return Math.log2(Math.max(vw / WIDTH, vh / HEIGHT));
}

// The route from the start up to `miles`, as lat/lng points, nudged
// perpendicularly so each runner's trail reads as its own parallel ribbon.
function trailPoints(miles: number, offset: number): L.LatLngExpression[] {
  return trailPointsForMiles(miles, offset, ROUTE_WAYPOINTS, ROUTE_NORMALS).map(
    (pt) => [latFor(pt.y), pt.x] as L.LatLngExpression
  );
}

function RunnerOverlay({ member, miles, offset, onSelect, cluster }: { member: Member; miles: number; offset: number; onSelect: (members: Member[], pt: { x: number; y: number }) => void; cluster: Member[] }) {
  const map = useMap();
  const p = positionForMilesOffset(miles, offset, ROUTE_WAYPOINTS, ROUTE_NORMALS);
  const lat = latFor(p.y);
  const lng = p.x;
  // Per-character on-screen size is baked into the sprite (by race); the map box
  // is a single uniform scale-down of the shared CHAR_W/CHAR_H frame.
  const w = CHAR_W * MAP_SPRITE_SCALE, h = CHAR_H * MAP_SPRITE_SCALE;
  const footLat = lat - FOOT_FRAC * h; // feet land on the path, not the box
  const overlayBounds: L.LatLngBoundsExpression = [
    [footLat, lng - w / 2],
    [footLat + h, lng + w / 2],
  ];
  const color = member.color ?? DEFAULT_COLOR;
  // ImageOverlay takes a single image, so equipped gear is flattened to one
  // canvas-composited PNG (see lib/composeFigure); base sprite shows until ready.
  const [figUrl, setFigUrl] = useState(baseSpriteFor(member.chosenCharacter));
  useEffect(() => {
    let alive = true;
    composeFigure(member.chosenCharacter, member.equippedItems).then((u) => { if (alive) setFigUrl(u); });
    return () => { alive = false; };
  }, [member.chosenCharacter, member.equippedItems]);
  return (
    <ImageOverlay
      url={figUrl}
      bounds={overlayBounds}
      zIndex={650}
      interactive
      eventHandlers={{
        add: (e) => {
          const el = (e.target as L.ImageOverlay).getElement();
          if (el) {
            el.style.imageRendering = "pixelated";
            el.style.filter =
              `drop-shadow(0 0 2px ${color}) drop-shadow(0 0 2px ${color}) ` +
              `drop-shadow(0 0 4px ${color}) drop-shadow(0 2px 2px rgba(0,0,0,0.55))`;
          }
        },
        click: (e) => {
          const p = map.latLngToContainerPoint(e.latlng);
          onSelect(cluster, { x: p.x, y: p.y });
        },
      }}
    />
  );
}

function GhostOverlay({ ghost, onSelectCluster }: { ghost: Ghost; onSelectCluster: (pt: { x: number; y: number }) => void }) {
  const map = useMap();
  const p = positionForMiles(ghost.totalMiles, ROUTE_WAYPOINTS);
  const lat = latFor(p.y);
  const w = CHAR_W * MAP_SPRITE_SCALE, h = CHAR_H * MAP_SPRITE_SCALE;
  const footLat = lat - FOOT_FRAC * h;
  const overlayBounds: L.LatLngBoundsExpression = [[footLat, p.x - w / 2], [footLat + h, p.x + w / 2]];
  // Same single-image constraint as RunnerOverlay — composite the ghost's
  // equipped gear onto its base sprite before handing it to the ImageOverlay.
  const [figUrl, setFigUrl] = useState(baseSpriteFor(ghost.chosenCharacter));
  useEffect(() => {
    let alive = true;
    composeFigure(ghost.chosenCharacter, ghost.equippedItems).then((u) => { if (alive) setFigUrl(u); });
    return () => { alive = false; };
  }, [ghost.chosenCharacter, ghost.equippedItems]);
  return (
    <ImageOverlay
      url={figUrl}
      bounds={overlayBounds}
      zIndex={600}
      interactive
      eventHandlers={{
        add: (e) => {
          const el = (e.target as L.ImageOverlay).getElement();
          if (el) { el.style.imageRendering = "pixelated"; el.style.opacity = "0.6";
            el.style.filter = `drop-shadow(0 0 4px ${ghost.color ?? "#fff"}) drop-shadow(0 0 6px ${ghost.color ?? "#fff"})`; el.style.cursor = "pointer"; }
        },
        click: (e) => { const cp = map.latLngToContainerPoint(e.latlng); onSelectCluster({ x: cp.x, y: cp.y }); },
      }}
    />
  );
}

function QuestOverlay({ quest, onOpen }: { quest: SideQuest; onOpen: (q: SideQuest) => void }) {
  const lat = latFor(quest.y);
  const b: L.LatLngBoundsExpression = [
    [lat - QUEST_H / 2, quest.x - QUEST_W / 2],
    [lat + QUEST_H / 2, quest.x + QUEST_W / 2],
  ];
  return (
    <ImageOverlay
      url="/envelope.png"
      bounds={b}
      zIndex={640}
      interactive
      eventHandlers={{
        add: (e) => {
          const el = (e.target as L.ImageOverlay).getElement();
          if (el) {
            const glow = ARCS[quest.arc]?.color ?? "#ffffff";
            el.style.imageRendering = "pixelated";
            el.style.filter =
              `drop-shadow(0 0 2px ${glow}) drop-shadow(0 0 3px ${glow}) drop-shadow(0 0 5px ${glow})`;
            el.style.cursor = "pointer";
          }
        },
        click: () => onOpen(quest),
      }}
    />
  );
}

const fellowshipIcon = L.icon({
  iconUrl: "/ring.png",
  iconSize: [56, 56],
  iconAnchor: [28, 28],
  className: "fellowship-ring",
});

const fellowshipChristmasIcon = L.icon({
  iconUrl: "/ring.png",
  iconSize: [56, 56],
  iconAnchor: [28, 28],
  className: "fellowship-ring fellowship-ring--christmas",
});

const fellowshipNewYearIcon = L.icon({
  iconUrl: "/ring.png",
  iconSize: [56, 56],
  iconAnchor: [28, 28],
  className: "fellowship-ring fellowship-ring--new-year",
});

// Speech bubble rendered as an HTML overlay that tracks a character's head and
// stays clamped inside a safe viewport zone (never behind the zoom control or
// off-screen when a runner sits at a clamped map edge).
function SpeechBubbleLayer({
  bubble,
  members,
  t,
}: {
  bubble: { memberId: string; text: string } | null;
  members: Member[];
  t: number;
}) {
  const map = useMap();
  const [screen, setScreen] = useState<{ x: number; y: number } | null>(null);
  const idx = bubble ? members.findIndex((m) => m.id === bubble.memberId) : -1;
  const count = members.length;
  const update = useCallback(() => {
    if (idx < 0) return setScreen(null);
    const offset = (idx - (count - 1) / 2) * STAGGER;
    const p = positionForMilesOffset(members[idx].totalMiles * t, offset, ROUTE_WAYPOINTS, ROUTE_NORMALS);
    // Only speak if the character is actually in view — hide when scrolled away.
    if (!map.getBounds().contains([latFor(p.y), p.x])) return setScreen(null);
    // Anchor at the character's visible head. The sprite art has ~34% empty
    // space above the head, so the head sits ~0.30*CHAR_H above the feet (not at
    // the box top) — anchoring there puts the bubble right above the character.
    const cp = map.latLngToContainerPoint([latFor(p.y) + 0.32 * CHAR_H, p.x]);
    setScreen({ x: cp.x, y: cp.y });
  }, [idx, members, count, t, map]);
  useEffect(() => { update(); }, [update, bubble]);
  useMapEvents({ move: update, zoom: update });
  if (!bubble || idx < 0 || !screen) return null;
  const x = Math.min(Math.max(screen.x, 96), window.innerWidth - 96);
  const y = Math.min(Math.max(screen.y, 92), window.innerHeight - 40);
  return createPortal(
    <div className="speech-bubble" style={{ left: x, top: y }}>{bubble.text}</div>,
    document.body
  );
}

// Keep the min zoom at "cover" on mount & resize so the map never shows empty margins.
function FitCover() {
  const map = useMap();
  useEffect(() => {
    const onResize = () => {
      map.invalidateSize(false);
      const size = map.getSize();
      if (!size.x || !size.y) return;
      const minZ = coverZoomFor(size.x, size.y);
      map.setMinZoom(minZ);
      if (map.getZoom() < minZ) map.setZoom(minZ, { animate: false });
    };
    const raf = requestAnimationFrame(onResize);
    const container = map.getContainer();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    ro?.observe(container);
    map.on("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      map.off("resize", onResize);
    };
  }, [map]);
  return null;
}

// During the intro, follow the runner along the path.
function CameraFollow({ targetMiles, following }: { targetMiles: number; following: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!following) return;
    const p = positionForMiles(targetMiles, ROUTE_WAYPOINTS);
    map.panTo([latFor(p.y), p.x], { animate: false });
  }, [targetMiles, following, map]);
  return null;
}

function NavWatcher({ onNavigate }: { onNavigate: () => void }) {
  useMapEvents({
    dragstart: () => onNavigate(),
    zoomstart: () => onNavigate(),
    click: () => onNavigate(),
  });
  return null;
}

function FocusFlyer({ members, focus }: { members: Member[]; focus: MapFocus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    const m = members.find((x) => x.id === focus.id);
    if (!m) return;
    const p = positionForMiles(m.totalMiles, ROUTE_WAYPOINTS);
    map.flyTo([latFor(p.y), p.x], Math.max(map.getZoom(), map.getMinZoom() + 1.4), { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return null;
}

export function MapView({
  members,
  fellowshipMiles,
  focus,
  myMiles,
  onOpenQuest,
  onNavigate,
  openedQuestIds,
  onSelectRunner,
  ghosts,
  currentUserId,
  santaDialog,
}: {
  members: Member[];
  fellowshipMiles: number;
  focus: MapFocus | null;
  myMiles: number;
  onOpenQuest: (q: SideQuest) => void;
  onNavigate: () => void;
  openedQuestIds: string[];
  onSelectRunner: (members: Member[], pt: { x: number; y: number }) => void;
  ghosts?: Ghost[];
  currentUserId?: string;
  santaDialog?: SantaDialogMap;
}) {
  const [t, setT] = useState(0);
  const [following, setFollowing] = useState(true);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const e = Math.min(1, (now - start) / ANIM_MS);
      setT(easeInOutCubic(e));
      if (e < 1) raf = requestAnimationFrame(tick);
      else setFollowing(false); // intro done — hand control to the user
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Traveler sayings: each character speaks its recent Strava activity names,
  // newest first then cycling. One character speaks at a time (rotating) so
  // clustered runners never overlap bubbles. Starts once the intro finishes.
  const [bubble, setBubble] = useState<{ memberId: string; text: string } | null>(null);
  useEffect(() => {
    if (following) return;
    const speakers = members.filter((m) => m.activities && m.activities.length);
    if (!speakers.length) return;
    const cursors: Record<string, number> = {};
    let rot = 0;
    let hide: ReturnType<typeof setTimeout>;
    const tick = () => {
      const m = speakers[rot % speakers.length];
      rot++;
      const list = m.activities.slice(0, 10); // map bubbles cycle the recent 10
      const i = cursors[m.id] ?? 0;
      cursors[m.id] = (i + 1) % list.length;
      setBubble({ memberId: m.id, text: list[i].name });
      clearTimeout(hide);
      hide = setTimeout(() => setBubble((b) => (b && b.memberId === m.id ? null : b)), 5200);
    };
    const start = setTimeout(tick, 1200);
    const iv = setInterval(tick, 9000);
    return () => { clearTimeout(start); clearInterval(iv); clearTimeout(hide); };
  }, [following, members]);

  const orderedMembers = useMemo(
    () => [...members].sort((a, b) => a.id.localeCompare(b.id)),
    [members]
  );
  const [eventEffectsEnabled] = useEventEffectsEnabled();
  const reducedMotion = useReducedMotion();
  const winterSnowEnabled = hasWinterSnow() && eventEffectsEnabled;
  const christmasEnabled = isEventActive("christmas") && eventEffectsEnabled;
  const newYearEnabled = isEventActive("new-year") && eventEffectsEnabled;
  const ringIcon = christmasEnabled
    ? fellowshipChristmasIcon
    : newYearEnabled
      ? fellowshipNewYearIcon
      : fellowshipIcon;
  const count = orderedMembers.length;
  const fPos = positionForMiles(fellowshipMiles * t, ROUTE_WAYPOINTS);

  // Map-space positions (incl. perpendicular stagger) so we can detect which runners overlap.
  // Tapping a runner returns everyone within CLUSTER_DIST so the UI can offer a
  // "fan-out" picker instead of guessing which stacked character was meant.
  const CLUSTER_DIST = 42;
  const ghostList = ghosts ?? [];
  // Combined selectable set: members (perpendicularly staggered) + ghosts (each mapped to a Member-shaped entry).
  const selectable: { member: Member; x: number; y: number }[] = [
    ...orderedMembers.map((m, i) => {
      const offset = (i - (count - 1) / 2) * STAGGER;
      const p = positionForMilesOffset(m.totalMiles * t, offset, ROUTE_WAYPOINTS, ROUTE_NORMALS);
      return { member: m, x: p.x, y: p.y };
    }),
    ...ghostList.map((g) => {
      const p = positionForMiles(g.totalMiles, ROUTE_WAYPOINTS);
      return { member: ghostToMember(g), x: p.x, y: p.y };
    }),
  ];
  const clusterAt = (x: number, y: number): Member[] =>
    selectable.filter((s) => Math.hypot(s.x - x, s.y - y) <= CLUSTER_DIST).map((s) => s.member);

  // Open zoomed-in at the Shire; the camera follows from there during the intro.
  // minZoom = cover so the user can zoom back out to see the whole map.
  const initial = useMemo(() => {
    const appHeight =
      typeof getComputedStyle === "function"
        ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-height"))
        : NaN;
    const vh = Number.isFinite(appHeight) && appHeight > 0 ? appHeight : window.innerHeight;
    const cover = coverZoomFor(window.innerWidth, vh);
    const shire = ROUTE_WAYPOINTS[0];
    return { center: [latFor(shire.y), shire.x] as [number, number], cover, zoom: cover + ZOOM_IN };
  }, []);

  return (
    <div className="map-stage">
      <MapContainer
        crs={L.CRS.Simple}
        center={initial.center}
        zoom={initial.zoom}
        minZoom={initial.cover}
        maxZoom={initial.zoom + 3}
        maxBounds={bounds}
        maxBoundsViscosity={1.0}
        zoomSnap={0}
        style={{ height: "100%", width: "100%", background: "#000" }}
      >
        <FitCover />
        <NavWatcher onNavigate={onNavigate} />
        <CameraFollow targetMiles={myMiles * t} following={following} />
        <FocusFlyer members={members} focus={focus} />
        <ImageOverlay url={mapUrl} bounds={bounds} zIndex={0} />
        {winterSnowEnabled && (
          <MapSnowAccumulationLayer
            bounds={bounds}
            reducedMotion={reducedMotion}
            currentUserId={currentUserId}
          />
        )}
        {christmasEnabled && (
          <MapChristmasLightsLayer bounds={bounds} reducedMotion={reducedMotion} />
        )}

        {orderedMembers.map((m, i) => {
          const offset = (i - (count - 1) / 2) * STAGGER;
          const color = m.color ?? DEFAULT_COLOR;
          return (
            <Polyline
              key={`trail-${m.id}`}
              positions={trailPoints(m.totalMiles * t, offset)}
              pathOptions={{ color, weight: 3, opacity: 0.55, lineCap: "round", lineJoin: "round" }}
            />
          );
        })}

        {orderedMembers.map((m, i) => {
          const offset = (i - (count - 1) / 2) * STAGGER;
          const p = positionForMilesOffset(m.totalMiles * t, offset, ROUTE_WAYPOINTS, ROUTE_NORMALS);
          return <RunnerOverlay key={m.id} member={m} miles={m.totalMiles * t} offset={offset} onSelect={onSelectRunner} cluster={clusterAt(p.x, p.y)} />;
        })}

        {ghostList.map((g) => {
          const p = positionForMiles(g.totalMiles, ROUTE_WAYPOINTS);
          return <GhostOverlay key={`${g.userId}-${g.fellowshipId}`} ghost={g} onSelectCluster={(pt) => onSelectRunner(clusterAt(p.x, p.y), pt)} />;
        })}

        {SIDE_QUESTS.filter((q) => q.revealMiles <= myMiles && !openedQuestIds.includes(q.id)).map((q) => (
          <QuestOverlay key={q.id} quest={q} onOpen={onOpenQuest} />
        ))}

        <SpeechBubbleLayer bubble={bubble} members={orderedMembers} t={t} />

        {/* Non-interactive so it never steals a tap from the character sprites beneath it. */}
        <Marker
          position={[latFor(fPos.y), fPos.x]}
          icon={ringIcon}
          interactive={false}
        />
        {winterSnowEnabled && <MapSnowfallLayer bounds={bounds} reducedMotion={reducedMotion} />}
        {newYearEnabled && <MapNewYearFireworksLayer bounds={bounds} reducedMotion={reducedMotion} />}
        {christmasEnabled && (
          <MapChristmasSantaLayer
            bounds={bounds}
            reducedMotion={reducedMotion}
            santaDialog={santaDialog}
          />
        )}
      </MapContainer>
    </div>
  );
}
