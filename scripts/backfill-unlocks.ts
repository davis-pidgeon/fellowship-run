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
