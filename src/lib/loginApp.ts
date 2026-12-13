export const LOGIN_APP_STORAGE_KEY = "fr_login_app";

export interface RememberedLoginApp {
  stravaClientId: string | null;
  fellowshipId: string | null;
}

export interface FellowshipLoginCandidate {
  id: string;
  name: string;
  stravaClientId: string | null;
}

export function readRememberedLoginApp(): RememberedLoginApp | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LOGIN_APP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    const stravaClientId =
      typeof rec.stravaClientId === "string" && rec.stravaClientId.trim()
        ? rec.stravaClientId.trim()
        : null;
    const fellowshipId =
      typeof rec.fellowshipId === "string" && rec.fellowshipId.trim()
        ? rec.fellowshipId.trim()
        : null;
    if (!stravaClientId && !fellowshipId) return null;
    return { stravaClientId, fellowshipId };
  } catch {
    return null;
  }
}

export function writeRememberedLoginApp(entry: RememberedLoginApp): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(LOGIN_APP_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota / privacy-mode errors.
  }
}

export function matchRememberedFellowship<T extends FellowshipLoginCandidate>(
  saved: RememberedLoginApp,
  fellowships: readonly T[]
): T | null {
  if (saved.stravaClientId) {
    return (
      fellowships.find(
        (f) => f.id === saved.fellowshipId && f.stravaClientId === saved.stravaClientId
      ) ??
      fellowships.find((f) => f.stravaClientId === saved.stravaClientId) ??
      null
    );
  }
  return (
    fellowships.find((f) => f.id === saved.fellowshipId && !f.stravaClientId) ??
    fellowships.find((f) => !f.stravaClientId) ??
    null
  );
}
