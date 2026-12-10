export type AppEventId = "christmas";

export interface AppEvent {
  id: AppEventId;
  name: string;
  badge: string;
  description: string;
}

/**
 * Config-driven active event (not tied to calendar dates) so seasonal or
 * special events can be swapped in or retired cleanly with zero DB changes.
 */
export const ACTIVE_EVENT: AppEvent | null = {
  id: "christmas",
  name: "Christmas Edition",
  badge: "🎄 Christmas Edition",
  description: "Festive loading lights, Dec 1–25 daily Advent snow buildup, lit houses & castles, and Santa sleigh.",
};

export function isEventActive(
  eventId: AppEventId,
  activeEvent: AppEvent | null = ACTIVE_EVENT
): boolean {
  return activeEvent?.id === eventId;
}
