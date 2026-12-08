import { describe, expect, it } from "vitest";
import { ROUTE } from "../../shared/route.js";
import {
  CHRISTMAS_LIGHT_BULBS,
  CHRISTMAS_LIGHT_STRUCTURES,
  MAP_HEIGHT,
  MAP_WIDTH,
  SANTA_DIALOG_LINES,
  SANTA_TOUR_DURATION_MS,
  SANTA_TOUR_STOPS,
  SNOW_ACCUMULATION_DURATION_MS,
  computeSantaPose,
  computeSnowAccumulation,
  createMapSnowflakes,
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
    for (const cell of cells) {
      expect(cell.x).toBeGreaterThanOrEqual(16);
      expect(cell.x + cell.size).toBeLessThanOrEqual(MAP_WIDTH - 16);
      expect(cell.y).toBeGreaterThanOrEqual(16);
      expect(cell.y + cell.size).toBeLessThanOrEqual(MAP_HEIGHT - 16);
      expect(cell.threshold).toBeGreaterThanOrEqual(prevThreshold);
      expect(cell.threshold).toBeLessThanOrEqual(1);
      prevThreshold = cell.threshold;
      if (cell.kind === 1) {
        sumMtnPeak += cell.threshold;
        cntMtnPeak++;
      } else if (cell.kind === 4) {
        sumGrass += cell.threshold;
        cntGrass++;
      }
    }

    // Mountain peaks accumulate earlier than temperate lowlands
    expect(sumMtnPeak / cntMtnPeak).toBeLessThan(sumGrass / cntGrass);

    // Confirm THE SHIRE and RIVENDELL plaques, Western Sea, and Mount Doom stay snow-free
    expect(cells.filter((c) => c.x >= 126 && c.x <= 254 && c.y >= 250 && c.y <= 280)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 444 && c.x <= 584 && c.y >= 154 && c.y <= 184)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 60 && c.x <= 140 && c.y >= 460 && c.y <= 560)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 1220 && c.x <= 1320 && c.y >= 120 && c.y <= 240)).toHaveLength(0);
  });

  it("accumulates snow faster (~16s), builds map-locked snowflakes, and offers static winter coverage under reduced motion", () => {
    expect(SNOW_ACCUMULATION_DURATION_MS).toBeLessThanOrEqual(20_000);
    expect(computeSnowAccumulation(0, false)).toBeCloseTo(0.08, 3);
    const mid = computeSnowAccumulation(SNOW_ACCUMULATION_DURATION_MS / 2, false);
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(0.6);
    expect(computeSnowAccumulation(SNOW_ACCUMULATION_DURATION_MS * 2, false)).toBe(1);

    expect(computeSnowAccumulation(0, true)).toBe(0.55);
    expect(visibleSnowCells(0)).toHaveLength(0);
    const halfVisible = visibleSnowCells(0.5);
    const fullVisible = visibleSnowCells(1);
    expect(halfVisible.length).toBeGreaterThan(0);
    expect(halfVisible.length).toBeLessThan(fullVisible.length);
    expect(fullVisible).toHaveLength(getSnowTerrainCells().length);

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
