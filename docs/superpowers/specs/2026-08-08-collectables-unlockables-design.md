# Unlockable Characters & Wearable Items — Design Spec

**Date:** 2026-08-08
**Branch:** `running-080826`
**Status:** Draft for review

## Summary

Expand the **collectables** system of the LOTR running app with two new,
account-wide collectable kinds earned through play:

1. **Unlockable characters** — new heroes beyond the current free 11, earned via
   distance, weekly placement, activity variety, quest-arc completion, and
   running with a fellowship-mate.
2. **Wearable items** — cosmetic gear (weapon, head, body, mount, accessory) that
   the player equips per slot and that **renders on the character** on both the
   map marker and the player card.

Both flow through one **unlock engine** evaluated during Strava sync, one static
**catalog** (`shared/collectables.ts`), and one **reveal event** — a reusable
silhouette→reveal animation — shared by every unlock. Items are **cosmetic
only**: they never affect miles, rankings, or other unlocks.

This spec covers the data model, the unlock engine, the sprite/overlay rendering
model, and every UI surface.

## Current architecture (context)

- **Characters** (`shared/characters.ts`): 11 heroes, each `key + name + sprite
  PNG + race`. `race` sets on-screen size via `scripts/normalize-sprites.py`
  (feet-baseline aligned). `users.chosen_character` holds the pick. **No unlock
  gating today — anyone can pick any of the 11.**
- **Collection surface** (`Passport` / backpack): a unified, filterable inventory
  holding postcards, letters, and badges — explicitly designed to hold "future
  collectables." Opened quests persist per-fellowship in `users.opened_quests`.
- **Unlock signals already computed:** cumulative miles → landmarks
  (`milestone_awards`, `shared/milestones.ts`); weekly placements
  (`weekly_awards`, three scopes); activity types + multipliers
  (`shared/fellowship-sync.ts`); quest reveals at `revealMiles`
  (`shared/sidequests.ts`, grouped by `arc`).
- **Sync** (`api/sync.ts`): imports activities from Strava, recomputes stats, and
  is where `crossedLandmarks` already runs. The natural home for unlock eval.
- **Strava client** (`api/_lib/strava.ts`): `fetchRunsSince` reads the summary
  activity list. It already receives — but ignores — the **`athlete_count`**
  field (number of athletes in a group activity).
- **Toasts** (`AchievementToasts` / `shared/achievements.ts`): existing
  in-app notification machinery.

## Decisions locked in brainstorming

- **Design both subsystems together**, land in a safe phased order.
- **Account-wide** unlocks: earn once in any fellowship, own it everywhere.
- **Current 11 stay free**; unlockables are strictly new content.
- **Cosmetic only** — no gameplay effects.
- **Triggers at launch:** cumulative distance, weekly placement, activity
  variety/type, quest-arc completion, and running with a fellowship-mate.
- **`group_run` detection = Strava `athlete_count > 1` (a real GPS-matched group
  run) that overlaps a fellowship-mate's activity that day**; `athlete_count > 1`
  alone is the graceful fallback.
- **Gear renders on the character** (map + card), all five slots visible.
- **Render model = consistent authoring framework + per-character overlays**
  (see Rendering).
- **The current 11 will be recreated** in the overlay-ready framework.

## Definitions

- **Collectable:** a character or an item that can be owned. Identified by a
  stable `key`.
- **Slot:** one of `weapon | head | body | mount | accessory`. Items occupy a
  slot; a loadout equips at most one item per slot.
- **Unlocked / owned:** the user has satisfied a collectable's unlock rule; a row
  exists in `user_unlocks`. Account-wide, permanent.
- **Equipped:** an owned item currently selected into a loadout slot, or an owned
  character currently chosen. Stored in `users.equipped_items` / `chosen_character`.
- **Snapshot:** the account-wide stats object the unlock engine evaluates rules
  against (lifetime miles, longest run, held weekly awards, distinct sport types,
  completed arcs, group-run credits).

---

## 1. Catalog (`shared/collectables.ts`)

Single source of truth for client + server, in the style of `characters.ts` and
`sidequests.ts`. Every collectable is a `character` or an `item`:

```ts
type Slot = "weapon" | "head" | "body" | "mount" | "accessory";

interface Collectable {
  key: string;                  // stable id, e.g. "anduril", "brego", "galadriel"
  kind: "character" | "item";
  name: string;
  icon: string;                 // /collectables/*.png — gallery/loadout icon
  lore?: string;
  unlock: UnlockRule;           // "free" for the current 11
  // characters:
  characterKey?: CharacterKey;  // links to base sprite + race + rig
  // items:
  slot?: Slot;                  // items only
}
```

The current 11 are represented as `kind: "character"`, `unlock: { type: "free" }`
so the catalog is the one list the picker and gallery both read.

## 2. Unlock engine

A discriminated union of pure rules, each a total function
`(snapshot) => boolean`. Pure + data-driven so it unit-tests like the rest of
`shared/`:

```ts
type UnlockRule =
  | { type: "free" }
  | { type: "distance"; miles: number }                             // lifetime miles
  | { type: "single_run"; miles: number }                           // longest activity
  | { type: "weekly_placement"; scope: "member" | "global_pooled" | "global_percapita" }
  | { type: "activity_type"; sportType: string; miles?: number }    // e.g. a Ride → a horse
  | { type: "activity_variety"; count: number }                     // N distinct sport types
  | { type: "quest_arc"; arc: QuestArc }                            // whole arc collected
  | { type: "group_run"; count?: number };                          // ran with a fellowship-mate

function evaluateUnlocks(catalog: Collectable[], snap: Snapshot): string[]; // keys satisfied
```

**Account-wide snapshot** is built from the user's *all-time* history across every
fellowship:

- `lifetimeMiles` — sum of the user's `activities` (user-scoped, so naturally
  cross-fellowship).
- `longestRunMiles` — max single activity distance.
- `weeklyAwards` — any `weekly_awards` rows the user holds, by scope.
- `distinctSportTypes`, `milesBySportType` — from activities.
- `completedArcs` — arcs where the user has opened every quest in the arc (any
  fellowship).
- `groupRunCredits` — count of qualifying group runs (see §4).

`unlockProgress(rule, snap)` returns `{ current, target }` where measurable, to
drive gallery progress bars and locked-tile hints.

## 3. Rendering model — character rigs + per-character overlays

**Authoring framework (consistent):** every character is authored in a fixed
canvas, fixed orientation, feet-baseline aligned — so overlays register by simply
occupying the same frame. **The current 11 are recreated** to this standard.

**Per-character art:** a character is a **rig** = a base sprite + a wardrobe of
**full-frame transparent overlay PNGs**, each pre-painted to fit *that* character.
Because overlays share the base's frame, runtime compositing needs **no anchor
math** — it stacks by slot z-order:

```
z-order (back → front): mount · base character · body · head · weapon · accessory
```

Overlay asset path convention: `/collectables/overlays/{characterKey}/{itemKey}.png`.
An item the character doesn't own an overlay for simply isn't shown on that
character (owned-but-unpainted is treated as not-yet-arted, hidden gracefully).

**Rendering component** `CharacterFigure({ characterKey, equipped, size })`:
resolves base + overlays for the equipped slots and stacks them; used at large
size on the player card and small size on the map marker (same assets, scaled).

**Adding a character** = author its base in the standard frame + generate its
wardrobe overlays. Image cost is per-character (characters × items), accepted in
exchange for perfect per-character fit.

### 3a. OPEN DECISION — the mount slot

A ridden mount changes the character's **pose** (sitting, not standing), so it
cannot be a plain overlay on the standing base. Options, to be decided at review:

- **(A) Mounted variant per hero** — redraw the character sitting; its weapon/
  head/accessory overlays then target the mounted pose. Best looking; ~doubles
  art for any mountable hero.
- **(B) Horse-behind fudge** — horse overlay behind, character stands in front.
  Cheap; reads as "standing next to a horse," not riding.
- **(C) Mount on card only** — mount composites on the large player-card figure
  (variant art) but the map marker stays unmounted.

_Recommendation:_ (A) for heroes we choose to make mountable, treating "mountable"
as an explicit per-character capability rather than assuming every hero rides.

## 4. `group_run` detection

During sync, for each imported activity with `athlete_count > 1`:

- Look for another **same-fellowship** member's activity of the same `sportType`
  whose time window (`start_date` … `start_date + moving_time`) overlaps this
  one. A match → a qualifying group-run credit.
- **Fallback:** if no overlap match is found but `athlete_count > 1`, still count
  it as a generic group run (a real co-run happened; the mate's activity may not
  have GPS-matched or synced yet).

Requires reading `athlete_count` in `fetchRunsSince` and retaining `start_date` +
`moving_time` (both already fetched). Strava exposes *how many* co-ran, never
*who* — the identity endpoint was removed — hence the fellowship cross-reference.

## 5. Storage

- **`user_unlocks`** (new table): `(id, user_id, collectable_key, unlocked_at)`,
  unique on `(user_id, collectable_key)`. Append-only ledger; drives ownership,
  "NEW" state, and reveal events. RLS enabled, service-role only (house pattern).
- **`users.equipped_items`** (new `jsonb`, default `{}`): the loadout, one item
  key per slot, e.g. `{ "weapon": "anduril", "mount": "brego", "head": null }`.
- **`chosen_character`** — unchanged, but selection is now validated against
  ownership (the free 11 always pass).
- **Reveal-seen tracking:** a `seen_at`/`revealed` flag on `user_unlocks` (or a
  parallel account-wide set) so a reveal event fires exactly once, not per
  fellowship.

## 6. Evaluation timing & flow

Piggyback on `api/sync.ts`, where `crossedLandmarks` already runs:

1. Import activities, recompute stats (existing).
2. Build the account-wide snapshot (§2).
3. `evaluateUnlocks(catalog, snapshot)` → satisfied keys.
4. Diff against `user_unlocks`; insert new rows.
5. Return newly-unlocked collectables in the sync/`/api/me` response so the client
   can fire the reveal event.

No new cron, no polling. Group-run credits are computed in the same pass.

**Backfill:** a one-time script runs the engine over all existing users so
everyone immediately owns what they have *already* earned — no "lost progress" on
launch day. Backfilled unlocks are marked already-seen (no retroactive reveal
storm).

## 7. UI surfaces

### 7a. Collection gallery — in the backpack/`Passport`
Two new filterable sections beside postcards/letters/badges:

- **Heroes** — grid of all characters. Owned = full-color with **Equip/Equipped**;
  locked = **silhouette** + unlock hint ("Reach 250 lifetime miles", "Win a
  week", "Log a ride"), plus a progress bar where measurable (`180 / 250 mi`).
- **Armory** — items grouped by slot, same owned/locked treatment.

Tapping a tile opens a detail (name, lore, exact condition, progress).

### 7b. Character select — silhouettes
`CharacterPicker` (shared by first-time select **and** the player card) becomes
unlock-aware: locked heroes render **blacked-out silhouettes** with their hint and
are not pickable. The free 11 always selectable.

### 7c. Wearables — on the player card
The equip UI lives on the **player card**: a paper-doll of the five slots. Tap a
slot → choose from owned items for that slot (or "None"). Cosmetic, so no stats.
Persists to `users.equipped_items`. The card's character render uses
`CharacterFigure` so equipping is reflected immediately.

### 7d. On the map & other players' cards
`CharacterFigure` renders the composited hero (base + equipped overlays) on the
map marker and anywhere a player is shown (`ProfileDetail`, `ProfilePopover`,
player card). The map shows the actual equipped look — no separate loadout row
needed, since gear is on the sprite.

### 7e. The reveal event (more than a toast)
A single reusable `UnlockReveal` component, content-agnostic: it takes any
silhouette + final art and plays one choreography — **silhouette holds → shimmer/
crack/particle burst → real art scales in with a glow → name + how-earned caption**.
The same effect reveals every character and item; only the two images change.
Triggered when sync returns newly-unlocked collectables; queues multiples. **No
per-variation animation frames** — still images only.

## 8. Rollout (one PR series, safe order)

1. **Migration 0007** — `user_unlocks` table + `users.equipped_items` jsonb +
   reveal-seen flag.
2. **`shared/collectables.ts`** catalog + `evaluateUnlocks` / `unlockProgress` +
   unit tests.
3. **Sync wiring** — read `athlete_count` in `strava.ts`; group-run detection;
   snapshot build; engine call in `api/sync.ts`; expose new unlocks in the API.
4. **Backfill script** — engine over existing users, marked already-seen.
5. **Rendering** — `CharacterFigure` compositor; recreate the 11 base sprites +
   author overlays in the standard framework.
6. **UI** — gallery Heroes/Armory sections, silhouette-aware picker, player-card
   paper-doll equip, `UnlockReveal` event.

## 9. Dependencies & risks

- **Art is the critical path.** Per-character overlays = characters × items
  images, all AI-generated (ChatGPT / gpt-image-1, transparent backgrounds).
  Code runs on placeholders, so art never blocks logic — but the feature only
  *feels* done with real overlays. Establish the generation + background-remove +
  frame-registration pipeline early.
- **Mount pose (§3a)** — the one slot needing a decision + possibly variant art.
- **Recreating the 11** — a one-time art migration; keep each hero's identity
  while conforming to the standard frame. Existing sprites are the AI reference.
- **`group_run` looseness** — the fallback can occasionally over-credit; tighten
  with start-time windows only if it feels wrong in practice.
- **Cross-fellowship snapshot cost** — lifetime aggregates per user on each sync;
  bounded by one user's activity history, acceptable.
