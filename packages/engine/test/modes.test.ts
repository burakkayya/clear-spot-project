import { liveData } from '../src/live';
import { pickBest, recommend, worthIt } from '../src/rank';
import { TravelTable } from '../src/travel';
import { weatherAt } from '../src/weather';
import { makeLive, spot } from './make';

const NOON = '2026-12-14T09:00:00Z';
const user = { lat: 39.93, lon: 32.85 };

describe('weather at a point', () => {
  test('clear, partly, cloudy by the sun chance; rain and snow by type; temperature and wind', () => {
    const w = weatherAt(liveData([makeLive('t39_32', NOON, () => 90, { t2m: 7, wind: 6 })]), 39.9, 32.8, new Date(NOON));
    expect(w).toEqual(expect.objectContaining({ tempC: 7, sky: 'clear', precip: 'none', windFromDeg: 0 }));
    expect(w.windMs).toBeCloseTo(6, 1);
    expect(weatherAt(liveData([makeLive('t39_32', NOON, () => 45)]), 39.9, 32.8, new Date(NOON)).sky).toBe('partly');
    expect(weatherAt(liveData([makeLive('t39_32', NOON, () => 5)]), 39.9, 32.8, new Date(NOON)).sky).toBe('cloudy');
    const wet = weatherAt(liveData([makeLive('t39_32', NOON, () => 5, { rain: 2, precipType: 1 })]), 39.9, 32.8, new Date(NOON));
    expect(wet.precip).toBe('rain');
    const snow = weatherAt(liveData([makeLive('t39_32', NOON, () => 5, { rain: 2, precipType: 2 })]), 39.9, 32.8, new Date(NOON));
    expect(snow.precip).toBe('snow');
  });
});

describe('shade mode', () => {
  test('on a hot afternoon the shadiest place wins and passes', () => {
    const live = liveData([makeLive('t39_32', NOON, () => 95, { t2m: 33, wind: 1 })]);
    const recs = recommend({ mode: 'shade', user, now: new Date(NOON), live,
      spots: [spot('open', 39.93, 32.84, { shade: 5 }), spot('grove', 39.93, 32.86, { shade: 85 })] });
    expect(recs[0].spot.id).toBe('grove');
    expect(recs[0].hot).toBe(true);
    expect(pickBest(recs, 'shade').map((r) => r.spot.id)).toEqual(['grove']);
  });
  test('when it is cool nothing is pushed as shade', () => {
    const live = liveData([makeLive('t39_32', NOON, () => 95, { t2m: 8 })]);
    const recs = recommend({ mode: 'shade', user, now: new Date(NOON), live, spots: [spot('grove', 39.93, 32.86, { shade: 85 })] });
    expect(recs[0].hot).toBe(false);
    expect(pickBest(recs, 'shade')).toEqual([]);
  });
});

describe('wind mode', () => {
  const sheltered = new Array(12).fill(0).map((_, s) => (s === 0 ? 90 : 0)); // blocks wind from the north
  test('on a cold windy day it finds shelter from the wind', () => {
    const live = liveData([makeLive('t39_32', NOON, () => 50, { t2m: 4, wind: 9 })]);
    const recs = recommend({ mode: 'wind', user, now: new Date(NOON), live,
      spots: [spot('ridge', 39.93, 32.84), spot('lee', 39.93, 32.86, { shelter: sheltered })] });
    expect(recs[0].spot.id).toBe('lee');
    expect(recs[0].windRegime).toBe('shelter');
    expect(worthIt(recs[0], 'wind')).toBe(true);
    expect(worthIt(recs.find((r) => r.spot.id === 'ridge')!, 'wind')).toBe(false);
  });
  test('on a hot day it finds a pleasant breeze instead', () => {
    const live = liveData([makeLive('t39_32', NOON, () => 95, { t2m: 32, wind: 6 })]);
    const recs = recommend({ mode: 'wind', user, now: new Date(NOON), live,
      spots: [spot('lee', 39.93, 32.84, { shelter: sheltered }), spot('ridge', 39.93, 32.86)] });
    expect(recs[0].spot.id).toBe('ridge');
    expect(recs[0].windRegime).toBe('breeze');
    expect(worthIt(recs[0], 'wind')).toBe(true);
  });
});

describe('places cars cannot reach', () => {
  test('are kept with a walking estimate and a walk label', () => {
    const header = { schema: 1 as const, tile: 't39_32', origins: { lat0: 39, lon0: 32, d: 0.05, nLat: 20, nLon: 20 }, dests: ['hill'], unit: 'min' as const, unreachable: 255 as const };
    const travel = [new TravelTable(header, new Uint8Array(400).fill(255))];
    const live = liveData([makeLive('t39_32', NOON, () => 95)]);
    const [r] = recommend({ mode: 'sun', user, now: new Date(NOON), live, travel, spots: [spot('hill', 39.93, 32.80)] });
    expect(r.reach).toBe('walk');
    expect(r.travelMin[0]).toBeGreaterThan(40); // ≈ 4.3 km × 1.3 at 4.5 km/h ≈ 74 min
  });
  test('boat-only coves say so', () => {
    const live = liveData([makeLive('t39_32', NOON, () => 95)]);
    const [r] = recommend({ mode: 'sun', user, now: new Date(NOON), live, spots: [spot('cove', 39.93, 32.80, { access: 'boat' })] });
    expect(r.reach).toBe('boat');
  });
});

test('a temperature just below zero reads 0°, never -0°', () => {
  const live = liveData([makeLive('t39_32', NOON, () => 90, { t2m: 0 })]);
  (live.t2m as any).sample = () => -0.4;
  expect(Object.is(weatherAt(live, 39.9, 32.8, new Date(NOON)).tempC, 0)).toBe(true);
});
