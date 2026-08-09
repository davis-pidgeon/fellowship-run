# Collectables — Rendering, UI & Art Implementation Plan (Plan 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the collectables backend (Plan 1) visible and interactive — a layered `CharacterFigure` that renders equipped gear on the map and player card, an unlock-aware character picker (silhouettes), a player-card equip paper-doll, a collection gallery in the backpack, a reveal animation on unlock, and the two art scripts.

**Architecture:** One pure layer-resolver (`src/lib/figure.ts`) is the single source of truth for base + overlay z-order; a DOM compositor (`CharacterFigure`) stacks `<img>` layers for the card/picker/gallery; a canvas compositor (`src/lib/composeFigure.ts`) flattens the same layers to one data-URL for the map's Leaflet `ImageOverlay`. Equipping persists through `api.setLoadout` (Plan 1). A content-agnostic `UnlockReveal` plays the same choreography for any newly-unlocked collectable returned by `sync`.

**Tech Stack:** React 18 + Vite, TypeScript (ESM, `.js` specifiers), Leaflet/react-leaflet, Vitest + @testing-library/react (jsdom). Depends on Plan 1: `shared/collectables.ts`, `MeResponse.unlocks/equippedItems`, `SyncResponse.newlyUnlocked`, `api.setLoadout`.

## Global Constraints

- **Node 22.x, ESM.** Client imports of shared modules use `.js` specifiers (`../../shared/collectables.js`).
- **Depends on Plan 1 (already merged on this branch):** `EquippedItems` type, `MeResponse.unlocks: string[]`, `*.equippedItems`, `SyncResponse.newlyUnlocked: string[]`, `api.setLoadout`.
- **The map marker is a single Leaflet `ImageOverlay` per runner** (one `url`) — it cannot hold stacked DOM children. Gear on the map MUST be flattened to one image via canvas.
- **Equipping items happens on the player card**; equipping characters happens in the unlock-aware `CharacterPicker`. Do not build a second equip surface in the gallery.
- **Overlay asset convention:** `/collectables/overlays/{characterKey}/{slot}__{itemKey}.png`; icons `/collectables/icons/{itemKey}.png`. Missing overlay images must degrade gracefully (skip the layer), never break the figure.
- **Z-order (back→front):** `mount` · base character · `body` · `head` · `weapon` · `accessory`.
- **Silhouettes are computed, not drawn:** CSS `filter: brightness(0)` on the base — no silhouette art.
- **No live progress bars in v1:** the launch catalog is all-free (nothing locked), and the client has no account-wide snapshot. Locked tiles show the static unlock description only. (Live progress is a fast-follow when #3 content + a snapshot field on `/api/me` land.)
- **Cosmetic only.** Nothing here reads or writes miles/rankings.
- **Tests:** Vitest; pure logic (`src/lib/*`) fully unit-tested; components via @testing-library/react. `npm test` + `npm run build` green each task.

---

## File Structure

**New:**
- `src/lib/figure.ts` — pure: `baseSpriteFor`, `overlaySrc`, `figureLayers`, `SLOT_Z`, `loadoutSignature`.
- `src/lib/figure.test.ts`
- `src/components/CharacterFigure.tsx` — DOM compositor (stacked `<img>` layers; silhouette).
- `src/components/CharacterFigure.test.tsx`
- `src/lib/composeFigure.ts` — canvas compositor → data-URL, memoized by signature (for the map).
- `src/components/Loadout.tsx` — player-card equip paper-doll (five slots).
- `src/components/Collection.tsx` — Heroes + Armory gallery (rendered inside Passport).
- `src/components/UnlockReveal.tsx` — reveal-event overlay (silhouette → reveal), queue-driven.
- `src/components/UnlockReveal.test.tsx`
- `scripts/gen-overlays.ts` — batch art generation (OpenAI Images API over the catalog).
- `scripts/make-contact-sheet.ts` — writes a QA HTML page compositing base+overlays.

**Modified:**
- `src/components/ProfileDetail.tsx` — render via `CharacterFigure`; add `Loadout` when viewing self; new props.
- `src/components/CharacterPicker.tsx` — unlock-aware silhouettes + hints; `unlocks` prop; render tiles via `CharacterFigure`.
- `src/components/Settings.tsx` + `src/pages/CharacterSelect.tsx` — pass `unlocks` to `CharacterPicker`.
- `src/components/MapView.tsx` — runners/ghosts render the composed data-URL; drop the local `spriteFor` in favor of `src/lib/figure.ts`.
- `src/components/Passport.tsx` — add Heroes + Armory tabs (render `Collection`); new props.
- `src/pages/Dashboard.tsx` — wire `newlyUnlocked` → `UnlockReveal`; pass self-loadout props to `ProfileDetail`; pass `unlocks`/`equippedItems` to `Passport`.
- `src/styles.css` — figure/silhouette/loadout/gallery/reveal styles (folded into each UI task).
- `public/collectables/…`, `public/sprites/…` — placeholder art (art task).

---

## Task 1: Pure layer resolver (`src/lib/figure.ts`)

**Files:** Create `src/lib/figure.ts`, `src/lib/figure.test.ts`

**Interfaces produced:**
- `SLOT_Z: Slot[]` = `["mount","body","head","weapon","accessory"]` (base drawn between `mount` and `body`).
- `baseSpriteFor(characterKey: string | null): string`
- `overlaySrc(characterKey: string, slot: Slot, itemKey: string): string`
- `figureLayers(characterKey: string | null, equipped?: EquippedItems): { key: string; src: string }[]` — ordered back→front: mount overlay (if any), base, then body/head/weapon/accessory overlays that are set. Each entry has a stable React `key`.
- `loadoutSignature(characterKey: string | null, equipped?: EquippedItems): string` — stable cache key for the canvas compositor.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/figure.test.ts
import { describe, it, expect } from "vitest";
import { baseSpriteFor, overlaySrc, figureLayers, loadoutSignature } from "./figure";

describe("figure layers", () => {
  it("baseSpriteFor falls back to frodo for unknown/null", () => {
    expect(baseSpriteFor("gandalf")).toBe("/sprites/gandalf.png");
    expect(baseSpriteFor(null)).toBe("/sprites/frodo.png");
  });
  it("overlaySrc builds the conventional path", () => {
    expect(overlaySrc("aragorn", "weapon", "anduril")).toBe("/collectables/overlays/aragorn/weapon__anduril.png");
  });
  it("figureLayers returns base only when nothing equipped", () => {
    const l = figureLayers("gandalf", {});
    expect(l.map((x) => x.key)).toEqual(["base"]);
    expect(l[0].src).toBe("/sprites/gandalf.png");
  });
  it("orders layers mount, base, body, head, weapon, accessory", () => {
    const l = figureLayers("gandalf", { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak", mount: "horse", accessory: "one-ring" });
    expect(l.map((x) => x.key)).toEqual(["mount", "base", "body", "head", "weapon", "accessory"]);
  });
  it("skips empty/absent slots", () => {
    const l = figureLayers("frodo", { weapon: "sting", head: "" });
    expect(l.map((x) => x.key)).toEqual(["base", "weapon"]);
  });
  it("loadoutSignature is stable regardless of key order", () => {
    expect(loadoutSignature("frodo", { weapon: "sting", body: "elven-cloak" }))
      .toBe(loadoutSignature("frodo", { body: "elven-cloak", weapon: "sting" }));
  });
});
```

- [ ] **Step 2: Run → fail.** `npx vitest run src/lib/figure.test.ts` → cannot find module.

- [ ] **Step 3: Implement**

```ts
// src/lib/figure.ts
import { CHARACTERS } from "../../shared/characters.js";
import type { Slot } from "../../shared/collectables.js";
import type { EquippedItems } from "../api-client";

export const SLOT_Z: Slot[] = ["mount", "body", "head", "weapon", "accessory"];

export function baseSpriteFor(characterKey: string | null): string {
  return CHARACTERS.find((c) => c.key === characterKey)?.sprite ?? "/sprites/frodo.png";
}

export function overlaySrc(characterKey: string, slot: Slot, itemKey: string): string {
  return `/collectables/overlays/${characterKey}/${slot}__${itemKey}.png`;
}

// Back-to-front layer list. Mount sits behind the base; everything else in front.
export function figureLayers(characterKey: string | null, equipped: EquippedItems = {}): { key: string; src: string }[] {
  const ck = characterKey ?? "frodo";
  const layers: { key: string; src: string }[] = [];
  if (equipped.mount) layers.push({ key: "mount", src: overlaySrc(ck, "mount", equipped.mount) });
  layers.push({ key: "base", src: baseSpriteFor(characterKey) });
  for (const slot of ["body", "head", "weapon", "accessory"] as Slot[]) {
    const item = equipped[slot];
    if (item) layers.push({ key: slot, src: overlaySrc(ck, slot, item) });
  }
  return layers;
}

export function loadoutSignature(characterKey: string | null, equipped: EquippedItems = {}): string {
  const parts = SLOT_Z.map((s) => `${s}:${equipped[s] ?? ""}`).join("|");
  return `${characterKey ?? "frodo"}#${parts}`;
}
```

- [ ] **Step 4: Run → pass.** `npx vitest run src/lib/figure.test.ts`, then `npm test`.
- [ ] **Step 5: Commit.** `git add src/lib/figure.ts src/lib/figure.test.ts && git commit -m "feat: pure character-figure layer resolver"`

---

## Task 2: DOM compositor (`src/components/CharacterFigure.tsx`)

**Files:** Create `src/components/CharacterFigure.tsx`, `src/components/CharacterFigure.test.tsx`

**Interfaces produced:**
- `CharacterFigure(props: { characterKey: string | null; equipped?: EquippedItems; className?: string; style?: React.CSSProperties; silhouette?: boolean; alt?: string }): JSX.Element`
- Renders a positioned container with stacked absolutely-positioned `<img>` layers (from `figureLayers`); overlay images that 404 are hidden via `onError` (never break the figure). `silhouette` adds class `char-figure-silhouette`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/CharacterFigure.test.tsx
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CharacterFigure } from "./CharacterFigure";

describe("CharacterFigure", () => {
  it("renders base only with no equipment", () => {
    const { container } = render(<CharacterFigure characterKey="gandalf" />);
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toBe("/sprites/gandalf.png");
  });
  it("stacks base + overlays in z-order", () => {
    const { container } = render(
      <CharacterFigure characterKey="aragorn" equipped={{ weapon: "anduril", body: "gondor-mail" }} />
    );
    const srcs = [...container.querySelectorAll("img")].map((i) => i.getAttribute("src"));
    expect(srcs).toEqual([
      "/sprites/aragorn.png",
      "/collectables/overlays/aragorn/body__gondor-mail.png",
      "/collectables/overlays/aragorn/weapon__anduril.png",
    ]);
  });
  it("adds the silhouette class when silhouette", () => {
    const { container } = render(<CharacterFigure characterKey="frodo" silhouette />);
    expect(container.querySelector(".char-figure-silhouette")).not.toBeNull();
  });
});
```

- [ ] **Step 2: Run → fail.**
- [ ] **Step 3: Implement**

```tsx
// src/components/CharacterFigure.tsx
import type { CSSProperties } from "react";
import { figureLayers } from "../lib/figure";
import type { EquippedItems } from "../api-client";

// Layered character render: base sprite + equipped-item overlays stacked in
// z-order. Used on the player card, the character picker, and the collection
// gallery. (The map uses the canvas compositor instead — see lib/composeFigure.)
export function CharacterFigure({
  characterKey, equipped, className, style, silhouette, alt,
}: {
  characterKey: string | null;
  equipped?: EquippedItems;
  className?: string;
  style?: CSSProperties;
  silhouette?: boolean;
  alt?: string;
}) {
  const layers = figureLayers(characterKey, equipped);
  return (
    <span
      className={"char-figure" + (silhouette ? " char-figure-silhouette" : "") + (className ? ` ${className}` : "")}
      style={style}
      role="img"
      aria-label={alt}
    >
      {layers.map((l) => (
        <img
          key={l.key}
          src={l.src}
          alt=""
          aria-hidden="true"
          className={"char-figure-layer char-figure-" + l.key}
          onError={(e) => {
            // A missing overlay must not break the figure; the base never 404s.
            if (l.key !== "base") (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      ))}
    </span>
  );
}
```

Add to `src/styles.css`:
```css
.char-figure { position: relative; display: inline-block; }
.char-figure-layer { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.char-figure-base { position: relative; } /* base defines the box size */
.char-figure-silhouette .char-figure-layer { filter: brightness(0); }
```
(The base layer is `position: relative` so the container sizes to it; overlays are absolutely positioned on top. The consumer sets width/height via `className`/`style`.)

- [ ] **Step 4: Run → pass** (`npx vitest run src/components/CharacterFigure.test.tsx`, `npm test`).
- [ ] **Step 5: Commit.** `git add src/components/CharacterFigure.tsx src/components/CharacterFigure.test.tsx src/styles.css && git commit -m "feat: CharacterFigure DOM compositor"`

---

## Task 3: Render the player card & picker via CharacterFigure

**Files:** Modify `src/components/ProfileDetail.tsx`, `src/components/CharacterPicker.tsx`

**Interfaces:** consumes `CharacterFigure` (Task 2). No new exports; this is a swap of `<img src={spriteFor()}>` for `<CharacterFigure>` so equipped gear shows on both surfaces.

- [ ] **Step 1: ProfileDetail — swap the sprite.** Replace the `spriteFor` import + local helper usage with `CharacterFigure`. The center sprite becomes:
```tsx
<CharacterFigure
  characterKey={member.chosenCharacter}
  equipped={member.equippedItems}
  className="pd-sprite"
  alt={member.displayName}
  style={{ filter: `drop-shadow(0 0 3px ${color}) drop-shadow(0 0 6px ${color})` }}
/>
```
Remove the now-unused local `spriteFor` function in ProfileDetail. Keep `.pd-sprite` sizing in CSS (it now sizes the figure container).

- [ ] **Step 2: CharacterPicker — render tiles via CharacterFigure.** In the character grid, replace the `<img className="runner-sprite" src={c.sprite}>` with `<CharacterFigure characterKey={c.key} className="runner-sprite" />` (equipped omitted — the picker shows the bare hero). Keep the existing drop-shadow style on the wrapper.

- [ ] **Step 3: Verify.** `npm run build` + `npm test` green. Manually confirm (or via an added assertion) that a member with `equippedItems` now renders overlay `<img>`s on the card. Update any ProfileDetail/StatsPanel test fixture only if a render assertion requires it.

- [ ] **Step 4: Commit.** `git add src/components/ProfileDetail.tsx src/components/CharacterPicker.tsx && git commit -m "feat: render player card + picker through CharacterFigure"`

---

## Task 4: Canvas compositor + map integration

**Files:** Create `src/lib/composeFigure.ts`; modify `src/components/MapView.tsx`

**Interfaces produced:**
- `composeFigure(characterKey: string | null, equipped?: EquippedItems): Promise<string>` — resolves to a PNG data-URL of the flattened figure; memoized by `loadoutSignature`. Falls back to the base sprite URL if canvas/images are unavailable.

- [ ] **Step 1: Implement the canvas compositor**

```ts
// src/lib/composeFigure.ts
import { figureLayers, baseSpriteFor, loadoutSignature } from "./figure";
import type { EquippedItems } from "../api-client";

const CANVAS_W = 128, CANVAS_H = 192; // 2:3, matches the sprite frame
const cache = new Map<string, Promise<string>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // missing overlay → skip
    img.src = src;
  });
}

// Flatten base + overlays to a single data-URL for the Leaflet ImageOverlay,
// which can only take one image per marker. Cached by loadout signature.
export function composeFigure(characterKey: string | null, equipped: EquippedItems = {}): Promise<string> {
  const sig = loadoutSignature(characterKey, equipped);
  const hit = cache.get(sig);
  if (hit) return hit;
  const p = (async () => {
    const layers = figureLayers(characterKey, equipped);
    const imgs = await Promise.all(layers.map((l) => loadImage(l.src)));
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W; canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return baseSpriteFor(characterKey);
    for (const img of imgs) if (img) ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
    try { return canvas.toDataURL("image/png"); }
    catch { return baseSpriteFor(characterKey); }
  })();
  cache.set(sig, p);
  return p;
}
```

- [ ] **Step 2: Use it in MapView's runner + ghost overlays.** In `RunnerOverlay` and `GhostOverlay`, replace `url={spriteFor(member.chosenCharacter)}` with a composed URL held in state:
```tsx
const [figUrl, setFigUrl] = useState(baseSpriteFor(member.chosenCharacter));
useEffect(() => {
  let alive = true;
  composeFigure(member.chosenCharacter, member.equippedItems).then((u) => { if (alive) setFigUrl(u); });
  return () => { alive = false; };
}, [member.chosenCharacter, member.equippedItems]);
```
Pass `url={figUrl}` to the `ImageOverlay`. Do the same for `GhostOverlay` with `ghost.chosenCharacter`/`ghost.equippedItems`. Import `composeFigure` + `baseSpriteFor` from `../lib/…`, and replace the local `spriteFor` helper with `baseSpriteFor` from `src/lib/figure` (delete the duplicate). Keep the existing `add`/`click` handlers, filters, and bounds exactly as-is.

- [ ] **Step 3: Verify.** `npm run build` + `npm test` green. (Canvas pixel output isn't asserted in jsdom; correctness of layer order is covered by Task 1. Manually confirm on the running map that an equipped runner shows gear.)

- [ ] **Step 4: Commit.** `git add src/lib/composeFigure.ts src/components/MapView.tsx && git commit -m "feat: canvas-composite equipped figures on the map"`

---

## Task 5: Unlock-aware CharacterPicker (silhouettes + hints)

**Files:** Modify `src/components/CharacterPicker.tsx`, `src/components/Settings.tsx`, `src/pages/CharacterSelect.tsx`

**Interfaces:** `CharacterPicker` gains `unlocks?: string[]`. A locked hero (catalog `unlock.type !== "free"` and key not in `unlocks`) renders as a silhouette, is disabled, and shows its unlock hint.

- [ ] **Step 1: Add an unlock-hint helper.** In `shared/collectables.ts` add (pure, exported): `unlockHint(rule: UnlockRule): string` returning human text, e.g. distance → `"Reach ${miles} lifetime miles"`, weekly_placement → `"Win a week"`, activity_type → `"Log a ${sportType}"`, activity_variety → `"Try ${count} activity types"`, quest_arc → `"Complete the ${arc} story"`, group_run → `"Run with a fellowship-mate"`, free → `""`. Add a colocated test in `shared/collectables.test.ts` for two representative rules.

- [ ] **Step 2: Make the picker unlock-aware.** In `CharacterPicker`, accept `unlocks: string[] = []`. For each hero, compute `locked = collectableByKey(key)?.unlock.type !== "free" && !unlocks.includes(key)`. Render locked tiles with `<CharacterFigure characterKey={c.key} silhouette />`, `disabled`, a `🔒` marker, and `title={unlockHint(collectableByKey(c.key)!.unlock)}`. Free/owned tiles are unchanged (Task 3 already routes them through `CharacterFigure`). Since the launch catalog is all-free, no hero is locked yet — this is correct and inert until #3.

- [ ] **Step 3: Thread `unlocks` from callers.** `Settings` and `CharacterSelect` pass `unlocks={me.unlocks}` (Settings has `me`) / the value from `api.me` (CharacterSelect fetches or receives it). If `CharacterSelect` has no `me`, pass `unlocks={[]}` (first-time users own nothing unlockable).

- [ ] **Step 4: Verify + commit.** `npm run build` + `npm test`. `git add -A && git commit -m "feat: unlock-aware character picker with silhouettes + hints"`

---

## Task 6: Player-card equip paper-doll (`Loadout`)

**Files:** Create `src/components/Loadout.tsx`; modify `src/components/ProfileDetail.tsx`, `src/pages/Dashboard.tsx`

**Interfaces produced:**
- `Loadout(props: { characterKey: string | null; equipped: EquippedItems; unlocks: string[]; saving: boolean; onChange: (next: EquippedItems) => void }): JSX.Element` — five slot rows; each opens a chooser of owned items for that slot (free items + `unlocks`) plus "None".
- `ProfileDetail` gains `isSelf: boolean`, `unlocks: string[]`, `onSaveLoadout: (next: EquippedItems) => void`, `savingLoadout: boolean`. When `isSelf`, a new "Wearables" tab (or a panel under the sprite) renders `Loadout`.

- [ ] **Step 1: Build `Loadout`.** For each `slot` of `SLOT_Z` order (weapon, head, body, mount, accessory — display order can be weapon/head/body/accessory/mount): list `itemsInSlot(slot)` filtered to owned (`isFreeCollectable(key) || unlocks.includes(key)`); render the current selection + a picker. Selecting calls `onChange({ ...equipped, [slot]: key })` (or removes the slot for "None"). Mount slot shows "No rides yet" when `itemsInSlot("mount")` is empty (launch state). Use each item's `/collectables/icons/{key}.png` with `onError` fallback to text.

- [ ] **Step 2: Wire into ProfileDetail.** Add the `isSelf`/`unlocks`/`onSaveLoadout`/`savingLoadout` props. When `isSelf`, show a "Wearables" tab whose body is `<Loadout characterKey={member.chosenCharacter} equipped={member.equippedItems} unlocks={unlocks} saving={savingLoadout} onChange={onSaveLoadout} />`. The card's `CharacterFigure` (Task 3) already reflects `member.equippedItems`, so it updates when the parent refreshes.

- [ ] **Step 3: Wire Dashboard.** Track `const [savingLoadout, setSavingLoadout] = useState(false)`. Pass to `ProfileDetail`:
  - `isSelf={profileDetail?.id === me?.user.id}`
  - `unlocks={me?.unlocks ?? []}`
  - `onSaveLoadout={async (next) => { setSavingLoadout(true); try { await api.setLoadout(next); refresh(); } finally { setSavingLoadout(false); } }}`
  Optimistically update the open `profileDetail.equippedItems` so the figure changes immediately, then `refresh()` reconciles.

- [ ] **Step 4: Verify + commit.** Build + suite green; add a `Loadout` test (renders a slot, selecting calls `onChange`). `git add -A && git commit -m "feat: player-card wearables loadout (equip paper-doll)"`

---

## Task 7: Collection gallery in the backpack (`Collection`)

**Files:** Create `src/components/Collection.tsx`; modify `src/components/Passport.tsx`, `src/pages/Dashboard.tsx`

**Interfaces produced:**
- `Collection(props: { kind: "character" | "item"; unlocks: string[] }): JSX.Element` — a grid of the catalog's collectables of that kind: owned (free or in `unlocks`) full-color via `CharacterFigure`/icon; locked as silhouette/greyed with `unlockHint`. Display-only (equipping lives on the player card / picker).
- `Passport` gains two tabs — **Heroes** (`Collection kind="character"`) and **Armory** (`Collection kind="item"`) — beside All/Postcards/Letters/Badges, and a new `unlocks` prop.

- [ ] **Step 1: Build `Collection`.** From `COLLECTABLES.filter(c => c.kind === kind)`, render each tile: owned → full art (`CharacterFigure characterKey` for heroes; `<img src=icon>` for items) + name; locked → silhouette/greyed + `🔒` + `unlockHint(c.unlock)`. `owned = isFreeCollectable(c.key) || unlocks.includes(c.key)`.

- [ ] **Step 2: Add the tabs to Passport.** Extend `Tab`/`TABS` with `heroes` and `armory`; render `<Collection kind="character" unlocks={unlocks} />` / `<Collection kind="item" unlocks={unlocks} />`. Add `unlocks: string[]` to Passport props.

- [ ] **Step 3: Pass `unlocks` from Dashboard.** `<Passport … unlocks={me.unlocks ?? []} />`.

- [ ] **Step 4: Verify + commit.** Build + suite green; add a `Collection` test (owned vs locked rendering with a stub `unlocks`). `git add -A && git commit -m "feat: Heroes + Armory collection gallery in the backpack"`

---

## Task 8: Reveal event (`UnlockReveal`)

**Files:** Create `src/components/UnlockReveal.tsx`, `src/components/UnlockReveal.test.tsx`

**Interfaces produced:**
- `UnlockReveal(props: { queue: string[]; onDone: (key: string) => void }): JSX.Element | null` — shows the first key in the queue as a full-screen reveal: the collectable's silhouette holds, then a shimmer/burst, then the real art scales in with its name + "how earned" caption; a tap/close advances (`onDone(key)`). Content-agnostic — resolves art from the catalog (`CharacterFigure` for characters, icon for items). Same choreography for everything; only the two images change.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/UnlockReveal.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { UnlockReveal } from "./UnlockReveal";

describe("UnlockReveal", () => {
  it("renders nothing for an empty queue", () => {
    const { container } = render(<UnlockReveal queue={[]} onDone={() => {}} />);
    expect(container.firstChild).toBeNull();
  });
  it("shows the first collectable's name and fires onDone on dismiss", () => {
    const onDone = vi.fn();
    render(<UnlockReveal queue={["anduril"]} onDone={onDone} />);
    expect(screen.getByText(/And[uú]ril/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("dialog"));
    expect(onDone).toHaveBeenCalledWith("anduril");
  });
});
```

- [ ] **Step 2: Run → fail.**
- [ ] **Step 3: Implement** the component: resolve `collectableByKey(queue[0])`; a CSS-animated overlay (`role="dialog"`) with a `.reveal-silhouette` → `.reveal-final` sequence (CSS keyframes: silhouette fade/hold → glow/scale-in), the name, and a caption from `unlockHint(c.unlock)` (or "New!" for free/default). Clicking (or an auto-timeout) calls `onDone(queue[0])`. Guard unknown keys (render null). Add the reveal CSS keyframes to `src/styles.css`.
- [ ] **Step 4: Run → pass** + `npm test`.
- [ ] **Step 5: Commit.** `git add src/components/UnlockReveal.tsx src/components/UnlockReveal.test.tsx src/styles.css && git commit -m "feat: content-agnostic UnlockReveal event"`

---

## Task 9: Wire reveals into the sync flow (Dashboard)

**Files:** Modify `src/pages/Dashboard.tsx`

**Interfaces:** consumes `SyncResponse.newlyUnlocked` (Plan 1) and `UnlockReveal` (Task 8).

- [ ] **Step 1: Queue newly-unlocked keys on sync.** Add `const [reveals, setReveals] = useState<string[]>([])`. In `onSync`, after `const res = await api.sync(fellowshipId)`, add: `if (res.newlyUnlocked?.length) setReveals((q) => [...q, ...res.newlyUnlocked]);` (before/after `refresh()` is fine — reveals are independent of the badges modal).
- [ ] **Step 2: Render the reveal.** Add `<UnlockReveal queue={reveals} onDone={(key) => setReveals((q) => q.filter((k) => k !== key))} />` near `AchievementToasts`. Multiple unlocks show one after another (queue drains as each is dismissed).
- [ ] **Step 3: Verify + commit.** Build + suite green. `git add src/pages/Dashboard.tsx && git commit -m "feat: play UnlockReveal for sync's newly-unlocked collectables"`

---

## Task 10: Placeholder art + asset scaffolding

**Files:** Create `public/collectables/icons/.gitkeep`, `public/collectables/overlays/.gitkeep`, `public/collectables/masks/.gitkeep`; add a tiny transparent PNG placeholder generator or committed placeholders.

- [ ] **Step 1: Create the asset directories** with `.gitkeep` so the paths resolve. Because `CharacterFigure`/`Collection` hide missing overlays and icons via `onError`, the UI is fully functional with NO overlay art yet (bare heroes + text/icon fallbacks). No placeholder overlays are strictly required to ship the code.
- [ ] **Step 2: Commit.** `git add public/collectables && git commit -m "chore: scaffold collectables asset directories"`

(Real art is produced by Task 11's script; this task only guarantees the paths exist so nothing 404s hard.)

---

## Task 11: Batch art-generation script (`scripts/gen-overlays.ts`)

**Files:** Create `scripts/gen-overlays.ts`; add `promptDesc`/`promptPlacement` were already defined on items in Plan 1's catalog.

**Interfaces:** a Node script (run `OPENAI_API_KEY=… npx tsx scripts/gen-overlays.ts`) that walks `CHARACTERS` × item `COLLECTABLES`, generates each overlay via `gpt-image-1` `images.edit` (base sprite as input; per-slot mask for worn slots), writes `public/collectables/overlays/{char}/{slot}__{item}.png`, and auto-crops icons. Resumable (skips existing), throttled, and gated by an optional per-item `appliesTo`.

- [ ] **Step 1: Implement the script** per the image-generation playbook (`docs/art/2026-08-08-image-generation-playbook.md` §5): read the catalog, compose the style + discipline prompt from each item's `promptDesc`/`promptPlacement`, call `client.images.edit({ model: "gpt-image-1", image, mask?, prompt, size: "1024x1024", background: "transparent" })`, write the PNG, skip files that already exist, retry on 429 with small concurrency. Do NOT invoke the API in this task — just author the script.
- [ ] **Step 2: Typecheck only.** `npm run build` unaffected (script isn't in the app build); do not run the script (needs `OPENAI_API_KEY` + spends money; it is the operator's step). 
- [ ] **Step 3: Commit.** `git add scripts/gen-overlays.ts && git commit -m "chore: batch overlay-generation script (gpt-image-1)"`

---

## Task 12: QA contact-sheet generator (`scripts/make-contact-sheet.ts`)

**Files:** Create `scripts/make-contact-sheet.ts`

**Interfaces:** a Node script that writes `public/collectables/contact-sheet.html` compositing, per character, the base + one-of-each-slot overlay at the real z-order, on a checkerboard, so an operator can eyeball alignment before committing a batch.

- [ ] **Step 1: Implement.** Emit a static HTML page that, for each `CHARACTERS` entry, stacks `figureLayers`-equivalent `<img>`s (base + a sample item per slot from `itemsInSlot`) with the same CSS layering as `CharacterFigure`, on a checkerboard background, with per-image `onerror` hiding. Reuse the z-order + path conventions from `src/lib/figure.ts` (import it, or inline the same `/collectables/overlays/{char}/{slot}__{item}.png` convention).
- [ ] **Step 2: Run it** (`npx tsx scripts/make-contact-sheet.ts`) — it only writes an HTML file, no network/DB. Confirm the file is created and opens.
- [ ] **Step 3: Commit.** `git add scripts/make-contact-sheet.ts && git commit -m "chore: QA contact-sheet generator for overlay alignment"`

---

## Self-Review

**Spec coverage (design spec §7 + rendering §3):**
- §7d gear on map → Tasks 1,4. §7c player-card equip → Tasks 3,6. §7b silhouette picker → Task 5. §7a Heroes/Armory gallery → Task 7. §7e reveal event → Tasks 8,9. §3 rig/overlay render model → Tasks 1,2,4. Art pipeline (playbook) → Tasks 10,11,12. `newlyUnlocked`/`unlocks`/`equippedItems` consumption → Tasks 4,5,6,7,9.
- **Deferred intentionally (documented):** live unlock progress bars (no client snapshot; all-free launch catalog); ride/mount variant art (Plan 1 §3a — no rides at launch); on-marker mount pose.

**Placeholder scan:** No TBD/TODO. Art tasks (11) deliberately author-but-don't-run the paid API (operator step) — a truthful property, not a placeholder. Missing-art degradation is handled by `onError` in Tasks 2/7/12.

**Type consistency:** `EquippedItems`, `Slot`, `figureLayers`, `loadoutSignature`, `composeFigure`, `unlockHint`, `CharacterFigure`/`Loadout`/`Collection`/`UnlockReveal` prop shapes are defined once and imported. Map + card + picker + gallery all resolve layers through `src/lib/figure.ts` (single source of truth), so the map's flattened image and the card's DOM stack always agree.

**Deploy note (carried from Plan 1):** ship only after migration `0007` is applied to the target DB; `/api/me` now returns `unlocks`/`equippedItems` which this UI consumes.
