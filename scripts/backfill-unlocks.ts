// scripts/backfill-unlocks.ts
// One-time: seed user_unlocks so existing users already OWN everything they've
// earned (no "lost progress" on launch, and no reveal storm on next sync).
// Run: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/backfill-unlocks.ts
import { createClient } from "@supabase/supabase-js";
import { buildSnapshot, computeNewUnlocks, arcsCompleted } from "../shared/unlocks.js";
import { countGroupRuns, type TimedActivity } from "../shared/group-run.js";
import { defaultLoadoutFor } from "../shared/collectables.js";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

function isLoadoutEmpty(equipped: unknown): boolean {
  if (!equipped || typeof equipped !== "object" || Array.isArray(equipped)) return true;
  return Object.keys(equipped).length === 0;
}

async function main() {
  const { data: users } = await db.from("users").select("id, opened_quests, chosen_character, equipped_items");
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

    const timed = (r: any, uid: string): TimedActivity => ({
      userId: r.user_id ?? uid, sportType: r.sport_type, start: Date.parse(r.run_date),
      durationSec: r.moving_seconds ?? 0, athleteCount: r.athlete_count ?? 1,
    });
    // .total ignores the second arg (it counts athleteCount>1); pass [] to avoid fetching co-member activities.
    // TODO(plan2): confirmed group-runs would need co-member activities.
    const groupRunCount = countGroupRuns(
      lifetime.map((r) => timed({ ...r, user_id: u.id }, u.id)),
      [],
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

    if (u.chosen_character && isLoadoutEmpty(u.equipped_items)) {
      const defaults = defaultLoadoutFor(u.chosen_character);
      if (Object.keys(defaults).length > 0) {
        await db.from("users").update({ equipped_items: defaults }).eq("id", u.id);
        console.log(`user ${u.id}: defaulted equipped_items for ${u.chosen_character} (${JSON.stringify(defaults)})`);
      }
    }
  }
  console.log("backfill complete");
}
main().catch((e) => { console.error(e); process.exit(1); });
