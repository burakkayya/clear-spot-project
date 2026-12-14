/** Pure geometry helpers for the scene (no three.js), unit-tested. */
import type { LatLon } from './geo';

export const TYPE_HEIGHT: Record<string, number> = { house: 6, detached: 6, apartments: 15, residential: 12, commercial: 12, retail: 6, industrial: 9, mosque: 15 };

/** Real height first (OpenMapTiles render_height), then levels × 3.2 m, then a default by type. */
export function buildingHeight(p: { render_height?: number; levels?: number; building?: string }): number {
  if (typeof p.render_height === 'number' && p.render_height > 0) return p.render_height;
  if (typeof p.levels === 'number' && p.levels > 0) return p.levels * 3.2;
  return TYPE_HEIGHT[p.building ?? ''] ?? 8;
}

/** Square grid of (x, y, z) positions over [−r, r]² (gridN × gridN). */
export function terrainGrid(gridN: number, r: number, heightAt: (x: number, z: number) => number): { positions: Float32Array; n: number } {
  const positions = new Float32Array(gridN * gridN * 3);
  for (let i = 0; i < gridN; i++) {
    for (let j = 0; j < gridN; j++) {
      const x = -r + (2 * r * j) / (gridN - 1), z = -r + (2 * r * i) / (gridN - 1);
      positions.set([x, heightAt(x, z), z], (i * gridN + j) * 3);
    }
  }
  return { positions, n: gridN };
}

/** Deterministic 0..1 hash of integer coordinates. */
export function hash2(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Tree positions on a jittered grid anchored to absolute coordinates (same place → same trees).
 * `inside(x, z)` says whether a point is in a wooded/green area; `density(x, z)` 0..1 thins them.
 */
export function treePositions(c: LatLon, r: number, spacing: number, inside: (x: number, z: number) => boolean,
  density: (x: number, z: number) => number): [number, number][] {
  const out: [number, number][] = [];
  const mLat = 111_132, mLon = mLat * Math.cos((c.lat * Math.PI) / 180);
  const gx0 = Math.floor((c.lon * mLon - r) / spacing), gx1 = Math.ceil((c.lon * mLon + r) / spacing);
  const gz0 = Math.floor((c.lat * mLat - r) / spacing), gz1 = Math.ceil((c.lat * mLat + r) / spacing);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const jx = hash2(gx, gz), jz = hash2(gz + 7919, gx - 104729);
      const x = (gx + jx) * spacing - c.lon * mLon, z = -((gz + jz) * spacing - c.lat * mLat);
      if (x * x + z * z > r * r || !inside(x, z)) continue;
      if (hash2(gx * 31 + 17, gz * 17 + 31) > density(x, z)) continue;
      out.push([x, z]);
    }
  }
  return out;
}

export function pointInRing(x: number, z: number, ring: [number, number][]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function pointInPolygon(x: number, z: number, rings: [number, number][][]): boolean {
  if (!rings.length || !pointInRing(x, z, rings[0])) return false;
  for (let k = 1; k < rings.length; k++) if (pointInRing(x, z, rings[k])) return false;
  return true;
}
