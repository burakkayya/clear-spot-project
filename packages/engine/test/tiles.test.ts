import { inTurkey, neighborTiles, tileBounds, tileId } from '../src/tiles';

test('tile ids match the pipeline', () => {
  expect(tileId(39.93, 32.85)).toBe('t39_32');
  expect(tileId(37.0, 27.0)).toBe('t37_27');
  expect(tileBounds('t36_28')).toEqual([28, 36, 29, 37]);
});
test('coverage', () => {
  expect(inTurkey(39.93, 32.85)).toBe(true);
  expect(inTurkey(41.01, 28.98)).toBe(true);
  expect(inTurkey(48.85, 2.35)).toBe(false);
  expect(inTurkey(35.17, 33.36)).toBe(false);
});
test('Gökçeada is covered, Samothrace is not', () => {
  expect(inTurkey(40.197, 25.906)).toBe(true); // Gökçeada town
  expect(inTurkey(40.16, 25.74)).toBe(true); // Uğurlu
  expect(inTurkey(40.45, 25.55)).toBe(false); // Samothrace
});
test('neighbors', () => {
  expect(neighborTiles('t39_32').sort()).toEqual(['t38_31', 't38_32', 't38_33', 't39_31', 't39_33', 't40_31', 't40_32', 't40_33']);
});
