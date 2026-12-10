import { describe, it, expect } from "vitest";
import {
  positionForMiles,
  percentComplete,
  routeNormals,
  positionForMilesOffset,
  trailPointsForMiles,
} from "./progress";
import type { Waypoint } from "./types";

const R: Waypoint[] = [
  { name: "A", x: 0, y: 0, cumulativeMiles: 0, isLandmark: true, landmarkId: "a" },
  { name: "B", x: 100, y: 0, cumulativeMiles: 100, isLandmark: true, landmarkId: "b" },
  { name: "C", x: 100, y: 200, cumulativeMiles: 300, isLandmark: true, landmarkId: "c" },
];

describe("positionForMiles", () => {
  it("clamps negative miles to the first waypoint", () => {
    expect(positionForMiles(-5, R)).toEqual({ x: 0, y: 0, segmentIndex: 0 });
  });
  it("returns exact waypoint position on a threshold", () => {
    expect(positionForMiles(100, R)).toEqual({ x: 100, y: 0, segmentIndex: 1 });
  });
  it("interpolates within the first segment", () => {
    expect(positionForMiles(50, R)).toEqual({ x: 50, y: 0, segmentIndex: 0 });
  });
  it("interpolates within a later, longer segment", () => {
    // 200 miles = 100 mi into the 200-mile B->C segment => halfway
    expect(positionForMiles(200, R)).toEqual({ x: 100, y: 100, segmentIndex: 1 });
  });
  it("clamps beyond the end to the last waypoint", () => {
    expect(positionForMiles(9999, R)).toEqual({ x: 100, y: 200, segmentIndex: 2 });
  });
});

describe("routeNormals & perpendicular offset helpers", () => {
  it("computes perpendicular normals on horizontal, vertical, and corner vertices", () => {
    const normals = routeNormals(R);
    expect(normals).toHaveLength(3);
    // Eastward segment A->B has normal (0, 1)
    expect(normals[0].nx).toBeCloseTo(0);
    expect(normals[0].ny).toBeCloseTo(1);
    // Corner B blends (1,0) + (0,1) -> normal (-1/sqrt(2), 1/sqrt(2))
    expect(normals[1].nx).toBeCloseTo(-Math.SQRT1_2);
    expect(normals[1].ny).toBeCloseTo(Math.SQRT1_2);
    // Southward segment B->C has normal (-1, 0)
    expect(normals[2].nx).toBeCloseTo(-1);
    expect(normals[2].ny).toBeCloseTo(0);
  });

  it("fans equal-mile runners perpendicular to an East-West road (preserving forward X progress)", () => {
    const eastRoad: Waypoint[] = [
      { name: "Start", x: 100, y: 300, cumulativeMiles: 0, isLandmark: true, landmarkId: "s" },
      { name: "End", x: 500, y: 300, cumulativeMiles: 400, isLandmark: true, landmarkId: "e" },
    ];
    const normals = routeNormals(eastRoad);
    const leftLane = positionForMilesOffset(120, -16, eastRoad, normals);
    const rightLane = positionForMilesOffset(120, 16, eastRoad, normals);
    const aheadRunner = positionForMilesOffset(150, -16, eastRoad, normals);

    // Equal miles align vertically at identical X
    expect(leftLane.x).toBeCloseTo(rightLane.x);
    expect(leftLane.x).toBeCloseTo(220);
    expect(leftLane.y).toBeCloseTo(284);
    expect(rightLane.y).toBeCloseTo(316);
    // More miles is strictly farther east
    expect(aheadRunner.x).toBeGreaterThan(rightLane.x);
  });

  it("ends trailPointsForMiles at the exact positionForMilesOffset coordinate", () => {
    const normals = routeNormals(R);
    const pos = positionForMilesOffset(150, 8, R, normals);
    const trail = trailPointsForMiles(150, 8, R, normals);
    expect(trail.length).toBeGreaterThanOrEqual(3);
    expect(trail[trail.length - 1].x).toBeCloseTo(pos.x);
    expect(trail[trail.length - 1].y).toBeCloseTo(pos.y);
  });
});

describe("percentComplete", () => {
  it("is 0 at the start", () => expect(percentComplete(0, R)).toBe(0));
  it("is 50 at the halfway distance", () => expect(percentComplete(150, R)).toBe(50));
  it("clamps to 100 past the end", () => expect(percentComplete(400, R)).toBe(100));
});
