import type { Waypoint, Position } from "./types.js";

export interface RouteNormal {
  nx: number;
  ny: number;
}

export function positionForMiles(miles: number, route: Waypoint[]): Position {
  const first = route[0];
  const last = route[route.length - 1];

  if (miles <= first.cumulativeMiles) {
    return { x: first.x, y: first.y, segmentIndex: 0 };
  }
  if (miles >= last.cumulativeMiles) {
    return { x: last.x, y: last.y, segmentIndex: route.length - 1 };
  }

  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i];
    const b = route[i + 1];
    if (miles >= a.cumulativeMiles && miles <= b.cumulativeMiles) {
      const span = b.cumulativeMiles - a.cumulativeMiles;
      const t = span === 0 ? 0 : (miles - a.cumulativeMiles) / span;
      // exact landing on b's threshold reports b's position and index
      if (miles === b.cumulativeMiles) {
        return { x: b.x, y: b.y, segmentIndex: i + 1 };
      }
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        segmentIndex: i,
      };
    }
  }
  return { x: last.x, y: last.y, segmentIndex: route.length - 1 };
}

/**
 * Computes smoothed unit perpendicular normals `(-ty, tx)` in map pixel space
 * for every vertex along `route` so lateral runner staggers stay orthogonal to
 * the local trail direction rather than skewing progress on East-West roads.
 */
export function routeNormals(route: Waypoint[]): RouteNormal[] {
  const n = route.length;
  if (n === 0) return [];
  if (n === 1) return [{ nx: 0, ny: 1 }];

  const normals: RouteNormal[] = [];
  for (let i = 0; i < n; i++) {
    let dx = 0;
    let dy = 0;
    if (i === 0) {
      dx = route[1].x - route[0].x;
      dy = route[1].y - route[0].y;
    } else if (i === n - 1) {
      dx = route[n - 1].x - route[n - 2].x;
      dy = route[n - 1].y - route[n - 2].y;
    } else {
      const dx1 = route[i].x - route[i - 1].x;
      const dy1 = route[i].y - route[i - 1].y;
      const l1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = route[i + 1].x - route[i].x;
      const dy2 = route[i + 1].y - route[i].y;
      const l2 = Math.hypot(dx2, dy2) || 1;
      dx = dx1 / l1 + dx2 / l2;
      dy = dy1 / l1 + dy2 / l2;
      if (Math.hypot(dx, dy) < 1e-6) {
        dx = dx1 / l1;
        dy = dy1 / l1;
      }
    }
    const ln = Math.hypot(dx, dy) || 1;
    normals.push({ nx: -dy / ln, ny: dx / ln });
  }
  return normals;
}

/**
 * Returns a runner's position at `miles` shifted laterally by `offset` pixels
 * along the smoothed trail normal, interpolating linearly between offset
 * segment endpoints so sprites always sit cleanly on their offset polyline.
 */
export function positionForMilesOffset(
  miles: number,
  offset: number,
  route: Waypoint[],
  normals: RouteNormal[] = routeNormals(route),
): Position {
  if (offset === 0) return positionForMiles(miles, route);

  const first = route[0];
  const last = route[route.length - 1];
  const n0 = normals[0] ?? { nx: 0, ny: 0 };
  const nLast = normals[route.length - 1] ?? { nx: 0, ny: 0 };

  if (miles <= first.cumulativeMiles) {
    return {
      x: first.x + n0.nx * offset,
      y: first.y + n0.ny * offset,
      segmentIndex: 0,
    };
  }
  if (miles >= last.cumulativeMiles) {
    return {
      x: last.x + nLast.nx * offset,
      y: last.y + nLast.ny * offset,
      segmentIndex: route.length - 1,
    };
  }

  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i];
    const b = route[i + 1];
    if (miles >= a.cumulativeMiles && miles <= b.cumulativeMiles) {
      const na = normals[i] ?? { nx: 0, ny: 0 };
      const nb = normals[i + 1] ?? { nx: 0, ny: 0 };
      const ax = a.x + na.nx * offset;
      const ay = a.y + na.ny * offset;
      const bx = b.x + nb.nx * offset;
      const by = b.y + nb.ny * offset;
      if (miles === b.cumulativeMiles) {
        return { x: bx, y: by, segmentIndex: i + 1 };
      }
      const span = b.cumulativeMiles - a.cumulativeMiles;
      const t = span === 0 ? 0 : (miles - a.cumulativeMiles) / span;
      return {
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
        segmentIndex: i,
      };
    }
  }
  return {
    x: last.x + nLast.nx * offset,
    y: last.y + nLast.ny * offset,
    segmentIndex: route.length - 1,
  };
}

/**
 * Returns the polyline coordinates from mile 0 up to `miles` along the
 * perpendicular offset ribbon defined by `normals`.
 */
export function trailPointsForMiles(
  miles: number,
  offset: number,
  route: Waypoint[],
  normals: RouteNormal[] = routeNormals(route),
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < route.length; i++) {
    const w = route[i];
    if (w.cumulativeMiles <= miles) {
      const n = normals[i] ?? { nx: 0, ny: 0 };
      pts.push({ x: w.x + n.nx * offset, y: w.y + n.ny * offset });
    } else {
      break;
    }
  }
  const end = positionForMilesOffset(miles, offset, route, normals);
  const last = pts[pts.length - 1];
  if (!last || last.x !== end.x || last.y !== end.y) {
    pts.push({ x: end.x, y: end.y });
  }
  return pts;
}

export function percentComplete(miles: number, route: Waypoint[]): number {
  const total = route[route.length - 1].cumulativeMiles;
  if (total <= 0) return 0;
  const pct = (miles / total) * 100;
  return Math.max(0, Math.min(100, pct));
}
