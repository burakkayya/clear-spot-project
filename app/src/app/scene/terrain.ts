import { lonLatToTile } from './geo';

/** Mapbox terrain-RGB: h = −10000 + (R·65536 + G·256 + B)·0.1 */
export const decodeTerrainPixel = (r: number, g: number, b: number) => -10000 + (r * 65536 + g * 256 + b) * 0.1;

export interface TerrainTile { z: number; x: number; y: number; size: number; pixels: Uint8ClampedArray }

/** Bilinear heights from decoded terrain tiles (all of the same zoom). 0 outside (sea level). */
export class TerrainSampler {
  private readonly byKey = new Map<string, TerrainTile>();
  constructor(tiles: TerrainTile[]) { for (const t of tiles) this.byKey.set(`${t.x}/${t.y}`, t); }

  private px(t: TerrainTile, i: number, j: number): number {
    const ii = Math.max(0, Math.min(t.size - 1, i)), jj = Math.max(0, Math.min(t.size - 1, j));
    const o = (ii * t.size + jj) * 4;
    return decodeTerrainPixel(t.pixels[o], t.pixels[o + 1], t.pixels[o + 2]);
  }

  /** Is there a terrain tile under this point? Without one, heights are unknown, not sea level. */
  covers(lat: number, lon: number): boolean {
    const first = this.byKey.values().next().value as TerrainTile | undefined;
    if (!first) return false;
    const { x, y } = lonLatToTile(lon, lat, first.z);
    return this.byKey.has(`${x}/${y}`);
  }

  height(lat: number, lon: number): number {
    const first = this.byKey.values().next().value as TerrainTile | undefined;
    if (!first) return 0;
    const { x, y, fx, fy } = lonLatToTile(lon, lat, first.z);
    const t = this.byKey.get(`${x}/${y}`);
    if (!t) return 0;
    const u = (fx - x) * t.size - 0.5, v = (fy - y) * t.size - 0.5;
    const j0 = Math.floor(u), i0 = Math.floor(v), du = u - j0, dv = v - i0;
    return this.px(t, i0, j0) * (1 - du) * (1 - dv) + this.px(t, i0, j0 + 1) * du * (1 - dv)
      + this.px(t, i0 + 1, j0) * (1 - du) * dv + this.px(t, i0 + 1, j0 + 1) * du * dv;
  }
}
