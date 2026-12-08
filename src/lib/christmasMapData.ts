import {
  SNOW_GRID_CELL,
  SNOW_GRID_COLS,
  SNOW_GRID_ROWS,
  SNOW_TERRAIN_RLE,
} from "./christmasTerrainMask";
import {
  DEFAULT_SANTA_DIALOG,
  SANTA_COOLDOWN_STEP_MS,
  SANTA_DIALOG_CATEGORIES,
  SANTA_TAPS_PER_CATEGORY,
  advanceSantaMoodOnTap,
  coolDownSantaMood,
  createInitialSantaMood,
  normalizeSantaDialogMap,
  type SantaDialogCategory,
  type SantaDialogMap,
  type SantaMoodState,
} from "../../shared/santa-dialog";

export {
  DEFAULT_SANTA_DIALOG,
  SANTA_COOLDOWN_STEP_MS,
  SANTA_DIALOG_CATEGORIES,
  SANTA_TAPS_PER_CATEGORY,
  advanceSantaMoodOnTap,
  coolDownSantaMood,
  createInitialSantaMood,
  normalizeSantaDialogMap,
  type SantaDialogCategory,
  type SantaDialogMap,
  type SantaMoodState,
};

export const MAP_WIDTH = 1448;
export const MAP_HEIGHT = 1086;

export type BulbColor = "red" | "green" | "gold" | "ice";

export interface ChristmasStructureLights {
  id: string;
  label: string;
  bulbs: readonly (readonly [number, number])[];
}

export interface BuildingLightBulb {
  x: number;
  y: number;
  color: BulbColor;
  phase: number;
  structureId: string;
}

/**
 * Pixel-accurate Middle-earth architectural Christmas light strings placed
 * along actual houses, Hobbit holes, castle spires, towers, ruins, and bridges
 * (never circular rings around route milestone markers).
 */
export const CHRISTMAS_LIGHT_STRUCTURES: readonly ChristmasStructureLights[] = [
  {
    id: "bag-end",
    label: "Bag End",
    bulbs: [
      [150, 305], [161, 299], [173, 294], [186, 290], [199, 290], [212, 294], [224, 299], [235, 305],
      [178, 311], [187, 303], [196, 300], [206, 303], [214, 311],
      [143, 344], [160, 353], [177, 357], [195, 359], [213, 356], [231, 349], [247, 342],
    ],
  },
  {
    id: "shire-cottage",
    label: "Shire Hobbit Hole",
    bulbs: [
      [276, 215], [283, 211], [290, 210], [297, 212], [303, 216],
    ],
  },
  {
    id: "rivendell",
    label: "Rivendell Castle & Bridge",
    bulbs: [
      [457, 226], [449, 243], [456, 245], [463, 243],
      [493, 198], [483, 216], [492, 218], [501, 216],
      [466, 258], [475, 254], [484, 258],
      [508, 226], [518, 222], [528, 222], [536, 226],
      [513, 267], [523, 253], [533, 267],
      [551, 202], [540, 223], [549, 225], [558, 223],
      [578, 231], [569, 248], [576, 250], [584, 248],
      [563, 272], [573, 272],
      [513, 326], [522, 323], [531, 323], [539, 326],
    ],
  },
  {
    id: "moria-arch",
    label: "Doors of Durin",
    bulbs: [
      [704, 300], [709, 290], [717, 282], [728, 277], [739, 279], [748, 286], [756, 297],
    ],
  },
  {
    id: "lothlorien-pavilion",
    label: "Lothlorien Pavilion",
    bulbs: [
      [856, 399], [846, 419], [856, 421], [866, 419],
      [881, 444], [892, 445], [904, 445], [915, 445],
    ],
  },
  {
    id: "sw-tower",
    label: "Western Watchtower",
    bulbs: [
      [395, 588], [402, 588], [409, 588], [416, 588], [422, 588],
      [404, 608], [406, 623],
    ],
  },
  {
    id: "south-ruin",
    label: "Southern Stone Ruin",
    bulbs: [
      [713, 777], [721, 771], [728, 766], [736, 771], [743, 777],
      [713, 798], [728, 797], [743, 798],
    ],
  },
  {
    id: "minas-tirith",
    label: "Minas Tirith Citadel",
    bulbs: [
      [1029, 616], [1024, 636], [1035, 636],
      [1004, 661], [1016, 663], [1030, 662], [1044, 663], [1056, 661],
      [985, 681], [998, 686], [1014, 688], [1030, 688], [1046, 688], [1062, 685], [1076, 681],
      [958, 702], [980, 706], [1004, 709], [1030, 710], [1056, 709], [1080, 706], [1102, 702],
      [932, 718], [948, 730], [968, 738], [988, 742], [1010, 743], [1032, 743], [1054, 742], [1076, 737], [1096, 729], [1114, 716], [1126, 704],
    ],
  },
  {
    id: "black-gate",
    label: "The Black Gate Fortress",
    bulbs: [
      [1213, 624], [1197, 659], [1209, 660], [1221, 659],
      [1259, 625], [1270, 628], [1281, 625],
      [1247, 655], [1258, 646], [1270, 639], [1282, 646], [1293, 655],
      [1247, 667], [1259, 667], [1270, 667], [1281, 667], [1293, 667],
      [1327, 626], [1313, 659], [1325, 660], [1337, 659],
    ],
  },
];

const BULB_PALETTE: readonly BulbColor[] = ["red", "green", "gold", "ice"];

export const CHRISTMAS_LIGHT_BULBS: readonly BuildingLightBulb[] = CHRISTMAS_LIGHT_STRUCTURES.flatMap(
  (structure) =>
    structure.bulbs.map(([x, y], index) => ({
      x,
      y,
      color: BULB_PALETTE[index % BULB_PALETTE.length],
      phase: index % 4,
      structureId: structure.id,
    }))
);

export type SnowTerrainKind = 1 | 2 | 3 | 4 | 5;

export interface SnowTerrainCell {
  x: number;
  y: number;
  size: number;
  kind: SnowTerrainKind;
  threshold: number;
  fill: string;
}

function hashCell(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) & 0xffff) / 65535;
}

function coarseSnowNoise(gx: number, gy: number): number {
  const step = 20;
  const bx = Math.floor(gx / step);
  const by = Math.floor(gy / step);
  const fx = (gx % step) / step;
  const fy = (gy % step) / step;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const v00 = hashCell(bx, by);
  const v10 = hashCell(bx + 1, by);
  const v01 = hashCell(bx, by + 1);
  const v11 = hashCell(bx + 1, by + 1);
  const top = v00 + (v10 - v00) * sx;
  const bot = v01 + (v11 - v01) * sx;
  return top + (bot - top) * sy;
}

function snowFillForCell(
  kind: SnowTerrainKind,
  h: number,
  peakProx: number
): string {
  if (kind === 1) {
    return h > 0.4 ? "rgba(255, 255, 255, 0.89)" : "rgba(238, 248, 255, 0.81)";
  }
  if (kind === 5) {
    // Crisp bright roof, battlement, and Hobbit-dome snow caps distinct from ground & clean walls
    return h > 0.2 ? "rgba(255, 255, 255, 0.94)" : "rgba(242, 250, 255, 0.88)";
  }
  if (kind === 3) {
    // Crisp snow resting atop upper tree crowns & sunlit boughs above clean dark undersides & trunks
    return h > 0.25 ? "rgba(255, 255, 255, 0.92)" : "rgba(236, 247, 255, 0.83)";
  }
  if (peakProx < 0.35) {
    return h > 0.35 ? "rgba(236, 247, 255, 0.74)" : "rgba(218, 236, 251, 0.65)";
  }
  return h > 0.4 ? "rgba(220, 238, 253, 0.66)" : "rgba(206, 228, 247, 0.56)";
}

let cachedSnowCells: readonly SnowTerrainCell[] | null = null;

/**
 * Decodes the RLE Middle-earth terrain mask into sorted progressive snow cells:
 * mountain peaks first, radiating organically down slopes into roof/tree caps and
 * ground/valleys (zero rectangular box seams) while keeping seas, rivers,
 * Mordor/Mount Doom, plaques, building walls, tree trunks, and route clear.
 */
export function getSnowTerrainCells(): readonly SnowTerrainCell[] {
  if (cachedSnowCells) return cachedSnowCells;
  const totalCells = SNOW_GRID_COLS * SNOW_GRID_ROWS;
  const grid = new Uint8Array(totalCells);
  const peakDist = new Uint16Array(totalCells);
  peakDist.fill(999);

  let idx = 0;
  let run = 0;

  for (let i = 0; i < SNOW_TERRAIN_RLE.length; i++) {
    const code = SNOW_TERRAIN_RLE.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      run = run * 10 + (code - 48);
      continue;
    }
    const count = run > 0 ? run : 1;
    run = 0;
    const val = code - 97;
    if (val >= 1 && val <= 5) {
      const limit = Math.min(totalCells, idx + count);
      for (let cellIndex = idx; cellIndex < limit; cellIndex++) {
        grid[cellIndex] = val;
        if (val === 1) peakDist[cellIndex] = 0;
      }
    }
    idx += count;
  }

  // Two-pass Manhattan distance transform from snowy peaks (kind === 1)
  for (let gy = 0; gy < SNOW_GRID_ROWS; gy++) {
    const rowOff = gy * SNOW_GRID_COLS;
    for (let gx = 0; gx < SNOW_GRID_COLS; gx++) {
      const i = rowOff + gx;
      let d = peakDist[i];
      if (gx > 0 && peakDist[i - 1] + 1 < d) d = peakDist[i - 1] + 1;
      if (gy > 0 && peakDist[i - SNOW_GRID_COLS] + 1 < d) d = peakDist[i - SNOW_GRID_COLS] + 1;
      peakDist[i] = d;
    }
  }
  for (let gy = SNOW_GRID_ROWS - 1; gy >= 0; gy--) {
    const rowOff = gy * SNOW_GRID_COLS;
    for (let gx = SNOW_GRID_COLS - 1; gx >= 0; gx--) {
      const i = rowOff + gx;
      let d = peakDist[i];
      if (gx + 1 < SNOW_GRID_COLS && peakDist[i + 1] + 1 < d) d = peakDist[i + 1] + 1;
      if (gy + 1 < SNOW_GRID_ROWS && peakDist[i + SNOW_GRID_COLS] + 1 < d) {
        d = peakDist[i + SNOW_GRID_COLS] + 1;
      }
      peakDist[i] = d;
    }
  }

  const cells: SnowTerrainCell[] = [];
  for (let gy = 0; gy < SNOW_GRID_ROWS; gy++) {
    const rowOff = gy * SNOW_GRID_COLS;
    for (let gx = 0; gx < SNOW_GRID_COLS; gx++) {
      const cellIndex = rowOff + gx;
      const val = grid[cellIndex];
      if (val < 1 || val > 5) continue;
      const kind = val as SnowTerrainKind;
      const h = hashCell(gx, gy);
      const spatialNoise = coarseSnowNoise(gx, gy);
      const cluster =
        kind === 3 || kind === 5
          ? spatialNoise * 0.92 + h * 0.08
          : spatialNoise * 0.78 + h * 0.22;
      const peakProx = Math.min(1, peakDist[cellIndex] / 36);
      let threshold: number;
      if (kind === 1) {
        threshold = 0.01 + cluster * 0.22;
      } else if (kind === 5) {
        threshold = 0.1 + peakProx * 0.24 + cluster * 0.36;
      } else if (kind === 3) {
        const canopyCluster = coarseSnowNoise(gx, gy) * 0.88 + h * 0.12;
        threshold = 0.15 + peakProx * 0.16 + canopyCluster * 0.45;
      } else {
        threshold = 0.12 + peakProx * 0.36 + cluster * 0.50;
      }
      cells.push({
        x: gx * SNOW_GRID_CELL,
        y: gy * SNOW_GRID_CELL,
        size: SNOW_GRID_CELL,
        kind,
        threshold: Math.min(1, Math.max(0.01, threshold)),
        fill: snowFillForCell(kind, h, peakProx),
      });
    }
  }

  cells.sort((a, b) => a.threshold - b.threshold);
  // Quantile-normalize thresholds after organic peak-distance sorting so each
  // 1/25 Advent day (Dec 1..25) adds an even ~4% layer of snow across Middle-earth.
  const totalSorted = cells.length;
  for (let i = 0; i < totalSorted; i++) {
    cells[i].threshold = (i + 1) / totalSorted;
  }
  cachedSnowCells = cells;
  return cachedSnowCells;
}

export const SNOW_ACCUMULATION_DURATION_MS = 30_000;
export const CHRISTMAS_ADVENT_DAYS = 25;

function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Holiday season identifier so December and the following January share the
 * same season key (maintaining full Dec 25+ coverage until the season ends).
 */
export function getAdventSeasonKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  return String(now.getMonth() === 0 ? year - 1 : year);
}

/**
 * Returns daily snow coverage target in [0, 1]:
 * - Dec 1..25: day / 25 (1/25 more each day)
 * - Dec 25..31 & January: 1 (full 25/25 snow until the season ends)
 * - Feb..Nov: 0
 */
export function computeAdventSnowTarget(now: Date = new Date()): number {
  const month = now.getMonth();
  if (month === 11) {
    const day = Math.min(CHRISTMAS_ADVENT_DAYS, Math.max(1, now.getDate()));
    return day / CHRISTMAS_ADVENT_DAYS;
  }
  if (month === 0) {
    return 1;
  }
  return 0;
}

/**
 * Interpolates from a user's last-seen checkpoint up to today's target over
 * SNOW_ACCUMULATION_DURATION_MS (30s). Reduced motion jumps directly to target.
 */
export function computeSnowCatchUpProgress(
  startFraction: number,
  targetFraction: number,
  elapsedMs: number,
  reducedMotion: boolean
): number {
  const target = clampFraction(targetFraction);
  const start = Math.min(target, clampFraction(startFraction));
  if (reducedMotion || start >= target) return target;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return start;
  const ratio = Math.min(1, elapsedMs / SNOW_ACCUMULATION_DURATION_MS);
  return start + (target - start) * ratio;
}

export function visibleSnowCells(progress: number): readonly SnowTerrainCell[] {
  const cells = getSnowTerrainCells();
  if (progress <= 0) return [];
  if (progress >= 1) return cells;
  let lo = 0;
  let hi = cells.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cells[mid].threshold <= progress) lo = mid + 1;
    else hi = mid;
  }
  return cells.slice(0, lo);
}

export interface MapSnowflake {
  x: number;
  y: number;
  size: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
}

export const MAP_SNOWFLAKE_COUNT = 320;

export function createMapSnowflakes(): MapSnowflake[] {
  const flakes: MapSnowflake[] = [];
  for (let i = 0; i < MAP_SNOWFLAKE_COUNT; i++) {
    const r1 = ((i * 9301 + 49297) % 233280) / 233280;
    const r2 = ((i * 4391 + 17389) % 233280) / 233280;
    const r3 = ((i * 7919 + 104729) % 233280) / 233280;
    flakes.push({
      x: r1 * MAP_WIDTH,
      y: r2 * MAP_HEIGHT,
      size: i % 3 === 0 ? 4 : 3,
      vy: 26 + r3 * 28,
      swayAmp: 6 + r1 * 10,
      swayFreq: 0.7 + r2 * 0.9,
      phase: r3 * Math.PI * 2,
      alpha: 0.62 + r2 * 0.34,
    });
  }
  return flakes;
}

export interface SantaTourStop {
  structureId: string;
  label: string;
  x: number;
  y: number;
}

export interface SantaPose {
  x: number;
  y: number;
  facingLeft: boolean;
}

export const SANTA_MAP_WIDTH = 86;
export const SANTA_MAP_HEIGHT = 26;
export const SANTA_TOUR_DURATION_MS = 45_000;
export const SANTA_DIALOG_DURATION_MS = 3400;

/**
 * Closed Middle-earth tour hovering cleanly over every structure on the map
 * (fly-over path without landing yet).
 */
export const SANTA_TOUR_STOPS: readonly SantaTourStop[] = [
  { structureId: "bag-end", label: "Bag End", x: 196, y: 282 },
  { structureId: "shire-cottage", label: "Shire Hobbit Hole", x: 290, y: 192 },
  { structureId: "rivendell", label: "Rivendell", x: 522, y: 192 },
  { structureId: "moria-arch", label: "Doors of Durin", x: 730, y: 262 },
  { structureId: "lothlorien-pavilion", label: "Lothlorien", x: 876, y: 390 },
  { structureId: "minas-tirith", label: "Minas Tirith", x: 1030, y: 604 },
  { structureId: "black-gate", label: "The Black Gate", x: 1270, y: 602 },
  { structureId: "south-ruin", label: "Southern Stone Ruin", x: 728, y: 748 },
  { structureId: "sw-tower", label: "Western Watchtower", x: 409, y: 568 },
];

// In-memory per-app-open mood & tap counter (intentionally NOT persisted in
// localStorage so Santa resets cleanly the next time the user opens the app).
let santaSessionMood: SantaMoodState = createInitialSantaMood();

export function nextSantaSessionDialog(
  dialog: SantaDialogMap = DEFAULT_SANTA_DIALOG,
  nowMs: number = Date.now(),
  rng: () => number = Math.random
): { text: string; category: SantaDialogCategory; tapsInCategory: number } {
  const normalized = normalizeSantaDialogMap(dialog);
  const res = advanceSantaMoodOnTap(santaSessionMood, normalized, nowMs, rng);
  santaSessionMood = res.state;
  return {
    text: res.text,
    category: res.category,
    tapsInCategory: res.state.tapsInCategory,
  };
}

export function nextSantaSessionDialogLine(
  dialog: SantaDialogMap = DEFAULT_SANTA_DIALOG,
  nowMs: number = Date.now(),
  rng: () => number = Math.random
): string {
  return nextSantaSessionDialog(dialog, nowMs, rng).text;
}

export function getSantaSessionCategory(nowMs: number = Date.now()): SantaDialogCategory {
  santaSessionMood = coolDownSantaMood(santaSessionMood, nowMs);
  return SANTA_DIALOG_CATEGORIES[santaSessionMood.categoryIndex];
}

export function resetSantaSessionDialog(): void {
  santaSessionMood = createInitialSantaMood();
}

interface TourPoint {
  x: number;
  y: number;
}

interface TourSample extends TourPoint {
  cumLen: number;
}

function lerpPoint(a: TourPoint, b: TourPoint, ta: number, tb: number, t: number): TourPoint {
  const denom = tb - ta || 1;
  const w1 = (tb - t) / denom;
  const w2 = (t - ta) / denom;
  return { x: a.x * w1 + b.x * w2, y: a.y * w1 + b.y * w2 };
}

function catmullRomStep(tPrev: number, a: TourPoint, b: TourPoint): number {
  return tPrev + Math.pow(Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1e-3), 0.5);
}

function buildSantaTourSamples(stops: readonly SantaTourStop[], stepsPerSeg = 20): {
  samples: TourSample[];
  totalLength: number;
} {
  const n = stops.length;
  const raw: TourPoint[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = stops[(i - 1 + n) % n];
    const p1 = stops[i];
    const p2 = stops[(i + 1) % n];
    const p3 = stops[(i + 2) % n];
    const t0 = 0;
    const t1 = catmullRomStep(t0, p0, p1);
    const t2 = catmullRomStep(t1, p1, p2);
    const t3 = catmullRomStep(t2, p2, p3);
    for (let s = 0; s < stepsPerSeg; s++) {
      const u = s / stepsPerSeg;
      const t = t1 + u * (t2 - t1);
      const a1 = lerpPoint(p0, p1, t0, t1, t);
      const a2 = lerpPoint(p1, p2, t1, t2, t);
      const a3 = lerpPoint(p2, p3, t2, t3, t);
      const b1 = lerpPoint(a1, a2, t0, t2, t);
      const b2 = lerpPoint(a2, a3, t1, t3, t);
      raw.push(lerpPoint(b1, b2, t1, t2, t));
    }
  }
  raw.push({ x: stops[0].x, y: stops[0].y });

  const samples: TourSample[] = [];
  let cumLen = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) {
      cumLen += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    samples.push({ x: raw[i].x, y: raw[i].y, cumLen });
  }
  return { samples, totalLength: cumLen };
}

const SANTA_TOUR = buildSantaTourSamples(SANTA_TOUR_STOPS);

export function computeSantaPose(elapsedMs: number, reducedMotion: boolean): SantaPose {
  if (reducedMotion || !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return {
      x: SANTA_TOUR_STOPS[0].x,
      y: SANTA_TOUR_STOPS[0].y,
      facingLeft: false,
    };
  }
  const wrappedMs = ((elapsedMs % SANTA_TOUR_DURATION_MS) + SANTA_TOUR_DURATION_MS) % SANTA_TOUR_DURATION_MS;
  const targetLen = (wrappedMs / SANTA_TOUR_DURATION_MS) * SANTA_TOUR.totalLength;
  const { samples } = SANTA_TOUR;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].cumLen <= targetLen) lo = mid;
    else hi = mid;
  }

  const s0 = samples[lo];
  const s1 = samples[Math.min(lo + 1, samples.length - 1)];
  const segLen = s1.cumLen - s0.cumLen || 1;
  const frac = Math.min(1, Math.max(0, (targetLen - s0.cumLen) / segLen));
  const x = s0.x + (s1.x - s0.x) * frac;
  const baseY = s0.y + (s1.y - s0.y) * frac;
  const bobY = Math.sin(elapsedMs * 0.004) * 2.5;
  return {
    x,
    y: baseY + bobY,
    facingLeft: s1.x - s0.x < 0,
  };
}
