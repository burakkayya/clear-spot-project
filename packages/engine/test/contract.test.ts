import { isClimateTile, isIndexFile, isLightTile, isLiveTile, isMetrics, isModelTile, isSeaTile, isSpotsTile, isTravelHeader } from '../src/schema';
import { fixture } from './helpers';

test('every fixture passes its runtime guard', () => {
  expect(isIndexFile(fixture('index.json'))).toBe(true);
  expect(isLiveTile(fixture('live.t39_32.json'))).toBe(true);
  expect(isModelTile(fixture('model.t39_32.json'))).toBe(true);
  expect(isSeaTile(fixture('sea.t36_27.json'))).toBe(true);
  expect(isSpotsTile(fixture('spots.t39_32.json'))).toBe(true);
  expect(isTravelHeader(fixture('travel.t39_32.json'))).toBe(true);
  expect(isMetrics(fixture('metrics.json'))).toBe(true);
  expect(isClimateTile(fixture('climate.t36_27.json'))).toBe(true);
  expect(isLightTile(fixture('light.t39_32.json'))).toBe(true);
  expect(isLiveTile(fixture('model.t39_32.json'))).toBe(false);
});
