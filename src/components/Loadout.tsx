import {
  itemsInSlot, itemsForCharacterInSlot, isFreeCollectable, collectableByKey, type Slot,
} from "../../shared/collectables.js";
import type { EquippedItems } from "../api-client";

const SLOT_LABELS: Record<Slot, string> = {
  weapon: "Weapon",
  head: "Head",
  body: "Body",
  accessory: "Accessory",
  mount: "Mount",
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

// Equip UI shown on your own player card: one row per gear slot, each with a
// chooser limited to signature items wearable by this hero (and owned).
export function Loadout({
  characterKey, equipped, unlocks, saving, onChange,
}: {
  characterKey: string | null;
  equipped: EquippedItems;
  unlocks: string[];
  saving: boolean;
  onChange: (next: EquippedItems) => void;
}) {
  const setSlot = (slot: Slot, key: string) => {
    const next = { ...equipped };
    if (key) next[slot] = key;
    else delete next[slot];
    onChange(next);
  };

  return (
    <div className="loadout">
      <p className="loadout-note">Signature hero gear — cross-hero outfits arrive in weekly updates.</p>
      {DISPLAY_ORDER.map((slot) => {
        const owned = itemsForCharacterInSlot(characterKey, slot)
          .filter((c) => isFreeCollectable(c.key) || unlocks.includes(c.key));
        const currentKey = equipped[slot] ?? "";
        const current = currentKey ? collectableByKey(currentKey) : undefined;

        if (slot === "mount" && itemsInSlot("mount").length === 0) {
          return (
            <div className="loadout-row" key={slot}>
              <span className="loadout-slot-label">{SLOT_LABELS[slot]}</span>
              <span className="loadout-empty">No rides yet</span>
            </div>
          );
        }

        const noneAllowed = owned.length === 0 && !currentKey;

        return (
          <div className="loadout-row" key={slot}>
            <span className="loadout-slot-label">{SLOT_LABELS[slot]}</span>
            <span className="loadout-current">
              {current ? (
                <>
                  <ItemIcon itemKey={current.key} />
                  {current.name}
                </>
              ) : (
                "None"
              )}
            </span>
            <select
              className="loadout-select"
              value={currentKey}
              disabled={saving || noneAllowed}
              aria-label={`${SLOT_LABELS[slot]} slot`}
              onChange={(e) => setSlot(slot, e.target.value)}
            >
              <option value="">{noneAllowed ? "None for this hero" : "None"}</option>
              {owned.map((c) => (
                <option key={c.key} value={c.key}>{c.name}</option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}
