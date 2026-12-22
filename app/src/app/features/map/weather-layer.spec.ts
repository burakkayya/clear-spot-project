import { liveData } from '@clearspot/engine';
import { weatherTexture } from './weather-layer';

function tile(sun: number, opts: { clear?: number; rain?: number; type?: number } = {}) {
  const n = 21 * 2500;
  const fill = (v: number, len: number) => { let s = ''; const c = String.fromCharCode(v); for (let i = 0; i < len; i++) s += c; return btoa(s); };
  const t: any = { schema: 1, tile: 't39_32', issuedAt: '2026-12-14T09:00:00Z', validFrom: '2026-12-14T09:00:00Z', stepMinutes: 15, steps: 21,
    grid: { lat0: 39, lon0: 32, dLat: 0.02, dLon: 0.02, nLat: 50, nLon: 50 },
    fields: { sunProb: fill(sun, n), precipRate: fill(opts.rain ?? 0, n), precipType: fill(opts.type ?? 0, n), fogTopM: fill(0, 5000) },
    hourly: { hours: 6, gridStep: 0.1, nLat: 10, nLon: 10, t2m: fill(10, 600), wind10: fill(8, 600), windDir: fill(0, 600) }, sources: [] };
  if (opts.clear !== undefined) t.fields.clearProb = fill(opts.clear, n);
  return liveData([t]);
}

describe('weather texture (one RGBA texel per 2 km cell)', () => {
  const now = new Date('2026-12-14T09:10:00Z');
  it('lit cells carry sunshine in R and little cloud in G', () => {
    const tx = weatherTexture(tile(90), 't39_32', now)!;
    expect(tx.width).toBe(50);
    expect(tx.data[0]).toBeGreaterThan(220);
    expect(tx.data[1]).toBeLessThan(40);
  });
  it('overcast cells are dark and cloudy', () => {
    const tx = weatherTexture(tile(5), 't39_32', now)!;
    expect(tx.data[0]).toBeLessThan(20);
    expect(tx.data[1]).toBeGreaterThan(220);
  });
  it('rain and snow go to B (intensity) and A (kind)', () => {
    const rain = weatherTexture(tile(5, { rain: 30, type: 1 }), 't39_32', now)!;
    expect(rain.data[2]).toBeGreaterThan(100);
    expect(rain.data[3]).toBe(85);
    const snow = weatherTexture(tile(5, { rain: 30, type: 2 }), 't39_32', now)!;
    expect(snow.data[3]).toBe(170);
  });
  it('at night clouds come from the clear-sky chance and there is no sunshine', () => {
    const tx = weatherTexture(tile(255, { clear: 20 }), 't39_32', now)!;
    expect(tx.data[0]).toBe(0);
    expect(tx.data[1]).toBeGreaterThan(190);
  });
});

describe('tile borders', () => {
  it('copies the neighbour\'s edge cells so light never breaks at a tile line', async () => {
    const { padded } = await import('./weather-layer');
    const mk = (lon: number, v: number) => ({ tile: String(lon), width: 2, height: 2, data: new Uint8Array(16).fill(v), bounds: [lon, 39, lon + 1, 40] as [number, number, number, number] });
    const a = mk(32, 10), b = mk(33, 200), p = padded(a, [a, b]);
    expect(p[(1 * 4 + 3) * 4]).toBe(200); // east border comes from the neighbour
    expect(p[(1 * 4 + 0) * 4]).toBe(10); // no western neighbour: own edge
  });
});
