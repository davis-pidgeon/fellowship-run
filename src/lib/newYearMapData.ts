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
  goldCrimson: ["#fef08a", "#f59e0b", "#ef4444"] as const,
  amberViolet: ["#fde047", "#f97316", "#9333ea"] as const,
  emeraldCyan: ["#fef9c3", "#10b981", "#0284c7"] as const,
  sapphireRose: ["#e0f2fe", "#2563eb", "#e11d48"] as const,
  goldMagenta: ["#fffbeb", "#eab308", "#db2777"] as const,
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
    scale: 1.4,
    periodMs: 3800,
    phaseOffsetMs: 0,
    style: "double-starburst",
    palette: PALETTES.goldCrimson,
  },
  {
    id: "rivendell",
    label: "Rivendell",
    tier: "grand",
    x: 522,
    y: 112,
    launchY: 148,
    scale: 1.35,
    periodMs: 4000,
    phaseOffsetMs: 650,
    style: "peony",
    palette: PALETTES.sapphireRose,
  },
  {
    id: "black-gate",
    label: "The Black Gate",
    tier: "grand",
    x: 1270,
    y: 560,
    launchY: 620,
    scale: 1.4,
    periodMs: 4100,
    phaseOffsetMs: 1400,
    style: "willow",
    palette: PALETTES.emeraldCyan,
  },
  {
    id: "bag-end",
    label: "Bag End",
    tier: "standard",
    x: 192,
    y: 204,
    launchY: 238,
    scale: 1.12,
    periodMs: 3900,
    phaseOffsetMs: 2100,
    style: "peony",
    palette: PALETTES.goldMagenta,
  },
  {
    id: "moria-arch",
    label: "Doors of Durin",
    tier: "standard",
    x: 730,
    y: 222,
    launchY: 274,
    scale: 1.12,
    periodMs: 4200,
    phaseOffsetMs: 2750,
    style: "double-starburst",
    palette: PALETTES.sapphireRose,
  },
  {
    id: "lothlorien-pavilion",
    label: "Lothlorien",
    tier: "standard",
    x: 904,
    y: 288,
    launchY: 326,
    scale: 1.12,
    periodMs: 3850,
    phaseOffsetMs: 1050,
    style: "willow",
    palette: PALETTES.goldCrimson,
  },
  {
    id: "shire-cottage",
    label: "Shire Hobbit Hole",
    tier: "accent",
    x: 292,
    y: 162,
    launchY: 204,
    scale: 0.95,
    periodMs: 4300,
    phaseOffsetMs: 1750,
    style: "peony",
    palette: PALETTES.amberViolet,
  },
  {
    id: "sw-tower",
    label: "Western Watchtower",
    tier: "accent",
    x: 409,
    y: 536,
    launchY: 584,
    scale: 0.95,
    periodMs: 4200,
    phaseOffsetMs: 3200,
    style: "willow",
    palette: PALETTES.emeraldCyan,
  },
  {
    id: "south-ruin",
    label: "Southern Stone Ruin",
    tier: "accent",
    x: 728,
    y: 712,
    launchY: 764,
    scale: 1.0,
    periodMs: 4050,
    phaseOffsetMs: 450,
    style: "double-starburst",
    palette: PALETTES.goldMagenta,
  },
];

function snapPixel(val: number): number {
  return Math.round(val / 2) * 2;
}

function clampCoord(val: number, max: number): number {
  return Math.min(max - 6, Math.max(2, val));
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
  // 0.00..0.18: rising rocket trail
  if (phase < 0.18) {
    const rise = phase / 0.18;
    const eased = 1 - Math.pow(1 - rise, 2);
    const ry = site.launchY + (site.y - site.launchY) * eased;
    for (let t = 0; t < 5; t++) {
      const trailY = ry + t * 5;
      if (trailY > site.launchY) continue;
      pixels.push({
        x: clampCoord(snapPixel(site.x + (t % 2 === 0 ? 0 : (siteIndex % 2 === 0 ? -2 : 2))), MAP_WIDTH),
        y: clampCoord(snapPixel(trailY), MAP_HEIGHT),
        size: t === 0 ? 4 : 3,
        color: t === 0 ? site.palette[0] : site.palette[1],
        alpha: Math.max(0.35, 1 - t * 0.18),
        siteId: site.id,
      });
    }
    return;
  }

  // 0.18..0.82: vivid pixel burst + trailing embers
  if (phase >= 0.82) return;

  const burstT = (phase - 0.18) / 0.64; // 0..1
  const expand = 1 - Math.pow(1 - burstT, 2.2);
  const baseFade = burstT < 0.68 ? 1 : Math.max(0, 1 - (burstT - 0.68) / 0.32);

  // Bright core flash right after detonation
  if (burstT < 0.2) {
    pixels.push({
      x: clampCoord(snapPixel(site.x - 2), MAP_WIDTH),
      y: clampCoord(snapPixel(site.y - 2), MAP_HEIGHT),
      size: 6,
      color: "#fffbeb",
      alpha: 0.98 * (1 - burstT / 0.2),
      siteId: site.id,
    });
  }

  const rayCount = site.tier === "grand" ? 16 : site.tier === "standard" ? 12 : 10;
  const maxRadius = 38 * site.scale;
  const gravity = site.style === "willow" ? 24 : 12;

  for (let i = 0; i < rayCount; i++) {
    const jitterAngle = (siteHash(siteIndex, i) - 0.5) * 0.14;
    const angle = (i / rayCount) * Math.PI * 2 + jitterAngle;
    const speedJitter = 0.84 + siteHash(siteIndex, i + 100) * 0.3;
    const r = maxRadius * expand * speedJitter;
    const px = site.x + Math.cos(angle) * r;
    const py = site.y + Math.sin(angle) * r + gravity * burstT * burstT;

    const twinkle = burstT > 0.58 && ((i + Math.floor(burstT * 18)) % 3 === 0) ? 0.55 : 1;
    const alpha = Math.min(1, baseFade * twinkle);
    if (alpha <= 0.1) continue;

    const color = i % 3 === 0 ? site.palette[0] : i % 2 === 0 ? site.palette[1] : site.palette[2];
    const sparkSize = site.tier === "grand" && burstT < 0.6 ? 4 : 3;

    // Bright tip pixel
    pixels.push({
      x: clampCoord(snapPixel(px), MAP_WIDTH),
      y: clampCoord(snapPixel(py), MAP_HEIGHT),
      size: sparkSize,
      color,
      alpha,
      siteId: site.id,
    });

    // Radiating spoke trail pixels so every burst reads immediately as a connected firework bloom
    const trailSteps = site.style === "willow" ? [0.78, 0.56, 0.36] : [0.74, 0.5];
    for (let ts = 0; ts < trailSteps.length; ts++) {
      if (burstT < 0.08 + ts * 0.06) continue;
      const frac = trailSteps[ts];
      const lagT = Math.max(0, burstT - (ts + 1) * 0.055);
      const tx = site.x + Math.cos(angle) * (r * frac);
      const ty = site.y + Math.sin(angle) * (r * frac) + gravity * lagT * lagT;
      pixels.push({
        x: clampCoord(snapPixel(tx), MAP_WIDTH),
        y: clampCoord(snapPixel(ty), MAP_HEIGHT),
        size: ts === 0 ? 3 : 2,
        color: ts === 0 ? site.palette[1] : site.palette[0],
        alpha: alpha * (0.82 - ts * 0.2),
        siteId: site.id,
      });
    }

    if (site.style === "double-starburst" && i % 2 === 0) {
      const innerR = r * 0.45;
      const ix = site.x + Math.cos(angle + 0.2) * innerR;
      const iy = site.y + Math.sin(angle + 0.2) * innerR + gravity * 0.5 * burstT * burstT;
      pixels.push({
        x: clampCoord(snapPixel(ix), MAP_WIDTH),
        y: clampCoord(snapPixel(iy), MAP_HEIGHT),
        size: 3,
        color: site.palette[2],
        alpha: alpha * 0.95,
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
