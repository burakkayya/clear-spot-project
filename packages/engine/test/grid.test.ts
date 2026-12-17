import { decodeI8, decodeU16, decodeU8, GridField, TiledField } from '../src/grid';
import { fixture } from './helpers';
import type { LiveTile } from '../src/schema';

const a = fixture<LiveTile>('live.t39_32.json');
const b = fixture<LiveTile>('live.t39_33.json');
const field = (t: LiveTile) => new GridField(t.grid, decodeU8(t.fields.sunProb), t.steps);
const tiled = new TiledField(new Map([[a.tile, field(a)], [b.tile, field(b)]]));

test('decoders', () => {
  expect(decodeU8(a.fields.sunProb).length).toBe(21 * 50 * 50);
  expect(decodeU16(a.fields.fogTopM)[49 * 50 + 49]).toBe(1050);
  expect(decodeI8(a.hourly.t2m)[0]).toBe(2);
});
test('no-data cells are ignored, not averaged in', () => {
  expect(field(a).cell(0, 0, 0)).toBe(255);
  // between the 255 cell (0,0) and three 40% cells (cloud band edge): the no-data cell must not drag the value up
  expect(tiled.sample(39.02, 32.02, 0)).toBeCloseTo(40, 5);
});
test('seamless across tile edges', () => {
  const left = tiled.sample(39.5, 33 - 1e-9, 20);
  const right = tiled.sample(39.5, 33 + 1e-9, 20);
  expect(Math.abs(left - right)).toBeLessThan(0.01);
  expect(Math.abs(tiled.sample(39.5, 32.999, 0) - tiled.sample(39.5, 33.001, 0))).toBeLessThan(2);
});
test('missing tile → NaN', () => {
  expect(Number.isNaN(tiled.sample(37.5, 27.5, 0))).toBe(true);
});
