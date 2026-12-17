import { fallbackMinutes, timeOfDayFactor, TravelTable, travelRange } from '../src/travel';
import { fixture, fixtureBytes } from './helpers';

const table = new TravelTable(fixture('travel.t39_32.json'), fixtureBytes('travel.t39_32.bin'));
test('lookup equals the stored byte', () => {
  const body = fixtureBytes('travel.t39_32.bin');
  const i = 18, j = 16; // origin cell
  expect(table.minutes(39 + (i + 0.5) * 0.05, 32 + (j + 0.5) * 0.05, 'osm-n1002')).toBe(body[(i * 20 + j) * 3 + 1]);
  expect(table.minutes(38.5, 32.5, 'osm-n1002')).toBeNull();
  expect(table.minutes(39.5, 32.5, 'osm-unknown')).toBeNull();
});
test('fallback and ranges', () => {
  expect(fallbackMinutes(39.93, 32.85, 39.93, 33.35)).toBe(Math.round((42.6 * 1.4 / 45) * 60));
  expect(travelRange(30)).toEqual([24, 36]);
  expect(timeOfDayFactor(new Date('2026-12-14T05:00:00Z'))).toBe(1.3); // 08:00 Istanbul
  expect(timeOfDayFactor(new Date('2026-12-14T21:00:00Z'))).toBe(0.9); // 00:00
  expect(timeOfDayFactor(new Date('2026-12-14T10:00:00Z'))).toBe(1.0);
});
