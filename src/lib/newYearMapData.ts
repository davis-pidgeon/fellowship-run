import { MAP_HEIGHT, MAP_WIDTH } from "./christmasMapData";

export type FireworkStyle = "peony" | "willow" | "double-starburst";

export interface FireworkSite {
  id: string;
  label: string;
  tier: "grand" | "standard" | "accent";
  x: number;
  y: number;
  launchY: number;
  scale: number;
  periodMs: number;
  phaseOffsetMs: number;
  style: FireworkStyle;
  palette: readonly [string, string, string];
}

export interface FireworkPixelSample {
  x: number;
  y: number;
  size: number;
  color: string;
  alpha: number;
  siteId: string;
}

export interface FireworkFrame {
  pixels: FireworkPixelSample[];
}

const PALETTES = {
  champagneIce: ["#fffbeb", "#facc15", "#7dd3fc"] as const,
  goldRose: ["#fef9c3", "#fde047", "#fb7185"] as const,
  ivoryEmerald: ["#fffbeb", "#fde68a", "#6ee7b7"] as const,
  silverBlue: ["#f8fafc", "#bae6fd", "#38bdf8"] as const,
  goldViolet: ["#fef3c7", "#fbbf24", "#c4b5fd"] as const,
};

/**
 * Sky-anchored firework sites above all 9 Middle-earth structures/cities,
 * positioned clear of landmark plaques (Shire, Rivendell, Lothlorien, Rauros Falls)
 * and golden route trail orbs.
 */
export const NEW_YEAR_FIREWORK_SITES: readonly FireworkSite[] = [
  {
    id: "minas-tirith",
    label: "Minas Tirith",
    tier: "grand",
    x: 1062,
    y: 556,
    launchY: 616,
    scale: 1.35,
    periodMs: 4200,
    phaseOffsetMs: 0,
    style: "double-starburst",
    palette: PALETTES.champagneIce,
  },
  {
    id: "rivendell",
    label: "Rivendell",
    tier: "grand",
    x: 522,
    y: 112,
    launchY: 148,
    scale: 1.3,
    periodMs: 4500,
    phaseOffsetMs: 900,
    style: "peony",
    palette: PALETTES.goldRose,
  },
  {
    id: "black-gate",
    label: "The Black Gate",
    tier: "grand",
    x: 1270,
    y: 560,
    launchY: 620,
    scale: 1.35,
    periodMs: 4600,
    phaseOffsetMs: 1850,
    style: "willow",
    palette: PALETTES.ivoryEmerald,
  },
  {
    id: "bag-end",
    label: "Bag End",
    tier: "standard",
    x: 192,
    y: 204,
    launchY: 238,
    scale: 1.05,
    periodMs: 4400,
    phaseOffsetMs: 2650,
    style: "peony",
    palette: PALETTES.goldRose,
  },
  {
    id: "moria-arch",
    label: "Doors of Durin",
    tier: "standard",
    x: 730,
    y: 222,
    launchY: 274,
    scale: 1.05,
    periodMs: 4700,
    phaseOffsetMs: 3400,
    style: "double-starburst",
    palette: PALETTES.silverBlue,
  },
  {
    id: "lothlorien-pavilion",
    label: "Lothlorien",
    tier: "standard",
    x: 904,
    y: 288,
    launchY: 326,
    scale: 1.05,
    periodMs: 4300,
    phaseOffsetMs: 1400,
    style: "willow",
    palette: PALETTES.champagneIce,
  },
  {
    id: "shire-cottage",
    label: "Shire Hobbit Hole",
    tier: "accent",
    x: 292,
    y: 162,
    launchY: 204,
    scale: 0.85,
    periodMs: 4900,
    phaseOffsetMs: 2200,
    style: "peony",
    palette: PALETTES.goldViolet,
  },
  {
    id: "sw-tower",
    label: "Western Watchtower",
    tier: "accent",
    x: 409,
    y: 536,
    launchY: 584,
    scale: 0.85,
    periodMs: 4800,
    phaseOffsetMs: 3900,
    style: "willow",
    palette: PALETTES.silverBlue,
  },
  {
    id: "south-ruin",
    label: "Southern Stone Ruin",
    tier: "accent",
    x: 728,
    y: 712,
    launchY: 764,
    scale: 0.9,
    periodMs: 4600,
    phaseOffsetMs: 550,
    style: "double-starburst",
    palette: PALETTES.ivoryEmerald,
  },
];

function snapPixel(val: number): number {
  return Math.round(val / 2) * 2;
}

function clampCoord(val: number, max: number): number {
  return Math.min(max - 4, Math.max(2, val));
}

function siteHash(siteIndex: number, sparkIndex: number): number {
  let n = (Math.imul(siteIndex + 17, 374761393) ^ Math.imul(sparkIndex + 31, 668265263)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) & 0xffff) / 65535;
}

function sampleSingleSite(
  site: FireworkSite,
  siteIndex: number,
  phase: number,
  pixels: FireworkPixelSample[]
): void {
  // 0.00..0.22: rising rocket trail
  if (phase < 0.22) {
    const rise = phase / 0.22;
    const eased = 1 - Math.pow(1 - rise, 2);
    const ry = site.launchY + (site.y - site.launchY) * eased;
    for (let t = 0; t < 4; t++) {
      const trailY = ry + t * 5;
      if (trailY > site.launchY) continue;
      pixels.push({
        x: clampCoord(snapPixel(site.x + (t % 2 === 0 ? 0 : (siteIndex % 2 === 0 ? -1 : 1))), MAP_WIDTH),
        y: clampCoord(snapPixel(trailY), MAP_HEIGHT),
        size: t === 0 ? 3 : 2,
        color: t === 0 ? site.palette[0] : site.palette[1],
        alpha: Math.max(0.25, 1 - t * 0.24),
        siteId: site.id,
      });
    }
    return;
  }

  // 0.22..0.74: burst expansion + sparkle fade
  if (phase >= 0.74) return;

  const burstT = (phase - 0.22) / 0.52; // 0..1
  const expand = 1 - Math.pow(1 - burstT, 2.2);
  const baseFade = burstT < 0.65 ? 1 : Math.max(0, 1 - (burstT - 0.65) / 0.35);

  // Brief bright pixel core flash right after detonation
  if (burstT < 0.16) {
    pixels.push({
      x: clampCoord(snapPixel(site.x - 1), MAP_WIDTH),
      y: clampCoord(snapPixel(site.y - 1), MAP_HEIGHT),
      size: 4,
      color: "#ffffff",
      alpha: 0.95 * (1 - burstT / 0.16),
      siteId: site.id,
    });
  }

  const rayCount = site.tier === "grand" ? 16 : site.tier === "standard" ? 12 : 10;
  const maxRadius = 26 * site.scale;
  const gravity = site.style === "willow" ? 20 : 10;

  for (let i = 0; i < rayCount; i++) {
    const jitterAngle = (siteHash(siteIndex, i) - 0.5) * 0.14;
    const angle = (i / rayCount) * Math.PI * 2 + jitterAngle;
    const speedJitter = 0.82 + siteHash(siteIndex, i + 100) * 0.32;
    const r = maxRadius * expand * speedJitter;
    const px = site.x + Math.cos(angle) * r;
    const py = site.y + Math.sin(angle) * r + gravity * burstT * burstT;

    const twinkle = burstT > 0.45 && ((i + Math.floor(burstT * 18)) % 3 === 0) ? 0.45 : 1;
    const alpha = Math.min(1, baseFade * twinkle);
    if (alpha <= 0.08) continue;

    const color = i % 3 === 0 ? site.palette[0] : i % 2 === 0 ? site.palette[1] : site.palette[2];
    pixels.push({
      x: clampCoord(snapPixel(px), MAP_WIDTH),
      y: clampCoord(snapPixel(py), MAP_HEIGHT),
      size: site.tier === "grand" && burstT < 0.45 ? 3 : 2,
      color,
      alpha,
      siteId: site.id,
    });

    // Willow/double-starburst add either trailing tail embers or an inner contrasting ring
    if (site.style === "willow" && burstT > 0.12) {
      const tailR = Math.max(0, r * 0.72);
      const tx = site.x + Math.cos(angle) * tailR;
      const ty = site.y + Math.sin(angle) * tailR + gravity * Math.max(0, burstT - 0.08) ** 2;
      pixels.push({
        x: clampCoord(snapPixel(tx), MAP_WIDTH),
        y: clampCoord(snapPixel(ty), MAP_HEIGHT),
        size: 2,
        color: site.palette[1],
        alpha: alpha * 0.65,
        siteId: site.id,
      });
    } else if (site.style === "double-starburst" && i % 2 === 0) {
      const innerR = r * 0.54;
      const ix = site.x + Math.cos(angle + 0.18) * innerR;
      const iy = site.y + Math.sin(angle + 0.18) * innerR + gravity * 0.6 * burstT * burstT;
      pixels.push({
        x: clampCoord(snapPixel(ix), MAP_WIDTH),
        y: clampCoord(snapPixel(iy), MAP_HEIGHT),
        size: 2,
        color: site.palette[2],
        alpha: alpha * 0.9,
        siteId: site.id,
      });
    }
  }
}

/**
 * Pure deterministic pixel-firework sampler so both the canvas loop and unit
 * tests share exact sky coordinates, staggered phases, and reduced-motion blooms.
 */
export function sampleFireworkFrame(
  sites: readonly FireworkSite[],
  elapsedMs: number,
  reducedMotion: boolean
): FireworkFrame {
  const pixels: FireworkPixelSample[] = [];
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 0;

  if (reducedMotion) {
    // Frozen celebratory blooms over major cities when reduced motion is preferred
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i];
      if (site.tier === "accent") continue;
      sampleSingleSite(site, i, 0.36, pixels);
    }
    return { pixels };
  }

  for (let i = 0; i < sites.length; i++) {
    const site = sites[i];
    const phase = ((safeElapsed + site.phaseOffsetMs) % site.periodMs) / site.periodMs;
    sampleSingleSite(site, i, phase, pixels);
  }
  return { pixels };
}
