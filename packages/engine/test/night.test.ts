import { moonIllumination, nightScore } from '../src/night';
import { shouldNotify } from '../src/notify';

test('moon phase', () => {
  expect(moonIllumination(new Date('2026-12-09T00:52:00Z'))).toBeLessThan(0.03); // new moon
  expect(moonIllumination(new Date('2026-12-24T01:28:00Z'))).toBeGreaterThan(0.97); // full moon
});
test('night score prefers clear dark skies', () => {
  expect(nightScore(1, 0, 0)).toBe(100);
  expect(nightScore(1, 1, 0)).toBeLessThan(nightScore(1, 0, 0));
  expect(nightScore(0.2, 0, 0)).toBeLessThan(nightScore(0.9, 0, 0.5));
});
test('at most one notification per place per Istanbul day, only on change', () => {
  const now = new Date('2026-12-14T09:00:00Z');
  expect(shouldNotify('p', 'cloudy', 'sunny', null, now)).toBe(true);
  expect(shouldNotify('p', 'cloudy', 'sunny', new Date('2026-12-14T05:00:00Z'), now)).toBe(false);
  expect(shouldNotify('p', 'cloudy', 'sunny', new Date('2026-12-13T20:00:00Z'), now)).toBe(true); // 23:00 local yesterday
  expect(shouldNotify('p', 'sunny', 'sunny', null, now)).toBe(false);
});

import { liveData } from '../src/live';
import { recommend } from '../src/rank';
import { makeLive, spot } from './make';

test('night mode ranks clear dark skies and reports the clear-sky chance', () => {
  const t = makeLive('t39_32', '2026-12-14T19:00:00Z', () => 255) as any;
  const n = 21 * 50 * 50;
  const clear = new Uint8Array(n);
  for (let k = 0; k < 21; k++) for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) clear[k * 2500 + i * 50 + j] = j < 25 ? 20 : 90;
  t.fields.clearProb = Buffer.from(clear).toString('base64');
  const recs = recommend({ mode: 'night', user: { lat: 39.5, lon: 32.5 }, now: new Date('2026-12-14T19:00:00Z'), live: liveData([t]),
    spots: [spot('west', 39.5, 32.2), spot('east', 39.5, 32.8)] });
  expect(recs[0].spot.id).toBe('east');
  expect(recs[0].prob).toBeCloseTo(0.9, 2);
});
