import type { LightTile, LiveTile, ModelTile, Spot } from '../src/schema';
const b64 = (arr: ArrayLike<number>, bytes: 1 | 2 = 1) => {
  const buf = Buffer.alloc(arr.length * bytes);
  for (let i = 0; i < arr.length; i++) bytes === 1 ? buf.writeUInt8(arr[i] & 255, i) : buf.writeUInt16LE(arr[i], i * 2);
  return buf.toString('base64');
};
/** Synthetic live tile: sun(lat, lon, step) in %, fogTop m, t2m °C, wind m/s from north. */
export function makeLive(tile: string, validFrom: string, sun: (lat: number, lon: number, step: number) => number,
  opts: { fogTop?: number; t2m?: number; wind?: number; aboveFog?: number; ice?: (lat: number, lon: number) => number; rain?: number; precipType?: number } = {}): LiveTile {
  const [lat0, lon0] = tile.slice(1).split('_').map(Number);
  const n = 50, s = 21, h = 10;
  const sp: number[] = [];
  for (let k = 0; k < s; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sp.push(sun(lat0 + (i + 0.5) * 0.02, lon0 + (j + 0.5) * 0.02, k));
  const zeros = new Array(s * n * n).fill(0);
  const cells = (f: (la: number, lo: number) => number) => { const a: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) a.push(f(lat0 + (i + 0.5) * 0.02, lon0 + (j + 0.5) * 0.02)); return a; };
  const extra: Record<string, string> = {};
  if (opts.aboveFog !== undefined) extra['sunProbAboveFog'] = b64(new Array(s * n * n).fill(opts.aboveFog));
  if (opts.ice) extra['roadIce'] = b64(cells(opts.ice));
  return {
    schema: 1, tile, issuedAt: validFrom, validFrom, stepMinutes: 15, steps: s,
    grid: { lat0, lon0, dLat: 0.02, dLon: 0.02, nLat: n, nLon: n },
    fields: { sunProb: b64(sp), precipRate: b64(new Array(s * n * n).fill(Math.round((opts.rain ?? 0) * 10))), precipType: b64(new Array(s * n * n).fill(opts.precipType ?? 0)), fogTopM: b64(new Array(n * n).fill(opts.fogTop ?? 0), 2), ...extra },
    hourly: { hours: 6, gridStep: 0.1, nLat: h, nLon: h, t2m: b64(new Array(6 * h * h).fill(opts.t2m ?? 12)),
      wind10: b64(new Array(6 * h * h).fill(Math.round((opts.wind ?? 2) * 4))), windDir: b64(new Array(6 * h * h).fill(0)) },
    sources: ['test'],
  };
}
/** Model tile with only the hourly part filled: sun % per hour from `start` (255 = night). */
export function makeModel(tile: string, start: string, sun: (hour: number, lat: number, lon: number) => number, opts: { n?: number; t2m?: number; wind?: number; rain?: (hour: number) => number } = {}): ModelTile {
  const [lat0, lon0] = tile.slice(1).split('_').map(Number), n = opts.n ?? 48;
  const each = (f: (k: number, la: number, lo: number) => number) => { const v: number[] = []; for (let k = 0; k < n; k++) for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) v.push(f(k, lat0 + (i + 0.5) * 0.1, lon0 + (j + 0.5) * 0.1)); return b64(v); };
  return {
    schema: 1, tile, run: start, issuedAt: start, grid: { lat0, lon0, dLat: 0.1, dLon: 0.1, nLat: 10, nLon: 10 },
    blocks: { dates: [], parts: ['morning', 'noon', 'afternoon'], sunProb: '' }, daily: { dates: [], sunProb: '', precipProb: '', tmax: '', tmin: '', ensembleSpread: '' },
    hours: { start, n, sunProb: each(sun), t2m: each(() => opts.t2m ?? 10), wind10: each(() => Math.round((opts.wind ?? 1) * 4)), windDir: each(() => 0), rain: each((k) => Math.round((opts.rain?.(k) ?? 0) * 10)) },
  };
}
/** City-light tile from a sky brightness in mag/arcsec² per place. */
export const makeLight = (tile: string, mag: (lat: number, lon: number) => number): LightTile => {
  const [lat0, lon0] = tile.slice(1).split('_').map(Number), v: number[] = [];
  for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) v.push(Math.round((mag(lat0 + (i + 0.5) * 0.02, lon0 + (j + 0.5) * 0.02) - 16) * 40));
  return { schema: 1, tile, source: 'test', grid: { lat0, lon0, dLat: 0.02, dLon: 0.02, nLat: 50, nLon: 50 }, skyMag: b64(v) };
};
export const spot = (id: string, lat: number, lon: number, extra: Partial<Spot> = {}): Spot => ({
  id, kind: 'park', name: { default: id }, lat, lon, ele: 900, quality: 80, horizon: new Array(72).fill(0),
  shelter: new Array(12).fill(0), access: 'car', ...extra,
});
