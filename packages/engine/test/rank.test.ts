import { liveData } from '../src/live';
import { liveExpired } from '../src/live';
import { nearestSunnyMinutes, pickBest, recommend } from '../src/rank';
import { sunWindow } from '../src/sun';
import { lightData } from '../src/night';
import { makeLight, makeLive, spot } from './make';
import { TravelTable } from '../src/travel';
import { PASS, worthIt } from '../src/rank';

const NOON = '2026-12-14T09:00:00Z';
const user = { lat: 39.93, lon: 32.85 };

test('a sunny spot 13 min away beats a cloudy spot 7 min away', () => {
  const live = liveData([makeLive('t39_32', NOON, (_la, lo) => (lo > 32.88 ? 5 : 95))]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('A', 39.93, 32.77), spot('B', 39.93, 32.89)], live });
  expect(recs[0].spot.id).toBe('A');
  expect(recs[0].sunnyMinutes).toBeGreaterThan(70);
  expect(recs[0].window).not.toBeNull();
  expect(nearestSunnyMinutes(recs)).toBe(recs[0].travelMin[0] + Math.round((recs[0].travelMin[1] - recs[0].travelMin[0]) / 2));
});

test('arriving after sunset gives no sun and no window', () => {
  const t = '2026-12-14T14:15:00Z'; // 17:15 Istanbul, sunset ≈ 17:24
  const live = liveData([makeLive('t39_32', t, () => 95)]);
  const far = spot('far', 39.93, 33.15); // ≈ 36 min by the fallback
  const w = sunWindow(far, live, new Date('2026-12-14T14:51:00Z'), 90);
  expect(w.sunnyMinutes).toBe(0);
  expect(w.window).toBeNull();
  expect(w.probAtLeast(30)).toBe(0);
});

test('spot above the fog sea is flagged', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95, { fogTop: 1000 })]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), live,
    spots: [spot('hill', 39.95, 32.95, { ele: 1100 }), spot('valley', 39.95, 32.75, { ele: 1020 })] });
  const byId = Object.fromEntries(recs.map((r) => [r.spot.id, r]));
  expect(byId['hill'].aboveFog).toBe(true);
  expect(byId['valley'].aboveFog).toBe(false);
});

test('probability of at least X minutes', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 100)]);
  const w = sunWindow(spot('s', 39.93, 32.85), live, new Date(NOON), 90);
  expect(w.probAtLeast(90)).toBeCloseTo(1, 6);
  const none = sunWindow(spot('s', 39.93, 32.85), liveData([makeLive('t39_32', NOON, () => 0)]), new Date(NOON), 90);
  expect(none.probAtLeast(15)).toBeCloseTo(0, 6);
});

test('icy routes are dropped', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95)]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: [spot('A', 39.93, 32.77)], icy: () => true });
  expect(recs).toEqual([]);
});

test('nothing is worth recommending under a full overcast', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 0)]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('A', 39.93, 32.77), spot('B', 39.93, 32.89)], live });
  expect(recs.length).toBe(2); // still on the map
  expect(pickBest(recs, 'sun')).toEqual([]);
  expect(nearestSunnyMinutes(recs)).toBeNull();
});

test('a far sunny spot is the pick when the top score has too little sun', () => {
  const live = liveData([makeLive('t39_32', NOON, (_la, lo) => (lo < 32.8 ? 20 : 0))]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('near', 39.93, 32.84), spot('far', 39.93, 32.61)], live });
  expect(pickBest(recs, 'sun').map((r) => r.spot.id)).toEqual([]); // 20 % → 18 sunny minutes, below the bar
  const live2 = liveData([makeLive('t39_32', NOON, (_la, lo) => (lo < 32.8 ? 80 : 30))]);
  const recs2 = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('near', 39.93, 32.84), spot('far', 39.93, 32.61)], live: live2 });
  expect(pickBest(recs2, 'sun')[0].spot.id).toBe(recs2.find((r) => r.sunnyMinutes >= 60)!.spot.id);
});

test('night picks need a mostly clear sky', () => {
  const tile = makeLive('t39_32', '2026-12-14T19:00:00Z', () => 255);
  (tile.fields as any).clearProb = makeLive('t39_32', NOON, () => 10).fields.sunProb;
  const recs = recommend({ mode: 'night', user, now: new Date('2026-12-14T19:00:00Z'), spots: [spot('A', 39.93, 32.77)], live: liveData([tile]), light: lightData([makeLight('t39_32', () => 21.5)]) });
  expect(recs.length).toBe(1);
  expect(pickBest(recs, 'night')).toEqual([]);
});

test('above the fog uses the sun chance without low cloud', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 5, { fogTop: 1000, aboveFog: 90 })]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), live,
    spots: [spot('hill', 39.95, 32.95, { ele: 1100 }), spot('valley', 39.95, 32.75, { ele: 1020 })] });
  const byId = Object.fromEntries(recs.map((r) => [r.spot.id, r]));
  expect(byId['hill'].sunnyMinutes).toBeGreaterThan(70);
  expect(byId['hill'].prob).toBeGreaterThan(0.8);
  expect(byId['valley'].sunnyMinutes).toBeLessThan(10);
  expect(recs[0].spot.id).toBe('hill');
});

test('icy roads from the live tile drop a spot', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95, { ice: (_la, lo) => (lo > 32.9 ? 1 : 0) })]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: [spot('icy', 39.93, 32.97), spot('dry', 39.93, 32.77)] });
  expect(recs.map((r) => r.spot.id)).toEqual(['dry']);
});

test('steady rain at arrival drops a spot', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95, { rain: 2 })]);
  expect(recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: [spot('A', 39.93, 32.77)] })).toEqual([]);
});

test('live data past its 5 h horizon is expired', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95)]);
  expect(liveExpired(live, new Date('2026-12-14T13:00:00Z'))).toBe(false);
  expect(liveExpired(live, new Date('2026-12-14T14:30:00Z'))).toBe(true);
});

test('the pass bar is 60 sunny minutes, clarity 60, a 60 % clear sky', () => {
  expect(PASS).toEqual(expect.objectContaining({ sunMinutes: 60, seaClarity: 60, nightClear: 0.6 }));
  const half = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('A', 39.93, 32.77)], live: liveData([makeLive('t39_32', NOON, () => 50)]) });
  expect(half[0].sunnyMinutes).toBeCloseTo(45, 0);
  expect(worthIt(half[0], 'sun')).toBe(false);
  const most = recommend({ mode: 'sun', user, now: new Date(NOON), spots: [spot('A', 39.93, 32.77)], live: liveData([makeLive('t39_32', NOON, () => 75)]) });
  expect(worthIt(most[0], 'sun')).toBe(true);
});

test('road ice is checked at four points along the way, not only halfway', () => {
  // ice only around 1/5 of the way from the user (lon 32.85) to the spot (lon 32.35)
  const live = liveData([makeLive('t39_32', NOON, () => 95, { ice: (_la, lo) => (lo >= 32.74 && lo < 32.76 ? 1 : 0) })]);
  const recs = recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: [spot('west', 39.93, 32.35)] });
  expect(recs).toEqual([]);
});

test('newer neighbour tiles line up by their own start time', () => {
  const a = makeLive('t39_32', NOON, (_la, _lo, k) => (k === 2 ? 77 : 0));
  const b = makeLive('t39_33', '2026-12-14T09:30:00Z', (_la, _lo, k) => (k === 0 ? 100 : 0));
  const live = liveData([a, b]);
  expect(live.validFrom.toISOString()).toBe('2026-12-14T09:30:00.000Z');
  expect(live.sun.nearest(39.5, 33.5, 0)).toBe(100);
  expect(live.sun.nearest(39.5, 32.5, 0)).toBe(77);
});

test('terraces are sun places only, and one of the first three at most', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 95)]);
  const near = (id: string, k: number, kind: 'cafe' | 'park') => spot(id, 39.93 + k * 0.001, 32.85, { kind, shade: 80 });
  const spots = [near('kahve1', 1, 'cafe'), near('kahve2', 2, 'cafe'), near('kahve3', 3, 'cafe'), near('park1', 4, 'park'), near('park2', 5, 'park')];
  const top = pickBest(recommend({ mode: 'sun', user, now: new Date(NOON), live, spots }), 'sun');
  expect(top.slice(0, 3).filter((r) => r.spot.kind === 'cafe')).toHaveLength(1);
  expect(top).toHaveLength(5); // the others follow
  const onlyCafes = pickBest(recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: spots.slice(0, 3) }), 'sun');
  expect(onlyCafes).toHaveLength(3);
  expect(recommend({ mode: 'wind', user, now: new Date(NOON), live, spots }).every((r) => r.spot.kind === 'park')).toBe(true);
});
