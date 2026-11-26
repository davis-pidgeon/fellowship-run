import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getServiceClient } from "./_lib/supabase.js";
import { readSessionUserId } from "./_lib/http.js";
import { handleLoadout } from "./_lib/loadout.js";
import { CHARACTERS, MARKER_COLORS } from "../shared/characters.js";
import type { CharacterKey } from "../shared/types.js";
import { collectableByKey, type Collectable } from "../shared/collectables.js";

const VALID = new Set(CHARACTERS.map((c) => c.key));
const VALID_COLORS = new Set(MARKER_COLORS.map((c) => c.hex));

export function isValidCharacter(key: string): key is CharacterKey {
  return VALID.has(key as CharacterKey);
}

export function isValidColor(hex: string): boolean {
  return VALID_COLORS.has(hex);
}

export function characterSelectable(
  character: string,
  ownedKeys: string[],
  lookup: (k: string) => Collectable | undefined = collectableByKey,
): boolean {
  return lookup(character)?.unlock.type === "free" || ownedKeys.includes(character);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {};
  if (req.query?.kind === "loadout" || body?.equippedItems !== undefined) {
    return handleLoadout(req, res);
  }
  const userId = await readSessionUserId(req);
  if (!userId) return res.status(401).json({ error: "unauthenticated" });

  const character = body?.character as string | undefined;
  if (!character || !isValidCharacter(character)) {
    return res.status(400).json({ error: "invalid character" });
  }

  const color = body?.color as string | undefined;
  if (!color || !isValidColor(color)) {
    return res.status(400).json({ error: "invalid color" });
  }

  const db = getServiceClient();

  const { data: ownedRows } = await db
    .from("user_unlocks")
    .select("collectable_key")
    .eq("user_id", userId);
  const owned = (ownedRows ?? []).map((r: { collectable_key: string }) => r.collectable_key);
  if (!characterSelectable(character, owned)) return res.status(403).json({ error: "locked" });

  await db.from("users").update({ chosen_character: character, color }).eq("id", userId);
  return res.status(200).json({ ok: true });
}
