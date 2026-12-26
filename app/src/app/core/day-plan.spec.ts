import type { Spot } from '@clearspot/engine';
import { mainPick, nextAt, nextPick, planDays, tilesAround, type Anchor, type DayPick, type Files } from './day-plan';

/** Model hours from midnight UTC of the given day: `sun(h)` is the chance at UTC hour h (0–47). */
function files(o: { start: string; sun: (h: number) => number; spots: Partial<Spot>[]; seen?: string[] }): Files {
  const grid = { lat0: 39, lon0: 32, dLat: 0.1, dLon: 0.1, nLat: 10, nLon: 10 };
  const by = (f: (h: number) => number) => btoa(Array.from({ length: 48 }, (_, h) => String.fromCharCode(f(h) & 255).repeat(100)).join(''));
  const spot = (s: Partial<Spot>): Spot => ({ id: 'osm-n1', kind: 'park', name: { default: 'Seğmenler Parkı' }, lat: 39.9, lon: 32.86, ele: 900, horizon: Array(72).fill(0), shelter: Array(12).fill(0), quality: 80, access: 'car', ...s }) as Spot;
  const map: Record<string, unknown> = {
    'v1/index.json': { schema: 1, tiles: { t39_32: { model: 'x', static: 'x' } } },
    'v1/model/t39_32.json.gz': { schema: 1, tile: 't39_32', grid, blocks: {}, daily: {}, hours: { start: o.start, n: 48, sunProb: by(o.sun), t2m: by(() => 12), wind10: by(() => 4), windDir: by(() => 0), rain: by(() => 0) } },
    'v1/static/t39_32/spots.json.gz': { schema: 1, tile: 't39_32', spots: o.spots.map(spot) },
  };
  return { json: async <T>(p: string) => { o.seen?.push(p); if (!(p in map)) throw new Error(p); return map[p] as T; } };
}
const home: Anchor = { role: 'home', name: 'Ev', lat: 39.901, lon: 32.861 };
const work: Anchor = { role: 'work', name: 'İş', lat: 39.901, lon: 32.861 };

describe('planning the day', () => {
  it('finds a sunny walk today and tomorrow', async () => { // Monday 14 December, 09:00 in Ankara
    const picks = await planDays(files({ start: '2026-12-14T00:00:00Z', sun: () => 90, spots: [{}] }), [home], new Date('2026-12-14T06:00:00Z'));
    expect(picks.map((p) => [p.day, p.reach, p.date])).toEqual([['today', 'walk', '2026-12-14'], ['tomorrow', 'walk', '2026-12-15']]);
    expect(picks[0].minutes).toBeLessThan(5);
  });

  it('drives when there is no sun on foot', async () => {
    const picks = await planDays(files({ start: '2026-12-14T00:00:00Z', sun: () => 90, spots: [{ lat: 39.75, lon: 32.75 }] }), [home], new Date('2026-12-14T06:00:00Z'));
    expect(picks[0].reach).toBe('car');
  });

  it('keeps quiet about work at the weekend and prefers lunch on weekdays', async () => {
    const f = files({ start: '2026-12-18T00:00:00Z', sun: () => 90, spots: [{}] }); // Friday
    const picks = await planDays(f, [work], new Date('2026-12-18T06:00:00Z'));
    expect(picks.map((p) => p.day)).toEqual(['today']);
    expect(picks[0].from.getUTCHours()).toBeGreaterThanOrEqual(8);
    expect(picks[0].to.getTime()).toBeLessThanOrEqual(Date.parse('2026-12-18T11:30:00Z'));
  });

  it('says nothing without hours in the data', async () => {
    const f = files({ start: '2026-12-14T00:00:00Z', sun: () => 0, spots: [{}] });
    expect(await planDays(f, [home], new Date('2026-12-14T06:00:00Z'))).toEqual([]);
  });

  const pick = (role: Anchor['role'], date: string, reach: 'walk' | 'car', minutes = 5, day: 'today' | 'tomorrow' = 'today') => ({ anchor: { ...home, role }, date, reach, minutes, day }) as DayPick;
  it('picks one thing to tell: work on weekdays, home at weekends, a walk before a drive', () => {
    const mon = '2026-12-14', sat = '2026-12-19';
    expect(mainPick([pick('home', mon, 'walk'), pick('work', mon, 'walk')], mon)?.anchor.role).toBe('work');
    expect(mainPick([pick('home', sat, 'walk'), pick('work', sat, 'walk')], sat)?.anchor.role).toBe('home');
    expect(mainPick([pick('home', mon, 'walk'), pick('work', mon, 'car')], mon)?.anchor.role).toBe('home');
    expect(mainPick([pick('home', mon, 'car', 15), pick('work', mon, 'car', 30)], mon)?.minutes).toBe(15);
    expect(mainPick([pick('home', mon, 'car')], sat)).toBeNull();
  });
  it('moves on to tomorrow when today is over', () => {
    const a = pick('home', '2026-12-14', 'walk'), b = pick('home', '2026-12-15', 'walk', 5, 'tomorrow');
    expect(nextPick([a, b], 'home')).toBe(a);
    expect(nextPick([b], 'home')).toBe(b);
    expect(nextPick([b], 'work')).toBeNull();
  });
  it('knows the next 08:30 in Ankara', () => {
    expect(nextAt('08:30', new Date('2026-12-14T04:00:00Z')).toISOString()).toBe('2026-12-14T05:30:00.000Z');
    expect(nextAt('08:30', new Date('2026-12-14T05:30:00Z')).toISOString()).toBe('2026-12-15T05:30:00.000Z');
  });
  it('asks only for the tiles around', () => {
    expect(tilesAround(39.5, 32.5, 0.02)).toEqual(['t39_32']);
    expect(tilesAround(39.99, 32.5, 0.02).sort()).toEqual(['t39_32', 't40_32']);
  });
});
