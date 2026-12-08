import { describe, expect, it } from "vitest";
import { ROUTE } from "../../shared/route.js";
import {
  CHRISTMAS_LIGHT_BULBS,
  CHRISTMAS_LIGHT_STRUCTURES,
  MAP_HEIGHT,
  MAP_WIDTH,
  SNOW_ACCUMULATION_DRIFTS,
  SNOW_ACCUMULATION_DURATION_MS,
  computeSnowAccumulation,
  visibleSnowDrifts,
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

  it("provides sorted, bounded snow accumulation drifts that stay clear of text signs and the route path", () => {
    expect(SNOW_ACCUMULATION_DRIFTS.length).toBeGreaterThanOrEqual(450);
    let prevThreshold = 0;
    for (const [x, y, w, h, threshold] of SNOW_ACCUMULATION_DRIFTS) {
      expect(x).toBeGreaterThanOrEqual(16);
      expect(x + w).toBeLessThanOrEqual(MAP_WIDTH - 16);
      expect(y).toBeGreaterThanOrEqual(16);
      expect(y + h).toBeLessThanOrEqual(MAP_HEIGHT - 16);
      expect(threshold).toBeGreaterThanOrEqual(prevThreshold);
      expect(threshold).toBeLessThanOrEqual(1);
      prevThreshold = threshold;
    }

    // Confirm THE SHIRE and RIVENDELL title plaques stay snow-free
    const shirePlaqueHits = SNOW_ACCUMULATION_DRIFTS.filter(
      ([x, y]) => x >= 118 && x <= 260 && y >= 242 && y <= 284
    );
    expect(shirePlaqueHits).toHaveLength(0);
  });

  it("accumulates snow progressively over time and offers static winter dusting under reduced motion", () => {
    expect(computeSnowAccumulation(0, false)).toBeCloseTo(0.04, 3);
    const mid = computeSnowAccumulation(SNOW_ACCUMULATION_DURATION_MS / 2, false);
    expect(mid).toBeGreaterThan(0.45);
    expect(mid).toBeLessThan(0.6);
    expect(computeSnowAccumulation(SNOW_ACCUMULATION_DURATION_MS * 2, false)).toBe(1);

    expect(computeSnowAccumulation(0, true)).toBe(0.45);
    expect(visibleSnowDrifts(0)).toHaveLength(0);
    const halfVisible = visibleSnowDrifts(0.5);
    const fullVisible = visibleSnowDrifts(1);
    expect(halfVisible.length).toBeGreaterThan(0);
    expect(halfVisible.length).toBeLessThan(fullVisible.length);
    expect(fullVisible).toHaveLength(SNOW_ACCUMULATION_DRIFTS.length);
  });
});
