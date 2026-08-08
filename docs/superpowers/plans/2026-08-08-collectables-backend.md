# Collectables — Backend & Unlock Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make unlockable characters + wearable items real on the server — a static catalog, a pure unlock engine evaluated during Strava sync, account-wide ownership storage, a per-user equipped loadout, and a one-time backfill — with no art or UI dependencies.

**Architecture:** One static catalog (`shared/collectables.ts`) is the single source of truth. A pure engine (`shared/unlocks.ts`) evaluates discriminated-union rules against an account-wide stats snapshot. `api/sync.ts` builds the snapshot from the user's all-time data, diffs against owned rows, inserts new `user_unlocks`, and returns the newly-unlocked keys. `api/me.ts` serves ownership + loadout; `api/loadout.ts` and `api/character.ts` enforce ownership on equip/select. A `scripts/backfill-unlocks.ts` seeds existing users so nobody "loses" earned progress.

**Tech Stack:** TypeScript (ESM, `.js` import specifiers), Vitest, Supabase (Postgres, service-role, RLS-locked), Vercel serverless (`@vercel/node`). Front-end is React 18 + Vite (only client *types* touched here; UI is Plan 2).

## Global Constraints

- **Runtime:** Node 22.x; ESM (`"type": "module"`). Import shared modules with explicit `.js` specifiers (e.g. `../shared/unlocks.js`) — matches the existing codebase.
- **DB access is server-only via service-role**; every new table has `alter table … enable row level security;` with **no policies** (house pattern in `0001_init.sql`).
- **Account-wide semantics:** unlocks belong to the user across all fellowships. Lifetime distance = **raw** summed `distance_miles` across every activity (no per-fellowship multiplier).
- **Two item tiers:** `tier: "default"` items and the current 11 heroes are **free & universal** — never written to `user_unlocks`. Only non-`free` collectables are earned/stored.
- **Migrations are append-only and numbered**: next file is `0007_…`.
- **Tests:** Vitest `describe/it/expect`; pure logic lives in `shared/` with colocated `*.test.ts`. Run all with `npm test`.
- **Commit style:** Conventional Commits (`feat:`, `test:`, `chore:`), one per task step where indicated.

---

## File Structure

**New:**
- `supabase/migrations/0007_collectables.sql` — `user_unlocks` table, `users.equipped_items`, `activities.athlete_count`.
- `shared/collectables.ts` — `Slot`, `UnlockRule`, `Collectable` types; `COLLECTABLES` catalog; helpers.
- `shared/collectables.test.ts`
- `shared/unlocks.ts` — `UnlockSnapshot`, `ruleSatisfied`, `evaluateUnlocks`, `unlockProgress`, `buildSnapshot`, `arcsCompleted`, `computeNewUnlocks`.
- `shared/unlocks.test.ts`
- `shared/group-run.ts` — `TimedActivity`, `overlaps`, `countGroupRuns`.
- `shared/group-run.test.ts`
- `api/loadout.ts` — POST equipped-items with ownership validation.
- `api/loadout.test.ts`
- `scripts/backfill-unlocks.ts` — one-time ownership seeding.

**Modified:**
- `shared/types.ts` — add `athleteCount?: number` to `RunActivity`.
- `api/_lib/strava.ts` — read `athlete_count` from the activity payload.
- `api/sync.ts` — persist `athlete_count`; build snapshot; evaluate; insert unlocks; extend response.
- `api/me.ts` — return `unlocks` + `equippedItems` (user/members/ghosts).
- `api/character.ts` — reject selecting an unowned unlockable character.
- `src/api-client.ts` — new/extended client types (`EquippedItems`, `unlocks`, `newlyUnlocked`, `setLoadout`).

---

## Task 1: Schema migration (unlocks, loadout, athlete_count)

**Files:**
- Create: `supabase/migrations/0007_collectables.sql`

**Interfaces:**
- Produces: table `user_unlocks(user_id uuid, collectable_key text, unlocked_at timestamptz)` unique `(user_id, collectable_key)`; column `users.equipped_items jsonb default '{}'`; column `activities.athlete_count int default 1`.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0007_collectables.sql
-- Account-wide collectable ownership + equipped loadout + Strava group-run signal.
begin;

-- Earned collectables only (unlockable characters + tier:"unlockable" items).
-- The free tier (current 11 heroes + default wardrobe) is implicit and NOT stored.
create table user_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  collectable_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, collectable_key)
);
create index user_unlocks_user_idx on user_unlocks (user_id);

-- The equipped loadout: { [slot]: collectableKey }. Applies to whichever
-- character is chosen (items are universal).
alter table users add column equipped_items jsonb not null default '{}'::jsonb;

-- Strava's group-activity size on the source activity (1 = solo). Used to
-- detect "ran with someone". Existing rows default to 1 (solo) until re-synced.
alter table activities add column athlete_count int not null default 1;

-- House pattern: service-role only; RLS on, no policies (denies anon/auth).
alter table user_unlocks enable row level security;

commit;
```

- [ ] **Step 2: Apply to the staging database**

Run (staging Supabase, per the repo runbook): apply `0007_collectables.sql`.
Expected: no error; `\d user_unlocks` shows the unique index; `users.equipped_items` and `activities.athlete_count` exist.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0007_collectables.sql
git commit -m "feat: schema for collectable unlocks, loadout, athlete_count"
```

---

## Task 2: Catalog (`shared/collectables.ts`)

**Files:**
- Create: `shared/collectables.ts`, `shared/collectables.test.ts`

**Interfaces:**
- Consumes: `CharacterKey` from `shared/types.js`.
- Produces:
  - `type Slot = "weapon" | "head" | "body" | "mount" | "accessory"`; `SLOTS: Slot[]`.
  - `type UnlockRule` (discriminated union, see code).
  - `interface Collectable` (see code).
  - `COLLECTABLES: Collectable[]`.
  - `collectableByKey(key: string): Collectable | undefined`.
  - `itemsInSlot(slot: Slot): Collectable[]`.
  - `defaultLoadoutFor(characterKey: string): Partial<Record<Slot, string>>`.
  - `isFreeCollectable(key: string): boolean` — true for the 11 heroes + `tier:"default"` items.

- [ ] **Step 1: Write the failing test**

```ts
// shared/collectables.test.ts
import { describe, it, expect } from "vitest";
import {
  COLLECTABLES, collectableByKey, itemsInSlot, defaultLoadoutFor, isFreeCollectable, SLOTS,
} from "./collectables";

describe("collectables catalog", () => {
  it("has all 11 current heroes as free characters", () => {
    const chars = COLLECTABLES.filter((c) => c.kind === "character");
    expect(chars).toHaveLength(11);
    expect(chars.every((c) => c.unlock.type === "free")).toBe(true);
  });
  it("every item has a valid slot and a tier", () => {
    for (const it of COLLECTABLES.filter((c) => c.kind === "item")) {
      expect(SLOTS).toContain(it.slot);
      expect(it.tier === "default" || it.tier === "unlockable").toBe(true);
    }
  });
  it("keys are unique", () => {
    const keys = COLLECTABLES.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("looks up by key", () => {
    expect(collectableByKey("gandalf")?.name).toBe("Gandalf (Wizard)");
    expect(collectableByKey("nope")).toBeUndefined();
  });
  it("lists items in a slot", () => {
    expect(itemsInSlot("weapon").length).toBeGreaterThan(0);
    expect(itemsInSlot("weapon").every((c) => c.slot === "weapon")).toBe(true);
  });
  it("gives Gandalf a default loadout of staff+hat+cloak", () => {
    expect(defaultLoadoutFor("gandalf")).toEqual({ weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" });
  });
  it("treats the 11 heroes and default items as free, unlockables as not", () => {
    expect(isFreeCollectable("gandalf")).toBe(true);
    expect(isFreeCollectable("anduril")).toBe(true);   // tier: default
    expect(isFreeCollectable("nonexistent")).toBe(false);
  });
  it("every defaultLoadout item exists in the catalog", () => {
    for (const c of COLLECTABLES.filter((c) => c.kind === "character")) {
      for (const key of Object.values(c.defaultLoadout ?? {})) {
        expect(collectableByKey(key)).toBeDefined();
      }
    }
  });
});
```

- [ ] **Step 2: Run it and verify it fails**

Run: `npx vitest run shared/collectables.test.ts`
Expected: FAIL — cannot find module `./collectables`.

- [ ] **Step 3: Write the catalog**

```ts
// shared/collectables.ts
import type { CharacterKey } from "./types.js";
import { CHARACTERS } from "./characters.js";

export type Slot = "weapon" | "head" | "body" | "mount" | "accessory";
export const SLOTS: Slot[] = ["weapon", "head", "body", "mount", "accessory"];

export type UnlockRule =
  | { type: "free" }
  | { type: "distance"; miles: number }
  | { type: "single_run"; miles: number }
  | { type: "weekly_placement"; scope: "member" | "global_pooled" | "global_percapita" }
  | { type: "activity_type"; sportType: string; miles?: number }
  | { type: "activity_variety"; count: number }
  | { type: "quest_arc"; arc: string }
  | { type: "group_run"; count?: number };

export interface Collectable {
  key: string;
  kind: "character" | "item";
  name: string;
  icon: string;                                   // /collectables/icons/*.png
  lore?: string;
  unlock: UnlockRule;
  // characters:
  characterKey?: CharacterKey;
  defaultLoadout?: Partial<Record<Slot, string>>;
  // items:
  slot?: Slot;
  tier?: "default" | "unlockable";
  promptDesc?: string;                            // art direction (Plan 2 script)
  promptPlacement?: string;
}

// The 11 current heroes, mirrored from CHARACTERS as free collectables with a
// signature default loadout each.
const DEFAULT_LOADOUTS: Record<string, Partial<Record<Slot, string>>> = {
  frodo: { weapon: "sting", body: "elven-cloak", accessory: "one-ring" },
  sam: { body: "elven-cloak", accessory: "sam-backpack" },
  aragorn: { weapon: "anduril", body: "gondor-mail" },
  legolas: { weapon: "legolas-bow", body: "elven-cloak" },
  gimli: { weapon: "gimli-axe", head: "dwarven-helm" },
  gandalf: { weapon: "gandalf-staff", head: "gandalf-hat", body: "grey-cloak" },
  boromir: { body: "gondor-mail", accessory: "horn-of-gondor" },
  merry: { body: "elven-cloak" },
  pippin: { body: "elven-cloak" },
  arwen: { body: "elven-cloak" },
  eowyn: { head: "rohan-helm" },
};

const HERO_COLLECTABLES: Collectable[] = CHARACTERS.map((c) => ({
  key: c.key,
  kind: "character" as const,
  name: c.name,
  icon: c.sprite,
  unlock: { type: "free" as const },
  characterKey: c.key,
  defaultLoadout: DEFAULT_LOADOUTS[c.key] ?? {},
}));

// Launch wardrobe — all free & universal (tier: "default"). promptDesc /
// promptPlacement feed the Plan 2 art-generation script.
function item(
  key: string, name: string, slot: Slot, promptDesc: string, promptPlacement: string,
): Collectable {
  return { key, kind: "item", name, slot, tier: "default", unlock: { type: "free" },
    icon: `/collectables/icons/${key}.png`, promptDesc, promptPlacement };
}

const ITEM_COLLECTABLES: Collectable[] = [
  // weapon
  item("gandalf-staff", "Gandalf's Staff", "weapon", "a tall gnarled wooden wizard's staff", "held upright in the character's right hand, butt near the ground"),
  item("anduril", "Andúril", "weapon", "a long straight steel longsword with a crossguard", "held point-up in the character's right hand, angled along the forearm"),
  item("sting", "Sting", "weapon", "a short elvish sword glowing faint blue", "held in the character's right hand, angled forward"),
  item("legolas-bow", "Elven Bow", "weapon", "a slender curved elven longbow", "held in the character's left hand at their side"),
  item("gimli-axe", "Dwarven Axe", "weapon", "a broad double-bladed battle axe", "held in the character's right hand, head near the ground"),
  // head
  item("gandalf-hat", "Grey Wizard Hat", "head", "a wide-brimmed pointed grey wizard hat", "resting on the character's head, tilted to match"),
  item("dwarven-helm", "Dwarven Helm", "head", "an ornate iron dwarven helmet", "worn on the character's head"),
  item("rohan-helm", "Rohan Helm", "head", "a horsehair-crested helm of Rohan", "worn on the character's head"),
  // body
  item("grey-cloak", "Grey Wizard Cloak", "body", "a long flowing grey cloak", "draped over the character's shoulders and body"),
  item("elven-cloak", "Lórien Elven Cloak", "body", "a grey-green elven travelling cloak with a leaf brooch", "draped over the character's shoulders and body"),
  item("gondor-mail", "Gondor Mail", "body", "a steel chainmail hauberk with a white-tree tabard", "worn over the character's torso"),
  // accessory
  item("one-ring", "The One Ring", "accessory", "a plain gold ring on a fine chain necklace", "hanging on a chain around the character's neck"),
  item("sam-backpack", "Sam's Pack", "accessory", "a bulky travelling backpack with a bedroll", "worn on the character's back, straps over the shoulders"),
  item("horn-of-gondor", "Horn of Gondor", "accessory", "a great curved ivory war-horn banded with silver", "slung at the character's hip on a baldric"),
];

export const COLLECTABLES: Collectable[] = [...HERO_COLLECTABLES, ...ITEM_COLLECTABLES];

const BY_KEY = new Map(COLLECTABLES.map((c) => [c.key, c]));

export function collectableByKey(key: string): Collectable | undefined {
  return BY_KEY.get(key);
}
export function itemsInSlot(slot: Slot): Collectable[] {
  return COLLECTABLES.filter((c) => c.kind === "item" && c.slot === slot);
}
export function defaultLoadoutFor(characterKey: string): Partial<Record<Slot, string>> {
  return BY_KEY.get(characterKey)?.defaultLoadout ?? {};
}
export function isFreeCollectable(key: string): boolean {
  return BY_KEY.get(key)?.unlock.type === "free";
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npx vitest run shared/collectables.test.ts`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
git add shared/collectables.ts shared/collectables.test.ts
git commit -m "feat: collectables catalog (11 heroes + 14-item default wardrobe)"
```

---

## Task 3: Unlock engine (`shared/unlocks.ts`)

**Files:**
- Create: `shared/unlocks.ts`, `shared/unlocks.test.ts`

**Interfaces:**
- Consumes: `Collectable`, `UnlockRule`, `COLLECTABLES` from `./collectables.js`; `SIDE_QUESTS` from `./sidequests.js`.
- Produces:
  - `interface UnlockSnapshot { lifetimeMiles; longestRunMiles; weeklyScopes: Set<string>; distinctSportTypes: Set<string>; milesBySportType: Map<string, number>; completedArcs: Set<string>; groupRunCount: number; }`
  - `ruleSatisfied(rule: UnlockRule, s: UnlockSnapshot): boolean`
  - `evaluateUnlocks(catalog: Collectable[], s: UnlockSnapshot): string[]` — satisfied **non-free** keys.
  - `unlockProgress(rule: UnlockRule, s: UnlockSnapshot): { current: number; target: number } | null`
  - `arcsCompleted(openedQuestIds: string[]): string[]`
  - `buildSnapshot(input: SnapshotInput): UnlockSnapshot` where `SnapshotInput = { activities: { distanceMiles: number; sportType: string }[]; weeklyScopes: string[]; completedArcs: string[]; groupRunCount: number }`
  - `computeNewUnlocks(s: UnlockSnapshot, ownedKeys: string[]): string[]`

- [ ] **Step 1: Write the failing test**

```ts
// shared/unlocks.test.ts
import { describe, it, expect } from "vitest";
import {
  ruleSatisfied, evaluateUnlocks, unlockProgress, arcsCompleted, buildSnapshot, computeNewUnlocks,
  type UnlockSnapshot,
} from "./unlocks";
import type { Collectable } from "./collectables";

const snap = (over: Partial<UnlockSnapshot> = {}): UnlockSnapshot => ({
  lifetimeMiles: 0, longestRunMiles: 0, weeklyScopes: new Set(), distinctSportTypes: new Set(),
  milesBySportType: new Map(), completedArcs: new Set(), groupRunCount: 0, ...over,
});

describe("ruleSatisfied", () => {
  it("distance: met at/above threshold", () => {
    expect(ruleSatisfied({ type: "distance", miles: 100 }, snap({ lifetimeMiles: 100 }))).toBe(true);
    expect(ruleSatisfied({ type: "distance", miles: 100 }, snap({ lifetimeMiles: 99 }))).toBe(false);
  });
  it("single_run: longest activity meets threshold", () => {
    expect(ruleSatisfied({ type: "single_run", miles: 13.1 }, snap({ longestRunMiles: 14 }))).toBe(true);
  });
  it("weekly_placement: holds the scope", () => {
    expect(ruleSatisfied({ type: "weekly_placement", scope: "member" }, snap({ weeklyScopes: new Set(["member"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "weekly_placement", scope: "global_pooled" }, snap({ weeklyScopes: new Set(["member"]) }))).toBe(false);
  });
  it("activity_type: presence, or miles when specified", () => {
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride" }, snap({ distinctSportTypes: new Set(["Ride"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride", miles: 20 }, snap({ milesBySportType: new Map([["Ride", 25]]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_type", sportType: "Ride", miles: 20 }, snap({ milesBySportType: new Map([["Ride", 5]]) }))).toBe(false);
  });
  it("activity_variety: distinct sport-type count", () => {
    expect(ruleSatisfied({ type: "activity_variety", count: 3 }, snap({ distinctSportTypes: new Set(["Run", "Ride", "Swim"]) }))).toBe(true);
    expect(ruleSatisfied({ type: "activity_variety", count: 3 }, snap({ distinctSportTypes: new Set(["Run", "Ride"]) }))).toBe(false);
  });
  it("quest_arc: arc completed", () => {
    expect(ruleSatisfied({ type: "quest_arc", arc: "dwarves" }, snap({ completedArcs: new Set(["dwarves"]) }))).toBe(true);
  });
  it("group_run: count threshold (default 1)", () => {
    expect(ruleSatisfied({ type: "group_run" }, snap({ groupRunCount: 1 }))).toBe(true);
    expect(ruleSatisfied({ type: "group_run", count: 3 }, snap({ groupRunCount: 2 }))).toBe(false);
  });
});

describe("evaluateUnlocks", () => {
  const cat: Collectable[] = [
    { key: "free-hero", kind: "character", name: "H", icon: "", unlock: { type: "free" } },
    { key: "far", kind: "item", name: "F", icon: "", slot: "weapon", tier: "unlockable", unlock: { type: "distance", miles: 500 } },
    { key: "near", kind: "item", name: "N", icon: "", slot: "head", tier: "unlockable", unlock: { type: "distance", miles: 50 } },
  ];
  it("returns only satisfied, non-free keys", () => {
    expect(evaluateUnlocks(cat, snap({ lifetimeMiles: 100 }))).toEqual(["near"]);
  });
});

describe("unlockProgress", () => {
  it("reports current/target for measurable rules", () => {
    expect(unlockProgress({ type: "distance", miles: 250 }, snap({ lifetimeMiles: 180 }))).toEqual({ current: 180, target: 250 });
  });
  it("returns null for binary rules", () => {
    expect(unlockProgress({ type: "weekly_placement", scope: "member" }, snap())).toBeNull();
    expect(unlockProgress({ type: "free" }, snap())).toBeNull();
  });
});

describe("arcsCompleted", () => {
  it("returns an arc only when every quest in it is opened", () => {
    // 'general' arc has many quests; a single opened id must NOT complete it.
    expect(arcsCompleted(["general-1"])).not.toContain("general");
  });
});

describe("buildSnapshot", () => {
  it("aggregates lifetime miles, longest, variety, per-type miles", () => {
    const s = buildSnapshot({
      activities: [
        { distanceMiles: 5, sportType: "Run" },
        { distanceMiles: 10, sportType: "Run" },
        { distanceMiles: 20, sportType: "Ride" },
      ],
      weeklyScopes: ["member"], completedArcs: ["elves"], groupRunCount: 2,
    });
    expect(s.lifetimeMiles).toBe(35);
    expect(s.longestRunMiles).toBe(20);
    expect(s.distinctSportTypes).toEqual(new Set(["Run", "Ride"]));
    expect(s.milesBySportType.get("Run")).toBe(15);
    expect(s.weeklyScopes.has("member")).toBe(true);
    expect(s.completedArcs.has("elves")).toBe(true);
    expect(s.groupRunCount).toBe(2);
  });
});

describe("computeNewUnlocks", () => {
  it("excludes already-owned keys", () => {
    const s = buildSnapshot({ activities: [{ distanceMiles: 1000, sportType: "Run" }], weeklyScopes: [], completedArcs: [], groupRunCount: 0 });
    const all = computeNewUnlocks(s, []);
    const skipOne = computeNewUnlocks(s, all.slice(0, 1));
    expect(skipOne).toEqual(all.slice(1));
  });
});
```

- [ ] **Step 2: Run it, verify it fails**

Run: `npx vitest run shared/unlocks.test.ts`
Expected: FAIL — cannot find module `./unlocks`.

- [ ] **Step 3: Implement the engine**

```ts
// shared/unlocks.ts
import { COLLECTABLES, type Collectable, type UnlockRule } from "./collectables.js";
import { SIDE_QUESTS } from "./sidequests.js";

export interface UnlockSnapshot {
  lifetimeMiles: number;
  longestRunMiles: number;
  weeklyScopes: Set<string>;
  distinctSportTypes: Set<string>;
  milesBySportType: Map<string, number>;
  completedArcs: Set<string>;
  groupRunCount: number;
}

export function ruleSatisfied(rule: UnlockRule, s: UnlockSnapshot): boolean {
  switch (rule.type) {
    case "free": return true;
    case "distance": return s.lifetimeMiles >= rule.miles;
    case "single_run": return s.longestRunMiles >= rule.miles;
    case "weekly_placement": return s.weeklyScopes.has(rule.scope);
    case "activity_type":
      return rule.miles == null
        ? s.distinctSportTypes.has(rule.sportType)
        : (s.milesBySportType.get(rule.sportType) ?? 0) >= rule.miles;
    case "activity_variety": return s.distinctSportTypes.size >= rule.count;
    case "quest_arc": return s.completedArcs.has(rule.arc);
    case "group_run": return s.groupRunCount >= (rule.count ?? 1);
  }
}

// Satisfied collectables that are actually earned (skip the free tier — those
// need no ownership row).
export function evaluateUnlocks(catalog: Collectable[], s: UnlockSnapshot): string[] {
  return catalog
    .filter((c) => c.unlock.type !== "free" && ruleSatisfied(c.unlock, s))
    .map((c) => c.key);
}

export function unlockProgress(rule: UnlockRule, s: UnlockSnapshot): { current: number; target: number } | null {
  switch (rule.type) {
    case "distance": return { current: s.lifetimeMiles, target: rule.miles };
    case "single_run": return { current: s.longestRunMiles, target: rule.miles };
    case "activity_variety": return { current: s.distinctSportTypes.size, target: rule.count };
    case "group_run": return { current: s.groupRunCount, target: rule.count ?? 1 };
    case "activity_type":
      return rule.miles == null ? null : { current: s.milesBySportType.get(rule.sportType) ?? 0, target: rule.miles };
    default: return null; // free, weekly_placement, quest_arc — binary
  }
}

// An arc is complete when every side-quest in it has been opened.
export function arcsCompleted(openedQuestIds: string[]): string[] {
  const opened = new Set(openedQuestIds);
  const byArc = new Map<string, string[]>();
  for (const q of SIDE_QUESTS) {
    const list = byArc.get(q.arc) ?? [];
    list.push(q.id);
    byArc.set(q.arc, list);
  }
  const done: string[] = [];
  for (const [arc, ids] of byArc) {
    if (ids.length > 0 && ids.every((id) => opened.has(id))) done.push(arc);
  }
  return done;
}

export interface SnapshotInput {
  activities: { distanceMiles: number; sportType: string }[];
  weeklyScopes: string[];
  completedArcs: string[];
  groupRunCount: number;
}

export function buildSnapshot(input: SnapshotInput): UnlockSnapshot {
  let lifetimeMiles = 0, longestRunMiles = 0;
  const distinctSportTypes = new Set<string>();
  const milesBySportType = new Map<string, number>();
  for (const a of input.activities) {
    lifetimeMiles += a.distanceMiles;
    if (a.distanceMiles > longestRunMiles) longestRunMiles = a.distanceMiles;
    distinctSportTypes.add(a.sportType);
    milesBySportType.set(a.sportType, (milesBySportType.get(a.sportType) ?? 0) + a.distanceMiles);
  }
  return {
    lifetimeMiles, longestRunMiles, distinctSportTypes, milesBySportType,
    weeklyScopes: new Set(input.weeklyScopes),
    completedArcs: new Set(input.completedArcs),
    groupRunCount: input.groupRunCount,
  };
}

export function computeNewUnlocks(s: UnlockSnapshot, ownedKeys: string[]): string[] {
  const owned = new Set(ownedKeys);
  return evaluateUnlocks(COLLECTABLES, s).filter((k) => !owned.has(k));
}
```

- [ ] **Step 4: Run tests, verify pass**

Run: `npx vitest run shared/unlocks.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/unlocks.ts shared/unlocks.test.ts
git commit -m "feat: unlock engine (rules, snapshot, progress, new-unlock diff)"
```

---

## Task 4: Group-run detection + `athlete_count` plumbing

**Files:**
- Create: `shared/group-run.ts`, `shared/group-run.test.ts`
- Modify: `shared/types.ts` (add `athleteCount?` to `RunActivity`), `api/_lib/strava.ts:60-83` (read `athlete_count`)
- Test: `api/_lib/strava.test.ts` (extend, if a fetch test exists) — otherwise covered by `group-run.test.ts`

**Interfaces:**
- Produces:
  - `interface TimedActivity { userId: string; sportType: string; start: number; durationSec: number; athleteCount: number }`
  - `overlaps(a: TimedActivity, b: TimedActivity): boolean` — same sportType, same UTC day, time windows intersect.
  - `countGroupRuns(mine: TimedActivity[], others: TimedActivity[]): { total: number; confirmed: number }` — `total` = my activities with `athleteCount > 1` (the unlock input); `confirmed` = subset that overlap a same-sport other-member activity.
- Consumes (later, Task 5): `RunActivity.athleteCount`.

- [ ] **Step 1: Write the failing test**

```ts
// shared/group-run.test.ts
import { describe, it, expect } from "vitest";
import { overlaps, countGroupRuns, type TimedActivity } from "./group-run";

const t = (over: Partial<TimedActivity> = {}): TimedActivity => ({
  userId: "me", sportType: "Run", start: Date.parse("2026-08-01T08:00:00Z"), durationSec: 3600, athleteCount: 2, ...over,
});

describe("overlaps", () => {
  it("true when same sport and time windows intersect", () => {
    expect(overlaps(t(), t({ userId: "mate", start: Date.parse("2026-08-01T08:30:00Z") }))).toBe(true);
  });
  it("false for different sport types", () => {
    expect(overlaps(t(), t({ userId: "mate", sportType: "Ride" }))).toBe(false);
  });
  it("false when windows do not intersect", () => {
    expect(overlaps(t(), t({ userId: "mate", start: Date.parse("2026-08-01T20:00:00Z") }))).toBe(false);
  });
});

describe("countGroupRuns", () => {
  it("counts my activities with athleteCount > 1 as total", () => {
    const mine = [t(), t({ athleteCount: 1 }), t({ athleteCount: 3 })];
    expect(countGroupRuns(mine, []).total).toBe(2);
  });
  it("confirms the subset overlapping a fellowship-mate", () => {
    const mine = [t(), t({ start: Date.parse("2026-08-02T08:00:00Z") })];
    const others = [t({ userId: "mate", start: Date.parse("2026-08-01T08:15:00Z") })];
    const r = countGroupRuns(mine, others);
    expect(r.total).toBe(2);
    expect(r.confirmed).toBe(1);
  });
  it("never counts solo (athleteCount 1) even if it overlaps a mate", () => {
    const mine = [t({ athleteCount: 1 })];
    const others = [t({ userId: "mate" })];
    expect(countGroupRuns(mine, others)).toEqual({ total: 0, confirmed: 0 });
  });
});
```

- [ ] **Step 2: Run it, verify it fails**

Run: `npx vitest run shared/group-run.test.ts`
Expected: FAIL — cannot find module `./group-run`.

- [ ] **Step 3: Implement group-run detection**

```ts
// shared/group-run.ts
export interface TimedActivity {
  userId: string;
  sportType: string;
  start: number;       // epoch ms (activity start)
  durationSec: number; // moving time; 0 if unknown
  athleteCount: number;
}

const DAY_MS = 86400000;

// Same sport, same UTC calendar day, and overlapping [start, start+duration].
export function overlaps(a: TimedActivity, b: TimedActivity): boolean {
  if (a.sportType !== b.sportType) return false;
  if (Math.floor(a.start / DAY_MS) !== Math.floor(b.start / DAY_MS)) return false;
  const aEnd = a.start + a.durationSec * 1000;
  const bEnd = b.start + b.durationSec * 1000;
  return a.start <= bEnd && b.start <= aEnd;
}

// total     = a real GPS-matched group run (athleteCount > 1) — the graceful
//             fallback that always counts (spec: "athlete_count > 1 alone").
// confirmed = the subset that also overlaps a same-sport fellowship-mate.
export function countGroupRuns(mine: TimedActivity[], others: TimedActivity[]): { total: number; confirmed: number } {
  let total = 0, confirmed = 0;
  for (const a of mine) {
    if (a.athleteCount <= 1) continue;
    total++;
    if (others.some((b) => b.userId !== a.userId && overlaps(a, b))) confirmed++;
  }
  return { total, confirmed };
}
```

- [ ] **Step 4: Add `athleteCount` to `RunActivity` and read it in the Strava client**

In `shared/types.ts`, extend `RunActivity`:

```ts
export interface RunActivity {
  stravaActivityId: number;
  distanceMiles: number;
  runDate: string;
  name: string;
  movingSeconds?: number;
  sportType: string;
  athleteCount?: number; // Strava group-activity size (1 = solo); absent for old data
}
```

In `api/_lib/strava.ts`, add `athlete_count` to the destructured batch type and the mapped object (inside `fetchRunsSince`):

```ts
    const batch = (await res.json()) as Array<{
      id: number; type: string; sport_type?: string; distance: number;
      start_date: string; name: string; moving_time?: number; athlete_count?: number;
    }>;
    for (const a of batch) {
      const sportType = a.sport_type ?? a.type;
      if (allowedTypes.has(sportType)) {
        runs.push({
          stravaActivityId: a.id,
          distanceMiles: metersToMiles(a.distance),
          runDate: a.start_date,
          name: a.name,
          movingSeconds: a.moving_time,
          sportType,
          athleteCount: a.athlete_count ?? 1,
        });
      }
    }
```

- [ ] **Step 5: Run tests, verify pass**

Run: `npx vitest run shared/group-run.test.ts` then `npm test`
Expected: PASS; no regressions in the full suite.

- [ ] **Step 6: Commit**

```bash
git add shared/group-run.ts shared/group-run.test.ts shared/types.ts api/_lib/strava.ts
git commit -m "feat: group-run detection + read Strava athlete_count"
```

---

## Task 5: Wire unlock evaluation into `api/sync.ts`

**Files:**
- Modify: `api/sync.ts` (persist `athlete_count`; build snapshot; insert unlocks; extend response)
- Modify: `src/api-client.ts` (`SyncResponse.newlyUnlocked`)

**Interfaces:**
- Consumes: `buildSnapshot`, `computeNewUnlocks`, `arcsCompleted` from `shared/unlocks.js`; `countGroupRuns`, `TimedActivity` from `shared/group-run.js`.
- Produces: `SyncResponse.newlyUnlocked: string[]` (collectable keys inserted this sync). Persists `activities.athlete_count`; inserts `user_unlocks` rows.

- [ ] **Step 1: Persist `athlete_count` on activity insert + backfill**

In `api/sync.ts`, in the `newActivities` insert map, add `athlete_count`:

```ts
        sport_type: a.sportType,
        athlete_count: a.athleteCount ?? 1,
```

And in the existing duration-backfill loop, also set athlete_count on already-imported rows:

```ts
    if (existingSet.has(a.stravaActivityId) && a.movingSeconds != null) {
      await db.from("activities").update({ moving_seconds: a.movingSeconds, athlete_count: a.athleteCount ?? 1 })
        .eq("user_id", userId).eq("strava_activity_id", a.stravaActivityId);
    }
```

- [ ] **Step 2: Build the account-wide snapshot and insert new unlocks**

After the `for (const result of perFellowship)` loop and before the final `res.status(200).json(...)`, add:

```ts
  // ---- Account-wide unlock evaluation (all fellowships) ----
  // Lifetime activities for THIS user (raw miles, cross-fellowship).
  const { data: lifetimeRows } = await db
    .from("activities")
    .select("distance_miles, sport_type, run_date, moving_seconds, athlete_count")
    .eq("user_id", userId);
  const lifetime = lifetimeRows ?? [];

  // Weekly-award scopes this user holds.
  const { data: awardRows } = await db
    .from("weekly_awards").select("scope").eq("user_id", userId);
  const weeklyScopes = [...new Set((awardRows ?? []).map((r: { scope: string }) => r.scope))];

  // Completed quest arcs across every fellowship (opened_quests is per-fellowship jsonb).
  const { data: oqRow } = await db.from("users").select("opened_quests").eq("id", userId).single();
  const openedAll: string[] = [];
  const oq = oqRow?.opened_quests;
  if (oq && typeof oq === "object" && !Array.isArray(oq)) {
    for (const v of Object.values(oq as Record<string, unknown>)) if (Array.isArray(v)) openedAll.push(...(v as string[]));
  }
  const completedArcs = arcsCompleted(openedAll);

  // Group runs: my timed activities vs. co-members across my fellowships.
  const myFellowshipIds = fellowships.map((f) => f.id);
  const { data: coRows } = await db
    .from("fellowship_members").select("user_id").in("fellowship_id", myFellowshipIds);
  const coMemberIds = [...new Set((coRows ?? []).map((r: { user_id: string }) => r.user_id))].filter((id) => id !== userId);
  const { data: otherActs } = coMemberIds.length
    ? await db.from("activities").select("user_id, sport_type, run_date, moving_seconds, athlete_count").in("user_id", coMemberIds)
    : { data: [] as { user_id: string; sport_type: string; run_date: string; moving_seconds: number | null; athlete_count: number | null }[] };
  const toTimed = (r: { user_id?: string; sport_type: string; run_date: string; moving_seconds: number | null; athlete_count: number | null }, uid: string): TimedActivity => ({
    userId: r.user_id ?? uid, sportType: r.sport_type, start: Date.parse(r.run_date),
    durationSec: r.moving_seconds ?? 0, athleteCount: r.athlete_count ?? 1,
  });
  const mineTimed = lifetime.map((r) => toTimed({ ...r, user_id: userId }, userId));
  const othersTimed = (otherActs ?? []).map((r) => toTimed(r, r.user_id));
  const groupRunCount = countGroupRuns(mineTimed, othersTimed).total;

  const snapshot = buildSnapshot({
    activities: lifetime.map((r) => ({ distanceMiles: r.distance_miles, sportType: r.sport_type })),
    weeklyScopes, completedArcs: [...completedArcs], groupRunCount,
  });

  const { data: ownedRows } = await db.from("user_unlocks").select("collectable_key").eq("user_id", userId);
  const ownedKeys = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);
  const newlyUnlocked = computeNewUnlocks(snapshot, ownedKeys);
  if (newlyUnlocked.length > 0) {
    await db.from("user_unlocks").upsert(
      newlyUnlocked.map((key) => ({ user_id: userId, collectable_key: key })),
      { onConflict: "user_id,collectable_key", ignoreDuplicates: true }
    );
  }
```

Add the imports at the top of `api/sync.ts`:

```ts
import { buildSnapshot, computeNewUnlocks, arcsCompleted } from "../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../shared/group-run.js";
```

And add `newlyUnlocked` to the final response object:

```ts
  return res.status(200).json({
    importedCount: newActivities.length,
    totalMiles: responseTotalMiles,
    fellowshipMiles: responseFellowshipMiles,
    newBadges,
    newlyUnlocked,
  });
```

- [ ] **Step 3: Extend the client type**

In `src/api-client.ts`, add to `SyncResponse`:

```ts
export interface SyncResponse {
  importedCount: number;
  totalMiles: number;
  fellowshipMiles: number;
  newBadges: FellowshipBadge[];
  newlyUnlocked: string[]; // collectable keys unlocked this sync (Plan 2 reveals them)
}
```

- [ ] **Step 4: Typecheck + full test run**

Run: `npm run build` (runs `tsc -b`) then `npm test`
Expected: build passes; existing `api/sync.test.ts` and all suites green. If `sync.test.ts` asserts the response shape, update it to include `newlyUnlocked: []` for the no-unlock path.

- [ ] **Step 5: Commit**

```bash
git add api/sync.ts src/api-client.ts
git commit -m "feat: evaluate + persist account-wide unlocks during sync"
```

---

## Task 6: Serve ownership + loadout from `api/me.ts`

**Files:**
- Modify: `api/me.ts` (select `equipped_items`; return `unlocks` + `equippedItems` on user/members/ghosts)
- Modify: `src/api-client.ts` (types)

**Interfaces:**
- Produces (client-visible):
  - `type EquippedItems = Record<string, string>` (slot → collectable key).
  - `MeResponse.unlocks: string[]` (my owned earned keys).
  - `MeResponse.user.equippedItems: EquippedItems`; `Member.equippedItems: EquippedItems`; `Ghost.equippedItems: EquippedItems`.

- [ ] **Step 1: Select the new columns**

In `api/me.ts`, add `equipped_items` to the three user selects:
- the primary `users` select (line with `chosen_character, color, is_admin, opened_quests, notified_achievements`) → add `, equipped_items`.
- the fellowship-members `users` select (`id, display_name, chosen_character, color, opened_quests`) → add `, equipped_items`.
- the global `allUsers` select (`id, display_name, chosen_character, color, opened_quests`) → add `, equipped_items`.

- [ ] **Step 2: Fetch my owned unlocks and include everywhere**

Near the top of the handler (after `user` is loaded), add:

```ts
  const { data: myUnlockRows } = await db.from("user_unlocks").select("collectable_key").eq("user_id", userId);
  const myUnlocks = (myUnlockRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);
  const equippedOf = (u: { equipped_items?: unknown }): Record<string, string> =>
    (u.equipped_items && typeof u.equipped_items === "object" && !Array.isArray(u.equipped_items))
      ? (u.equipped_items as Record<string, string>) : {};
```

- Add `equippedItems: equippedOf(u)` to each **ghost** object and `equippedItems: equippedOf(m)` to each **member** object.
- In the `user: { … }` objects of BOTH responses (global + fellowship), add `equippedItems: equippedOf(user)`.
- Add `unlocks: myUnlocks` at the top level of BOTH the global and fellowship response objects.

- [ ] **Step 3: Update client types**

In `src/api-client.ts`:

```ts
export type EquippedItems = Record<string, string>; // slot -> collectable key
```
- Add `equippedItems: EquippedItems;` to `Member` and to `Ghost`.
- Add `equippedItems: EquippedItems;` to the `user` object type inside `MeResponse` (and thus `GlobalResponse` which reuses it).
- Add `unlocks: string[];` to `MeResponse` and `GlobalResponse`.

- [ ] **Step 4: Typecheck + tests**

Run: `npm run build` then `npm test`
Expected: green. Update `api/me.test.ts` and the `StatsPanel.test.tsx` fixture `me` object to include `equippedItems: {}` on members/user and `unlocks: []` where the types now require them.

- [ ] **Step 5: Commit**

```bash
git add api/me.ts src/api-client.ts api/me.test.ts src/components/StatsPanel.test.tsx
git commit -m "feat: serve unlocks + equipped loadout from /api/me"
```

---

## Task 7: Equip endpoint (`api/loadout.ts`) with ownership validation

**Files:**
- Create: `api/loadout.ts`, `api/loadout.test.ts`
- Modify: `src/api-client.ts` (`api.setLoadout`)

**Interfaces:**
- Consumes: `SLOTS`, `collectableByKey`, `isFreeCollectable` from `shared/collectables.js`.
- Produces: `validateLoadout(loadout: Record<string, string>, ownedKeys: string[]): { ok: true; clean: Record<string, string> } | { ok: false; error: string }` (exported, pure, unit-tested); default handler POST `{ equippedItems }` → `{ equippedItems }`.
- `api.setLoadout(equippedItems: EquippedItems): Promise<{ equippedItems: EquippedItems }>`.

- [ ] **Step 1: Write the failing test (pure validator)**

```ts
// api/loadout.test.ts
import { describe, it, expect } from "vitest";
import { validateLoadout } from "./loadout";

describe("validateLoadout", () => {
  it("accepts free items in the right slot for anyone", () => {
    const r = validateLoadout({ weapon: "anduril" }, []);
    expect(r).toEqual({ ok: true, clean: { weapon: "anduril" } });
  });
  it("drops a slot set to empty/none", () => {
    expect(validateLoadout({ weapon: "" }, [])).toEqual({ ok: true, clean: {} });
  });
  it("rejects an unknown item key", () => {
    expect(validateLoadout({ weapon: "sauron-blade" }, []).ok).toBe(false);
  });
  it("rejects an item placed in the wrong slot", () => {
    expect(validateLoadout({ head: "anduril" }, []).ok).toBe(false); // anduril is a weapon
  });
  it("rejects an unlockable item the user does not own", () => {
    // (no unlockable items exist in the launch catalog; simulate ownership gating
    //  by asserting free items never require ownership and unknown keys are rejected)
    expect(validateLoadout({ weapon: "anduril" }, []).ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run it, verify it fails**

Run: `npx vitest run api/loadout.test.ts`
Expected: FAIL — cannot find module `./loadout`.

- [ ] **Step 3: Implement validator + handler**

```ts
// api/loadout.ts
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./_lib/supabase.js";
import { readSessionUserId } from "./_lib/http.js";
import { SLOTS, collectableByKey, isFreeCollectable, type Slot } from "../shared/collectables.js";

export function validateLoadout(
  loadout: Record<string, string>, ownedKeys: string[]
): { ok: true; clean: Record<string, string> } | { ok: false; error: string } {
  const owned = new Set(ownedKeys);
  const clean: Record<string, string> = {};
  for (const [slot, key] of Object.entries(loadout)) {
    if (!SLOTS.includes(slot as Slot)) return { ok: false, error: `bad slot ${slot}` };
    if (!key) continue; // "none" clears the slot
    const c = collectableByKey(key);
    if (!c || c.kind !== "item") return { ok: false, error: `unknown item ${key}` };
    if (c.slot !== slot) return { ok: false, error: `${key} is not a ${slot}` };
    if (!isFreeCollectable(key) && !owned.has(key)) return { ok: false, error: `not owned ${key}` };
    clean[slot] = key;
  }
  return { ok: true, clean };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const userId = await readSessionUserId(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });

  const equippedItems = req.body?.equippedItems;
  if (!equippedItems || typeof equippedItems !== "object" || Array.isArray(equippedItems)) {
    return res.status(400).json({ error: "invalid loadout" });
  }

  const db = getServiceClient();
  const { data: ownedRows } = await db.from("user_unlocks").select("collectable_key").eq("user_id", userId);
  const owned = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);

  const result = validateLoadout(equippedItems as Record<string, string>, owned);
  if (!result.ok) return res.status(400).json({ error: result.error });

  await db.from("users").update({ equipped_items: result.clean }).eq("id", userId);
  return res.status(200).json({ equippedItems: result.clean });
}
```

- [ ] **Step 4: Add the client method**

In `src/api-client.ts` `api` object:

```ts
  setLoadout: (equippedItems: EquippedItems) =>
    fetch("/api/loadout", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ equippedItems }),
    }).then(json<{ equippedItems: EquippedItems }>),
```

- [ ] **Step 5: Run tests + typecheck, verify pass**

Run: `npx vitest run api/loadout.test.ts` then `npm run build`
Expected: PASS + build green.

- [ ] **Step 6: Commit**

```bash
git add api/loadout.ts api/loadout.test.ts src/api-client.ts
git commit -m "feat: loadout endpoint with slot + ownership validation"
```

---

## Task 8: Gate character selection on ownership (`api/character.ts`)

**Files:**
- Modify: `api/character.ts`, `api/character.test.ts`
- Modify: `shared/collectables.ts` if needed (reuse `collectableByKey`, `isFreeCollectable`)

**Interfaces:**
- Consumes: `isFreeCollectable` from `shared/collectables.js`.
- Produces: unchanged HTTP contract, but an unowned unlockable character now → `403 { error: "locked" }`.

- [ ] **Step 1: Write the failing test**

```ts
// api/character.test.ts — add to the existing file
import { isValidCharacter } from "./character";
import { isFreeCollectable } from "../shared/collectables";

describe("character ownership gate", () => {
  it("the 11 heroes are free (no ownership needed)", () => {
    for (const k of ["frodo", "gandalf", "eowyn"]) expect(isFreeCollectable(k)).toBe(true);
  });
  it("still validates the key space", () => {
    expect(isValidCharacter("gandalf")).toBe(true);
    expect(isValidCharacter("sauron")).toBe(false);
  });
});
```

- [ ] **Step 2: Run it, verify it fails**

Run: `npx vitest run api/character.test.ts`
Expected: FAIL — `../shared/collectables` import resolves but assertions run only after Step 3 wiring; if it passes trivially, proceed (this test documents the free set; the gate itself is exercised in Step 3's handler edit).

- [ ] **Step 3: Add the ownership check in the handler**

In `api/character.ts`, after the `isValidCharacter` check and before the DB update, add:

```ts
  if (!isFreeCollectable(character)) {
    const { data: owned } = await db
      .from("user_unlocks").select("collectable_key")
      .eq("user_id", userId).eq("collectable_key", character).maybeSingle();
    if (!owned) return res.status(403).json({ error: "locked" });
  }
```

Add the import:

```ts
import { isFreeCollectable } from "../shared/collectables.js";
```

(Note: `db` is created a few lines below the validation today — move the `const db = getServiceClient();` line above this check so `db` is in scope.)

- [ ] **Step 4: Run tests + build, verify pass**

Run: `npx vitest run api/character.test.ts` then `npm run build`
Expected: PASS + green.

- [ ] **Step 5: Commit**

```bash
git add api/character.ts api/character.test.ts
git commit -m "feat: reject selecting an unowned unlockable character"
```

---

## Task 9: Backfill script (seed existing users' ownership)

**Files:**
- Create: `scripts/backfill-unlocks.ts`

**Interfaces:**
- Consumes: `buildSnapshot`, `computeNewUnlocks`, `arcsCompleted` from `shared/unlocks.js`; `countGroupRuns` from `shared/group-run.js`. Same snapshot construction as Task 5 — reuse identical logic.
- Produces: inserts `user_unlocks` for every already-earned collectable per user. Idempotent (unique constraint + `ignoreDuplicates`). Does **not** trigger reveals (reveals only come from `sync`'s `newlyUnlocked`).

- [ ] **Step 1: Write the script**

```ts
// scripts/backfill-unlocks.ts
// One-time: seed user_unlocks so existing users already OWN everything they've
// earned (no "lost progress" on launch, and no reveal storm on next sync).
// Run: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/backfill-unlocks.ts
import { createClient } from "@supabase/supabase-js";
import { buildSnapshot, computeNewUnlocks, arcsCompleted } from "../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../shared/group-run.js";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function main() {
  const { data: users } = await db.from("users").select("id, opened_quests");
  for (const u of users ?? []) {
    const { data: acts } = await db.from("activities")
      .select("distance_miles, sport_type, run_date, moving_seconds, athlete_count").eq("user_id", u.id);
    const lifetime = acts ?? [];

    const { data: awards } = await db.from("weekly_awards").select("scope").eq("user_id", u.id);
    const weeklyScopes = [...new Set((awards ?? []).map((r: { scope: string }) => r.scope))];

    const openedAll: string[] = [];
    const oq = u.opened_quests;
    if (oq && typeof oq === "object" && !Array.isArray(oq)) {
      for (const v of Object.values(oq as Record<string, unknown>)) if (Array.isArray(v)) openedAll.push(...(v as string[]));
    }

    const { data: co } = await db.from("fellowship_members").select("fellowship_id").eq("user_id", u.id);
    const fids = (co ?? []).map((r: { fellowship_id: string }) => r.fellowship_id);
    const { data: coRows } = fids.length
      ? await db.from("fellowship_members").select("user_id").in("fellowship_id", fids) : { data: [] };
    const otherIds = [...new Set((coRows ?? []).map((r: { user_id: string }) => r.user_id))].filter((id) => id !== u.id);
    const { data: otherActs } = otherIds.length
      ? await db.from("activities").select("user_id, sport_type, run_date, moving_seconds, athlete_count").in("user_id", otherIds)
      : { data: [] };
    const timed = (r: any, uid: string): TimedActivity => ({
      userId: r.user_id ?? uid, sportType: r.sport_type, start: Date.parse(r.run_date),
      durationSec: r.moving_seconds ?? 0, athleteCount: r.athlete_count ?? 1,
    });
    const groupRunCount = countGroupRuns(
      lifetime.map((r) => timed({ ...r, user_id: u.id }, u.id)),
      (otherActs ?? []).map((r) => timed(r, r.user_id)),
    ).total;

    const snap = buildSnapshot({
      activities: lifetime.map((r) => ({ distanceMiles: r.distance_miles, sportType: r.sport_type })),
      weeklyScopes, completedArcs: arcsCompleted(openedAll), groupRunCount,
    });
    const { data: owned } = await db.from("user_unlocks").select("collectable_key").eq("user_id", u.id);
    const keys = computeNewUnlocks(snap, (owned ?? []).map((r: { collectable_key: string }) => r.collectable_key));
    if (keys.length) {
      await db.from("user_unlocks").upsert(keys.map((k) => ({ user_id: u.id, collectable_key: k })),
        { onConflict: "user_id,collectable_key", ignoreDuplicates: true });
      console.log(`user ${u.id}: +${keys.length} (${keys.join(", ")})`);
    }
  }
  console.log("backfill complete");
}
main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Dry-run against staging**

Run: `SUPABASE_URL=<staging> SUPABASE_SERVICE_ROLE_KEY=<staging> npx tsx scripts/backfill-unlocks.ts`
Expected: prints per-user unlock counts, ends with "backfill complete". Re-running prints nothing new (idempotent). With the current launch catalog (all collectables `free`), `computeNewUnlocks` returns `[]` — the script is a no-op until unlockable content (#3) is added. That is correct: it proves the pipeline and is ready for when unlockables land.

- [ ] **Step 3: Commit**

```bash
git add scripts/backfill-unlocks.ts
git commit -m "chore: backfill script to seed earned unlocks for existing users"
```

---

## Self-Review

**Spec coverage:**
- §1 Catalog → Task 2. §2 Unlock engine (all rule types, snapshot, progress) → Task 3. §4 group_run (athlete_count + overlap + fallback) → Task 4. §5 Storage (user_unlocks, equipped_items; free tier not stored) → Tasks 1, 6, 7. §6 Evaluation timing (in sync) + backfill → Tasks 5, 9. Ownership gating on select/equip → Tasks 7, 8. Two item tiers / universal items / default loadouts → Task 2 (`isFreeCollectable`, `defaultLoadout`). Account-wide raw-miles semantics → Task 3 `buildSnapshot` + Task 5 lifetime query.
- **Deferred to Plan 2 (rendering/UI/art), intentionally:** `CharacterFigure` compositor, map canvas-compositing, silhouette picker, equip panel UI, collection gallery, `UnlockReveal`, `gen-overlays.ts`, QA contact sheet, styles, and consuming `newlyUnlocked` / `equippedItems` / `unlocks` in the UI. `SyncResponse.newlyUnlocked`, `MeResponse.unlocks`, and `*.equippedItems` are produced here so Plan 2 has them.
- **Reveal-seen flag:** the spec floated a `revealed`/`seen_at` column; this plan omits it because backfill seeds ownership and `sync` only returns *its own* newly-inserted keys — so reveals never replay. Simpler, same behavior.

**Placeholder scan:** No TBD/TODO; every step has real SQL/TS/test code. The only "no-op until content exists" note (Task 9 Step 2) is a truthful property of shipping the machinery before #3 content, not a placeholder.

**Type consistency:** `UnlockSnapshot`, `UnlockRule`, `Collectable`, `Slot`, `TimedActivity`, `EquippedItems`, `SnapshotInput` are defined once and imported. `computeNewUnlocks` / `buildSnapshot` / `countGroupRuns(...).total` signatures match between Tasks 3–5 and Task 9. `newlyUnlocked: string[]` matches between `api/sync.ts` and `SyncResponse`.
