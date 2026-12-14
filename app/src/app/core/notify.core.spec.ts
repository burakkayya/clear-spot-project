import { liveData } from '@clearspot/engine';
import { evaluateSaved } from './notify.core';

function sunnyLive(validFrom: string) {
  const n = 21 * 2500;
  const b64 = (v: number, len: number) => btoa(String.fromCharCode(...new Array(len).fill(v)));
  const big = (v: number) => { let s = ''; const chunk = String.fromCharCode(...new Array(2500).fill(v)); for (let k = 0; k < 21; k++) s += chunk; return btoa(s); };
  return liveData([{ schema: 1, tile: 't39_32', issuedAt: validFrom, validFrom, stepMinutes: 15, steps: 21,
    grid: { lat0: 39, lon0: 32, dLat: 0.02, dLon: 0.02, nLat: 50, nLon: 50 },
    fields: { sunProb: big(95), precipRate: big(0), precipType: big(0), fogTopM: btoa(String.fromCharCode(...new Array(5000).fill(0))) },
    hourly: { hours: 6, gridStep: 0.1, nLat: 10, nLon: 10, t2m: b64(10, 600), wind10: b64(8, 600), windDir: b64(0, 600) }, sources: ['t'] } as any]);
}

describe('evaluateSaved (shared by the app and the background runner)', () => {
  const now = new Date('2026-12-14T09:00:00Z');
  const texts = { locale: 'tr', t: (k: string, p: Record<string, string | number> = {}) => `${k}|${p['name'] ?? ''}`, range: (a: string | number, b: string | number) => `${a}–${b}` };
  const load = async () => ({ live: sunnyLive('2026-12-14T09:00:00Z'), model: null, sea: null, spot: null });
  const places = [{ id: 'osm-n1', name: 'Kafe', lat: 39.92, lon: 32.85 }];

  it('notifies once for a sunny saved place, then stays quiet', async () => {
    const first = await evaluateSaved(places, [], load, {}, now, texts);
    expect(first.notes.map((n) => n.body)).toEqual(['notify.sunny|Kafe']);
    const again = await evaluateSaved(places, [], load, first.memory, new Date('2026-12-14T10:00:00Z'), texts);
    expect(again.notes).toEqual([]);
  });

  it('says nothing about clouds while the sun is down', async () => {
    const night = new Date('2026-12-14T20:00:00Z');
    const nightLoad = async () => ({ live: sunnyLive('2026-12-14T20:00:00Z'), model: null, sea: null, spot: null });
    expect((await evaluateSaved(places, [], nightLoad, {}, night, texts)).notes).toEqual([]);
  });

  it('skips places whose data cannot be loaded', async () => {
    const out = await evaluateSaved(places, [], async () => { throw new Error('offline'); }, {}, now, texts);
    expect(out.notes).toEqual([]);
  });
});
