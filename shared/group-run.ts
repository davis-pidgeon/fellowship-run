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
