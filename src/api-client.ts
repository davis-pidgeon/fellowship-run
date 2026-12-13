import type { CharacterKey, FellowshipBadge } from "../shared/types";
import type { SantaDialogMap } from "../shared/santa-dialog";
import { encodeOAuthState } from "../shared/oauth-state";

export interface RunStats {
  runs: number;
  longestMiles: number;
  avgMiles: number;
  avgPaceSecPerMile: number | null;
  weekStreak: number;
  mostCommonActivity: string | null;
}
export interface RecentActivity {
  name: string;
  date: string;
}
export type EquippedItems = Record<string, string>; // slot -> collectable key
export type UnlockProgressMap = Record<string, { current: number; target: number }>;
export interface Member {
  id: string;
  displayName: string;
  chosenCharacter: CharacterKey | null;
  color: string | null;
  totalMiles: number;
  thisWeekMiles?: number; // miles logged in the current week (present for fellowship members)
  openedQuests: string[];
  stats: RunStats;
  activities: RecentActivity[];
  fellowshipName?: string; // shown on the player card; the fellowship the card is viewed within
  equippedItems: EquippedItems;
}
export interface FellowshipSummary {
  id: string;
  name: string;
}
export interface LoginFellowshipOption {
  id: string;
  name: string;
  stravaClientId: string | null;
}
export interface MeResponse {
  user: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    chosenCharacter: CharacterKey | null;
    color: string | null;
    totalMiles: number;
    equippedItems: EquippedItems;
    pushEnabled?: boolean;
    releasePushEnabled?: boolean;
    seenReleaseIds?: string[];
    stravaClientId?: string | null;
  };
  isAdmin: boolean;
  fellowships: FellowshipSummary[];
  fellowship: FellowshipSummary;
  members: Member[];
  fellowshipMiles: number;
  openedQuests: string[];
  notifiedAchievements: string[];
  weeklyBadges: { week_start: string }[];
  unlocks: string[];
  unseenUnlocks?: string[];
  unlockProgress?: UnlockProgressMap;
  santaDialog?: SantaDialogMap;
}
export interface Ghost {
  userId: string;
  fellowshipId: string;
  fellowshipName: string;
  displayName: string;
  chosenCharacter: CharacterKey | null;
  color: string | null;
  totalMiles: number;
  stats: Member["stats"];
  openedQuests: string[];
  equippedItems: EquippedItems;
}
export interface RankingRow {
  id: string; name: string; pooledMiles: number; memberCount: number;
  weekPooled: number; weekPerCapita: number; isProgressLeader: boolean;
}
export interface GlobalResponse {
  user: MeResponse["user"];
  isAdmin: boolean;
  fellowships: FellowshipSummary[];
  global: true;
  ghosts: Ghost[];
  rankings: RankingRow[];
  unlocks: string[];
  unseenUnlocks?: string[];
  unlockProgress?: UnlockProgressMap;
  santaDialog?: SantaDialogMap;
}
export interface SyncResponse {
  importedCount: number;
  totalMiles: number;
  fellowshipMiles: number;
  newBadges: FellowshipBadge[];
  newlyUnlocked: string[]; // collectable keys unlocked this sync (Plan 2 reveals them)
}
export interface AdminFellowship {
  id: string;
  name: string;
  startDate: string;
  allowedActivityTypes: string[];
  activityMultipliers: Record<string, number>;
  inviteToken: string;
  hasCustomStravaApp: boolean;
  memberCount: number;
}
export interface AdminUser {
  id: string;
  displayName: string;
  fellowships: FellowshipSummary[];
}
export interface ReleasePushStatus {
  ok: boolean;
  releaseId?: string;
  title?: string;
  body?: string;
  dryRun?: boolean;
  alreadySent?: boolean;
  sentAt?: string | null;
  recipientCount?: number;
  eligibleUserCount?: number;
  sent?: number;
  pruned?: number;
  error?: string;
}
export interface SantaDialogConfig {
  categories: SantaDialogMap;
  updatedAt: string | null;
  isCustom: boolean;
}
export interface FellowshipCardData {
  fellowship: { id: string; name: string };
  standing: { pooledMiles: number; progressPct: number; totalMiles: number; memberCount: number };
  weeklyBadges: { week_start: string; scope: "global_pooled" | "global_percapita"; metric_value: number }[];
  landmarks: { all: { id: string; name: string; miles: number }[]; reached: string[] };
  members: { id: string; displayName: string; chosenCharacter: string | null; color: string | null; totalMiles: number; lastWeekMiles: number }[];
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json() as Promise<T>;
}

export function stravaAuthUrl(
  clientId?: string | null,
  inviteToken?: string,
  standalone = false,
  loginTarget?: { loginFellowshipId?: string; loginClientId?: string }
): string {
  const params = new URLSearchParams({
    client_id: clientId ?? import.meta.env.VITE_STRAVA_CLIENT_ID,
    redirect_uri: import.meta.env.VITE_STRAVA_REDIRECT_URI,
    response_type: "code",
    scope: "activity:read",
    approval_prompt: "auto",
  });
  const state = encodeOAuthState({
    inviteToken,
    loginFellowshipId: loginTarget?.loginFellowshipId,
    loginClientId: loginTarget?.loginClientId,
    standalone,
  });
  if (state) params.set("state", state);
  return `https://www.strava.com/oauth/authorize?${params.toString()}`;
}

export const api = {
  me: (fellowshipId?: string) =>
    fetch(`/api/me${fellowshipId ? `?fellowshipId=${encodeURIComponent(fellowshipId)}` : ""}`, { credentials: "include" })
      .then((r) => (r.status === 401 ? null : json<MeResponse>(r))),
  meGlobal: () =>
    fetch("/api/me?view=global", { credentials: "include" }).then((r) => (r.status === 401 ? null : json<GlobalResponse>(r))),
  sync: (fellowshipId: string) =>
    fetch(`/api/sync?fellowshipId=${encodeURIComponent(fellowshipId)}`, { method: "POST", credentials: "include" }).then(json<SyncResponse>),
  questOpen: (questId: string, fellowshipId: string) =>
    fetch("/api/quest-open", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questId, fellowshipId }),
    }).then(json<{ openedQuests: string[] }>),
  achievementsSeen: (ids: string[], fellowshipId: string) =>
    fetch("/api/achievements-seen", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, fellowshipId }),
    }).then(json<{ notifiedAchievements: string[] }>),
  chooseCharacter: (character: CharacterKey, color: string) =>
    fetch("/api/character", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ character, color }),
    }).then(json<{ ok: true; equippedItems?: EquippedItems }>),
  checkInvite: (token: string) =>
    fetch(`/api/invite?token=${encodeURIComponent(token)}`).then(json<{ valid: boolean; fellowshipName?: string; stravaClientId: string | null }>),
  loginOptions: () =>
    fetch("/api/invite?login=1").then(json<{ fellowships: LoginFellowshipOption[] }>),
  logout: () => fetch("/api/auth/logout", { method: "POST", credentials: "include" }),
  claimHandoff: (token: string) =>
    fetch("/api/me?kind=claim", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).then(json<{ ok: true }>),

  adminListFellowships: () => fetch("/api/admin/fellowships", { credentials: "include" }).then(json<{ fellowships: AdminFellowship[] }>),
  adminCreateFellowship: (body: { name: string; startDate: string; allowedActivityTypes: string[]; activityMultipliers?: Record<string, number>; stravaClientId?: string; stravaClientSecret?: string }) =>
    fetch("/api/admin/fellowships", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).then(json<{ id: string; inviteToken: string }>),
  adminUpdateFellowship: (body: { id: string; name?: string; startDate?: string; allowedActivityTypes?: string[]; activityMultipliers?: Record<string, number>; stravaClientId?: string; stravaClientSecret?: string }) =>
    fetch("/api/admin/fellowships", {
      method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).then(json<{ ok: true }>),
  adminListMembers: () => fetch("/api/admin/members", { credentials: "include" }).then(json<{ users: AdminUser[] }>),
  adminAddMember: (userId: string, fellowshipId: string) =>
    fetch("/api/admin/members", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, fellowshipId }),
    }).then(json<{ ok: true }>),
  adminRemoveMember: (userId: string, fellowshipId: string) =>
    fetch("/api/admin/members", {
      method: "DELETE", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, fellowshipId }),
    }).then(json<{ ok: true }>),
  adminReleasePushStatus: (releaseId?: string) =>
    fetch(
      `/api/admin/members?kind=release-push${releaseId ? `&releaseId=${encodeURIComponent(releaseId)}` : ""}`,
      { credentials: "include" }
    ).then(json<ReleasePushStatus>),
  adminSendReleasePush: async (opts: { releaseId?: string; dryRun?: boolean; force?: boolean } = {}): Promise<ReleasePushStatus> => {
    const res = await fetch("/api/admin/members?kind=release-push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(opts),
    });
    const data = await res.json().catch(() => ({})) as ReleasePushStatus;
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  adminGetSantaDialog: () =>
    fetch("/api/admin/members?kind=santa-dialog", { credentials: "include" }).then(json<SantaDialogConfig>),
  adminSaveSantaDialog: async (categories: SantaDialogMap): Promise<SantaDialogConfig> => {
    const res = await fetch("/api/admin/members?kind=santa-dialog", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categories }),
    });
    const data = await res.json().catch(() => ({})) as SantaDialogConfig & { error?: string };
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  adminResetSantaDialog: async (): Promise<SantaDialogConfig> => {
    const res = await fetch("/api/admin/members?kind=santa-dialog", {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json().catch(() => ({})) as SantaDialogConfig & { error?: string };
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },

  fellowship: (fellowshipId: string) =>
    fetch(`/api/fellowship?fellowshipId=${encodeURIComponent(fellowshipId)}`, { credentials: "include" }).then(json<FellowshipCardData>),

  setLoadout: (equippedItems: EquippedItems) =>
    fetch("/api/character?kind=loadout", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ equippedItems }),
    }).then(json<{ equippedItems: EquippedItems }>),

  pushStatus: () =>
    fetch("/api/me?kind=push", { credentials: "include" }).then(
      json<{ enabled: boolean; releasePushEnabled?: boolean; subscriptionCount: number }>
    ),
  savePushSubscription: (subscription: PushSubscriptionJSON | null, enabled = true) =>
    fetch("/api/me?kind=push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription ? { subscription, enabled } : { enabled }),
    }).then(json<{ enabled: boolean; releasePushEnabled?: boolean; subscriptionCount: number }>),
  setReleasePushPreference: (releasePushEnabled: boolean) =>
    fetch("/api/me?kind=push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ releasePushEnabled }),
    }).then(json<{ enabled: boolean; releasePushEnabled: boolean; subscriptionCount: number }>),
  removePushSubscription: (endpoint?: string) =>
    fetch("/api/me?kind=push", {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    }).then(json<{ enabled: boolean; releasePushEnabled?: boolean; subscriptionCount: number }>),
  markReleasesSeen: (releaseIds?: string[]) =>
    fetch("/api/me?kind=release-seen", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(releaseIds ? { releaseIds } : {}),
    }).then(json<{ seenReleaseIds: string[] }>),
  markUnlocksSeen: (keys: string[]) =>
    fetch("/api/me?kind=unlock-seen", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys }),
    }).then(json<{ ok: true; keys: string[] }>),
  sendTestPush: async (): Promise<{ ok: true; sent: number }> => {
    const res = await fetch("/api/me?kind=push", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    const data = await res.json().catch(() => ({})) as { ok?: boolean; sent?: number; error?: string };
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return { ok: true, sent: data.sent ?? 1 };
  },
  previewLoginStatus: () =>
    fetch("/api/me?kind=preview-login", { credentials: "include" }).then(json<{ enabled: boolean }>),
  previewLogin: () =>
    fetch("/api/me?kind=preview-login", {
      method: "POST",
      credentials: "include",
    }).then(json<{ ok: true; displayName: string }>),
};
