import { describe, expect, it } from "vitest";
import { ROUTE } from "../../shared/route.js";
import {
  CHRISTMAS_ADVENT_DAYS,
  CHRISTMAS_LIGHT_BULBS,
  CHRISTMAS_LIGHT_STRUCTURES,
  MAP_HEIGHT,
  MAP_WIDTH,
  SANTA_COOLDOWN_STEP_MS,
  SANTA_TOUR_DURATION_MS,
  SANTA_TOUR_STOPS,
  SNOW_ACCUMULATION_DURATION_MS,
  computeAdventSnowTarget,
  computeSantaPose,
  computeSnowCatchUpProgress,
  createMapSnowflakes,
  getAdventSeasonKey,
  getSantaSessionCategory,
  getSnowTerrainCells,
  nextSantaSessionDialog,
  resetSantaSessionDialog,
  visibleSnowCells,
} from "./christmasMapData";
import { DEFAULT_SANTA_DIALOG } from "../../shared/santa-dialog";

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

    // Confirm THE SHIRE, RIVENDELL, LOTHLORIEN, RAUROS FALLS plaques, Western Sea, and Mount Doom stay snow-free (tight to gold borders)
    expect(cells.filter((c) => c.x >= 126 && c.x <= 256 && c.y >= 242 && c.y <= 284)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 455 && c.x <= 586 && c.y >= 152 && c.y <= 192)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 844 && c.x <= 987 && c.y >= 331 && c.y <= 371)).toHaveLength(0);
    expect(cells.filter((c) => c.x >= 927 && c.x <= 1031 && c.y >= 507 && c.y <= 570)).toHaveLength(0);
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

    // Every snow-zone landmark has roof/ledge snow caps while vertical stone walls, arches, and bridges stay clean
    expect(roofCaps.some((c) => c.x >= 160 && c.x <= 225 && c.y >= 288 && c.y <= 314)).toBe(true); // Bag End roof
    expect(roofCaps.some((c) => c.x >= 274 && c.x <= 298 && c.y >= 208 && c.y <= 216)).toBe(true); // Shire cottage dome
    expect(roofCaps.filter((c) => c.x >= 272 && c.x <= 302 && c.y >= 200 && c.y <= 205)).toHaveLength(0); // No flat rectangle bar
    expect(roofCaps.some((c) => c.x >= 480 && c.x <= 570 && c.y >= 200 && c.y <= 250)).toBe(true); // Rivendell spires
    expect(roofCaps.some((c) => c.x >= 710 && c.x <= 750 && c.y >= 275 && c.y <= 298)).toBe(true); // Moria gable
    expect(roofCaps.some((c) => c.x >= 852 && c.x <= 864 && c.y >= 400 && c.y <= 420)).toBe(true); // Lothlorien pavilion
    expect(roofCaps.some((c) => c.x >= 394 && c.x <= 422 && c.y >= 585 && c.y <= 592)).toBe(true); // SW watchtower parapet
    expect(roofCaps.some((c) => c.x >= 712 && c.x <= 744 && c.y >= 765 && c.y <= 775)).toBe(true); // South ruin crest
    expect(roofCaps.some((c) => c.x >= 1022 && c.x <= 1036 && c.y >= 618 && c.y <= 634)).toBe(true); // Minas Tirith spire

    // Vertical stone walls/arches/bridges & Rauros->Minas Tirith golden trail orbs remain snow-free
    expect(cells.filter((c) => c.x >= 712 && c.x <= 744 && c.y >= 806 && c.y <= 828)).toHaveLength(0); // South ruin lower arches
    expect(cells.filter((c) => c.x >= 398 && c.x <= 418 && c.y >= 606 && c.y <= 654)).toHaveLength(0); // SW tower stone shaft/base
    expect(cells.filter((c) => c.x >= 518 && c.x <= 536 && c.y >= 326 && c.y <= 346)).toHaveLength(0); // Rivendell stone bridge
    expect(cells.filter((c) => c.x >= 948 && c.x <= 954 && c.y >= 580 && c.y <= 586)).toHaveLength(0); // Rauros->Minas Tirith trail orb
    expect(cells.filter((c) => c.x >= 982 && c.x <= 988 && c.y >= 638 && c.y <= 644)).toHaveLength(0); // Trail orb near Minas Tirith

    // Isolated Shire pine trees hold raised canopy caps above clean trunks
    expect(treeCaps.some((c) => c.x >= 280 && c.x <= 292 && c.y >= 438 && c.y <= 450)).toBe(true);
    expect(cells.filter((c) => c.x >= 282 && c.x <= 286 && c.y >= 457 && c.y <= 460)).toHaveLength(0);

    // Lothlorien stone pavilion pillars & fence stay clean, and Minas Tirith outer hillside snow hugs clean front walls
    expect(cells.filter((c) => c.x >= 844 && c.x <= 922 && c.y >= 424 && c.y <= 460)).toHaveLength(0);
    expect(cells.some((c) => c.kind === 4 && c.x >= 956 && c.x <= 976 && c.y >= 600 && c.y <= 630)).toBe(true);
    expect(cells.some((c) => c.kind === 4 && c.x >= 1060 && c.x <= 1110 && c.y >= 640 && c.y <= 685)).toBe(true);
    expect(cells.filter((c) => c.kind === 4 && c.x >= 990 && c.x <= 1070 && c.y >= 742 && c.y <= 754)).toHaveLength(0);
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

    // Session-scoped categorized Santa dialog escalates across 4 categories, picks randomly, and cools down 1 category at a time
    resetSantaSessionDialog();
    expect(getSantaSessionCategory(1000)).toBe("happy");
    const categories: string[] = [];
    for (let i = 0; i < 11; i++) {
      const reply = nextSantaSessionDialog(DEFAULT_SANTA_DIALOG, 1000 + i * 200, () => 0.25);
      categories.push(reply.category);
      expect(DEFAULT_SANTA_DIALOG[reply.category]).toContain(reply.text);
    }
    expect(categories).toEqual([
      "happy", "happy", "happy",
      "polite", "polite", "polite",
      "annoyed", "annoyed", "annoyed",
      "done", "done",
    ]);
    // Waiting 1 cooldown step drops from "done" -> "annoyed" (one category at a time)
    expect(getSantaSessionCategory(1000 + 10 * 200 + SANTA_COOLDOWN_STEP_MS)).toBe("annoyed");
    expect(getSantaSessionCategory(1000 + 10 * 200 + SANTA_COOLDOWN_STEP_MS * 2)).toBe("polite");
    expect(getSantaSessionCategory(1000 + 10 * 200 + SANTA_COOLDOWN_STEP_MS * 3)).toBe("happy");
    resetSantaSessionDialog();
  });
});
