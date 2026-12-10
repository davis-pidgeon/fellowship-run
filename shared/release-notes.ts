export interface ReleaseNoteScreenshot {
  src: string;
  alt: string;
  caption?: string;
}

export interface ReleaseNoteEntry {
  id: string;
  date: string;
  title: string;
  summary: string;
  highlights: string[];
  screenshots?: ReleaseNoteScreenshot[];
  pushTitle: string;
  pushBody: string;
}

/**
 * Code-backed release notes catalog, ordered newest-first.
 * Keeping entries in the repo avoids extra Vercel serverless functions (12/12 cap)
 * and lets Stage QA verify screenshots alongside the build.
 */
export const RELEASE_NOTES: ReleaseNoteEntry[] = [
  {
    id: "2026-12-08-christmas-edition",
    date: "2026-12-08",
    title: "Christmas Edition & Event Mode",
    summary:
      "Celebrate the holidays across Middle-earth with festive loading lights, twinkling houses & castles, Dec 1–25 daily Advent snow buildup, Santa's sleigh, and an Events toggle in Settings.",
    highlights: [
      "Holiday-Lit Middle-earth: Twinkling pixel Christmas lights along Bag End, Rivendell castle & bridge, watchtowers, Minas Tirith, and the Black Gate.",
      "Advent Snow (Dec 1–25) & Touring Santa: Map snow grows 1/25 each day until full coverage on Christmas Day (catching up smoothly over 30s from your last visit) while Santa's map-locked sleigh visits every landmark—tap him for randomized festive-to-grumpy chat that cools down over time!",
      "Christmas Lights Loader & Settings → Events: Chasing holiday lights on startup with an Event Effects switch in Settings to toggle seasonal themes anytime.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-08-christmas-map.png",
        alt: "Middle-earth map with holiday-lit castles, accumulating snow, and flying Santa",
        caption: "Holiday lights on Middle-earth castles & houses with accumulating snow",
      },
      {
        src: "/releases/2026-12-08-christmas-events.png",
        alt: "Events toggle inside Settings",
        caption: "Toggle Event Effects anytime under Settings → Events",
      },
    ],
    pushTitle: "🎄 Christmas Edition in Fellowship Run!",
    pushBody: "Holiday lights on Middle-earth houses & castles, accumulating snow, and Santa's sleigh are live!",
  },
  {
    id: "2026-12-next-release",
    date: "2026-12-05",
    title: "Universal Cloaks, Armor & What's New",
    summary:
      "All 11 heroes can now wear every cloak and Gondor mail in the Armory, plus a new What's New inbox inside Settings.",
    highlights: [
      "Universal Body Gear: Lórien Elven Cloak, Gondor Mail, and Grey Wizard Cloak fit every hero across all races.",
      "What's New Inbox: Browse recent features, summaries, and tap-to-enlarge screenshots from Settings.",
      "Opt-In Release Alerts: Enable \"Release notes & new features\" in Settings → Notifications to get notified when big updates ship.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-next-whats-new.png",
        alt: "What's New inbox inside Settings",
        caption: "Browse release highlights & screenshots from Settings",
      },
      {
        src: "/releases/2026-12-next-universal-cloaks.png",
        alt: "Universal Body cloaks and armor on Gimli",
        caption: "Every hero can wear Elven Cloak, Gondor Mail & Grey Cloak",
      },
    ],
    pushTitle: "📜 New in Fellowship Run!",
    pushBody: "Universal Cloaks & Armor + the new What's New inbox are live. Tap to check it out!",
  },
  {
    id: "2026-12-03-pwa-gear",
    date: "2026-12-03",
    title: "Collectables, Gear Up & Standalone App",
    summary:
      "Customize your hero with wearable pixel-art gear, install Fellowship Run to your Home Screen, and sync Strava runs automatically.",
    highlights: [
      "Gear Up & Collectables: 11 heroes, signature weapons, helms, cloaks, and milestone unlocks.",
      "Home Screen App & Push Alerts: Full-screen iPhone & Android PWA with Lord of the Rings push notifications.",
      "Auto Strava Sync: Runs sync automatically via Strava webhooks and nightly catch-ups.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-03-gear-up.png",
        alt: "Gear Up player-card customizer",
        caption: "Equip signature gear on your Fellowship player card",
      },
      {
        src: "/releases/2026-12-03-pwa-push.png",
        alt: "Settings push notification controls",
        caption: "Opt-in run, milestone, weekly award & release alerts",
      },
    ],
    pushTitle: "⚔️ Collectables, Gear Up & Auto Strava Sync",
    pushBody: "Customize your hero, add Fellowship Run to your Home Screen, and sync runs automatically.",
  },
];

export function getReleaseById(
  releaseId: string,
  entries: readonly ReleaseNoteEntry[] = RELEASE_NOTES
): ReleaseNoteEntry | undefined {
  return entries.find((entry) => entry.id === releaseId);
}

export function getLatestRelease(
  entries: readonly ReleaseNoteEntry[] = RELEASE_NOTES
): ReleaseNoteEntry | undefined {
  return entries[0];
}

export function getUnreadReleaseIds(
  seenIds: readonly string[] | null | undefined,
  entries: readonly ReleaseNoteEntry[] = RELEASE_NOTES
): string[] {
  const seen = new Set(seenIds ?? []);
  return entries.filter((entry) => !seen.has(entry.id)).map((entry) => entry.id);
}

export function hasUnreadReleases(
  seenIds: readonly string[] | null | undefined,
  entries: readonly ReleaseNoteEntry[] = RELEASE_NOTES
): boolean {
  return getUnreadReleaseIds(seenIds, entries).length > 0;
}

export function mergeSeenReleaseIds(
  existing: readonly string[] | null | undefined,
  requestedIds?: readonly string[] | null,
  entries: readonly ReleaseNoteEntry[] = RELEASE_NOTES
): string[] {
  const validIds = new Set(entries.map((entry) => entry.id));
  const toAdd =
    requestedIds != null
      ? requestedIds.filter((id) => validIds.has(id))
      : entries.map((entry) => entry.id);
  const merged = new Set<string>(existing ?? []);
  for (const id of toAdd) {
    merged.add(id);
  }
  return [...merged];
}
