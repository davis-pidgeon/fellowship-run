import { describe, expect, it } from "vitest";
import { ROUTE } from "../../shared/route.js";
import {
  CHRISTMAS_ADVENT_DAYS,
  CHRISTMAS_LIGHT_BULBS,
  CHRISTMAS_LIGHT_STRUCTURES,
  MAP_HEIGHT,
  MAP_WIDTH,
  SANTA_DIALOG_LINES,
  SANTA_TOUR_DURATION_MS,
  SANTA_TOUR_STOPS,
  SNOW_ACCUMULATION_DURATION_MS,
  computeAdventSnowTarget,
  computeSantaPose,
  computeSnowCatchUpProgress,
  createMapSnowflakes,
  getAdventSeasonKey,
  getSantaDialogLine,
  getSnowTerrainCells,
  visibleSnowCells,
} from "./christmasMapData";

describe("src/lib/christmasMapData", () => {
  it("places holiday light strings on houses, castles, towers, ruins, and bridges (not milestone circles)", () => {
    const ids = CHRISTMAS_LIGHT_STRUCTURES.map((s) => s.id);
    expect(ids).toEqual([
      "bag-end",
      "shire-cottage",
      "rivendell",
      "moria-arch",
      "lothlorien-pavilion",
      "sw-tower",
      "south-ruin",
      "minas-tirith",
      "black-gate",
    ]);

    expect(CHRISTMAS_LIGHT_BULBS.length).toBeGreaterThan(100);
    for (const bulb of CHRISTMAS_LIGHT_BULBS) {
      expect(bulb.x).toBeGreaterThanOrEqual(0);
      expect(bulb.x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(bulb.y).toBeGreaterThanOrEqual(0);
      expect(bulb.y).toBeLessThanOrEqual(MAP_HEIGHT);
    }

    // Ensure no circular light ring sits on the Rivendell/Lothlorien/Shire route milestone points
    const rivendellMilestone = ROUTE.find((w) => w.landmarkId === "rivendell")!;
    const nearRivendellMilestone = CHRISTMAS_LIGHT_BULBS.filter(
      (b) => Math.hypot(b.x - rivendellMilestone.x, b.y - rivendellMilestone.y) < 16
    );
    expect(nearRivendellMilestone).toHaveLength(0);
  });

  it("decodes sorted, bounded terrain snow cells that cover land/mountains/forests while leaving sea, Mordor, plaques, and route clear", () => {
    const cells = getSnowTerrainCells();
    expect(cells.length).toBeGreaterThan(30_000);

    let prevThreshold = 0;
    let sumMtnPeak = 0;
    let cntMtnPeak = 0;
    let sumGrass = 0;
    let cntGrass = 0;
    let outOfBounds = 0;
    let unsorted = 0;
    for (const cell of cells) {
      if (
        cell.x < 16 ||
        cell.x + cell.size > MAP_WIDTH - 16 ||
        cell.y < 16 ||
        cell.y + cell.size > MAP_HEIGHT - 16
      ) {
        outOfBounds++;
      }
      if (cell.threshold < prevThreshold || cell.threshold > 1) {
        unsorted++;
      }
      prevThreshold = cell.threshold;
      if (cell.kind === 1) {
        sumMtnPeak += cell.threshold;
        cntMtnPeak++;
      } else if (cell.kind === 4) {
        sumGrass += cell.threshold;
        cntGrass++;
      }
    }
    expect(outOfBounds).toBe(0);
    expect(unsorted).toBe(0);

    // Mountain peaks accumulate earlier than temperate lowlands
    expect(sumMtnPeak / cntMtnPeak).toBeLessThan(sumGrass / cntGrass);

    // Confirm THE SHIRE and RIVENDELL plaques, Western Sea, and Mount Doom stay snow-free
    expect(cells.filter((c) => c.x >= 126 && c.x <= 254 && c.y >= 250 && c.y <= 280)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 444 && c.x <= 584 && c.y >= 154 && c.y <= 184)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 60 && c.x <= 140 && c.y >= 460 && c.y <= 560)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 1220 && c.x <= 1320 && c.y >= 120 && c.y <= 240)).toHaveLength(0);

    // Differentiated roof/battlement snow caps (kind 5) and raised tree-canopy snow caps (kind 3) exist
    const roofCaps = cells.filter((c) => c.kind === 5);
    const treeCaps = cells.filter((c) => c.kind === 3);
    expect(roofCaps.length).toBeGreaterThan(400);
    expect(treeCaps.length).toBeGreaterThan(10_000);
    // Rivendell courtyard lawn and Shire coastal bluff receive ground snow with no rectangular cutout
    expect(cells.some((c) => c.kind === 4 && c.x >= 480 && c.x <= 530 && c.y >= 304 && c.y <= 322)).toBe(true);
    expect(cells.some((c) => c.kind === 4 && c.x >= 110 && c.x <= 135 && c.y >= 310 && c.y <= 345)).toBe(true);
  });

  it("computes uniform 1/25 Advent snow progression (Dec 1..25 -> Jan) and 30s catch-up interpolation", () => {
    expect(CHRISTMAS_ADVENT_DAYS).toBe(25);
    expect(SNOW_ACCUMULATION_DURATION_MS).toBe(30_000);

    // Calendar progression: 1/25 on Dec 1 -> 25/25 on Dec 25..31 -> stays 1 in Jan; 0 off-season
    expect(computeAdventSnowTarget(new Date(2026, 10, 30, 12, 0))).toBe(0);
    expect(computeAdventSnowTarget(new Date(2026, 11, 1, 9, 0))).toBeCloseTo(1 / 25, 6);
    expect(computeAdventSnowTarget(new Date(2026, 11, 8, 12, 0))).toBeCloseTo(8 / 25, 6);
    expect(computeAdventSnowTarget(new Date(2026, 11, 24, 23, 59))).toBeCloseTo(24 / 25, 6);
    expect(computeAdventSnowTarget(new Date(2026, 11, 25, 0, 1))).toBe(1);
    expect(computeAdventSnowTarget(new Date(2026, 11, 31, 18, 0))).toBe(1);
    expect(computeAdventSnowTarget(new Date(2027, 0, 3, 12, 0))).toBe(1);

    // Holiday season key links Dec 2026 and Jan 2027 together
    expect(getAdventSeasonKey(new Date(2026, 11, 25))).toBe("2026");
    expect(getAdventSeasonKey(new Date(2027, 0, 2))).toBe("2026");

    // Quantile-normalized thresholds give ~4% of snowable area per 1/25 day
    const total = getSnowTerrainCells().length;
    const dec1Count = visibleSnowCells(1 / 25).length;
    const dec8Count = visibleSnowCells(8 / 25).length;
    const dec15Count = visibleSnowCells(15 / 25).length;
    const dec25Count = visibleSnowCells(1).length;
    expect(dec1Count / total).toBeCloseTo(1 / 25, 2);
    expect(dec8Count / total).toBeCloseTo(8 / 25, 2);
    expect(dec15Count / total).toBeCloseTo(15 / 25, 2);
    expect(dec25Count).toBe(total);
    expect(visibleSnowCells(0)).toHaveLength(0);

    // Waiting 7 days (1/25 -> 8/25) smoothly fills +7/25 over 30 seconds
    expect(computeSnowCatchUpProgress(1 / 25, 8 / 25, 0, false)).toBeCloseTo(1 / 25, 6);
    expect(computeSnowCatchUpProgress(1 / 25, 8 / 25, 15_000, false)).toBeCloseTo(4.5 / 25, 6);
    expect(computeSnowCatchUpProgress(1 / 25, 8 / 25, 30_000, false)).toBeCloseTo(8 / 25, 6);
    expect(computeSnowCatchUpProgress(1 / 25, 8 / 25, 60_000, false)).toBeCloseTo(8 / 25, 6);

    // Same-day revisit stays at target; reduced motion jumps straight to target
    expect(computeSnowCatchUpProgress(8 / 25, 8 / 25, 0, false)).toBeCloseTo(8 / 25, 6);
    expect(computeSnowCatchUpProgress(1 / 25, 8 / 25, 0, true)).toBeCloseTo(8 / 25, 6);

    const flakes = createMapSnowflakes();
    expect(flakes.length).toBeGreaterThanOrEqual(250);
    for (const f of flakes) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThanOrEqual(MAP_WIDTH);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThanOrEqual(MAP_HEIGHT);
    }
  });

  it("routes Santa through all 9 structures in a closed map-space loop and cycles exact 8-step dialog", () => {
    const structureIds = new Set(CHRISTMAS_LIGHT_STRUCTURES.map((s) => s.id));
    const stopIds = new Set(SANTA_TOUR_STOPS.map((s) => s.structureId));
    expect(stopIds).toEqual(structureIds);

    // Sample a full cycle and confirm Santa visits near every single structure
    const samples = Array.from({ length: 180 }, (_, i) =>
      computeSantaPose((i / 180) * SANTA_TOUR_DURATION_MS, false)
    );
    for (const stop of SANTA_TOUR_STOPS) {
      const minDist = Math.min(...samples.map((p) => Math.hypot(p.x - stop.x, p.y - stop.y)));
      expect(minDist).toBeLessThan(12);
    }

    // Both eastward and westward flight directions occur during the tour
    expect(samples.some((p) => !p.facingLeft)).toBe(true);
    expect(samples.some((p) => p.facingLeft)).toBe(true);

    // Reduced motion parks Santa safely over Bag End
    expect(computeSantaPose(12_000, true)).toEqual({
      x: SANTA_TOUR_STOPS[0].x,
      y: SANTA_TOUR_STOPS[0].y,
      facingLeft: false,
    });

    // Exact 8-step escalating dialog repeating "….." on subsequent taps
    expect(SANTA_DIALOG_LINES).toEqual([
      "ho ho ho",
      "merry Christmas",
      "have you been a good boy",
      "okay, calm down guy",
      "seriously man I have a job to do",
      "aren't you on a mission",
      "dude leave me alone",
      "…..",
    ]);
    for (let tap = 1; tap <= SANTA_DIALOG_LINES.length; tap++) {
      expect(getSantaDialogLine(tap)).toBe(SANTA_DIALOG_LINES[tap - 1]);
    }
    expect(getSantaDialogLine(9)).toBe("…..");
    expect(getSantaDialogLine(25)).toBe("…..");
  });
});
