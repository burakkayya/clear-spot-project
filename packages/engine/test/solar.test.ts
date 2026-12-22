import { sunPosition, sunTimes } from '../src/solar';
import { formatLocal, roundTo15 } from '../src/time';

test('winter noon in Ankara', () => {
  const p = sunPosition(new Date('2026-12-21T09:45:00Z'), 39.93, 32.85);
  expect(Math.abs(p.elevation - 26.6)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(p.azimuth - 180)).toBeLessThanOrEqual(3);
});
test('sunrise and sunset in Ankara on the winter solstice', () => {
  const t = sunTimes(new Date('2026-12-21T09:00:00Z'), 39.93, 32.85);
  const mins = (d: Date) => { const [h, m] = formatLocal(d, 'tr').split(':').map(Number); return h * 60 + m; };
  expect(Math.abs(mins(t.sunrise!) - (8 * 60 + 7))).toBeLessThanOrEqual(2);
  expect(Math.abs(mins(t.sunset!) - (17 * 60 + 27))).toBeLessThanOrEqual(2);
});
test('times shown in Istanbul time whatever the device zone', () => {
  expect(new Date('2026-12-14T09:45:00Z').getTimezoneOffset()).toBe(480); // the suite runs in Los Angeles time
  expect(formatLocal(new Date('2026-12-14T09:45:00Z'), 'tr')).toBe('12:45');
});
test('rounding to 15 minutes', () => {
  expect(roundTo15(new Date('2026-12-14T09:07:00Z'), 'down').toISOString()).toBe('2026-12-14T09:00:00.000Z');
  expect(roundTo15(new Date('2026-12-14T09:07:00Z'), 'up').toISOString()).toBe('2026-12-14T09:15:00.000Z');
});
