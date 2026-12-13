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
