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
    id: "2026-12-31-new-years-edition",
    date: "2026-12-31",
    title: "New Year's Edition & City Fireworks",
    summary:
      "Ring in the New Year across Middle-earth with sparkler loading rings, pixel fireworks launching above every city, winter snow still blanketing the realm, and permanent keepsake status for December gear.",
    highlights: [
      "Pixel Fireworks Over Every City: Staggered Peony, Willow, and Double Starburst pixel fireworks now burst above all 9 Middle-earth cities and landmarks (toggleable anytime in Settings → Events).",
      "Winter Snow Stays for January: Snow-blanketed mountains, roofs, and falling snowflakes stay active through January while Santa's sleigh and Christmas building lights pack away until next December.",
      "New Year's Sparkler Loading & Keepsake Gear: A champagne-gold sparkler loading ring welcomes you in, and everyone who unlocked December's Christmas gear keeps it permanently wearable across all 11 heroes while unowned December items retire.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-31-new-years-edition-fireworks.png",
        alt: "Pixel fireworks bursting over Minas Tirith and The Black Gate on snowy Middle-earth",
        caption: "Pixel fireworks above Minas Tirith and The Black Gate with winter snow",
      },
      {
        src: "/releases/2026-12-31-new-years-edition-loading.png",
        alt: "New Year's Edition champagne-gold, ivory, ice-blue, and silver pixel sparkler loading ring",
        caption: "New Year's Edition sparkler loading screen",
      },
    ],
    pushTitle: "🎆 New Year's Edition Is Live!",
    pushBody:
      "Pixel fireworks are bursting over every Middle-earth city with winter snow!",
  },
  {
    id: "2026-12-31-universal-weapons-p1",
    date: "2026-12-31",
    title: "Universal Blades & Elven Bow",
    summary:
      "All 11 Fellowship heroes can now wield Sting, Andúril, and the Elven Bow—mix and match legendary weapons with any cloak, armor, helm, or accessory!",
    highlights: [
      "Universal Weapon Gear: Equip Sting, Andúril, or the Elven Bow on any of the 11 heroes inside Gear Up → Weapon (30 new pixel-art overlays, 33/33 across all three weapons).",
      "Hand-Locked Pixel Craft: Every blade and bowstring is an AI-edited overlay anchored directly over each hero's hanging fist with zero double hands, clean z-order layering, and strictly 2 hands total.",
      "Seamless Hero Switching: Equipped Sting, Andúril, or Elven Bow carry over when switching heroes in Gear Up while preserving each hero's classic signature defaults.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-31-universal-weapons-gimli.png",
        alt: "Gimli wielding Andúril with Dwarven Helm and Lórien Elven Cloak in Gear Up Weapon view",
        caption: "Gimli wielding Andúril with 4 Weapon items available",
      },
      {
        src: "/releases/2026-12-31-universal-weapons-eowyn.png",
        alt: "Éowyn wielding the Elven Bow with Rohan Helm and Lórien Elven Cloak in Gear Up Weapon view",
        caption: "Éowyn wielding the Elven Bow with non-signature staff & axe coming soon",
      },
    ],
    pushTitle: "⚔️ Universal Blades & Elven Bow!",
    pushBody:
      "All 11 heroes can now wield Sting, Andúril, and the Elven Bow in Gear Up!",
  },
  {
    id: "2026-12-24-universal-accessories",
    date: "2026-12-24",
    title: "Universal Accessories: Ring, Pack & Horn",
    summary:
      "All 11 Fellowship heroes can now equip The One Ring, Sam's Pack, and the Horn of Gondor—stack them cleanly with any cloak, armor, helm, or weapon!",
    highlights: [
      "Universal Accessory Gear: Equip The One Ring, Sam's Pack, or the Horn of Gondor on any of the 11 heroes inside Gear Up → Acc. (30 new pixel-art overlays, 33/33 base Accessory + 11/11 Rudolph's Red Nose = 44/44 total).",
      "Clean Z-Order Layering: Chains, bedroll straps, and diagonal leather baldrics layer crisply over cloaks and armor while keeping faces, beards, hair, and both hands untouched.",
      "Seamless Hero Switching: Equipped accessories carry over when you switch heroes in Gear Up while preserving each hero's signature defaults.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-24-universal-accessories-gandalf.png",
        alt: "Gandalf wearing The One Ring, Grey Wizard Cloak, and Gandalf's Staff in Gear Up Acc. view",
        caption: "Gandalf wearing The One Ring with all 4 Accessory items enabled",
      },
      {
        src: "/releases/2026-12-24-universal-accessories-aragorn.png",
        alt: "Aragorn wearing Sam's Pack, Gondor Mail, Rohan Helm, and Andúril in Gear Up Acc. view",
        caption: "Aragorn sporting Sam's Pack stacked over Gondor Mail & Rohan Helm",
      },
    ],
    pushTitle: "💍 Universal Accessories Are Live!",
    pushBody:
      "All 11 heroes can now equip The One Ring, Sam's Pack, and the Horn of Gondor in Gear Up!",
  },
  {
    id: "2026-12-19-universal-heads",
    date: "2026-12-19",
    title: "Universal Helms & Hats",
    summary:
      "All 11 Fellowship heroes can now wear the Grey Wizard Hat, Dwarven Helm, and Rohan Helm—mix and match headpieces with any cloak or armor!",
    highlights: [
      "Universal Head Gear: Equip the Grey Wizard Hat, Dwarven Helm, or Rohan Helm on any of the 11 heroes inside Gear Up → Head (30 new pixel-art overlays, 33/33 total base Head combos).",
      "Cloak & Armor Layering: Headpieces sit cleanly above each hero's eyes, beard, and hair and layer crisply over Elven Cloak, Gondor Mail, and Grey Wizard Cloak.",
      "Seamless Hero Switching: Equipped hats and helms carry over when you switch heroes in Gear Up while preserving each hero's classic signature defaults.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-19-universal-heads-gimli.png",
        alt: "Gimli wearing Grey Wizard Hat and Lórien Elven Cloak in Gear Up Head view",
        caption: "Gimli sporting the Grey Wizard Hat over his Elven Cloak",
      },
      {
        src: "/releases/2026-12-19-universal-heads-arwen.png",
        alt: "Arwen wearing Rohan Helm and Lórien Elven Cloak in Gear Up Head view",
        caption: "Arwen wearing the Rohan Helm with all 4 Head items enabled",
      },
    ],
    pushTitle: "🪖 Universal Helms & Hats Are Live!",
    pushBody:
      "All 11 heroes can now wear the Grey Wizard Hat, Dwarven Helm, and Rohan Helm in Gear Up!",
  },
  {
    id: "2026-12-17-holiday-wearables-hud",
    date: "2026-12-17",
    title: "Holiday Wearables & Compact Compass HUD",
    summary:
      "Unlock festive holiday gear as you log December miles, enjoy a sleek circular Compass HUD on the map, and sign in seamlessly across custom Fellowships.",
    highlights: [
      "Holiday Wearables & Unlock Reveals: Earn Rudolph's Red Nose (1 mi), Santa's Hat (12 mi), Santa's Coat (25 mi), and Candy Cane (50 mi) across all 11 heroes with December progress tracking in Gear Up and Armory filters.",
      "Compact Compass HUD: A 64 × 64 px Gold-Bezel Compass Ring keeps your map uncluttered while cycling between You and Team progress—tap it to expand or tap the map to collapse.",
      "Fellowship-Aware Strava Login: Pick your Fellowship right on the login screen so custom-app runners connect cleanly without hitting Strava's athlete cap.",
    ],
    screenshots: [
      {
        src: "/releases/2026-12-17-holiday-wearables.png",
        alt: "Holiday Wearables inside Your Journey Armory Seasonal filter",
        caption: "Unlock Rudolph's Nose, Santa's Hat & Coat, and Candy Cane with December miles",
      },
      {
        src: "/releases/2026-12-17-compass-hud.png",
        alt: "Middle-earth map with the compact 64x64 px Gold-Bezel Compass HUD",
        caption: "Compact 64 × 64 px Gold-Bezel Compass HUD on holiday-lit Middle-earth",
      },
    ],
    pushTitle: "🎅 Holiday Wearables & Compass HUD!",
    pushBody:
      "Unlock Rudolph's Nose, Santa's Hat & Coat, and Candy Cane with December miles, plus a new circular map HUD!",
  },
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
