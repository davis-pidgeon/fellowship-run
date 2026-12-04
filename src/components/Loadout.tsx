import { useState } from "react";
import {
  itemsInSlot, isFreeCollectable, isItemWearableBy, type Slot, type Collectable,
} from "../../shared/collectables.js";
import type { EquippedItems } from "../api-client";

const SLOT_META: Record<Slot, { label: string; shortLabel: string }> = {
  weapon: { label: "Weapon", shortLabel: "Weapon" },
  head: { label: "Head", shortLabel: "Head" },
  body: { label: "Body", shortLabel: "Body" },
  accessory: { label: "Accessory", shortLabel: "Acc." },
  mount: { label: "Mount", shortLabel: "Mount" },
};

// Display order differs from SLOTS' z-order (which is render/layering order).
const DISPLAY_ORDER: Slot[] = ["weapon", "head", "body", "accessory", "mount"];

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
// slot filter pills + slot-grouped 2-column visual cards showing all owned
// base items (with non-signature items grayed out as "Coming soon").
export function Loadout({
  characterKey, equipped, unlocks, saving, onChange,
}: {
  characterKey: string | null;
  equipped: EquippedItems;
  unlocks: string[];
  saving: boolean;
  onChange: (next: EquippedItems) => void;
}) {
  const [slotFilter, setSlotFilter] = useState<"all" | Slot>("all");

  const ownedBySlot = DISPLAY_ORDER
    .map((slot) => {
      const owned = itemsInSlot(slot)
        .filter((c) => isFreeCollectable(c.key) || unlocks.includes(c.key))
        .sort((a, b) => Number(isItemWearableBy(characterKey, b.key)) - Number(isItemWearableBy(characterKey, a.key)));
      return { slot, items: owned };
    })
    .filter((group) => group.items.length > 0);

  const visibleGroups = slotFilter === "all"
    ? ownedBySlot
    : ownedBySlot.filter((group) => group.slot === slotFilter);

  const toggleItem = (slot: Slot, item: Collectable) => {
    if (saving || !isItemWearableBy(characterKey, item.key)) return;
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
          {ownedBySlot.map(({ slot }) => (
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
          const wearableCount = items.filter((item) => isItemWearableBy(characterKey, item.key)).length;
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
                  const wearable = isItemWearableBy(characterKey, item.key);
                  const isEquipped = wearable && equipped[slot] === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={
                        "loadout-card"
                        + (isEquipped ? " equipped" : "")
                        + (!wearable ? " coming-soon" : "")
                      }
                      disabled={saving || !wearable}
                      aria-pressed={wearable ? isEquipped : undefined}
                      aria-label={
                        wearable
                          ? `${item.name} (${SLOT_META[slot].label})${isEquipped ? ", equipped" : ""}`
                          : `${item.name} (${SLOT_META[slot].label}) — Coming soon`
                      }
                      onClick={() => toggleItem(slot, item)}
                    >
                      <span className="loadout-card-thumb">
                        <ItemIcon itemKey={item.key} />
                      </span>
                      <span className="loadout-card-body">
                        <span className="loadout-card-slot">{SLOT_META[slot].label}</span>
                        <span className="loadout-card-name">{item.name}</span>
                        <span className="loadout-card-status">
                          {!wearable ? "Coming soon" : isEquipped ? "✓ Equipped" : "Tap to equip"}
                        </span>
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
