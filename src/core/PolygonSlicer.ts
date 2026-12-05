import type { SteelPlateRuntime, Vec2 } from '../types';

const EPS = 1e-6;

export function createRectVertices(w: number, h: number): Vec2[] {
  const hw = w * 0.5;
  const hh = h * 0.5;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
}

export function localToWorld(localVerts: Vec2[], pos: Vec2, angle: number): Vec2[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return localVerts.map((v) => ({
    x: pos.x + v.x * c - v.y * s,
    y: pos.y + v.x * s + v.y * c,
  }));
}

export function worldToLocal(point: Vec2, pos: Vec2, angle: number): Vec2 {
  const dx = point.x - pos.x;
  const dy = point.y - pos.y;
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  return {
    x: dx * c - dy * s,
    y: dx * s + dy * c,
  };
}

/**
 * Signed area in screen coordinates (Y-down: positive = clockwise).
 */
export function signedPolygonArea(verts: Vec2[]): number {
  let sum = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonArea(verts: Vec2[]): number {
  return Math.abs(signedPolygonArea(verts));
}

export function polygonCentroid(verts: Vec2[]): Vec2 {
  const n = verts.length;
  if (n === 0) return { x: 0, y: 0 };
  let signedArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    signedArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  signedArea *= 0.5;
  if (Math.abs(signedArea) < EPS) {
    let sx = 0;
    let sy = 0;
    for (const v of verts) {
      sx += v.x;
      sy += v.y;
    }
    return { x: sx / n, y: sy / n };
  }
  const factor = 1 / (6 * signedArea);
  return { x: cx * factor, y: cy * factor };
}

export function ensureClockwise(verts: Vec2[]): Vec2[] {
  const cleaned = deduplicateVertices(verts);
  if (cleaned.length < 3) return cleaned;
  return signedPolygonArea(cleaned) < 0 ? [...cleaned].reverse() : cleaned;
}

export function deduplicateVertices(verts: Vec2[], minDist = 0.75): Vec2[] {
  const out: Vec2[] = [];
  const minDistSq = minDist * minDist;
  for (const v of verts) {
    if (out.length === 0) {
      out.push({ x: v.x, y: v.y });
      continue;
    }
    const prev = out[out.length - 1];
    const dx = v.x - prev.x;
    const dy = v.y - prev.y;
    if (dx * dx + dy * dy > minDistSq) {
      out.push({ x: v.x, y: v.y });
    }
  }
  if (out.length >= 2) {
    const first = out[0];
    const last = out[out.length - 1];
    const dx = first.x - last.x;
    const dy = first.y - last.y;
    if (dx * dx + dy * dy <= minDistSq) {
      out.pop();
    }
  }
  return out;
}

/**
 * Exact segment-segment intersection.
 * Returns parameter t along segment A->B (0..1) and point if intersecting.
 */
export function segmentIntersect(
  a1: Vec2,
  a2: Vec2,
  b1: Vec2,
  b2: Vec2
): { t: number; u: number; point: Vec2 } | null {
  const rX = a2.x - a1.x;
  const rY = a2.y - a1.y;
  const sX = b2.x - b1.x;
  const sY = b2.y - b1.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < EPS) return null;

  const qpX = b1.x - a1.x;
  const qpY = b1.y - a1.y;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;

  if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
    const ct = Math.max(0, Math.min(1, t));
    return {
      t: ct,
      u: Math.max(0, Math.min(1, u)),
      point: { x: a1.x + rX * ct, y: a1.y + rY * ct },
    };
  }
  return null;
}

export function pointInConvexPolygon(p: Vec2, poly: Vec2[]): boolean {
  const n = poly.length;
  if (n < 3) return false;
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cross > EPS) pos++;
    else if (cross < -EPS) neg++;
    if (pos > 0 && neg > 0) return false;
  }
  return true;
}

/**
 * Casts a cut ray from `start` to `end` against all steel plates.
 * Returns the closest hit point and steel plate if blocked.
 */
export function raycastSteelPlates(
  start: Vec2,
  end: Vec2,
  steelPlates: SteelPlateRuntime[]
): { point: Vec2; t: number; plate: SteelPlateRuntime } | null {
  let closest: { point: Vec2; t: number; plate: SteelPlateRuntime } | null = null;

  for (const plate of steelPlates) {
    const verts = plate.body.vertices;
    // If start point is inside a steel plate, immediately block at start
    if (pointInConvexPolygon(start, verts)) {
      return { point: { x: start.x, y: start.y }, t: 0, plate };
    }
    const n = verts.length;
    for (let i = 0; i < n; i++) {
      const hit = segmentIntersect(start, end, verts[i], verts[(i + 1) % n]);
      if (hit && (!closest || hit.t < closest.t)) {
        closest = { point: hit.point, t: hit.t, plate };
      }
    }
  }
  return closest;
}

/**
 * Extends a drag segment (a -> b) infinitely in both directions until it exits the playfield viewport.
 * Used by Laser Blade for full-screen edge-to-edge piercing beams!
 */
export function extendLineToViewport(
  a: Vec2,
  b: Vec2,
  width: number,
  height: number,
  margin = 16
): { start: Vec2; end: Vec2 } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) {
    return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
  }
  const ux = dx / len;
  const uy = dy / len;

  const minX = -margin;
  const maxX = width + margin;
  const minY = -margin;
  const maxY = height + margin;

  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(ux) > 1e-6) {
    const tx1 = (minX - a.x) / ux;
    const tx2 = (maxX - a.x) / ux;
    tMin = Math.max(tMin, Math.min(tx1, tx2));
    tMax = Math.min(tMax, Math.max(tx1, tx2));
  } else if (a.x < minX || a.x > maxX) {
    return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
  }

  if (Math.abs(uy) > 1e-6) {
    const ty1 = (minY - a.y) / uy;
    const ty2 = (maxY - a.y) / uy;
    tMin = Math.max(tMin, Math.min(ty1, ty2));
    tMax = Math.min(tMax, Math.max(ty1, ty2));
  } else if (a.y < minY || a.y > maxY) {
    return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
  }

  if (tMin > tMax || !Number.isFinite(tMin) || !Number.isFinite(tMax)) {
    return { start: { x: a.x, y: a.y }, end: { x: b.x, y: b.y } };
  }

  return {
    start: { x: a.x + ux * tMin, y: a.y + uy * tMin },
    end: { x: a.x + ux * tMax, y: a.y + uy * tMax },
  };
}

/**
 * Returns the midpoint of intersection if segment (start -> end) crosses a convex polygon.
 */
export function segmentPolygonHitPoint(
  start: Vec2,
  end: Vec2,
  verts: Vec2[]
): Vec2 | null {
  if (pointInConvexPolygon(start, verts)) return { x: start.x, y: start.y };
  const crossings = findSegmentPolygonCrossings(start, end, verts);
  if (crossings.length >= 2) {
    return {
      x: (crossings[0].x + crossings[crossings.length - 1].x) * 0.5,
      y: (crossings[0].y + crossings[crossings.length - 1].y) * 0.5,
    };
  }
  if (crossings.length === 1) return crossings[0];
  return null;
}

/**
 * Sutherland-Hodgman half-plane polygon clipping.
 * Keeps the half-space where dot(p - origin, normal) >= 0.
 */
export function clipPolygonByHalfPlane(
  verts: Vec2[],
  origin: Vec2,
  normal: Vec2
): Vec2[] {
  const n = verts.length;
  if (n < 3) return [];
  const out: Vec2[] = [];

  const signedDist = (p: Vec2) =>
    (p.x - origin.x) * normal.x + (p.y - origin.y) * normal.y;

  let prev = verts[n - 1];
  let prevD = signedDist(prev);

  for (let i = 0; i < n; i++) {
    const curr = verts[i];
    const currD = signedDist(curr);

    const currIn = currD >= -EPS;
    const prevIn = prevD >= -EPS;

    if (currIn !== prevIn) {
      const denom = prevD - currD;
      const t = Math.abs(denom) > EPS ? prevD / denom : 0.5;
      const ct = Math.max(0, Math.min(1, t));
      out.push({
        x: prev.x + (curr.x - prev.x) * ct,
        y: prev.y + (curr.y - prev.y) * ct,
      });
    }
    if (currIn) {
      out.push({ x: curr.x, y: curr.y });
    }

    prev = curr;
    prevD = currD;
  }

  return ensureClockwise(out);
}

/**
 * Checks whether segment (start -> end) intersects a convex polygon cleanly
 * (either entering & exiting through 2 edges, or passing deep enough across it).
 */
export function findSegmentPolygonCrossings(
  start: Vec2,
  end: Vec2,
  worldVerts: Vec2[]
): Vec2[] {
  const hits: Array<{ t: number; point: Vec2 }> = [];
  const n = worldVerts.length;
  for (let i = 0; i < n; i++) {
    const res = segmentIntersect(start, end, worldVerts[i], worldVerts[(i + 1) % n]);
    if (res) {
      // Avoid duplicate hits at vertices
      const isDup = hits.some(
        (h) => Math.hypot(h.point.x - res.point.x, h.point.y - res.point.y) < 1.2
      );
      if (!isDup) {
        hits.push({ t: res.t, point: res.point });
      }
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return hits.map((h) => h.point);
}

/**
 * Computes minimum projected thickness of a convex polygon across all edge normals.
 * Prevents creating ultra-thin needle slivers that destabilize 2D physics.
 */
export function computeMinThickness(verts: Vec2[]): number {
  const n = verts.length;
  if (n < 3) return 0;
  let minSpan = Infinity;

  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < EPS) continue;
    const nx = -ey / len;
    const ny = ex / len;

    let minP = Infinity;
    let maxP = -Infinity;
    for (const v of verts) {
      const proj = v.x * nx + v.y * ny;
      if (proj < minP) minP = proj;
      if (proj > maxP) maxP = proj;
    }
    const span = maxP - minP;
    if (span < minSpan) minSpan = span;
  }
  return minSpan === Infinity ? 0 : minSpan;
}

export interface PolygonSliceResult {
  posPoly: Vec2[];
  negPoly: Vec2[];
  posArea: number;
  negArea: number;
  cutA: Vec2;
  cutB: Vec2;
  normal: Vec2;
}

/**
 * Slices a convex polygon (in world coordinates) along segment (start -> end).
 * Returns null if the segment does not cleanly bisect the polygon.
 */
export function sliceConvexPolygon(
  worldVerts: Vec2[],
  start: Vec2,
  end: Vec2
): PolygonSliceResult | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 8) return null;

  const crossings = findSegmentPolygonCrossings(start, end, worldVerts);
  if (crossings.length < 2) {
    return null;
  }

  const cutA = crossings[0];
  const cutB = crossings[crossings.length - 1];
  if (Math.hypot(cutB.x - cutA.x, cutB.y - cutA.y) < 4) {
    return null;
  }

  // Unit normal perpendicular to cut line
  const nx = -dy / len;
  const ny = dx / len;
  const posNormal: Vec2 = { x: nx, y: ny };
  const negNormal: Vec2 = { x: -nx, y: -ny };

  const posPoly = clipPolygonByHalfPlane(worldVerts, start, posNormal);
  const negPoly = clipPolygonByHalfPlane(worldVerts, start, negNormal);

  if (posPoly.length < 3 || negPoly.length < 3) {
    return null;
  }

  const posArea = polygonArea(posPoly);
  const negArea = polygonArea(negPoly);
  if (posArea < 10 || negArea < 10) {
    return null;
  }

  return {
    posPoly,
    negPoly,
    posArea,
    negArea,
    cutA,
    cutB,
    normal: posNormal,
  };
}

/**
 * Tests if a segment intersects a circle (for iron_core / circle deflection checks).
 */
export function segmentIntersectsCircle(
  a: Vec2,
  b: Vec2,
  center: Vec2,
  radius: number
): Vec2 | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < EPS) return null;
  const t = Math.max(0, Math.min(1, ((center.x - a.x) * dx + (center.y - a.y) * dy) / lenSq));
  const closest = { x: a.x + t * dx, y: a.y + t * dy };
  const distSq = (closest.x - center.x) ** 2 + (closest.y - center.y) ** 2;
  return distSq <= radius * radius ? closest : null;
}
