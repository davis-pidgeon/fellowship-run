import { describe, expect, it } from "vitest";
import { MAP_HEIGHT, MAP_WIDTH } from "./christmasMapData";
import { NEW_YEAR_FIREWORK_SITES, sampleFireworkFrame } from "./newYearMapData";

describe("src/lib/newYearMapData", () => {
  it("anchors sky fireworks above all 9 Middle-earth structures clear of plaques", () => {
    expect(NEW_YEAR_FIREWORK_SITES.map((s) => s.id)).toEqual([
      "minas-tirith",
      "rivendell",
      "black-gate",
      "bag-end",
      "moria-arch",
      "lothlorien-pavilion",
      "shire-cottage",
      "sw-tower",
      "south-ruin",
    ]);

    for (const site of NEW_YEAR_FIREWORK_SITES) {
      expect(site.x).toBeGreaterThan(20);
      expect(site.x).toBeLessThan(MAP_WIDTH - 20);
      expect(site.y).toBeGreaterThan(20);
      expect(site.y).toBeLessThan(site.launchY);
      expect(site.launchY).toBeLessThan(MAP_HEIGHT - 20);
      expect(site.periodMs).toBeGreaterThanOrEqual(3500);
    }

    // Confirm burst centers stay above Shire, Rivendell, Lothlorien, and Rauros plaques
    const bagEnd = NEW_YEAR_FIREWORK_SITES.find((s) => s.id === "bag-end")!;
    expect(bagEnd.y).toBeLessThan(240);
    const rivendell = NEW_YEAR_FIREWORK_SITES.find((s) => s.id === "rivendell")!;
    expect(rivendell.y).toBeLessThan(150);
    const lothlorien = NEW_YEAR_FIREWORK_SITES.find((s) => s.id === "lothlorien-pavilion")!;
    expect(lothlorien.y).toBeLessThan(330);
    const minasTirith = NEW_YEAR_FIREWORK_SITES.find((s) => s.id === "minas-tirith")!;
    expect(minasTirith.x).toBeGreaterThan(1031);
  });

  it("samples deterministic pixel rockets and bursts across time, plus static blooms for reduced motion", () => {
    // At t=200ms, minas-tirith (phaseOffsetMs=0) is launching upward
    const launchFrame = sampleFireworkFrame(NEW_YEAR_FIREWORK_SITES, 200, false);
    const minasPixelsAtLaunch = launchFrame.pixels.filter((p) => p.siteId === "minas-tirith");
    expect(minasPixelsAtLaunch.length).toBeGreaterThan(0);
    expect(minasPixelsAtLaunch.length).toBeLessThanOrEqual(5);

    // At t=1500ms (~0.357 phase), minas-tirith is in full double-starburst bloom
    const burstFrame = sampleFireworkFrame(NEW_YEAR_FIREWORK_SITES, 1500, false);
    const minasBurst = burstFrame.pixels.filter((p) => p.siteId === "minas-tirith");
    expect(minasBurst.length).toBeGreaterThan(16);
    for (const p of burstFrame.pixels) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(MAP_WIDTH);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(MAP_HEIGHT);
      expect(p.alpha).toBeGreaterThan(0);
      expect(p.alpha).toBeLessThanOrEqual(1);
    }

    // Reduced motion returns identical static blooms regardless of elapsed time
    const rmA = sampleFireworkFrame(NEW_YEAR_FIREWORK_SITES, 0, true);
    const rmB = sampleFireworkFrame(NEW_YEAR_FIREWORK_SITES, 12_345, true);
    expect(rmA).toEqual(rmB);
    expect(rmA.pixels.length).toBeGreaterThan(40);
  });
});
