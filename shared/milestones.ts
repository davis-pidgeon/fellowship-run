import type { Waypoint, Milestone } from "./types.js";

export function crossedLandmarks(
  oldMiles: number,
  newMiles: number,
  route: Waypoint[]
): Milestone[] {
  return route
    .filter(
      (w) =>
        w.isLandmark &&
        w.landmarkId &&
        w.message &&
        w.lore &&
        w.cumulativeMiles > oldMiles &&
        w.cumulativeMiles <= newMiles
    )
    .sort((a, b) => a.cumulativeMiles - b.cumulativeMiles)
    .map((w) => ({
      landmarkId: w.landmarkId as string,
      name: w.name,
      message: w.message as string,
      lore: w.lore as string,
      cumulativeMiles: w.cumulativeMiles,
    }));
}

/**
 * Returns the nearest landmark strictly ahead of `miles` along `route`, or `null`
 * once the final landmark has been reached.
 */
export function nextLandmark(
  miles: number,
  route: Waypoint[]
): { name: string; milesAway: number } | null {
  const ahead = route
    .filter((w) => w.isLandmark && w.cumulativeMiles > miles)
    .sort((a, b) => a.cumulativeMiles - b.cumulativeMiles)[0];
  if (!ahead) return null;
  return { name: ahead.name, milesAway: Math.round((ahead.cumulativeMiles - miles) * 10) / 10 };
}
