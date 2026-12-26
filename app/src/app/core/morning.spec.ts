import type { Anchor, Files } from './day-plan';
import { morningNote, widgetData } from './morning';
import { planDays } from './day-plan';
import type { Texts } from './notify.core';

const tx: Texts = { locale: 'tr', t: (k, p = {}) => `${k}|${Object.values(p).join('|')}`, range: (a, b) => `${a}–${b}` };
const by = (f: (h: number) => number) => btoa(Array.from({ length: 48 }, (_, h) => String.fromCharCode(f(h) & 255).repeat(100)).join(''));
const files = (start: string, sun: (h: number) => number, at: [number, number] = [39.9, 32.86]): Files => {
  const map: Record<string, unknown> = {
    'v1/index.json': { schema: 1, tiles: { t39_32: { model: 'x', static: 'x' } } },
    'v1/model/t39_32.json.gz': { tile: 't39_32', grid: { lat0: 39, lon0: 32, dLat: 0.1, dLon: 0.1, nLat: 10, nLon: 10 }, hours: { start, n: 48, sunProb: by(sun), t2m: by(() => 12), wind10: by(() => 4), windDir: by(() => 0), rain: by(() => 0) } },
    'v1/static/t39_32/spots.json.gz': { spots: [{ id: 'osm-n1', kind: 'park', name: { default: 'Seğmenler Parkı', en: 'Segmenler Park' }, lat: at[0], lon: at[1], ele: 900, quality: 80, horizon: Array(72).fill(0), shelter: Array(12).fill(0), access: 'car' }] },
  };
  return { json: async <T>(p: string) => { if (!(p in map)) throw new Error(p); return map[p] as T; } };
};
const home: Anchor[] = [{ role: 'home', name: 'Ev', lat: 39.901, lon: 32.861 }];

describe('the morning message', () => {
  const evening = new Date('2026-12-14T18:00:00Z'), start = '2026-12-14T00:00:00Z';
  it('is written the evening before for the next 08:30', async () => {
    const n = await morningNote(files(start, () => 90), home, '08:30', evening, tx, 'tr');
    expect(n.at.toISOString()).toBe('2026-12-15T05:30:00.000Z');
    expect(n.title).toMatch(/^morning\.title\|\d\d:\d\d–\d\d:\d\d$/);
    expect(n.body).toMatch(/^morning\.walk\|Seğmenler Parkı\|\d+$/);
  });
  it('names the nearest sun by car when there is none on foot', async () => {
    expect((await morningNote(files(start, () => 90, [39.75, 32.75]), home, '08:30', evening, tx, 'tr')).body).toMatch(/^morning\.car\|/);
  });
  it('stays silent without any sun', async () => {
    expect((await morningNote(files(start, () => 5), home, '08:30', evening, tx, 'tr')).at.getUTCFullYear()).toBe(2099);
  });
  it('adds the shower of the coming night, and tells it even on a cloudy day', async () => {
    const before = new Date('2027-01-02T18:00:00Z'); // the Quadrantids peak before dawn on 4 January
    const sunny = await morningNote(files('2027-01-02T00:00:00Z', () => 90), home, '08:30', before, tx, 'tr');
    expect(sunny.body).toMatch(/^morning\.walk\|.* morning\.tonight\|sky\.quadrantids\|$/);
    const grey = await morningNote(files('2027-01-02T00:00:00Z', () => 5), home, '08:30', before, tx, 'tr');
    expect(grey).toMatchObject({ title: 'ClearSpot', body: 'morning.tonight|sky.quadrantids|' });
  });
});

describe('the widget', () => {
  it('is written without Intl, which the background runner lacks', async () => {
    const picks = await planDays(files('2026-12-14T00:00:00Z', () => 90), home, new Date('2026-12-14T06:00:00Z')), full = widgetData(picks, tx, 'tr');
    vi.stubGlobal('Intl', undefined);
    try { expect(widgetData(picks, tx, 'tr')).toEqual(full); } finally { vi.unstubAllGlobals(); }
  });
  it('holds one line per day, so it can turn to tomorrow by itself', async () => {
    const w = widgetData(await planDays(files('2026-12-14T00:00:00Z', () => 90), home, new Date('2026-12-14T06:00:00Z')), tx, 'en');
    expect(w.items.map((i) => i.date)).toEqual(['2026-12-14', '2026-12-15']);
    expect(w.items[0].line).toMatch(/^Segmenler Park · day\.walk\|\d+$/);
    expect(w.items[0].to).toBeLessThan(w.items[1].to);
  });
});
