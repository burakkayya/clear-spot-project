import { liveData } from '../src/live';
import { cityMagAt, faintestStar, lightData, milkyWayUp, moonAt, nightBlocker, skyLight, starsInView } from '../src/night';
import { shouldNotify } from '../src/notify';
import { pickBest, recommend } from '../src/rank';
import { fixture } from './helpers';
import { makeLight, makeLive, spot } from './make';

const ANKARA = [39.93, 32.85] as const;

test('moon phase and height', () => {
  expect(moonAt(new Date('2026-12-09T00:52:00Z'), ...ANKARA).lit).toBeLessThan(0.01); // new moon
  expect(moonAt(new Date('2026-12-24T01:28:00Z'), ...ANKARA).lit).toBeGreaterThan(0.99); // full moon
  // Meeus, Astronomical Algorithms, example 47.a: 1992-04-12 00:00 TD, RA 134.69°, Dec +13.77° (overhead at that latitude)
  const lon = 134.688 - (280.46062 + 360.98564737 * (Date.UTC(1992, 3, 12) / 86_400_000 - 10_957.5));
  expect(moonAt(new Date('1992-04-12T00:00:00Z'), 13.768, ((lon % 360) + 540) % 360 - 180).elevation).toBeGreaterThan(89.3);
});

test('city light, the moon and twilight each hide stars', () => {
  const dark = faintestStar(22), town = faintestStar(20), centre = faintestStar(17.4);
  expect(dark).toBeCloseTo(6.6, 1);
  expect(town).toBeCloseTo(5.5, 1);
  expect(centre).toBeLessThan(3.6);
  const full = skyLight(new Date('2026-12-23T22:00:00Z'), ...ANKARA), dusk = skyLight(new Date('2026-12-09T14:50:00Z'), ...ANKARA), deep = skyLight(new Date('2026-12-09T19:00:00Z'), ...ANKARA);
  expect(faintestStar(22, full)).toBeLessThan(4.6);
  expect(faintestStar(22, dusk)).toBeLessThan(3);
  expect(faintestStar(22, deep)).toBeCloseTo(dark, 1);
  expect(faintestStar(17.4, full)).toBeCloseTo(centre, 0); // a city centre is bright either way
});

test('star counts are round and fall from thousands to dozens', () => {
  expect(starsInView(faintestStar(22))).toBeGreaterThanOrEqual(2500);
  expect(starsInView(faintestStar(19.3))).toBeGreaterThan(400);
  expect(starsInView(faintestStar(17.4))).toBeLessThanOrEqual(150);
  expect(starsInView(0)).toBe(0);
  expect(starsInView(6.6) % 500).toBe(0);
});

test('the Milky Way needs a dark sky and its band overhead', () => {
  const august = new Date('2026-08-12T20:00:00Z'), april = new Date('2026-04-17T20:00:00Z');
  expect(milkyWayUp(august, 36.7, 27.4, 6.5)).toBe(true);
  expect(milkyWayUp(august, 36.7, 27.4, 5.5)).toBe(false);
  expect(milkyWayUp(april, 36.7, 27.4, 6.5)).toBe(false); // spring evenings: the band lies along the horizon
});

test('light tiles read back as sky brightness', () => {
  const light = lightData([fixture('light.t39_32.json')]);
  expect(cityMagAt(light, 39.93, 32.85)).toBeLessThan(18.5);
  expect(cityMagAt(light, 39.05, 32.05)).toBeGreaterThan(21);
  expect(cityMagAt(light, 50, 10)).toBeNaN();
});

test('at most one notification per place per Istanbul day, only on change', () => {
  const now = new Date('2026-12-14T09:00:00Z');
  expect(shouldNotify('p', 'cloudy', 'sunny', null, now)).toBe(true);
  expect(shouldNotify('p', 'cloudy', 'sunny', new Date('2026-12-14T05:00:00Z'), now)).toBe(false);
  expect(shouldNotify('p', 'cloudy', 'sunny', new Date('2026-12-13T20:00:00Z'), now)).toBe(true); // 23:00 local yesterday
  expect(shouldNotify('p', 'sunny', 'sunny', null, now)).toBe(false);
});

const DARK = lightData([makeLight('t39_32', () => 21.8)]);
function clearTile(from: string, f: (lon: number, k: number) => number) {
  const t = makeLive('t39_32', from, () => 255) as any;
  const clear = new Uint8Array(21 * 2500);
  for (let k = 0; k < 21; k++) for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) clear[k * 2500 + i * 50 + j] = f(32 + (j + 0.5) * 0.02, k);
  t.fields.clearProb = Buffer.from(clear).toString('base64');
  return liveData([t]);
}
const night = (from: string, clear: (lon: number, k: number) => number, light: any, spots = [spot('here', 39.5, 32.52)]) =>
  recommend({ mode: 'night', user: { lat: 39.5, lon: 32.5 }, now: new Date(from), live: clearTile(from, clear), light, spots });

test('night mode ranks clear skies and reports the clear-sky chance', () => {
  const recs = night('2026-12-14T19:00:00Z', (lo) => (lo < 32.5 ? 20 : 90), DARK, [spot('west', 39.5, 32.2), spot('east', 39.5, 32.8)]);
  expect(recs[0].spot.id).toBe('east');
  expect(recs[0].prob).toBeCloseTo(0.9, 2);
  expect(pickBest(recs, 'night').map((r) => r.spot.id)).toEqual(['east']);
});

test('night mode reads the clear-sky chance at arrival, not now', () => {
  const recs = night('2026-12-14T19:00:00Z', (_lo, k) => (k < 2 ? 90 : 10), DARK, [spot('far', 39.93, 32.05)]);
  expect(recs[0].prob).toBeCloseTo(0.1, 2);
  expect(recs[0].night!.blocker).toBe('cloud');
});

test('a cloudless town is no starry sky: only the dark place is offered', () => {
  const light = lightData([makeLight('t39_32', (_la, lo) => (lo < 32.5 ? 18 : 21.5))]);
  const recs = night('2026-12-14T19:00:00Z', () => 95, light, [spot('town', 39.5, 32.45), spot('dark', 39.5, 32.56)]);
  expect(pickBest(recs, 'night').map((r) => r.spot.id)).toEqual(['dark']);
  const [dark, town] = [recs[0].night!, recs[1].night!];
  expect(town.blocker).toBe('city');
  expect(dark.stars).toBeGreaterThan(8 * town.stars);
});

test('a full moon washes out even a dark clear place, and says so', () => {
  const recs = night('2026-12-23T19:00:00Z', () => 95, DARK);
  expect(pickBest(recs, 'night')).toEqual([]);
  expect(recs[0].night).toMatchObject({ blocker: 'moon', moonUp: true });
  expect(nightBlocker(recs.map((r) => r.night))).toBe('moon');
});

test('before dark the stay starts when the stars come out, and only then', () => {
  const [early] = night('2026-12-09T13:00:00Z', () => 95, DARK); // 16:00, sunset 17:25
  expect(early.night!.blocker).toBeNull();
  const local = early.night!.from.getTime();
  expect(local).toBeGreaterThan(Date.parse('2026-12-09T15:00:00Z'));
  expect(local).toBeLessThan(Date.parse('2026-12-09T16:00:00Z'));
  expect(night('2026-12-09T07:00:00Z', () => 95, DARK)[0].night!.blocker).toBe('daylight');
});

test('the moon setting later is waited for', () => {
  // first quarter 2026-12-17: the half moon sets around midnight
  const [r] = night('2026-12-16T19:30:00Z', () => 95, lightData([makeLight('t39_32', () => 20.3)]));
  expect(r.night!.blocker).toBeNull();
  expect(r.night!.from.getTime()).toBeGreaterThanOrEqual(r.arrival.getTime());
});

test('without city-light data the night mode offers nothing', () => {
  expect(night('2026-12-14T19:00:00Z', () => 95, undefined)).toEqual([]);
});
