import { useState } from "react";
import {
  itemsInSlot, isFreeCollectable, isItemWearableBy, unlockHint, type Slot, type Collectable,
} from "../../shared/collectables.js";
import { ACTIVE_EVENT, isEventActive, type AppEvent } from "../../shared/events.js";
import type { EquippedItems, UnlockProgressMap } from "../api-client";

const SLOT_META: Record<Slot, { label: string; shortLabel: string }> = {
  weapon: { label: "Weapon", shortLabel: "Weapon" },
  head: { label: "Head", shortLabel: "Head" },
  body: { label: "Body", shortLabel: "Body" },
  accessory: { label: "Accessory", shortLabel: "Acc." },
  mount: { label: "Mount", shortLabel: "Mount" },
};

// Display order differs from SLOTS' z-order (which is render/layering order).
const DISPLAY_ORDER: Slot[] = ["weapon", "head", "body", "accessory", "mount"];

function fmtMiles(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function ItemIcon({ itemKey }: { itemKey: string }) {
  return (
    <img
      className="loadout-icon"
      src={`/collectables/icons/${itemKey}.png`}
      alt=""
      onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
    />
  );
}

// Visual tap-to-toggle gear tray shown inside Gear Up mode on your player card:
// shows owned items plus locked items belonging to the currently active
// seasonal event (greyed out with lock + live progress), keeping non-event
// locked catalog items out of Gear Up to prevent clutter.
export function Loadout({
  characterKey, equipped, unlocks, unlockProgress, activeEvent = ACTIVE_EVENT, saving, onChange,
}: {
  characterKey: string | null;
  equipped: EquippedItems;
  unlocks: string[];
  unlockProgress?: UnlockProgressMap;
  activeEvent?: AppEvent | null;
  saving: boolean;
  onChange: (next: EquippedItems) => void;
}) {
  const [slotFilter, setSlotFilter] = useState<"all" | Slot>("all");

  const ownedOrActiveBySlot = DISPLAY_ORDER
    .map((slot) => {
      const visible = itemsInSlot(slot)
        .filter((c) => {
          const owned = isFreeCollectable(c.key) || unlocks.includes(c.key);
          if (owned) return true;
          return Boolean(c.eventId && isEventActive(c.eventId, activeEvent));
        })
        .sort((a, b) => {
          const aOwned = isFreeCollectable(a.key) || unlocks.includes(a.key);
          const bOwned = isFreeCollectable(b.key) || unlocks.includes(b.key);
          const aScore = aOwned ? (isItemWearableBy(characterKey, a.key) ? 2 : 0) : 1;
          const bScore = bOwned ? (isItemWearableBy(characterKey, b.key) ? 2 : 0) : 1;
          return bScore - aScore;
        });
      return { slot, items: visible };
    })
    .filter((group) => group.items.length > 0);

  const visibleGroups = slotFilter === "all"
    ? ownedOrActiveBySlot
    : ownedOrActiveBySlot.filter((group) => group.slot === slotFilter);

  const toggleItem = (slot: Slot, item: Collectable) => {
    const owned = isFreeCollectable(item.key) || unlocks.includes(item.key);
    if (saving || !owned || !isItemWearableBy(characterKey, item.key)) return;
    const next = { ...equipped };
    if (next[slot] === item.key) delete next[slot];
    else next[slot] = item.key;
    onChange(next);
  };

  return (
    <div className="loadout" aria-label="Gear customizer">
      <div className="loadout-toolbar">
        <span className="loadout-hint">Tap items to toggle on/off</span>
        <div className="loadout-filters" role="group" aria-label="Filter gear by slot">
          <button
            type="button"
            className={"loadout-filter-pill" + (slotFilter === "all" ? " active" : "")}
            aria-pressed={slotFilter === "all"}
            onClick={() => setSlotFilter("all")}
          >
            All
          </button>
          {ownedOrActiveBySlot.map(({ slot }) => (
            <button
              key={slot}
              type="button"
              className={"loadout-filter-pill" + (slotFilter === slot ? " active" : "")}
              aria-pressed={slotFilter === slot}
              onClick={() => setSlotFilter(slot)}
            >
              {SLOT_META[slot].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="loadout-groups">
        {visibleGroups.map(({ slot, items }) => {
          const wearableCount = items.filter((item) => {
            const owned = isFreeCollectable(item.key) || unlocks.includes(item.key);
            return owned && isItemWearableBy(characterKey, item.key);
          }).length;
          return (
            <section className="loadout-group" key={slot} aria-label={`${SLOT_META[slot].label} items`}>
              <div className="loadout-group-head">
                <span className="loadout-group-title">{SLOT_META[slot].label}</span>
                <span className="loadout-group-count">
                  {wearableCount > 0 ? `${wearableCount} available · ${items.length} total` : "Coming soon"}
                </span>
              </div>
              <div className="loadout-grid">
                {items.map((item) => {
                  const owned = isFreeCollectable(item.key) || unlocks.includes(item.key);
                  const wearable = isItemWearableBy(characterKey, item.key);
                  const locked = !owned;
                  const canEquip = owned && wearable;
                  const isEquipped = canEquip && equipped[slot] === item.key;
                  const progress = locked ? unlockProgress?.[item.key] : undefined;
                  const hint = unlockHint(item.unlock);
                  const pct = progress && progress.target > 0
                    ? Math.min(100, Math.round((progress.current / progress.target) * 100))
                    : 0;
                  const statusLabel = locked
                    ? (progress
                        ? `${hint} (${fmtMiles(Math.min(progress.current, progress.target))} / ${fmtMiles(progress.target)} mi)`
                        : hint || "Locked")
                    : !wearable
                      ? "Coming soon"
                      : isEquipped
                        ? "✓ Equipped"
                        : "Tap to equip";

                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={
                        "loadout-card"
                        + (isEquipped ? " equipped" : "")
                        + (locked ? " locked" : !wearable ? " coming-soon" : "")
                      }
                      disabled={saving || !canEquip}
                      aria-pressed={canEquip ? isEquipped : undefined}
                      aria-label={
                        locked
                          ? `${item.name} (${SLOT_META[slot].label}) — Locked: ${statusLabel}`
                          : wearable
                            ? `${item.name} (${SLOT_META[slot].label})${isEquipped ? ", equipped" : ""}`
                            : `${item.name} (${SLOT_META[slot].label}) — Coming soon`
                      }
                      onClick={() => toggleItem(slot, item)}
                    >
                      <span className="loadout-card-thumb">
                        <ItemIcon itemKey={item.key} />
                        {locked && <span className="loadout-lock" aria-hidden="true">🔒</span>}
                      </span>
                      <span className="loadout-card-body">
                        <span className="loadout-card-slot">{SLOT_META[slot].label}</span>
                        <span className="loadout-card-name">{item.name}</span>
                        <span className="loadout-card-status">{statusLabel}</span>
                        {locked && progress && (
                          <span className="loadout-progress-track" aria-hidden="true">
                            <span className="loadout-progress-fill" style={{ width: `${pct}%` }} />
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
