import { describe, it, expect } from "vitest";
import { ROUTE, TOTAL_MILES } from "./route";
import { SIDE_QUESTS } from "./sidequests";

describe("ROUTE", () => {
  it("starts at Bag End's green door (Option B) at mile 0 and heads straight east without a roof detour", () => {
    expect(ROUTE[0].cumulativeMiles).toBe(0);
    expect(ROUTE[0].landmarkId).toBe("shire");
    expect(ROUTE[0].x).toBe(196);
    expect(ROUTE[0].y).toBe(342);
    // Waypoints leaving Bag End's door head straight east onto the trail (never climb onto Bag End's roof at y <= 300)
    expect(ROUTE[1].x).toBeGreaterThan(ROUTE[0].x);
    expect(ROUTE[1].y).toBeGreaterThanOrEqual(330);
    expect(ROUTE[2].x).toBeGreaterThan(ROUTE[1].x);
    expect(ROUTE[2].y).toBeGreaterThanOrEqual(330);
  });

  it("ends at Mount Doom at 1779 miles", () => {
    const last = ROUTE[ROUTE.length - 1];
    expect(last.landmarkId).toBe("mount-doom");
    expect(last.cumulativeMiles).toBe(1779);
    expect(last.x).toBe(1270);
    expect(last.y).toBe(140);
    expect(TOTAL_MILES).toBe(1779);
  });

  it("preserves all 8 canonical landmark IDs and mileages", () => {
    const landmarks = ROUTE.filter((w) => w.isLandmark).map((w) => [w.landmarkId, w.cumulativeMiles]);
    expect(landmarks).toEqual([
      ["shire", 0],
      ["rivendell", 458],
      ["moria", 800],
      ["lothlorien", 920],
      ["rauros", 1309],
      ["minas-tirith", 1500],
      ["black-gate", 1650],
      ["mount-doom", 1779],
    ]);
  });

  it("has strictly increasing cumulative miles", () => {
    for (let i = 1; i < ROUTE.length; i++) {
      expect(ROUTE[i].cumulativeMiles).toBeGreaterThan(ROUTE[i - 1].cumulativeMiles);
    }
  });

  it("assigns intermediate cumulativeMiles proportionally to pixel arc length within each leg", () => {
    const landmarkIndices = ROUTE.map((w, i) => (w.isLandmark ? i : -1)).filter((i) => i >= 0);
    for (let k = 0; k < landmarkIndices.length - 1; k++) {
      const i0 = landmarkIndices[k];
      const i1 = landmarkIndices[k + 1];
      const legMiles = ROUTE[i1].cumulativeMiles - ROUTE[i0].cumulativeMiles;
      let legPx = 0;
      for (let i = i0; i < i1; i++) {
        legPx += Math.hypot(ROUTE[i + 1].x - ROUTE[i].x, ROUTE[i + 1].y - ROUTE[i].y);
      }
      let accPx = 0;
      for (let i = i0 + 1; i < i1; i++) {
        accPx += Math.hypot(ROUTE[i].x - ROUTE[i - 1].x, ROUTE[i].y - ROUTE[i - 1].y);
        const expected = ROUTE[i0].cumulativeMiles + legMiles * (accPx / legPx);
        expect(Math.abs(ROUTE[i].cumulativeMiles - expected)).toBeLessThanOrEqual(0.11);
      }
    }
  });

  it("gives every landmark a message and lore", () => {
    for (const w of ROUTE.filter((w) => w.isLandmark)) {
      expect(w.message && w.message.length).toBeTruthy();
      expect(w.lore && w.lore.length).toBeTruthy();
    }
  });

  it("keeps every side-quest envelope clear of the trail", () => {
    for (const q of SIDE_QUESTS) {
      let minClearance = Infinity;
      for (let i = 0; i < ROUTE.length - 1; i++) {
        const a = ROUTE[i];
        const b = ROUTE[i + 1];
        for (let k = 0; k <= 20; k++) {
          const t = k / 20;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t;
          const dx = Math.max(Math.abs(px - q.x) - 25, 0);
          const dy = Math.max(Math.abs(py - q.y) - 14, 0);
          minClearance = Math.min(minClearance, Math.hypot(dx, dy));
        }
      }
      expect(minClearance, `${q.id} overlaps route`).toBeGreaterThanOrEqual(15);
    }
  });
});
