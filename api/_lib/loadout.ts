import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./supabase.js";
import { readSessionUserId } from "./http.js";
import {
  SLOTS, collectableByKey, isFreeCollectable, isItemWearableBy,
  type Slot, type Collectable,
} from "../../shared/collectables.js";

export function validateLoadout(
  loadout: Record<string, string>,
  ownedKeys: string[],
  lookup: (key: string) => Collectable | undefined = collectableByKey,
  characterKey?: string | null,
  canWear: (characterKey: string | null | undefined, itemKey: string) => boolean = isItemWearableBy,
): { ok: true; clean: Record<string, string> } | { ok: false; error: string } {
  const owned = new Set(ownedKeys);
  const clean: Record<string, string> = {};
  for (const [slot, key] of Object.entries(loadout)) {
    if (!SLOTS.includes(slot as Slot)) return { ok: false, error: `bad slot ${slot}` };
    if (!key) continue; // "none" clears the slot
    const c = lookup(key);
    if (!c || c.kind !== "item") return { ok: false, error: `unknown item ${key}` };
    if (c.slot !== slot) return { ok: false, error: `${key} is not a ${slot}` };
    if (characterKey !== undefined) {
      if (!characterKey) return { ok: false, error: "choose a hero before equipping items" };
      if (!canWear(characterKey, key)) return { ok: false, error: `${key} is not wearable by ${characterKey}` };
    }
    if (!isFreeCollectable(key) && !owned.has(key)) return { ok: false, error: `not owned ${key}` };
    clean[slot] = key;
  }
  return { ok: true, clean };
}

export async function handleLoadout(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const userId = await readSessionUserId(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {};
  const equippedItems = body?.equippedItems;
  if (!equippedItems || typeof equippedItems !== "object" || Array.isArray(equippedItems)) {
    return res.status(400).json({ error: "invalid loadout" });
  }

  const db = getServiceClient();
  const [{ data: userRow }, { data: ownedRows }] = await Promise.all([
    db.from("users").select("chosen_character").eq("id", userId).maybeSingle(),
    db.from("user_unlocks").select("collectable_key").eq("user_id", userId),
  ]);
  const owned = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);

  const result = validateLoadout(
    equippedItems as Record<string, string>,
    owned,
    collectableByKey,
    userRow?.chosen_character ?? null,
  );
  if (!result.ok) return res.status(400).json({ error: result.error });

  await db.from("users").update({ equipped_items: result.clean }).eq("id", userId);
  return res.status(200).json({ equippedItems: result.clean });
}
