/** Decoding of base64 typed arrays and seamless bilinear sampling across tiles. */
import type { Grid } from './schema';
import { tileId } from './tiles';

function bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const decodeU8 = (b64: string): Uint8Array => bytes(b64);
export const decodeI8 = (b64: string): Int8Array => new Int8Array(bytes(b64).buffer);
export function decodeU16(b64: string): Uint16Array {
  const b = bytes(b64);
  const dv = new DataView(b.buffer);
  const out = new Uint16Array(b.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = dv.getUint16(i * 2, true);
  return out;
}

export class GridField {
  /** `stepOffset`: how many steps this grid starts after the shared reference time (negative = before). */
  constructor(readonly grid: Grid, readonly data: ArrayLike<number>, readonly steps = 1, readonly missing: number | null = 255,
    readonly stepOffset = 0) {}

  /** Value of local cell (row i south→north, column j west→east) at a shared time step, or NaN outside. */
  cell(i: number, j: number, shared = 0): number {
    const { nLat, nLon } = this.grid;
    const step = this.steps > 1 ? shared - this.stepOffset : shared;
    if (i < 0 || j < 0 || i >= nLat || j >= nLon || step < 0 || step >= this.steps) return NaN;
    return this.data[step * nLat * nLon + i * nLon + j];
  }

  sample(lat: number, lon: number, step = 0): number {
    return new TiledField(new Map([[tileId(lat, lon), this]])).sample(lat, lon, step);
  }
}

/** A field split over 1° tiles with identical cell size; bilinear sampling uses global cell indices. */
export class TiledField {
  constructor(readonly tiles: Map<string, GridField>) {}

  private global(gi: number, gj: number, cellsPerDeg: number, step: number, missing: number | null): number {
    const tLat = Math.floor(gi / cellsPerDeg), tLon = Math.floor(gj / cellsPerDeg);
    const f = this.tiles.get(`t${tLat}_${tLon}`);
    if (!f) return NaN;
    const v = f.cell(gi - tLat * cellsPerDeg, gj - tLon * cellsPerDeg, step);
    return missing !== null && v === missing ? NaN : v;
  }

  /** Value of the cell containing the point (no interpolation; for directions and categories). */
  nearest(lat: number, lon: number, step = 0): number {
    const f = this.tiles.get(tileId(lat, lon));
    if (!f) return NaN;
    const n = Math.round(1 / f.grid.dLat);
    return this.global(Math.floor(lat * n), Math.floor(lon * n), n, step, f.missing);
  }

  sample(lat: number, lon: number, step = 0): number {
    const any = this.tiles.get(tileId(lat, lon)) ?? this.tiles.values().next().value;
    if (!any) return NaN;
    const n = Math.round(1 / any.grid.dLat);
    const fi = lat * n - 0.5, fj = lon * n - 0.5;
    const i0 = Math.floor(fi), j0 = Math.floor(fj);
    const ti = fi - i0, tj = fj - j0;
    const pts: [number, number, number][] = [
      [i0, j0, (1 - ti) * (1 - tj)], [i0, j0 + 1, (1 - ti) * tj], [i0 + 1, j0, ti * (1 - tj)], [i0 + 1, j0 + 1, ti * tj],
    ];
    let sum = 0, wsum = 0;
    for (const [i, j, w] of pts) {
      const v = this.global(i, j, n, step, any.missing);
      if (!Number.isNaN(v) && w > 0) { sum += v * w; wsum += w; }
    }
    if (wsum === 0) {
      const own = this.global(Math.floor(lat * n), Math.floor(lon * n), n, step, null);
      return own === any.missing ? NaN : own;
    }
    return sum / wsum;
  }
}
