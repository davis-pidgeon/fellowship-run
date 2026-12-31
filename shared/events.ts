export type AppEventId = "christmas" | "new-year";

export interface AppEvent {
  id: AppEventId;
  name: string;
  badge: string;
  description: string;
  winterSnow?: boolean;
}

/**
 * Config-driven active event (not tied to calendar dates) so seasonal or
 * special events can be swapped in or retired cleanly with zero DB changes.
 */
export const ACTIVE_EVENT: AppEvent | null = {
  id: "new-year",
  name: "New Year's Edition",
  badge: "🎆 New Year's Edition",
  description: "Celebration loading sparklers, winter snow across Middle-earth, and pixel fireworks over every city.",
  winterSnow: true,
};

export function isEventActive(
  eventId: AppEventId,
  activeEvent: AppEvent | null = ACTIVE_EVENT
): boolean {
  return activeEvent?.id === eventId;
}

export function hasWinterSnow(activeEvent: AppEvent | null = ACTIVE_EVENT): boolean {
  return Boolean(activeEvent?.winterSnow);
}
