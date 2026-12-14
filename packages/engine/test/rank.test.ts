import { liveData } from '../src/live';
import { nearestSunnyMinutes, recommend } from '../src/rank';
import { sunWindow } from '../src/sun';
import { makeLive, spot } from './make';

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
