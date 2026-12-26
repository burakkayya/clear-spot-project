import { bestOuting, dayData } from '../src/day';
import { liveData } from '../src/live';
import { recommend } from '../src/rank';
import { walkMinutes } from '../src/travel';
import { makeLive, makeModel, spot } from './make';

const HOME = { lat: 39.93, lon: 32.85 };
const EIGHT = new Date('2026-12-14T05:00:00Z'); // Monday 08:00 in Istanbul, sunrise ≈ 08:03
const near = (id: string, extra = {}) => spot(id, 39.933, 32.85, extra); // ≈ 330 m north
const hhmm = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(11, 16);
const byLocalHour = (sunny: (h: number) => boolean) => (k: number) => (sunny((8 + k) % 24) ? 90 : 10);

test('close places are timed on foot', () => {
  expect(walkMinutes(39.93, 32.85, 39.933, 32.85)).toBeGreaterThanOrEqual(5);
  expect(walkMinutes(39.93, 32.85, 39.933, 32.85)).toBeLessThanOrEqual(7);
  const live = liveData([makeLive('t39_32', '2026-12-14T09:00:00Z', () => 95)]);
  const recs = recommend({ mode: 'sun', user: HOME, now: new Date('2026-12-14T09:00:00Z'), live, spots: [near('park'), spot('far', 39.93, 32.77), near('cove', { access: 'boat' })] });
  const reach = Object.fromEntries(recs.map((r) => [r.spot.id, r.reach]));
  expect(reach).toEqual({ park: 'walk', far: 'car', cove: 'boat' });
});

test('the best time of the day is the sunny part, at most 90 minutes', () => {
  const day = dayData([makeModel('t39_32', EIGHT.toISOString(), byLocalHour((h) => h === 12 || h === 13 || h === 14))])!;
  const o = bestOuting({ at: HOME, now: EIGHT, spots: [near('park')], day })!;
  expect(o.spot.id).toBe('park');
  expect(o.reach).toBe('walk');
  expect(o.minutes).toBeLessThanOrEqual(7);
  expect((o.to.getTime() - o.from.getTime()) / 60_000).toBe(90);
  expect(hhmm(o.from) >= '12:00' && hhmm(o.to) <= '15:00').toBe(true);
  expect(o.prob).toBeGreaterThan(0.8);
});

test('at work the lunch break wins over an equally sunny afternoon', () => {
  const day = dayData([makeModel('t39_32', EIGHT.toISOString(), () => 90)])!;
  const o = bestOuting({ at: HOME, now: EIGHT, spots: [near('park')], day, prefer: [11 * 60 + 30, 14 * 60 + 30] })!;
  expect(hhmm(o.from) >= '11:30' && hhmm(o.to) <= '14:30').toBe(true);
});

test('hot summer days send people out early or late, not at noon', () => {
  const now = new Date('2026-07-14T04:00:00Z'); // 07:00
  const day = dayData([makeModel('t39_32', now.toISOString(), () => 95, { t2m: 31 })])!;
  const o = bestOuting({ at: HOME, now, spots: [near('park')], day })!;
  expect(hhmm(o.from) < '10:00' || hhmm(o.from) >= '17:00').toBe(true);
});

test('a building that hides the noon sun moves the window or the place', () => {
  const wall = new Array(72).fill(0).map((_, k) => (k >= 30 && k <= 42 ? 60 : 0)); // nothing to see from SSE to SSW
  const day = dayData([makeModel('t39_32', EIGHT.toISOString(), byLocalHour((h) => h === 12 || h === 13))])!;
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('shady', { horizon: wall })], day })).toBeNull();
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('shady', { horizon: wall }), near('open')], day })!.spot.id).toBe('open');
});

test('rain and clouds make no outing; the car is only used when asked for', () => {
  const cloudy = dayData([makeModel('t39_32', EIGHT.toISOString(), () => 10)])!;
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('park')], day: cloudy })).toBeNull();
  const wet = dayData([makeModel('t39_32', EIGHT.toISOString(), () => 90, { rain: () => 1 })])!;
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('park')], day: wet })).toBeNull();
  // the sun is only in the west of the tile, some 20 km away
  const west = dayData([makeModel('t39_32', EIGHT.toISOString(), (_k, _la, lo) => (lo < 32.7 ? 90 : 10))])!;
  const spots = [near('park'), spot('west', 39.93, 32.62)];
  expect(bestOuting({ at: HOME, now: EIGHT, spots, day: west })).toBeNull();
  const car = bestOuting({ at: HOME, now: EIGHT, spots, day: west, reach: 'car' })!;
  expect(car.spot.id).toBe('west');
  expect(car.reach).toBe('car');
  expect(car.from.getTime()).toBeGreaterThanOrEqual(EIGHT.getTime() + car.minutes * 60_000); // sunny on arrival
});

test('tomorrow is asked for separately and never mixes with today', () => {
  const now = new Date('2026-12-14T15:30:00Z'); // 18:30, dark
  const day = dayData([makeModel('t39_32', '2026-12-14T15:00:00Z', () => 90)])!;
  expect(bestOuting({ at: HOME, now, spots: [near('park')], day })).toBeNull();
  const o = bestOuting({ at: HOME, now, spots: [near('park')], day, date: 'tomorrow' })!;
  expect(o.from.toISOString().slice(0, 10)).toBe('2026-12-15');
});

test('the finer live forecast wins where it reaches', () => {
  const now = new Date('2026-12-14T09:00:00Z');
  const day = dayData([makeModel('t39_32', now.toISOString(), () => 90)])!;
  const live = liveData([makeLive('t39_32', now.toISOString(), () => 0)]); // cloud for the next five hours: until sunset
  expect(bestOuting({ at: HOME, now, spots: [near('park')], day, live })).toBeNull();
});

test('a forecast without hours, or one that ran out, gives nothing', () => {
  const { hours: _h, ...old } = makeModel('t39_32', EIGHT.toISOString(), () => 90);
  expect(dayData([old])).toBeNull();
  const stale = dayData([makeModel('t39_32', '2026-12-10T05:00:00Z', () => 90)])!;
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('park')], day: stale })).toBeNull();
});

test('sea and mountain tops are no lunch break; terraces are', () => {
  const day = dayData([makeModel('t39_32', EIGHT.toISOString(), () => 90)])!;
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('top', { kind: 'peak' }), near('cove', { kind: 'cove', access: 'boat' })], day })).toBeNull();
  expect(bestOuting({ at: HOME, now: EIGHT, spots: [near('kahve', { kind: 'cafe' })], day })!.spot.id).toBe('kahve');
});
